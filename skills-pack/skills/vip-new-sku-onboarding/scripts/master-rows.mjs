// Add checked rows to a brand tab, and set Automation Status safely. Dry run unless --apply.
// Run from the tool repo root.
//
//   node <skill-dir>/scripts/master-rows.mjs append <BrandTab> <work>/master-rows.json [--only SKU1,SKU2] [--apply]
//   node <skill-dir>/scripts/master-rows.mjs status <BrandTab> --only SKU1,SKU2 --set "Upload" --guard <work>/upload-guard.json [--apply]
//
// append: rows go after the last used row; SKUs already in ANY brand tab are skipped; every row is read back.
// status: --set Upload is refused for any SKU that already exists on Shopify, or if Shopify cannot be checked
//         (Upload always creates a new product). Other values: "Image Upload", "Price Update", "Dont Upload", "".
import fs from 'node:fs';
import { assertToolRepo, readTabs, indexBySku, writeRanges, variantsBySku, productsByHandle, parseArgs, skuSet, istNow, colLetter, BRAND_TABS , exit } from './vipops.mjs';

assertToolRepo();
const { pos: [cmd, tab, file], opt } = parseArgs();
if (!['append', 'status'].includes(cmd) || !BRAND_TABS.includes(tab)) {
  console.error(`usage: append <BrandTab> <master-rows.json> [--only A,B] [--apply] | status <BrandTab> --only A,B --set VALUE [--apply]\nBrandTab: ${BRAND_TABS.join(', ')}`);
  await exit(1);
}
const only = skuSet(opt.only);
const stamp = istNow();
const all = await readTabs();
const idx = indexBySku(all);
const t = all[tab];

if (cmd === 'append') {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')).filter((r) => !only || only.has(String(r['Seller SKU']).toUpperCase()));
  const skip = rows.filter((r) => idx[String(r['Seller SKU']).toUpperCase()]);
  const add = rows.filter((r) => !idx[String(r['Seller SKU']).toUpperCase()]);
  const wrongBrand = add.filter((r) => r.Brand && r.Brand.toLowerCase() !== tab.toLowerCase());
  if (wrongBrand.length) { console.error(`Refused: ${wrongBrand.length} rows have Brand not "${tab}": ${wrongBrand.map((r) => r['Seller SKU']).join(', ')}`); await exit(1); }
  let last = t.rows.length; while (last > 1 && !(t.rows[last - 1] || []).some((v) => String(v ?? '').trim() !== '')) last--;
  const start = last + 1;
  const unknown = new Set();
  const values = add.map((r) => t.header.map((h) => {
    if (h === 'Last Updated') return `'${stamp}`;
    return r[h] ?? '';
  }));
  add.forEach((r) => Object.keys(r).forEach((k) => { if (!t.header.includes(k) && String(r[k]).trim()) unknown.add(k); }));
  console.log({ tab, toAdd: add.length, firstRow: start, lastRow: start + add.length - 1, skippedAlreadyInSheet: skip.length });
  if (skip.length) console.log('already in the sheet (not added):', skip.map((r) => `${r['Seller SKU']} (${idx[String(r['Seller SKU']).toUpperCase()].map((h) => `${h.tab}!${h.row}`).join(', ')})`).join('; '));
  if (unknown.size) console.log('fields with no column in this tab (not written):', [...unknown].join(', '));
  if (!opt.apply) { console.log('Dry run only. Add --apply to write.'); await exit(0); }
  if (!add.length) await exit(0);
  await writeRanges([{ range: `'${tab}'!A${start}:${colLetter(t.header.length - 1)}${start + add.length - 1}`, values }]);
  const after = (await readTabs([tab]))[tab];
  const c = after.col('Seller SKU');
  const bad = add.filter((r, i) => String(after.rows[start - 1 + i]?.[c] ?? '').toUpperCase() !== String(r['Seller SKU']).toUpperCase());
  console.log({ written: add.length, readBackOk: add.length - bad.length, readBackBad: bad.length });
  bad.forEach((r) => console.log('  not found where expected:', r['Seller SKU']));
}

if (cmd === 'status') {
  if (!only || opt.set === undefined || opt.set === true) { console.error('status needs --only SKU1,SKU2 and --set VALUE'); await exit(1); }
  const value = String(opt.set);
  const allowed = ['Upload', 'Image Upload', 'Price Update', 'Dont Upload', ''];
  if (!allowed.includes(value)) { console.error(`--set must be one of: ${allowed.map((x) => `"${x}"`).join(', ')}`); await exit(1); }
  const targets = [...only].map((s) => ({ sku: s, hits: (idx[s] || []).filter((h) => h.tab === tab) }));
  const missing = targets.filter((x) => !x.hits.length);
  if (missing.length) { console.error(`Refused: not in tab ${tab}: ${missing.map((x) => x.sku).join(', ')}`); await exit(1); }
  if (value === 'Upload') {
    let shop;
    try { shop = await variantsBySku([...only]); } catch (e) { console.error(`Refused: Upload needs a Shopify check and it failed. ${e.message}`); await exit(1); }
    const exists = [...only].filter((s) => shop[s]);
    if (exists.length) {
      console.error(`Refused: Upload would create duplicates. Already on Shopify: ${exists.map((s) => `${s} (${shop[s][0].product.status.toLowerCase()})`).join(', ')}. Use "Image Upload" or "Price Update".`);
      await exit(1);
    }
    // Style guard: a new SKU whose product handle already exists would create a second product. Re-checked live, right now.
    if (!opt.guard || opt.guard === true) { console.error('Refused: --set Upload needs --guard <work>/upload-guard.json (written by onboard-check) so existing styles are checked.'); await exit(1); }
    const guard = JSON.parse(fs.readFileSync(String(opt.guard), 'utf8'));
    const noHandle = [...only].filter((s) => !guard[s]);
    if (noHandle.length) { console.error(`Refused: not in the guard file (run onboard-check for them first): ${noHandle.join(', ')}`); await exit(1); }
    let byHandle;
    try { byHandle = await productsByHandle([...only].map((s) => guard[s])); } catch (e) { console.error(`Refused: the Shopify handle check failed, so duplicates cannot be ruled out. ${e.message}`); await exit(1); }
    const clash = [...only].filter((s) => byHandle[String(guard[s]).toLowerCase()]);
    if (clash.length) {
      console.error(`Refused: a product of this style already exists on Shopify. ${clash.map((s) => `${s} -> ${byHandle[String(guard[s]).toLowerCase()].handle} (${byHandle[String(guard[s]).toLowerCase()].status.toLowerCase()})`).join(', ')}. Add it as a variant with a variant review, never Upload.`);
      await exit(1);
    }
  }
  const cs = t.col('Automation Status'), cu = t.has('Last Updated') ? t.col('Last Updated') : -1;
  const data = [];
  for (const x of targets) for (const h of x.hits) {
    data.push({ range: `'${tab}'!${colLetter(cs)}${h.row}`, values: [[value]] });
    if (cu >= 0) data.push({ range: `'${tab}'!${colLetter(cu)}${h.row}`, values: [[`'${stamp}`]] });
  }
  console.log({ tab, set: value, rows: targets.flatMap((x) => x.hits.map((h) => `${x.sku}@${h.row} (was "${h.values[cs] ?? ''}")`)) });
  if (!opt.apply) { console.log('Dry run only. Add --apply to write.'); await exit(0); }
  await writeRanges(data);
  const after = (await readTabs([tab]))[tab];
  const bad = targets.flatMap((x) => x.hits).filter((h) => String(after.rows[h.row - 1]?.[cs] ?? '') !== value);
  console.log({ written: data.length / (cu >= 0 ? 2 : 1), readBackBad: bad.length });
}
