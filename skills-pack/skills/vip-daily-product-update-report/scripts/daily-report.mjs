// Facts for the daily product update: per section, every product's live state, images, description and links.
// Read only. Run from the tool repo root.
//   node <skill-dir>/scripts/daily-report.mjs --plan <work>/day.txt --out <work>/report
//   node <skill-dir>/scripts/daily-report.mjs --from-sheet-date 2026-12-12 [--tabs Caprese,VIP] --out <work>/report
//   add --no-shopify to use the sheet only
// day.txt: a line starting with "##" opens a section (e.g. "## 12 PM: 9 Dec listings"); SKUs follow, any separator.
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, SHEET_ID, BRAND_TABS, env, gql, variantsBySku, storefront, readTabs, indexBySku, writeCsv, parseArgs, exit } from './vipops.mjs';

const { opt } = parseArgs();
if (!opt.out || (!opt.plan && !opt['from-sheet-date'])) {
  console.error('Usage: daily-report.mjs --plan day.txt | --from-sheet-date YYYY-MM-DD [--tabs A,B]  --out <work>/report [--no-shopify]');
  await exit(2);
}
assertToolRepo();
const OUT = String(opt.out);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const tabs = await readTabs();
const idx = indexBySku(tabs);
const val = (h, name) => (h && tabs[h.tab].has(name) ? String(h.values[tabs[h.tab].col(name)] ?? '').trim() : '');

// ---- sections ----
const sections = [];
if (opt.plan) {
  let cur = null;
  for (const line of fs.readFileSync(String(opt.plan), 'utf8').split(/\r?\n/)) {
    if (/^\s*##/.test(line)) { cur = { name: line.replace(/^\s*#+\s*/, '').trim(), skus: [] }; sections.push(cur); continue; }
    const found = line.toUpperCase().match(/\b[A-Z][A-Z0-9]{5,}\b/g) || [];
    if (found.length && !cur) { cur = { name: 'SKUs', skus: [] }; sections.push(cur); }
    for (const s of found) if (idx[s] || /\d/.test(s)) cur.skus.push(s);
  }
} else {
  const day = String(opt['from-sheet-date']);
  const want = opt.tabs ? String(opt.tabs).split(',').map((s) => s.trim()) : BRAND_TABS;
  for (const tab of want) {
    const t = tabs[tab]; if (!t?.has('Last Updated')) continue;
    const lu = t.col('Last Updated'), sk = t.col('Seller SKU'), st = t.has('Automation Status') ? t.col('Automation Status') : -1;
    const by = {};
    t.rows.slice(1).forEach((r) => {
      if (!String(r[lu] ?? '').startsWith(day) || !r[sk]) return;
      const k = st >= 0 ? String(r[st] || 'no status') : 'updated';
      (by[k] ??= []).push(String(r[sk]).trim().toUpperCase());
    });
    for (const [k, skus] of Object.entries(by)) sections.push({ name: `${tab}: rows updated ${day} (Automation Status ${k})`, skus });
  }
}
sections.forEach((s) => { s.skus = [...new Set(s.skus)]; });
const all = [...new Set(sections.flatMap((s) => s.skus))];
if (!all.length) { console.log('No SKUs found for the report.'); await exit(0); }
console.log(`${sections.length} section(s), ${all.length} SKU(s).`);

// ---- Shopify ----
const noShop = Boolean(opt['no-shopify']);
const found = noShop ? {} : await variantsBySku(all);
const extra = {};
if (!noShop) {
  const ids = [...new Set(Object.values(found).flat().map((v) => v.product.id))];
  for (let i = 0; i < ids.length; i += 25) {
    const d = await gql('query($ids:[ID!]!){ nodes(ids:$ids){ ... on Product { id descriptionHtml mediaCount{ count } } } }', { ids: ids.slice(i, i + 25) });
    for (const n of d.nodes) if (n) extra[n.id] = n;
  }
}
const store = (env().SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').split('.')[0];
const adminLink = (gid) => (store && gid ? `https://admin.shopify.com/store/${store}/products/${gid.split('/').pop()}` : '');

const lines = [`# Facts for the daily product update`, '', `Product sheet: https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`, ''];
const csv = [];
for (const s of sections) {
  const products = new Map();
  for (const sku of s.skus) {
    const v = found[sku] || [], h = (idx[sku] || [])[0];
    const sheetName = val(h, 'Product Name for PDP') || sku;
    let key, state, title, link = '', admin = '', images = '', desc = '';
    if (noShop) { key = `sheet:${sku}`; state = val(h, 'Product Status') || val(h, 'Automation Status') || 'unknown (sheet only)'; title = sheetName; link = val(h, 'Product URL'); }
    else if (!v.length) { key = `none:${sku}`; state = 'Not on Shopify'; title = sheetName; }
    else if (v.length > 1) { key = `dup:${sku}`; state = 'Duplicate on Shopify'; title = sheetName; }
    else {
      const p = v[0].product; key = p.id; title = p.title; admin = adminLink(p.id);
      const ex = extra[p.id] || {};
      images = ex.mediaCount?.count ?? ''; desc = String(ex.descriptionHtml || '').replace(/<[^>]+>/g, '').trim() ? 'yes' : 'no';
      state = p.status === 'ACTIVE' ? (p.publishedOnPublication === false ? 'Active, not on store' : 'Live') : p.status === 'DRAFT' ? 'Draft' : p.status;
      if (state === 'Live') link = `${storefront()}/products/${p.handle}`;
    }
    const reason = val(h, 'Reason');
    const pr = products.get(key) || { title, state, skus: [], link, admin, images, desc, notes: new Set() };
    pr.skus.push(sku);
    if (/client|keep|kept|unpublish/i.test(reason)) pr.notes.add(reason);
    if (state === 'Draft' && images === 0) pr.notes.add('no images');
    products.set(key, pr);
  }
  const list = [...products.values()];
  const count = list.reduce((m, p) => ((m[p.state] = (m[p.state] || 0) + 1), m), {});
  lines.push(`## ${s.name}`, '', `${list.length} product(s), ${s.skus.length} SKU(s): ${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(', ')}`, '');
  for (const [st] of Object.entries(count)) {
    lines.push(`- **${st}**: ${list.filter((p) => p.state === st).map((p) => `${p.title} (${p.skus.join(', ')})${p.notes.size ? ` [${[...p.notes].join('; ')}]` : ''}`).join('; ')}`);
  }
  const noDesc = list.filter((p) => p.desc === 'no').length;
  if (noDesc) lines.push(`- Products without a description: ${noDesc}`);
  lines.push('');
  for (const p of list) csv.push([s.name, p.title, p.skus.join(', '), p.state, p.link, p.admin, p.images, p.desc, [...p.notes].join('; ')]);
}
fs.writeFileSync(`${OUT}.md`, lines.join('\n'));
writeCsv(`${OUT}-links.csv`, ['Section', 'Product', 'SKUs', 'State', 'Storefront link', 'Admin link', 'Images', 'Description', 'Notes'], csv);
console.log(`Facts: ${OUT}.md\nLinks: ${OUT}-links.csv\nNothing was changed.`);
await exit(0);
