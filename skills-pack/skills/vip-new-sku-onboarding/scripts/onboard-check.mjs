// Check new SKUs from a client listing file before they go into the master sheet. Read only.
// Run from the tool repo root.
//
//   node <skill-dir>/scripts/onboard-check.mjs --file <client.xlsx> --tab <client tab> --header-row 1 --brand <BrandTab>
//        (--skus SKU1,SKU2 | --fill theme:5:0.6 | --all)  --out <work>
//        [--no-shopify]   preview only: every row is marked NOT READY because Shopify was not checked
//
// Writes to <work>/: check.csv (one line per SKU: READY / REVIEW / BLOCKED + reasons), groups.csv (how rows will
// become Shopify products), master-rows.json (READY + REVIEW rows in master-sheet columns), unmapped-columns.txt
// (client columns not carried into the master sheet), summary.txt.
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, requireFromTool, variantsBySku, productsByHandle, readTabs, indexBySku, writeCsv, parseArgs, skuSet, BRAND_TABS, today , exit } from './vipops.mjs';

assertToolRepo();
const { opt } = parseArgs();
const need = ['file', 'tab', 'brand', 'out'];
if (need.some((k) => !opt[k]) || !(opt.skus || opt.fill || opt.all)) {
  console.error('usage: --file X.xlsx --tab T --header-row N --brand Brand (--skus A,B | --fill KEY | --all) --out <work> [--no-shopify]');
  await exit(1);
}
if (!BRAND_TABS.includes(opt.brand)) { console.error(`--brand must be one of: ${BRAND_TABS.join(', ')}`); await exit(1); }
const headerRow = Number(opt['header-row'] || 1);
const out = opt.out; fs.mkdirSync(out, { recursive: true });

// ---- master columns and client header aliases (lowercase). First non-empty wins. ----
const MASTER = ['Brand', 'Seller SKU', 'EAN', 'Division', 'Style code', 'Product Name for PDP', 'Nickname for PLP', 'Range Descriptor', 'Colour',
  'Monobrand Category', 'Monobrand Sub Category', 'Product Tag', 'Collections', 'MRP', 'LP', 'Consumer Discount', 'HSN Code',
  'GST_High_Tax_Percent', 'Product Weight (gm)', 'Product Height (cm)', 'Product Length (cm)', 'Product Width (cm)', 'Capacity (Ltr)',
  'Product Description', 'Key Features 1', 'Key Features 2', 'Key Features 3', 'Key Features 4', 'Key Features 5', 'Key Features 6',
  'Key Features 7', 'Outer Material', 'Inner Material', 'Material Care', 'Closure Type', 'Strap Type', 'Style Name', 'Expandable',
  'Laptop Sleeve', 'Laptop Size', 'Tablet Sleeve', 'Rain Cover', 'Water Proof', 'Number of Compartments', 'Number of Zips',
  'Number of Pockets', 'Side Pockets', 'Number of External Pockets', 'Number of Wheels', 'Locking Mechanism', 'Warranty Type',
  'Warranty Duration', 'Country of Origin', 'Gender', 'AgeGroup', 'Year', 'Pattern', 'Selling Price', 'D2C Image Link (Client)'];
const ALIASES = {
  'LP': ['updated lp', 'mktg lp - bfs', 'lp', 'selling price'],
  'Product Name for PDP': ['product name for pdp', 'product title', 'short product name', 'product name'],
  'Seller SKU': ['seller sku', 'sku', 'sku code'],
  'Style code': ['style code', 'style'],
  'Colour': ['colour', 'color', 'brand colour'],
  'Product Description': ['product description', 'description'],
  'Number of External Pockets': ['number of external pockets', 'number of external pocket', 'no.of external pockets'],
  'Number of Compartments': ['number of compartments', 'no.of compartments', 'no. of compartments'],
  'Number of Zips': ['number of zips', 'no.of zips', 'no. of zips'],
  'Number of Pockets': ['number of pockets', 'no.of pockets', 'no. of pockets'],
  'HSN Code': ['hsn code', 'hsn'],
  'Product Weight (gm)': ['product weight (gm)', 'weight (gm)', 'weight'],
  'Product Height (cm)': ['product height (cm)', 'height (cm)', 'height'],
  'Product Length (cm)': ['product length (cm)', 'length (cm)', 'length'],
  'Product Width (cm)': ['product width (cm)', 'width (cm)', 'width', 'breadth (cm)', 'depth (cm)'],
  'Key Features 1': ['key features 1', 'bullet point 1'], 'Key Features 2': ['key features 2', 'bullet point 2'],
  'Key Features 3': ['key features 3', 'bullet point 3'], 'Key Features 4': ['key features 4', 'bullet point 4'],
  'Key Features 5': ['key features 5', 'bullet point 5'],
  'Monobrand Category': ['monobrand category', 'category'],
  'Monobrand Sub Category': ['monobrand sub category', 'sub category'],
  'Collections': ['collections', 'collections (travel story collection [new]'],
  'Consumer Discount': ['consumer discount', 'discount'],
  'Nickname for PLP': ['nickname for plp', 'short product name'],
  'Range Descriptor': ['range descriptor', 'size'],
  'Capacity (Ltr)': ['capacity (ltr)', 'capacity', 'capacity (l)'],
  'Selling Price': ['selling price'],
  'D2C Image Link (Client)': ['d2c (webp)', 'd2c image link (client)'],
};
const FORBIDDEN = new Set(['stock', 'inventory', 'inventory quantity', 'qty', 'quantity', 'on hand', 'available stock']);

// ---- read the client tab (exceljs: formula results + hyperlinks) ----
const ExcelJS = requireFromTool('exceljs');
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(opt.file);
const ws = wb.getWorksheet(opt.tab);
if (!ws) { console.error(`Tab "${opt.tab}" not found. Tabs: ${wb.worksheets.map((w) => w.name).join(', ')}`); await exit(1); }
const text = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (v.error) return v.error;
    if ('result' in v) return v.result == null ? '' : String(v.result).trim();
    if (v.richText) return v.richText.map((t) => t.text).join('').trim();
    if (v.hyperlink && v.text != null) return String(typeof v.text === 'object' ? text(v.text) : v.text).trim();
    if (v.text != null) return String(v.text).trim();
  }
  return String(v).trim();
};
const fillKey = (cell) => {
  const f = cell.fill; if (!f || f.type !== 'pattern' || !f.fgColor) return null;
  const c = f.fgColor;
  if (c.theme !== undefined) return `theme:${c.theme}:${Math.round((c.tint || 0) * 100) / 100}`;
  if (c.argb) return `rgb:${c.argb}`;
  return null;
};
const hdr = []; ws.getRow(headerRow).eachCell({ includeEmpty: true }, (c, i) => { hdr[i] = text(c.value).toLowerCase(); });
const skuCol = hdr.findIndex((h) => ALIASES['Seller SKU'].includes(h));
if (skuCol < 0) { console.error(`No Seller SKU column in header row ${headerRow}. Header: ${hdr.filter(Boolean).join(' | ')}`); await exit(1); }
const wantSkus = skuSet(opt.skus);

const recs = [];
ws.eachRow((row, n) => {
  if (n <= headerRow) return;
  const skuCell = row.getCell(skuCol);
  const sku = text(skuCell.value).toUpperCase();
  if (!sku) return;
  if (wantSkus && !wantSkus.has(sku)) return;
  if (opt.fill && fillKey(skuCell) !== opt.fill) return;
  const rec = { __row: n };
  hdr.forEach((h, i) => { if (h && rec[h] === undefined) { const v = row.getCell(i).value; rec[h] = h === 'd2c (webp)' && v && v.hyperlink ? v.hyperlink : text(v); } });
  recs.push(rec);
});
if (!recs.length) { console.error('No rows matched the selection.'); await exit(1); }

const usedClient = new Set();
const toMaster = (rec) => {
  const m = {};
  for (const h of MASTER) {
    const names = ALIASES[h] ?? [h.toLowerCase()];
    const hit = names.find((nm) => rec[nm]);
    names.forEach((nm) => usedClient.add(nm));
    m[h] = hit ? rec[hit] : '';
  }
  for (const c of ['MRP', 'LP', 'Selling Price']) { const x = num(m[c]); if (!Number.isNaN(x)) m[c] = String(Math.round(x * 100) / 100); }
  const d = num(m['Consumer Discount']); if (!Number.isNaN(d) && d > 0 && d <= 1) m['Consumer Discount'] = `${Math.round(d * 10000) / 100}%`;
  m['Brand'] = m['Brand'] || opt.brand;
  m['Seller SKU'] = m['Seller SKU'].toUpperCase();
  m['Source File'] = path.basename(opt.file); m['Source Tab'] = opt.tab;
  return m;
};
const num = (s) => (s !== '' && s != null && !Number.isNaN(Number(String(s).replace(/,/g, '').replace(/%$/, ''))) ? Number(String(s).replace(/,/g, '').replace(/%$/, '')) : NaN);
const rows = recs.map((r) => ({ clientRow: r.__row, rec: r, m: toMaster(r) }));
const unmapped = hdr.filter((h) => h && !usedClient.has(h) && !FORBIDDEN.has(h));
const inventoryCols = hdr.filter((h) => FORBIDDEN.has(h));

// ---- lookups: Shopify (all SKUs, one batched call) and master sheet (all tabs, one call) ----
const skus = rows.map((r) => r.m['Seller SKU']);
let shop = null, shopError = '';
if (!opt['no-shopify']) {
  try { shop = await variantsBySku(skus); } catch (e) { shopError = e.message; }
}
const tabs = await readTabs();
const inSheet = indexBySku(tabs);

// ---- groups: one Shopify product per style ----
const COLOURS = new Set(rows.map((r) => r.m['Colour'].toLowerCase()).filter(Boolean));
const stripColour = (title, colour) => (colour ? title.replace(new RegExp(`\\b${colour.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '') : title).replace(/\s{2,}/g, ' ').trim();
// Same logic as the tool (vipSchemaService.ts: cleanVipProductTitle, buildProductHandleAndGroupKey, slugifyHandle):
// title cut at "|", brand prefixed, colour removed, slug capped at 90. Rows with the same handle become ONE product.
const BRAND_PREFIX = { 'Savoy Paris': 'savoy-paris' };
const slugify = (s) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const cleanTitle = (raw) => {
  let c = String(raw || '').split('|')[0].replace(/\s+/g, ' ').trim();
  if (c && c === c.toUpperCase() && c.length > 4) c = c.toLowerCase().replace(/\b\w/g, (x) => x.toUpperCase());
  const vendor = opt.brand === 'Savoy Paris' ? 'Savoy' : opt.brand;
  if (c && !c.toLowerCase().startsWith(vendor.toLowerCase())) c = `${vendor} ${c}`;
  return c;
};
const fullHandle = (m) => {
  const prefix = BRAND_PREFIX[opt.brand] || opt.brand.toLowerCase();
  let s = slugify(stripColour(cleanTitle(m['Product Name for PDP']), m['Colour']) || m['Style Name'] || m['Seller SKU']);
  if (!s.startsWith(prefix)) s = `${prefix}-${s}`;
  return s;
};
const groupKey = (m) => fullHandle(m).slice(0, 90);
const groups = {};
rows.forEach((r) => (groups[groupKey(r.m)] ??= []).push(r));

// ---- existing styles: a NEW SKU whose product handle already exists is a new colour of an existing product ----
let handleHit = {}, handleError = '';
if (shop) { try { handleHit = await productsByHandle(Object.keys(groups)); } catch (e) { handleError = e.message; } }

// ---- checks ----
const seen = {};
const YN = /^(yes|no|y|n)$/i;
for (const r of rows) {
  const m = r.m, errors = [], warns = [];
  const sku = m['Seller SKU'];
  // identity
  if (!m['Product Name for PDP']) errors.push('no title');
  if (!/^\d{13}$/.test(m['EAN'])) errors.push(`EAN not 13 digits ("${m['EAN']}")`);
  if (seen[sku]) errors.push(`SKU repeated in file (row ${seen[sku]})`); else seen[sku] = r.clientRow;
  if (m['Brand'] && m['Brand'].toLowerCase() !== opt.brand.toLowerCase()) errors.push(`Brand column "${m['Brand']}" is not ${opt.brand}`);
  // already exists?
  if (!shop) errors.push(shopError ? 'Shopify not checked (error)' : 'Shopify not checked (--no-shopify)');
  else if (shop[sku]) errors.push(`ALREADY ON SHOPIFY (${shop[sku][0].product.status.toLowerCase()}, "${shop[sku][0].product.title}"): use Image Upload / Price Update, never Upload`);
  if (shop && !shop[sku]) {
    const gk = groupKey(m), sib = (groups[gk] || []).find((x) => shop[x.m['Seller SKU']]);
    if (handleError) errors.push(`Shopify handle lookup failed (${handleError}): cannot rule out an existing product of this style`);
    else if (handleHit[gk]) errors.push(`NEW COLOUR OF AN EXISTING PRODUCT (${handleHit[gk].status.toLowerCase()}, "${handleHit[gk].title}"): never Upload; add it as a variant with a variant review`);
    else if (sib) errors.push(`NEW COLOUR OF AN EXISTING PRODUCT (${sib.m['Seller SKU']} of this style is already on Shopify): never Upload; add it as a variant with a variant review`);
  }
  const hits = inSheet[sku] || [];
  if (hits.length) errors.push(`already in master sheet (${hits.map((h) => `${h.tab}!${h.row}`).join(', ')}): update that row, do not add`);
  // prices
  const mrp = num(m['MRP']), lp = num(m['LP']);
  if (!(mrp > 0)) errors.push(`MRP not a positive number ("${m['MRP']}")`);
  if (!(lp > 0)) errors.push(`LP not a positive number ("${m['LP']}")`);
  if (lp > mrp) errors.push(`LP ${lp} above MRP ${mrp}`);
  if (mrp > 0 && lp > 0 && Math.abs(mrp - lp) < 0.01) warns.push('MRP = LP (no discount): confirm');
  // capacity vs dimensions
  const cap = num(m['Capacity (Ltr)']);
  const vol = ['Product Height (cm)', 'Product Length (cm)', 'Product Width (cm)'].map((k) => num(m[k]));
  const outer = vol.every((x) => x > 0) ? (vol[0] * vol[1] * vol[2]) / 1000 : NaN;
  if (!Number.isNaN(cap) && !Number.isNaN(outer)) {
    if (cap > outer * 1.1) warns.push(`capacity ${cap} L is more than the outer size (${outer.toFixed(1)} L)`);
    else if (cap < outer * 0.3) warns.push(`capacity ${cap} L looks too small for ${outer.toFixed(1)} L outer size`);
  } else if (!Number.isNaN(cap) && cap > 0 && cap < 5 && /trolley|cabin|strolly|luggage|suitcase/i.test(m['Product Name for PDP'])) {
    warns.push(`capacity ${cap} L looks too small for luggage`);
  }
  // Yes/No fields
  for (const k of ['Tablet Sleeve', 'Laptop Sleeve', 'Expandable', 'Rain Cover', 'Water Proof']) {
    if (m[k] && !YN.test(m[k])) warns.push(`${k} is "${m[k]}", expected Yes/No`);
  }
  // colour vs title
  const col = m['Colour'], title = m['Product Name for PDP'];
  if (!col) warns.push('Colour blank');
  else if (title) {
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ownIn = new RegExp(`\\b${esc(col)}\\b`, 'i').test(title);
    const other = [...COLOURS].find((c) => c !== col.toLowerCase() && !c.includes(col.toLowerCase()) && new RegExp(`\\b${esc(c)}\\b`, 'i').test(title));
    if (other && !ownIn) warns.push(`title names colour "${other}" but Colour is "${col}": titles may be swapped`);
  }
  const g = groups[groupKey(m)];
  if (g.length > 1 && col && new RegExp(`\\b${col}\\b`, 'i').test(cleanTitle(title))) warns.push(`${g.length} colours become one product; the tool titles it from the first row ("${cleanTitle(g[0].m['Product Name for PDP'])}"), so rename it without the colour`);
  const fh = fullHandle(m);
  if (fh.length > 90) warns.push(`URL handle cut at 90 characters ("${fh.slice(0, 90)}")`);
  // weight outlier within group
  const w = num(m['Product Weight (gm)']);
  const ws_ = g.map((x) => num(x.m['Product Weight (gm)'])).filter((x) => x > 0).sort((a, b) => a - b);
  if (w > 0 && ws_.length > 2 && (w > ws_[Math.floor(ws_.length / 2)] * 2 || w < ws_[Math.floor(ws_.length / 2)] / 2)) warns.push(`weight ${w} g is far from the group's typical ${ws_[Math.floor(ws_.length / 2)]} g`);
  // content
  if (!m['Product Description']) warns.push('description blank');
  if (!m['Monobrand Category']) warns.push('category blank');
  if (/�/.test(Object.values(m).join(''))) warns.push('garbled character in client text (ask client to re-save as UTF-8)');
  if (/\s{2,}|^\s|\s$/.test(title)) warns.push('extra spaces in title');
  r.errors = errors; r.warns = warns;
  r.status = errors.length ? 'BLOCKED' : warns.length ? 'REVIEW' : 'READY';
}

// ---- outputs ----
writeCsv(path.join(out, 'check.csv'), ['Client row', 'SKU', 'Title', 'Colour', 'MRP', 'LP', 'Capacity (Ltr)', 'Status', 'Blocked because', 'Review'],
  rows.map((r) => [r.clientRow, r.m['Seller SKU'], r.m['Product Name for PDP'], r.m['Colour'], r.m['MRP'], r.m['LP'], r.m['Capacity (Ltr)'], r.status, r.errors.join('; '), r.warns.join('; ')]));
writeCsv(path.join(out, 'groups.csv'), ['Handle (= product)', 'SKUs', 'Colours', 'Title to use (colour removed)'],
  Object.entries(groups).map(([k, g]) => [k, g.map((x) => x.m['Seller SKU']).join(' '), g.map((x) => x.m['Colour']).join(', '), stripColour(cleanTitle(g[0].m['Product Name for PDP']), g[0].m['Colour'])]));
const ready = rows.filter((r) => r.status !== 'BLOCKED').map((r) => ({ ...r.m, 'Automation Status': '', 'Last Updated': today() }));
fs.writeFileSync(path.join(out, 'master-rows.json'), JSON.stringify(ready, null, 1));
// upload-guard.json: SKU -> product handle. `master-rows.mjs status --set Upload --guard` re-checks these handles on Shopify right before queueing.
fs.writeFileSync(path.join(out, 'upload-guard.json'), JSON.stringify(Object.fromEntries(rows.map((r) => [r.m['Seller SKU'], groupKey(r.m)])), null, 1));
fs.writeFileSync(path.join(out, 'unmapped-columns.txt'), (unmapped.length ? unmapped.join('\n') : '(none)') + '\n');
const tally = rows.reduce((t, r) => ((t[r.status] = (t[r.status] || 0) + 1), t), {});
const why = {};
rows.forEach((r) => [...r.errors, ...r.warns].forEach((x) => { const k = x.replace(/\(.*?\)|".*?"|\d+(\.\d+)?/g, '').replace(/\s{2,}/g, ' ').trim(); why[k] = (why[k] || 0) + 1; }));
const summary = [
  `file: ${path.basename(opt.file)} / tab ${opt.tab} -> master tab ${opt.brand}`,
  `rows checked: ${rows.length} | ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(' | ')}`,
  `Shopify products these rows will make: ${Object.keys(groups).length}`,
  shopError ? `SHOPIFY CHECK FAILED: ${shopError}` : '',
  inventoryCols.length ? `inventory columns ignored (Unicommerce owns stock): ${inventoryCols.join(', ')}` : '',
  `client columns not carried into the master sheet: ${unmapped.length} (see unmapped-columns.txt)`,
  '', 'reasons (count):', ...Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${v} x ${k}`),
].filter((l) => l !== null).join('\n');
fs.writeFileSync(path.join(out, 'summary.txt'), summary + '\n');
console.log(summary);
console.log(`\nfiles in ${out}: check.csv, groups.csv, master-rows.json, unmapped-columns.txt, summary.txt`);
