// Fill master-sheet cells from Shopify (URL, status, product ID, MRP, LP, EAN) for a brand tab.
// Blank cells only, unless --overwrite (never for MRP / LP / Selling Price / EAN). Dry run unless --apply.
// Run from the tool repo root.
//   node <skill-dir>/scripts/backfill.mjs --tab Caprese --out <work>/backfill
//        [--cols "Product URL,Product Status,Shopify Product ID"] [--rows 2700-2800] [--skus A,B] [--overwrite] [--apply]
//   node <skill-dir>/scripts/backfill.mjs --tab Caprese --out <work>/backfill --undo [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, SHEET_ID, BRAND_TABS, variantsBySku, productUrl, readTabs, writeRanges, sheets, writeCsv, parseArgs, skuSet, same, istNow, colLetter, exit } from './vipops.mjs';

const SOURCES = {
  'Product URL': { get: (v) => productUrl(v), overwrite: true },
  'Product Status': { get: (v) => ({ ACTIVE: 'Active', DRAFT: 'Draft', ARCHIVED: 'Archived' })[v.product.status] || v.product.status, overwrite: true },
  'Shopify Product ID': { get: (v) => v.product.id, overwrite: true },
  MRP: { get: (v) => v.compareAtPrice ?? '', money: true, overwrite: false },
  LP: { get: (v) => v.price ?? '', money: true, overwrite: false },
  'Selling Price': { get: (v) => v.price ?? '', money: true, overwrite: false },
  EAN: { get: (v) => v.barcode ?? '', overwrite: false },
};
const DEFAULT_COLS = ['Product URL', 'Product Status', 'Shopify Product ID'];

const { opt } = parseArgs();
const tab = String(opt.tab || '');
if (!BRAND_TABS.includes(tab) || !opt.out) {
  console.error(`Usage: backfill.mjs --tab <${BRAND_TABS.join('|')}> --out <work>/backfill [--cols "..."] [--rows A-B] [--skus ...] [--overwrite] [--apply]`);
  await exit(2);
}
assertToolRepo();
const cols = opt.cols ? String(opt.cols).split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_COLS;
const bad = cols.filter((c) => !SOURCES[c]);
if (bad.length) { console.error(`Unknown column(s): ${bad.join(', ')}. Allowed: ${Object.keys(SOURCES).join(', ')}`); await exit(2); }
const OUT = String(opt.out);
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const t = (await readTabs([tab]))[tab];

// ---- undo: put back the "Before" value of every OK cell in the log that still holds what was written ----
if (opt.undo) {
  const { readCsv } = await import('./vipops.mjs');
  // The log only exists after a write finished; the before-snapshot is written first, so a stopped run can still be undone.
  const logFile = fs.existsSync(`${OUT}-log.csv`) ? `${OUT}-log.csv` : `${OUT}-before.csv`;
  const log = readCsv(logFile).filter((l) => l.Result === 'OK' || logFile.endsWith('-before.csv'));
  const back = log.filter((l) => {
    const ci = t.col(l.Column), now = t.rows[Number(l.Row) - 1]?.[ci] ?? '';
    return SOURCES[l.Column]?.money ? same(now, l.Written) : String(now).trim() === String(l.Written).trim();
  });
  console.log(`Undo: ${back.length} of ${log.length} cells still hold the written value and would be put back.`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }
  await writeRanges(back.map((l) => ({ range: `'${tab}'!${colLetter(t.col(l.Column))}${l.Row}`, values: [[l.Column === 'Last Updated' && String(l.Before) !== '' ? `'${l.Before}` : l.Before]] })));
  console.log(`Put back ${back.length} cells.`);
  await exit(0);
}
const missingHdr = cols.filter((c) => !t.has(c));
if (missingHdr.length) { console.error(`Tab ${tab} has no header: ${missingHdr.join(', ')}`); await exit(2); }
const skuC = t.col('Seller SKU');
const [r0, r1] = opt.rows ? String(opt.rows).split('-').map(Number) : [2, t.rows.length];
const only = skuSet(opt.skus);
const rows = [];
const seen = {};
t.rows.forEach((r, i) => {
  const rowNo = i + 1, sku = String(r[skuC] ?? '').trim().toUpperCase();
  if (rowNo < 2 || !sku) return;
  (seen[sku] ??= []).push(rowNo);
  if (rowNo < r0 || rowNo > (r1 || rowNo) || (only && !only.has(sku))) return;
  rows.push({ rowNo, sku, r });
});
console.log(`${tab}: ${rows.length} rows in scope. Reading Shopify...`);
const found = await variantsBySku(rows.map((x) => x.sku));

const plan = [];
for (const { rowNo, sku, r } of rows) {
  const v = found[sku] || [];
  for (const c of cols) {
    const ci = t.col(c), now = r[ci] ?? '';
    const base = { Tab: tab, Row: rowNo, SKU: sku, Column: c, Cell: `${colLetter(ci)}${rowNo}`, Sheet: now, Shopify: '' };
    if (seen[sku].length > 1) { plan.push({ ...base, Action: 'IN SHEET TWICE', Note: `rows ${seen[sku].join(', ')}` }); continue; }
    if (!v.length) { plan.push({ ...base, Action: 'NOT ON SHOPIFY' }); continue; }
    if (v.length > 1) { plan.push({ ...base, Action: 'DUPLICATE ON SHOPIFY' }); continue; }
    const s = SOURCES[c], val = s.get(v[0]);
    base.Shopify = val;
    const blank = String(now).trim() === '';
    const equal = s.money ? (String(val) !== '' && !blank && same(now, val)) : String(now).trim() === String(val).trim();
    if (String(val) === '') plan.push({ ...base, Action: 'NO VALUE ON SHOPIFY', Note: c === 'Product URL' ? 'not Active, so no live URL' : '' });
    else if (equal) plan.push({ ...base, Action: 'SAME' });
    else if (blank) plan.push({ ...base, Action: 'FILL' });
    else if (opt.overwrite && s.overwrite) plan.push({ ...base, Action: 'OVERWRITE' });
    else plan.push({ ...base, Action: 'DIFFERENT (kept)', Note: s.overwrite ? 'use --overwrite to replace' : (c === 'EAN' ? 'EAN belongs to the client; check which is right' : 'prices are never overwritten here; Draft prices follow the sheet, use vip-client-price-update') });
  }
}
const H = ['Tab', 'Row', 'SKU', 'Column', 'Cell', 'Sheet', 'Shopify', 'Action', 'Note'];
writeCsv(`${OUT}-plan.csv`, H, plan.map((p) => H.map((h) => p[h] ?? '')));
const count = plan.reduce((m, p) => ((m[p.Action] = (m[p.Action] || 0) + 1), m), {});
console.log(`Plan: ${OUT}-plan.csv`);
console.log(Object.entries(count).map(([k, n]) => `${k} ${n}`).join(' | '));
// counted three ways so a report never mixes cells, rows and SKUs
const unit = (list) => `${list.length} cells, ${new Set(list.map((p) => p.Row)).size} rows, ${new Set(list.map((p) => p.SKU)).size} unique SKUs`;
console.log(`Would be written (FILL/OVERWRITE): ${unit(plan.filter((p) => p.Action === 'FILL' || p.Action === 'OVERWRITE'))}`);
console.log(`Kept as they are (DIFFERENT): ${unit(plan.filter((p) => p.Action.startsWith('DIFFERENT')))}`);

const todo = plan.filter((p) => p.Action === 'FILL' || p.Action === 'OVERWRITE');
if (!opt.apply) { console.log(`Dry run: ${todo.length} cells would be written. Nothing was changed.`); await exit(0); }
if (!todo.length) { console.log('Nothing to write.'); await exit(0); }

const stamp = istNow();
const data = todo.map((p) => ({ range: `'${tab}'!${p.Cell}`, values: [[SOURCES[p.Column].money ? Number(p.Shopify) : p.Shopify]] }));
if (t.has('Last Updated')) {
  const lu = colLetter(t.col('Last Updated'));
  for (const rowNo of new Set(todo.map((p) => p.Row))) data.push({ range: `'${tab}'!${lu}${rowNo}`, values: [[`'${stamp}`]] });
}
// The Last Updated cell of each written row changes too, so it is recorded and restored like any other cell.
const luCol = t.has('Last Updated') ? t.col('Last Updated') : -1;
const luCells = luCol < 0 ? [] : [...new Set(todo.map((p) => p.Row))].map((rowNo) => ({ Tab: tab, Row: rowNo, SKU: todo.find((p) => p.Row === rowNo).SKU, Column: 'Last Updated', Cell: `${colLetter(luCol)}${rowNo}`, Sheet: t.rows[rowNo - 1]?.[luCol] ?? '', Shopify: stamp }));
const all = [...todo, ...luCells];
// Snapshot first: old value of every cell about to change, so a failed or half-finished write can still be undone.
writeCsv(`${OUT}-before.csv`, ['Tab', 'Row', 'SKU', 'Column', 'Before', 'Written', 'Read back', 'Result', 'Time'], all.map((p) => [p.Tab, p.Row, p.SKU, p.Column, p.Sheet, p.Shopify, '', 'OK', stamp]));
console.log(`Before-snapshot saved: ${OUT}-before.csv`);
await writeRanges(data);
const back = await sheets(true).spreadsheets.values.batchGet({ spreadsheetId: SHEET_ID, ranges: all.map((p) => `'${tab}'!${p.Cell}`), valueRenderOption: 'UNFORMATTED_VALUE' });
const results = all.map((p, i) => {
  const got = back.data.valueRanges[i].values?.[0]?.[0] ?? '';
  const ok = SOURCES[p.Column]?.money ? same(got, p.Shopify) : String(got).trim() === String(p.Shopify).trim();
  return [p.Tab, p.Row, p.SKU, p.Column, p.Sheet, p.Shopify, got, ok ? 'OK' : 'MISMATCH', stamp];
});
writeCsv(`${OUT}-log.csv`, ['Tab', 'Row', 'SKU', 'Column', 'Before', 'Written', 'Read back', 'Result', 'Time'], results);
const mism = results.filter((r) => r[7] !== 'OK').length;
console.log(`Wrote ${todo.length} cells on ${new Set(todo.map((p) => p.Row)).size} rows (${new Set(todo.map((p) => p.SKU)).size} unique SKUs). Read back: ${results.length - mism} OK (cells written plus Last Updated), ${mism} mismatch. Log: ${OUT}-log.csv`);
console.log('To undo: run again with --undo (dry run), then --undo --apply.');
await exit(mism ? 1 : 0);
