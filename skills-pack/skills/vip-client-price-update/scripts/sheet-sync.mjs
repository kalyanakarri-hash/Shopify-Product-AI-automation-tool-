// Write new prices back into one brand tab of the master sheet. Run from the tool repo root.
//
//   node <skill-dir>/scripts/sheet-sync.mjs <Tab> <compare.csv> <sync-plan.csv>                  dry run (changes nothing)
//   node <skill-dir>/scripts/sheet-sync.mjs <Tab> <compare.csv> <sync-plan.csv> --apply [--only SKU1,SKU2]
//
// For SKUs whose compare Action is UPDATE or ALREADY CORRECT: MRP, LP, Consumer Discount (only if it already
// had a value), Product URL (Active only), Product Status, Shopify Product ID, Last Updated. Then reads back.
// SKUs missing from the tab are listed, never added. sync-plan.csv keeps the old values for undo.
import { assertToolRepo, readTabs, indexBySku, writeRanges, readCsv, writeCsv, parseArgs, skuSet, istNow, colLetter, BRAND_TABS , exit } from './vipops.mjs';

assertToolRepo();
const { pos: [tab, comparePath, planPath], opt } = parseArgs();
if (!tab || !comparePath || !planPath) { console.error('usage: <Tab> <compare.csv> <sync-plan.csv> [--apply] [--only SKU1,SKU2]'); await exit(1); }
if (!BRAND_TABS.includes(tab)) { console.error(`Tab must be one of: ${BRAND_TABS.join(', ')}`); await exit(1); }
const only = skuSet(opt.only);
const n2 = (n) => (Number(n) === Math.round(Number(n)) ? Math.round(Number(n)) : Math.round(Number(n) * 100) / 100);

const t = (await readTabs([tab]))[tab];
const C = Object.fromEntries(Object.entries({ mrp: 'MRP', lp: 'LP', disc: 'Consumer Discount', url: 'Product URL', status: 'Product Status', id: 'Shopify Product ID', upd: 'Last Updated' })
  .map(([k, h]) => [k, t.col(h)]));
const idx = indexBySku({ [tab]: t });
const stamp = istNow();

const cmp = readCsv(comparePath).filter((r) => ['UPDATE', 'ALREADY CORRECT'].includes(r.Action)).filter((r) => !only || only.has(r.SKU.toUpperCase()));
const data = [], plan = [], missing = [], repeated = [];
for (const r of cmp) {
  const hits = idx[r.SKU.toUpperCase()];
  if (!hits) { missing.push(r.SKU); continue; }
  if (hits.length > 1) repeated.push(`${r.SKU} (rows ${hits.map((h) => h.row).join(', ')})`);
  for (const { row, values: old } of hits) {
    const mrp = n2(r['Sheet MRP']), lp = n2(r['Sheet Price']);
    const set = (c, v) => data.push({ range: `'${tab}'!${colLetter(c)}${row}`, values: [[v]] });
    set(C.mrp, mrp); set(C.lp, lp);
    let disc = '';
    if (String(old[C.disc] ?? '').trim() !== '') { disc = `${Math.round((1 - lp / mrp) * 100)}%`; set(C.disc, `'${disc}`); }
    const status = r['Shopify Status'] ? r['Shopify Status'][0] + r['Shopify Status'].slice(1).toLowerCase() : '';
    if (r['Product URL']) set(C.url, r['Product URL']);
    if (status) set(C.status, status);
    if (r['Product ID']) set(C.id, r['Product ID']);
    set(C.upd, `'${stamp}`);
    plan.push([r.SKU, row, old[C.mrp], old[C.lp], old[C.disc], old[C.url], old[C.status], old[C.id], old[C.upd],
      mrp, lp, disc, r['Product URL'] || old[C.url] || '', status, r['Product ID'], hits.length > 1 ? 'SKU on more than one row' : '']);
  }
}
writeCsv(planPath, ['SKU', 'Sheet Row', 'Old MRP', 'Old LP', 'Old Discount', 'Old URL', 'Old Status', 'Old Product ID', 'Old Last Updated',
  'New MRP', 'New LP', 'New Discount', 'New URL', 'New Status', 'New Product ID', 'Note'], plan);
console.log({ tab, rowsToWrite: plan.length, notInTab: missing.length, plan: planPath });
if (missing.length) console.log('Not in this tab (never added automatically):', missing.join(', '));
if (repeated.length) console.log('SKU on more than one row:', repeated.join('; '));
if (!opt.apply) { console.log('Dry run only. Add --apply to write.'); await exit(0); }

await writeRanges(data);
const after = (await readTabs([tab]))[tab];
let ok = 0; const bad = [];
for (const p of plan) {
  const r = after.rows[p[1] - 1] || [], errs = [];
  if (Math.abs(Number(r[C.mrp]) - p[9]) > 0.001) errs.push(`MRP=${r[C.mrp]}`);
  if (Math.abs(Number(r[C.lp]) - p[10]) > 0.001) errs.push(`LP=${r[C.lp]}`);
  if (String(r[C.upd]) !== stamp) errs.push(`Last Updated=${r[C.upd]}`);
  errs.length ? bad.push(`${p[0]} row ${p[1]}: ${errs.join('; ')}`) : ok++;
}
console.log({ written: plan.length, readBackOk: ok, readBackBad: bad.length, lastUpdated: stamp });
bad.slice(0, 20).forEach((x) => console.log(' ', x));
