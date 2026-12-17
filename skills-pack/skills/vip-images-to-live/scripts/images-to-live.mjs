// From images to live: readiness check per SKU, queue "Image Upload" rows for the tool, and take ready Draft products live.
// Run from the tool repo root.
//   node <skill-dir>/scripts/images-to-live.mjs check  --skus A,B | --file skus.txt  --out <work>/live [--min-images 3]
//   node <skill-dir>/scripts/images-to-live.mjs queue  --out <work>/live [--only A,B] [--apply]
//   node <skill-dir>/scripts/images-to-live.mjs golive --out <work>/live [--only A,B] [--limit 3] [--apply]
//   node <skill-dir>/scripts/images-to-live.mjs undo   --out <work>/live [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, gql, variantsBySku, onlineStorePub, noUserErrors, storefront, readTabs, indexBySku, writeRanges, readCsv, writeCsv, appendCsv,
  parseArgs, skuSet, istNow, colLetter, exit } from './vipops.mjs';

const { pos: [cmd], opt } = parseArgs();
if (!['check', 'queue', 'golive', 'undo'].includes(cmd) || !opt.out) {
  console.error('Usage: images-to-live.mjs check --skus A,B (or --file) --out <work>/live [--min-images N] | queue|golive|undo --out <work>/live [--only] [--limit N] [--apply]');
  await exit(2);
}
assertToolRepo();
const OUT = String(opt.out), CHECK = `${OUT}-check.csv`, LOG = `${OUT}-log.csv`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const LOG_H = ['Time', 'Action', 'SKU', 'Product', 'Tab', 'Row', 'Before', 'After', 'Result', 'Error'];
const BLOCK_STATUS = ['not to take', 'dont upload', "don't upload"];
const CHECK_H = ['SKU', 'Verdict', 'Next', 'Title', 'Product', 'Colours', 'Shopify status', 'On store', 'Images', 'Image size issues', 'Sheet', 'Automation Status', 'Image link', 'Description', 'MRP', 'LP', 'Notes'];

async function media(productIds) {
  const out = {};
  for (let i = 0; i < productIds.length; i += 25) {
    const d = await gql('query($ids:[ID!]!){ nodes(ids:$ids){ ... on Product { id descriptionHtml media(first:30){ nodes{ mediaContentType ... on MediaImage { image{ width height } } } } } } }', { ids: productIds.slice(i, i + 25) });
    for (const n of d.nodes) if (n) out[n.id] = n;
  }
  return out;
}

// ---------- check ----------
if (cmd === 'check') {
  const list = opt.skus ? [...skuSet(opt.skus)] : opt.file
    ? [...new Set(fs.readFileSync(String(opt.file), 'utf8').split(/\r?\n/).map((l) => (l.match(/\b[A-Z][A-Z0-9]{5,}\b/) || [''])[0]).filter(Boolean))] : [];
  if (!list.length) { console.error('Give --skus A,B or --file skus.txt'); await exit(2); }
  const minImages = Number(opt['min-images'] || 3);
  const found = await variantsBySku(list);
  const tabs = await readTabs();
  const idx = indexBySku(tabs);
  const m = await media([...new Set(Object.values(found).flat().map((v) => v.product.id))]);
  const val = (h, name) => (h && tabs[h.tab].has(name) ? String(h.values[tabs[h.tab].col(name)] ?? '').trim() : '');
  // sheet rows of every SKU on the same product (to respect client "keep in Draft" on sibling colours)
  const rows = list.map((sku) => {
    const v = found[sku] || [], hits = idx[sku] || [], h = hits[0];
    const r = { SKU: sku, Sheet: hits.map((x) => `${x.tab}!${x.row}`).join(' ') || 'not in sheet', 'Automation Status': val(h, 'Automation Status'),
      'Image link': val(h, 'Raw Image Links (Drive / OneDrive)') || val(h, 'D2C Image Link (Client)') ? 'yes' : 'no',
      MRP: val(h, 'MRP'), LP: val(h, 'LP'), Notes: [] };
    if (hits.length > 1) r.Notes.push('SKU is in the sheet more than once');
    const reason = val(h, 'Reason');
    if (!v.length) return { ...r, Verdict: 'NOT ON SHOPIFY', Next: 'create it with vip-new-sku-onboarding (Upload)' };
    if (v.length > 1) return { ...r, Verdict: 'DUPLICATE', Next: 'two products share this SKU; the user picks one to keep' };
    const x = v[0], p = x.product, mm = m[p.id] || { media: { nodes: [] } };
    const imgs = mm.media.nodes.filter((n) => n.mediaContentType === 'IMAGE');
    const badSize = imgs.filter((n) => n.image && (n.image.width < 1920 || n.image.height < 2400 || Math.abs(n.image.width / n.image.height - 0.8) > 0.01)).length;
    const desc = String(mm.descriptionHtml || '').replace(/<[^>]+>/g, '').trim() ? 'yes' : 'no';
    Object.assign(r, { Title: p.title, Product: p.id, Colours: p.totalVariants, 'Shopify status': p.status, 'On store': p.publishedOnPublication === undefined ? '?' : p.publishedOnPublication ? 'yes' : 'no',
      Images: imgs.length, 'Image size issues': badSize, Description: desc });
    if (badSize) r.Notes.push(`${badSize} image(s) not 1920x2400 (4:5); see pdp-image-processing`);
    if (desc === 'no') r.Notes.push('no description');
    if (!(Number(x.price) > 0)) r.Notes.push('no price on Shopify');
    const blocked = BLOCK_STATUS.includes(r['Automation Status'].toLowerCase()) || /keep|kept|do not activate|draft on client/i.test(reason);
    if (blocked) return { ...r, Verdict: 'BLOCKED', Next: `sheet says "${r['Automation Status']}"${reason ? ` (${reason})` : ''}; ask the user before any change` };
    const live = p.status === 'ACTIVE' && r['On store'] !== 'no';
    if (live && imgs.length) return { ...r, Verdict: 'LIVE', Next: imgs.length < minImages ? `only ${imgs.length} image(s); queue Image Upload if more exist` : '' };
    if (!imgs.length || imgs.length < minImages) {
      if (r['Image link'] === 'yes') return { ...r, Verdict: 'QUEUE IMAGE UPLOAD', Next: 'set Automation Status to Image Upload; the tool fetches the images, checks them and takes the product live' };
      return { ...r, Verdict: imgs.length ? 'FEW IMAGES' : 'NEEDS IMAGES', Next: 'no image link in the sheet; ask the client for images' };
    }
    if (desc === 'no' || !(Number(x.price) > 0)) return { ...r, Verdict: 'NOT READY', Next: 'fix the description / price first' };
    return { ...r, Verdict: 'READY TO GO LIVE', Next: 'golive' };
  });
  writeCsv(CHECK, CHECK_H, rows.map((r) => CHECK_H.map((h) => (h === 'Notes' ? r.Notes.join('; ') : r[h] ?? ''))));
  const c = rows.reduce((a, r) => ((a[r.Verdict] = (a[r.Verdict] || 0) + 1), a), {});
  rows.forEach((r, i) => console.log(`${i + 1}. ${r.SKU} - ${r.Title || ''} - ${r.Verdict}${r.Next ? `: ${r.Next}` : ''}${r.Notes.length ? ` [${r.Notes.join('; ')}]` : ''}`));
  console.log(`\n${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(' | ')}\nTable: ${CHECK}. Nothing was changed.`);
  await exit(0);
}

// ---------- shared for queue / golive / undo ----------
if (!fs.existsSync(CHECK) && cmd !== 'undo') { console.error(`No check at ${CHECK}. Run check first.`); await exit(2); }
const only = skuSet(opt.only);
const tabs = await readTabs();
const idx = indexBySku(tabs);
const cellRange = (h, name) => `'${h.tab}'!${colLetter(tabs[h.tab].col(name))}${h.row}`;
const cellVal = (h, name) => (tabs[h.tab].has(name) ? h.values[tabs[h.tab].col(name)] ?? '' : '');
const log = fs.existsSync(LOG) ? readCsv(LOG) : [];

if (cmd === 'queue') {
  const todo = readCsv(CHECK).filter((r) => r.Verdict === 'QUEUE IMAGE UPLOAD' && (!only || only.has(r.SKU)) && (idx[r.SKU] || []).length === 1);
  console.log(`queue: ${todo.length} row(s) to set to "Image Upload": ${todo.map((r) => r.SKU).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }
  const data = [];
  for (const r of todo) {
    const h = idx[r.SKU][0];
    data.push({ range: cellRange(h, 'Automation Status'), values: [['Image Upload']] });
    appendCsv(LOG, LOG_H, [istNow(), 'queue', r.SKU, r.Product, h.tab, h.row, cellVal(h, 'Automation Status'), 'Image Upload', 'DONE', '']);
  }
  if (data.length) await writeRanges(data);
  const back = indexBySku(await readTabs());
  const bad = todo.filter((r) => String(back[r.SKU][0].values[tabs[back[r.SKU][0].tab].col('Automation Status')]) !== 'Image Upload');
  console.log(`Set ${todo.length - bad.length} row(s) to Image Upload (read back OK)${bad.length ? `; NOT SET: ${bad.map((r) => r.SKU).join(', ')}` : ''}.`);
  console.log('Next: the user runs the tool (Run Automation). Then run check again: products whose images pass go live.');
  await exit(bad.length ? 1 : 0);
}

const pub = onlineStorePub();
async function setLive(productId, live) {
  const d = await gql('mutation($p:ProductUpdateInput!){ productUpdate(product:$p){ userErrors{ field message } } }', { p: { id: productId, status: live ? 'ACTIVE' : 'DRAFT' } });
  noUserErrors(d.productUpdate, 'productUpdate');
  if (live) {
    const e = await gql('mutation($id:ID!,$in:[PublicationInput!]!){ publishablePublish(id:$id, input:$in){ userErrors{ field message } } }', { id: productId, in: [{ publicationId: pub }] });
    noUserErrors(e.publishablePublish, 'publishablePublish');
  }
  const r = await gql('query($id:ID!,$pub:ID!){ product(id:$id){ status handle publishedOnPublication(publicationId:$pub) } }', { id: productId, pub });
  return r.product;
}

if (cmd === 'golive') {
  const check = readCsv(CHECK);
  const blockedProducts = new Set(check.filter((r) => r.Verdict === 'BLOCKED' && r.Product).map((r) => r.Product));
  const done = new Set(log.filter((l) => l.Action === 'golive' && l.Result === 'DONE').map((l) => l.Product));
  let todo = check.filter((r) => r.Verdict === 'READY TO GO LIVE' && (!only || only.has(r.SKU)) && !done.has(r.Product));
  const skipped = todo.filter((r) => blockedProducts.has(r.Product));
  todo = todo.filter((r) => !blockedProducts.has(r.Product));
  todo = [...new Map(todo.map((r) => [r.Product, r])).values()];
  if (opt.limit) todo = todo.slice(0, Number(opt.limit));
  skipped.forEach((r) => console.log(`skip ${r.SKU}: another colour of this product is BLOCKED in the sheet`));
  console.log(`golive: ${todo.length} product(s): ${todo.map((r) => `${r.SKU} (${r.Colours} colour(s))`).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed. Going live makes every colour of each product live (hidden colours stay hidden).'); await exit(0); }
  let bad = 0; const data = []; const stamp = istNow();
  for (const r of todo) {
    try {
      const after = await setLive(r.Product, true);
      if (after.status !== 'ACTIVE' || after.publishedOnPublication === false) throw new Error(`read back: ${after.status}, on store ${after.publishedOnPublication}`);
      const url = storefront() ? `${storefront()}/products/${after.handle}` : '';
      const skus = check.filter((c) => c.Product === r.Product).map((c) => c.SKU);
      for (const sku of skus) for (const h of idx[sku] || []) {
        const before = ['Automation Status', 'Product Status', 'Product URL'].map((n) => cellVal(h, n)).join(' | ');
        data.push({ range: cellRange(h, 'Automation Status'), values: [['GO live']] }, { range: cellRange(h, 'Product Status'), values: [['Active']] });
        if (url) data.push({ range: cellRange(h, 'Product URL'), values: [[url]] });
        if (tabs[h.tab].has('Last Updated')) data.push({ range: cellRange(h, 'Last Updated'), values: [[`'${stamp}`]] });
        appendCsv(LOG, LOG_H, [stamp, 'golive', sku, r.Product, h.tab, h.row, before, `GO live | Active | ${url}`, 'DONE', '']);
      }
    } catch (e) { bad++; appendCsv(LOG, LOG_H, [istNow(), 'golive', r.SKU, r.Product, '', '', '', '', 'FAILED', e.message.slice(0, 300)]); }
  }
  if (data.length) await writeRanges(data);
  console.log(`Live: ${todo.length - bad} product(s) (read back from Shopify OK), ${bad} failed. Sheet rows updated: ${data.filter((d) => d.values[0][0] === 'GO live').length}. Log: ${LOG}`);
  await exit(bad ? 1 : 0);
}

if (cmd === 'undo') {
  const undone = new Set(log.filter((l) => l.Result === 'UNDONE').map((l) => `${l.Action.replace('undo ', '')}|${l.SKU}`));
  const todo = log.filter((l) => l.Result === 'DONE' && !undone.has(`${l.Action}|${l.SKU}`) && (!only || only.has(l.SKU)));
  console.log(`Undo: ${todo.length} logged change(s): ${todo.map((l) => `${l.SKU} ${l.Action}`).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }
  const data = []; const productsBack = new Set();
  for (const l of todo) {
    const h = (idx[l.SKU] || []).find((x) => x.tab === l.Tab && String(x.row) === String(l.Row));
    if (l.Action === 'golive' && !productsBack.has(l.Product)) { await setLive(l.Product, false); productsBack.add(l.Product); }
    if (h) {
      const before = l.Before.split(' | ');
      const names = l.Action === 'queue' ? ['Automation Status'] : ['Automation Status', 'Product Status', 'Product URL'];
      names.forEach((n, i) => data.push({ range: cellRange(h, n), values: [[before[i] ?? '']] }));
    }
    appendCsv(LOG, LOG_H, [istNow(), `undo ${l.Action}`, l.SKU, l.Product, l.Tab, l.Row, l.After, l.Before, 'UNDONE', '']);
  }
  if (data.length) await writeRanges(data);
  console.log(`Undone: ${todo.length}. Products set back to Draft: ${productsBack.size}.`);
  await exit(0);
}
