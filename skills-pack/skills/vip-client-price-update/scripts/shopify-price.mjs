// Compare, apply, verify and undo variant prices on Shopify from a plan.csv made by extract.py.
// Run from the tool repo root.
//
//   node <skill-dir>/scripts/shopify-price.mjs compare <plan.csv> <compare.csv>
//   node <skill-dir>/scripts/shopify-price.mjs apply   <compare.csv> <log.csv> [--only SKU1,SKU2] [--limit N]
//   node <skill-dir>/scripts/shopify-price.mjs verify  <compare.csv> <verify.csv> [--only SKU1,SKU2]
//   node <skill-dir>/scripts/shopify-price.mjs undo    <log.csv> <undo-log.csv> [--only SKU1,SKU2]
//
// Shopify price = plan Price; compare-at = plan MRP. Only rows with Action UPDATE are written.
// apply/undo append one log line per SKU as they go. Never touches inventory, titles or status.
import { assertToolRepo, gql, variantsBySku, productUrl, readCsv, writeCsv, appendCsv, parseArgs, skuSet, money, same , exit } from './vipops.mjs';

assertToolRepo();
const { pos: [cmd, a, b], opt } = parseArgs();
const only = skuSet(opt.only);
const limit = opt.limit ? Number(opt.limit) : Infinity;
const pick = (rows) => rows.filter((r) => !only || only.has(r.SKU.toUpperCase()));
const now = () => new Date().toISOString();

async function lookupOne(sku) { return (await variantsBySku([sku]))[sku.toUpperCase()] || []; }
async function setPrice(v, price, compareAt) {
  const d = await gql(`mutation($p:ID!,$v:[ProductVariantsBulkInput!]!){productVariantsBulkUpdate(productId:$p,variants:$v){userErrors{field message}}}`,
    { p: v.product.id, v: [{ id: v.id, price, compareAtPrice: compareAt === '' ? null : compareAt }] });
  return d.productVariantsBulkUpdate.userErrors.map((e) => e.message).join(' | ');
}
const count = (rows, f) => rows.reduce((m, r) => ((m[f(r)] = (m[f(r)] || 0) + 1), m), {});

const COMPARE_H = ['Row', 'SKU', 'Sheet MRP', 'Sheet Price', 'Price Source', 'Sheet Flag', 'Shopify Status',
  'Shopify Price', 'Shopify Compare-at', 'Action', 'Note', 'Product ID', 'Variant ID', 'Title', 'Product URL'];
const LOG_H = ['SKU', 'Product ID', 'Variant ID', 'Old Price', 'Old Compare-at', 'New Price', 'New Compare-at', 'Result', 'Time'];

async function compare(planPath, outPath) {
  const plan = readCsv(planPath);
  const found = await variantsBySku(plan.map((r) => r.SKU));
  const rows = [];
  for (const r of plan) {
    const vs = found[r.SKU.toUpperCase()] || [];
    const v = vs[0];
    let action, note = '';
    if (r.Price === '' || r.MRP === '') action = 'SKIP: SHEET VALUE BLANK';
    else if (!vs.length) action = 'NOT ON SHOPIFY';
    else if (vs.length > 1) action = 'DUPLICATE SKU ON SHOPIFY';
    else if (same(v.price, r.Price) && same(v.compareAtPrice, r.MRP)) action = 'ALREADY CORRECT';
    else {
      action = 'UPDATE';
      if (v.compareAtPrice && !same(v.compareAtPrice, r.MRP)) note = `MRP changes ${v.compareAtPrice} -> ${money(r.MRP)}`;
      else if (!v.compareAtPrice) note = 'no compare-at on Shopify yet';
      note = [note, Number(r.Price) > Number(v.price) ? 'price goes up' : 'price goes down'].filter(Boolean).join('; ');
    }
    rows.push([r.Row, r.SKU, money(r.MRP || 0), money(r.Price || 0), r['Price Source'], r.Flag,
      v?.product.status ?? '', v?.price ?? '', v?.compareAtPrice ?? '', action, note,
      v?.product.id ?? '', v?.id ?? '', v?.product.title ?? '', productUrl(v)]);
  }
  writeCsv(outPath, COMPARE_H, rows);
  const out = readCsv(outPath), upd = out.filter((r) => r.Action === 'UPDATE');
  console.log('actions:', count(out, (r) => r.Action));
  console.log('UPDATE by status:', count(upd, (r) => r['Shopify Status']));
  console.log('UPDATE by direction:', count(upd, (r) => (r.Note.includes('goes up') ? 'up' : 'down')));
  console.log('UPDATE where MRP changes:', upd.filter((r) => r.Note.includes('MRP changes')).length);
  console.log('UPDATE with a sheet flag:', count(upd.filter((r) => r['Sheet Flag']), (r) => r['Sheet Flag']));
}

async function apply(comparePath, logPath) {
  const rows = pick(readCsv(comparePath).filter((r) => r.Action === 'UPDATE')).slice(0, limit);
  let done = new Set();
  try { done = new Set(readCsv(logPath).filter((r) => r.Result === 'UPDATED').map((r) => r.SKU)); } catch { /* no log yet */ }
  let ok = 0, skip = 0, fail = 0;
  for (const r of rows) {
    if (done.has(r.SKU)) { skip++; continue; }
    const vs = await lookupOne(r.SKU);
    const price = money(r['Sheet Price']), mrp = money(r['Sheet MRP']);
    if (vs.length !== 1) { appendCsv(logPath, LOG_H, [r.SKU, '', '', '', '', price, mrp, `SKIPPED: ${vs.length} variants found`, now()]); fail++; continue; }
    const v = vs[0];
    if (same(v.price, price) && same(v.compareAtPrice, mrp)) { appendCsv(logPath, LOG_H, [r.SKU, v.product.id, v.id, v.price, v.compareAtPrice ?? '', price, mrp, 'ALREADY CORRECT', now()]); skip++; continue; }
    const err = await setPrice(v, price, mrp);
    appendCsv(logPath, LOG_H, [r.SKU, v.product.id, v.id, v.price, v.compareAtPrice ?? '', price, mrp, err ? `FAILED: ${err}` : 'UPDATED', now()]);
    err ? fail++ : ok++;
  }
  console.log({ updated: ok, skipped: skip, failed: fail, log: logPath });
}

async function verify(comparePath, outPath) {
  const rows = pick(readCsv(comparePath).filter((r) => r.Action === 'UPDATE' || r.Action === 'ALREADY CORRECT'));
  const found = await variantsBySku(rows.map((r) => r.SKU));
  let ok = 0, bad = 0;
  const out = rows.map((r) => {
    const v = (found[r.SKU.toUpperCase()] || [])[0];
    const good = v && same(v.price, r['Sheet Price']) && same(v.compareAtPrice, r['Sheet MRP']);
    good ? ok++ : bad++;
    return [r.SKU, r['Sheet Price'], r['Sheet MRP'], v?.price ?? '', v?.compareAtPrice ?? '', good ? 'OK' : 'MISMATCH'];
  });
  writeCsv(outPath, ['SKU', 'Expected Price', 'Expected Compare-at', 'Shopify Price', 'Shopify Compare-at', 'Check'], out);
  console.log({ ok, mismatch: bad, file: outPath });
}

async function undo(logPath, undoPath) {
  const rows = pick(readCsv(logPath).filter((r) => r.Result === 'UPDATED'));
  let ok = 0, fail = 0;
  for (const r of rows) {
    const vs = await lookupOne(r.SKU);
    if (vs.length !== 1) { appendCsv(undoPath, LOG_H, [r.SKU, '', '', '', '', r['Old Price'], r['Old Compare-at'], `SKIPPED: ${vs.length} variants found`, now()]); fail++; continue; }
    const v = vs[0];
    const err = await setPrice(v, r['Old Price'], r['Old Compare-at']);
    appendCsv(undoPath, LOG_H, [r.SKU, v.product.id, v.id, v.price, v.compareAtPrice ?? '', r['Old Price'], r['Old Compare-at'], err ? `FAILED: ${err}` : 'UNDONE', now()]);
    err ? fail++ : ok++;
  }
  console.log({ undone: ok, failed: fail, log: undoPath });
}

const run = { compare, apply, verify, undo }[cmd];
if (!run || !a || !b) { console.error('usage: compare|apply|verify|undo <in.csv> <out.csv> [--only SKU1,SKU2] [--limit N]'); await exit(1); }
run(a, b).catch(async (e) => { console.error('ERROR', e.message); await exit(1); });
