// SKU status audit: Shopify + master sheet, read only by default. Run from the tool repo root.
//
//   node <skill-dir>/scripts/sku-status.mjs --skus SKU1,SKU2 --out <work>/status
//   node <skill-dir>/scripts/sku-status.mjs --file <list.txt|list.csv> --out <work>/status
//        [--write-sheet]            also plan master-sheet fixes (dry run) to <out>-sheet-plan.csv
//        [--write-sheet --apply]    write them, then read back
//
// --file accepts: one SKU per line, pasted lists such as "1. TEAZLLGBLK - AZZURA LAPTOP TOTE", or a CSV with a
// "SKU" / "Seller SKU" column. Writes <out>.csv (full table) and <out>.md (numbered list to paste).
import fs from 'node:fs';
import { assertToolRepo, variantsBySku, productUrl, readCsv, writeCsv, parseArgs, readTabs, indexBySku, writeRanges, istNow, colLetter , exit } from './vipops.mjs';

assertToolRepo();
const { opt } = parseArgs();
if (!opt.out || (!opt.skus && !opt.file)) { console.error('usage: --skus A,B | --file list.txt  --out <path-without-extension> [--write-sheet [--apply]]'); await exit(1); }

// ---- 1. SKUs, in the order given ----
const SKU_RE = /\b[A-Z][A-Z0-9]{5,}\b/;
function loadSkus() {
  if (opt.skus) return String(opt.skus).toUpperCase().split(/[;,\s]+/).filter(Boolean);
  const text = fs.readFileSync(opt.file, 'utf8');
  if (/\.csv$/i.test(opt.file)) {
    const rows = readCsv(opt.file);
    const key = Object.keys(rows[0] || {}).find((k) => /^(seller )?sku$/i.test(k.trim()));
    if (!key) throw new Error('CSV needs a "SKU" or "Seller SKU" column');
    return rows.map((r) => String(r[key]).trim().toUpperCase()).filter(Boolean);
  }
  return text.split(/\r?\n/).map((l) => (l.toUpperCase().match(SKU_RE) || [])[0]).filter(Boolean);
}
const skus = [...new Set(loadSkus())];
if (!skus.length) { console.error('No SKUs found in the input.'); await exit(1); }

// ---- 2. Shopify + sheet, two batched reads ----
const [found, tabs] = await Promise.all([variantsBySku(skus), readTabs()]);
const sheetIdx = indexBySku(tabs);
const pubKnown = (v) => v && typeof v.product.publishedOnPublication === 'boolean';

const H = ['#', 'SKU', 'Shopify', 'On online store', 'Title', 'Price', 'Compare-at', 'Variants in product', 'Has image',
  'Product URL', 'Product ID', 'Sheet tab', 'Sheet row', 'Sheet Automation Status', 'Sheet Product Status', 'Sheet Product URL', 'Issues'];
const rows = [], tally = {}, issueTally = {};
const sheetFix = [];
skus.forEach((sku, i) => {
  const vs = found[sku] || [];
  const v = vs[0];
  const hits = sheetIdx[sku] || [];
  const h = hits[0];
  const t = h ? tabs[h.tab] : null;
  const get = (name) => (t && t.has(name) ? String(h.values[t.col(name)] ?? '').trim() : '');

  let shop;
  if (!vs.length) shop = 'Not on Shopify';
  else if (vs.length > 1) shop = `Duplicate (${vs.length} variants)`;
  else if (v.product.status === 'ACTIVE') shop = pubKnown(v) && !v.product.publishedOnPublication ? 'Active, not on store' : 'Live';
  else shop = v.product.status === 'DRAFT' ? 'Draft' : v.product.status[0] + v.product.status.slice(1).toLowerCase();

  const url = productUrl(v);
  const issues = [];
  if (!h) issues.push('not in master sheet');
  if (hits.length > 1) issues.push(`in sheet ${hits.length} times (${hits.map((x) => `${x.tab}!${x.row}`).join(', ')})`);
  if (h && get('Brand') && get('Brand').toLowerCase() !== h.tab.toLowerCase()) issues.push(`Brand "${get('Brand')}" in tab ${h.tab}`);
  if (!vs.length && /uploaded|go live/i.test(get('Automation Status'))) issues.push(`sheet says "${get('Automation Status')}" but not on Shopify`);
  if (v && h) {
    const sheetStatus = get('Product Status').toLowerCase();
    const real = v.product.status.toLowerCase();
    if (sheetStatus && sheetStatus !== real) issues.push(`sheet status "${get('Product Status')}" vs Shopify ${real}`);
    if (!sheetStatus) issues.push('sheet Product Status blank');
    if (url && get('Product URL') && get('Product URL') !== url) issues.push('sheet Product URL differs');
    if (url && !get('Product URL')) issues.push('sheet Product URL blank');
  }
  if (v && v.product.status === 'ACTIVE' && !v.product.media.edges.length) issues.push('live without images');
  if (shop === 'Active, not on store') issues.push('Active but not published to the online store');

  tally[shop] = (tally[shop] || 0) + 1;
  issues.forEach((x) => { const k = x.replace(/".*?"|\(.*?\)|\d+/g, '').replace(/\s+/g, ' ').trim(); issueTally[k] = (issueTally[k] || 0) + 1; });
  rows.push([i + 1, sku, shop, pubKnown(v) ? (v.product.publishedOnPublication ? 'Yes' : 'No') : '', v?.product.title ?? '', v?.price ?? '',
    v?.compareAtPrice ?? '', v?.product.totalVariants ?? '', v ? (v.product.media.edges.length ? 'Yes' : 'No') : '', url, v?.product.id ?? '',
    h?.tab ?? '', h?.row ?? '', get('Automation Status'), get('Product Status'), get('Product URL'), issues.join('; ')]);

  // sheet fixes: only facts read from Shopify, only one sheet row, only when different
  if (v && vs.length === 1 && hits.length === 1) {
    const status = v.product.status[0] + v.product.status.slice(1).toLowerCase();
    const want = { 'Product Status': status, 'Shopify Product ID': v.product.id, ...(url ? { 'Product URL': url } : {}) };
    const changes = Object.entries(want).filter(([k, val]) => t.has(k) && get(k) !== val);
    if (changes.length) sheetFix.push({ sku, tab: h.tab, row: h.row, changes, old: Object.fromEntries(changes.map(([k]) => [k, get(k)])) });
  }
});

writeCsv(`${opt.out}.csv`, H, rows);
const md = rows.map((r) => `${r[0]}. ${r[1]} - ${r[4] || '(no title)'} - **${r[2]}**${r[9] ? ` - ${r[9]}` : ''}${r[16] ? `  \n   _${r[16]}_` : ''}`);
fs.writeFileSync(`${opt.out}.md`, md.join('\n') + '\n');
console.log({ skus: skus.length, ...tally });
console.log('issues:', Object.keys(issueTally).length ? issueTally : 'none');
console.log(`table: ${opt.out}.csv | list: ${opt.out}.md`);

// ---- 3. optional sheet fixes ----
if (!opt['write-sheet']) await exit(0);
const stamp = istNow();
const planRows = sheetFix.flatMap((f) => f.changes.map(([k, val]) => [f.sku, f.tab, f.row, k, f.old[k], val]));
writeCsv(`${opt.out}-sheet-plan.csv`, ['SKU', 'Tab', 'Row', 'Column', 'Old value', 'New value'], planRows);
console.log({ sheetRowsToFix: sheetFix.length, cells: planRows.length, plan: `${opt.out}-sheet-plan.csv` });
if (!opt.apply) { console.log('Dry run only. Add --apply to write.'); await exit(0); }
const data = [];
for (const f of sheetFix) {
  const t = tabs[f.tab];
  for (const [k, val] of f.changes) data.push({ range: `'${f.tab}'!${colLetter(t.col(k))}${f.row}`, values: [[val]] });
  if (t.has('Last Updated')) data.push({ range: `'${f.tab}'!${colLetter(t.col('Last Updated'))}${f.row}`, values: [[`'${stamp}`]] });
}
await writeRanges(data);
const after = await readTabs([...new Set(sheetFix.map((f) => f.tab))]);
let ok = 0; const bad = [];
for (const f of sheetFix) {
  const t = after[f.tab], r = t.rows[f.row - 1] || [];
  const wrong = f.changes.filter(([k, val]) => String(r[t.col(k)] ?? '') !== val).map(([k]) => k);
  wrong.length ? bad.push(`${f.sku} ${f.tab}!${f.row}: ${wrong.join(', ')}`) : ok++;
}
console.log({ written: sheetFix.length, readBackOk: ok, readBackBad: bad.length });
bad.forEach((x) => console.log(' ', x));
