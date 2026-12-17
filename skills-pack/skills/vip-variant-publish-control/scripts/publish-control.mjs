// Hide or show single colour variants on the Online Store, or draft whole products, by SKU.
// Variant publishing needs Admin API 2026-07 or newer (ProductVariant is Publishable there); this script
// uses that version for these calls only and does not change the tool's own setting.
// Run from the tool repo root.
//   node <skill-dir>/scripts/publish-control.mjs status --skus A,B | --file skus.txt  --out <work>/publish
//   node <skill-dir>/scripts/publish-control.mjs hide   --skus A,B --out <work>/publish [--sheet-block] [--limit 3] [--apply]
//   node <skill-dir>/scripts/publish-control.mjs show   --skus A,B --out <work>/publish [--limit 3] [--apply]
//   node <skill-dir>/scripts/publish-control.mjs draft  --skus A,B --out <work>/publish [--sheet-block] [--limit 3] [--apply]
//   node <skill-dir>/scripts/publish-control.mjs undo   --out <work>/publish [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, gql, env, variantsBySku, onlineStorePub, noUserErrors, readTabs, indexBySku, writeRanges, readCsv, writeCsv, appendCsv,
  parseArgs, skuSet, istNow, today, colLetter, exit } from './vipops.mjs';

const MIN_VER = '2026-07';
const { pos: [cmd], opt } = parseArgs();
if (!['status', 'hide', 'show', 'draft', 'undo'].includes(cmd) || !opt.out) {
  console.error('Usage: publish-control.mjs status|hide|show|draft --skus A,B (or --file skus.txt) --out <work>/publish [--sheet-block] [--limit N] [--apply] | undo --out <work>/publish [--apply]');
  await exit(2);
}
assertToolRepo();
const OUT = String(opt.out), LOG = `${OUT}-log.csv`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const ver = [env().SHOPIFY_API_VERSION || '', MIN_VER].sort().pop();
const pub = onlineStorePub();
const LOG_H = ['Time', 'Action', 'SKU', 'Target', 'Before', 'After', 'Result', 'Error'];

async function variantPublished(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const d = await gql('query($ids:[ID!]!,$pub:ID!){ nodes(ids:$ids){ ... on ProductVariant { id publishedOnPublication(publicationId:$pub) } } }', { ids: ids.slice(i, i + 50), pub }, { version: ver });
    for (const n of d.nodes) if (n) out[n.id] = n.publishedOnPublication;
  }
  return out;
}
async function productState(id) {
  const d = await gql('query($id:ID!,$pub:ID!){ product(id:$id){ status publishedOnPublication(publicationId:$pub) } }', { id, pub });
  return d.product;
}
const setVariant = async (id, visible) => {
  const m = visible ? 'publishablePublish' : 'publishableUnpublish';
  const d = await gql(`mutation($id:ID!,$in:[PublicationInput!]!){ ${m}(id:$id, input:$in){ userErrors{ field message } } }`, { id, in: [{ publicationId: pub }] }, { version: ver });
  noUserErrors(d[m], m);
};
const setStatus = async (id, status) => {
  const d = await gql('mutation($p:ProductUpdateInput!){ productUpdate(product:$p){ userErrors{ field message } } }', { p: { id, status } });
  noUserErrors(d.productUpdate, 'productUpdate');
};

// ---------- undo ----------
if (cmd === 'undo') {
  const done = readCsv(LOG).filter((l) => l.Result === 'DONE');
  const undone = new Set(readCsv(LOG).filter((l) => l.Result === 'UNDONE').map((l) => `${l.Target}|${l.Action.replace(/^undo /, '')}`));
  const todo = done.filter((l) => !undone.has(`${l.Target}|${l.Action}`)).reverse();
  console.log(`Undo: ${todo.length} change(s) would be reversed: ${todo.map((l) => `${l.SKU} ${l.Action}`).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }
  let bad = 0;
  for (const l of todo) {
    try {
      if (l.Action === 'draft') await setStatus(l.Target, l.Before);
      else await setVariant(l.Target, l.Action === 'hide');
      appendCsv(LOG, LOG_H, [istNow(), `undo ${l.Action}`, l.SKU, l.Target, l.After, l.Before, 'UNDONE', '']);
    } catch (e) { bad++; appendCsv(LOG, LOG_H, [istNow(), `undo ${l.Action}`, l.SKU, l.Target, l.After, l.Before, 'FAILED', e.message.slice(0, 300)]); }
  }
  console.log(`Reversed ${todo.length - bad}, failed ${bad}. The sheet was not changed; fix any "Not to take" rows by hand if needed.`);
  await exit(bad ? 1 : 0);
}

// ---------- read ----------
const list = opt.skus ? [...skuSet(opt.skus)] : opt.file
  ? [...new Set(fs.readFileSync(String(opt.file), 'utf8').split(/\r?\n/).map((l) => (l.match(/\b[A-Z][A-Z0-9]{5,}\b/) || [''])[0]).filter(Boolean))] : [];
if (!list.length) { console.error('Give --skus A,B or --file skus.txt'); await exit(2); }
const found = await variantsBySku(list);
const vp = await variantPublished(Object.values(found).flat().map((v) => v.id));
const tabs = await readTabs();
const idx = indexBySku(tabs);
const cell = (sku, name) => { const h = idx[sku]?.[0]; if (!h || !tabs[h.tab].has(name)) return ''; return h.values[tabs[h.tab].col(name)] ?? ''; };

const rows = list.map((sku) => {
  const v = found[sku] || [];
  const base = { SKU: sku, Sheet: idx[sku] ? idx[sku].map((h) => `${h.tab}!${h.row}`).join(' ') : 'not in sheet', 'Automation Status': cell(sku, 'Automation Status'), Reason: cell(sku, 'Reason') };
  if (!v.length) return { ...base, State: 'NOT ON SHOPIFY' };
  if (v.length > 1) return { ...base, State: 'DUPLICATE' };
  const x = v[0], p = x.product;
  const state = p.status !== 'ACTIVE' ? `PRODUCT ${p.status}` : p.publishedOnPublication === false ? 'PRODUCT NOT ON STORE' : vp[x.id] ? 'LIVE' : 'VARIANT HIDDEN';
  return { ...base, State: state, Title: p.title, Product: p.id, Variant: x.id, Colours: p.totalVariants, ProductStatus: p.status };
});
const H = ['SKU', 'State', 'Title', 'Colours', 'Sheet', 'Automation Status', 'Reason', 'Product', 'Variant'];
writeCsv(`${OUT}-status.csv`, H, rows.map((r) => H.map((h) => r[h] ?? '')));
if (cmd === 'status') {
  rows.forEach((r, i) => console.log(`${i + 1}. ${r.SKU} - ${r.Title || ''} - ${r.State}${r['Automation Status'] ? ` (sheet: ${r['Automation Status']})` : ''}`));
  console.log(`\nTable: ${OUT}-status.csv. Nothing was changed.`);
  await exit(0);
}

// ---------- plan ----------
const want = { hide: 'LIVE', show: 'VARIANT HIDDEN' }[cmd];
const asked = new Set(list);
const plan = rows.map((r) => {
  if (!r.Variant) return { ...r, Do: 'SKIP', Why: r.State };
  if (cmd === 'draft') return r.ProductStatus === 'DRAFT' ? { ...r, Do: 'SKIP', Why: 'already Draft' } : { ...r, Do: 'DO', Why: `drafts all ${r.Colours} colour(s) of this product` };
  if (r.State !== want) return { ...r, Do: 'SKIP', Why: `state is ${r.State}` };
  if (cmd === 'hide') {
    const siblings = Object.values(found).flat().filter((v) => v.product.id === r.Product).map((v) => v.sku.toUpperCase());
    if (Number(r.Colours) <= 1) return { ...r, Do: 'SKIP', Why: 'only colour of its product: use draft instead' };
    if (siblings.length >= Number(r.Colours) && siblings.every((s) => asked.has(s))) return { ...r, Do: 'SKIP', Why: 'every colour of this product is in the list: use draft instead' };
  }
  return { ...r, Do: 'DO', Why: '' };
});
let todo = plan.filter((p) => p.Do === 'DO');
const done = fs.existsSync(LOG) ? new Set(readCsv(LOG).filter((l) => l.Result === 'DONE' && l.Action === cmd).map((l) => l.SKU)) : new Set();
todo = todo.filter((p) => !done.has(p.SKU));
if (opt.limit) todo = todo.slice(0, Number(opt.limit));
plan.filter((p) => p.Do !== 'DO').forEach((p) => console.log(`skip ${p.SKU}: ${p.Why}`));
console.log(`${cmd}: ${todo.length} SKU(s): ${todo.map((p) => p.SKU).join(', ') || 'none'}`);
if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }

// ---------- apply ----------
let bad = 0;
const draftedProducts = new Set();
for (const p of todo) {
  try {
    if (cmd === 'draft') {
      if (draftedProducts.has(p.Product)) { appendCsv(LOG, LOG_H, [istNow(), cmd, p.SKU, p.Product, 'ACTIVE', 'DRAFT', 'SAME PRODUCT', '']); continue; }
      await setStatus(p.Product, 'DRAFT'); draftedProducts.add(p.Product);
      const after = await productState(p.Product);
      if (after.status !== 'DRAFT') throw new Error(`read back says ${after.status}`);
      appendCsv(LOG, LOG_H, [istNow(), cmd, p.SKU, p.Product, p.ProductStatus, 'DRAFT', 'DONE', '']);
    } else {
      await setVariant(p.Variant, cmd === 'show');
      const after = (await variantPublished([p.Variant]))[p.Variant];
      if (after !== (cmd === 'show')) throw new Error(`read back says published=${after}`);
      appendCsv(LOG, LOG_H, [istNow(), cmd, p.SKU, p.Variant, cmd === 'hide' ? 'published' : 'hidden', cmd === 'hide' ? 'hidden' : 'published', 'DONE', '']);
    }
  } catch (e) { bad++; appendCsv(LOG, LOG_H, [istNow(), cmd, p.SKU, p.Variant || p.Product, '', '', 'FAILED', e.message.slice(0, 300)]); }
}
console.log(`${cmd}: ${todo.length - bad} done (read back OK), ${bad} failed. Log: ${LOG}`);

// ---------- sheet block: stop the tool from making them live again ----------
if (opt['sheet-block'] && cmd !== 'show') {
  const ok = new Set(readCsv(LOG).filter((l) => l.Result === 'DONE' && l.Action === cmd).map((l) => l.SKU));
  const reason = cmd === 'hide' ? `Variant unpublished from Online Store (client request, ${today()}). Do not republish.` : `Kept in Draft (client request, ${today()}). Do not activate.`;
  const data = [], missing = [];
  for (const sku of todo.map((p) => p.SKU).filter((s) => ok.has(s))) {
    const hits = idx[sku] || [];
    if (!hits.length) { missing.push(sku); continue; }
    for (const h of hits) {
      const t = tabs[h.tab];
      if (t.has('Automation Status')) data.push({ range: `'${h.tab}'!${colLetter(t.col('Automation Status'))}${h.row}`, values: [['Not to take']] });
      if (t.has('Reason')) data.push({ range: `'${h.tab}'!${colLetter(t.col('Reason'))}${h.row}`, values: [[reason]] });
      if (cmd === 'draft' && t.has('Product Status')) data.push({ range: `'${h.tab}'!${colLetter(t.col('Product Status'))}${h.row}`, values: [['Draft']] });
      if (t.has('Last Updated')) data.push({ range: `'${h.tab}'!${colLetter(t.col('Last Updated'))}${h.row}`, values: [[`'${istNow()}`]] });
    }
  }
  if (data.length) await writeRanges(data);
  const back = indexBySku(await readTabs());
  const notSet = [...ok].filter((s) => idx[s] && !back[s].every((h) => String(h.values[tabs[h.tab].col('Automation Status')] ?? '') === 'Not to take'));
  console.log(`Sheet: "Not to take" + reason on ${data.filter((d) => d.values[0][0] === 'Not to take').length} row(s). Read back: ${notSet.length ? `NOT SET on ${notSet.join(', ')}` : 'OK'}.${missing.length ? ` No sheet row for ${missing.join(', ')}.` : ''}`);
}
await exit(bad ? 1 : 0);
