/**
 * Client sheet -> Master sheet sync (check first, then add).
 *
 * Usage (from repo root):
 *   npx tsx server/src/scripts/syncClientSheets.ts [--dir data/client-sheets] [--existing master.json]
 *   (or the /sync-client-sheets command)
 *
 * Output (exports/master-sync/):
 *   accepted.json  rows that passed every check (ready to upsert into the master)
 *   rejected.csv   rows held back, with the reason (fix at the client, re-run)
 *   warnings.csv   rows accepted but worth a look
 *   summary.txt    counts per brand: new / changed / unchanged / rejected
 *
 * Rules: upsert key = Brand + Seller SKU. Client-owned columns are overwritten;
 * control columns (Automation Status, Product URL, Product Status, Shopify Product ID,
 * Reason, Raw Image Links) are NEVER touched on existing rows.
 */
import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';

type Row = Record<string, string>;

const MASTER_HEADERS = [
  'Brand','Seller SKU','EAN','Division','Style code','Product Name for PDP','Nickname for PLP','Range Descriptor','Colour',
  'Monobrand Category','Monobrand Sub Category','Product Tag','Collections','MRP','LP','Consumer Discount','HSN Code',
  'GST_High_Tax_Percent','Product Weight (gm)','Product Height (cm)','Product Length (cm)','Product Width (cm)','Capacity (Ltr)',
  'Product Description','Key Features 1','Key Features 2','Key Features 3','Key Features 4','Key Features 5','Key Features 6',
  'Key Features 7','Outer Material','Inner Material','Material Care','Closure Type','Strap Type','Style Name','Expandable',
  'Laptop Sleeve','Laptop Size','Tablet Sleeve','Rain Cover','Water Proof','Number of Compartments','Number of Zips',
  'Number of Pockets','Side Pockets','Number of External Pockets','Number of Wheels','Locking Mechanism','Warranty Type',
  'Warranty Duration','Country of Origin','Gender','AgeGroup','Year','Pattern','Source File','Source Tab','Automation Status',
  'Raw Image Links (Drive / OneDrive)','Reason','Product URL','Product Status','Shopify Product ID','Last Updated',
  'Selling Price','D2C Image Link (Client)',
];
const CONTROL = new Set(['Automation Status','Raw Image Links (Drive / OneDrive)','Reason','Product URL','Product Status','Shopify Product ID']);

/** Master header -> client header aliases (lowercase). First non-empty wins. */
const ALIASES: Record<string, string[]> = {
  'LP': ['updated lp', 'mktg lp - bfs', 'lp', 'selling price'],
  'Product Name for PDP': ['product name for pdp', 'product title', 'short product name'],
  'Seller SKU': ['seller sku'],
  'Product Description': ['product description', 'description'],
  'Number of External Pockets': ['number of external pockets', 'number of external pocket', 'no.of external pockets'],
  'Number of Compartments': ['number of compartments', 'no.of compartments', 'no. of compartments'],
  'Number of Zips': ['number of zips', 'no.of zips', 'no. of zips'],
  'Number of Pockets': ['number of pockets', 'no.of pockets', 'no. of pockets'],
  'HSN Code': ['hsn code', 'hsn'],
  'Country of Origin': ['country of origin'],
  'Product Weight (gm)': ['product weight (gm)'],
  'Key Features 1': ['key features 1', 'bullet point 1'],
  'Key Features 2': ['key features 2', 'bullet point 2'],
  'Key Features 3': ['key features 3', 'bullet point 3'],
  'Key Features 4': ['key features 4', 'bullet point 4'],
  'Key Features 5': ['key features 5', 'bullet point 5'],
  'Monobrand Category': ['monobrand category', 'category'],
  'Monobrand Sub Category': ['monobrand sub category', 'sub category'],
  'Collections': ['collections', 'collections (travel story collection [new]'],
  'Consumer Discount': ['consumer discount', 'discount'],
  'Nickname for PLP': ['nickname for plp', 'short product name'],
  'Range Descriptor': ['range descriptor', 'size'],
  'Capacity (Ltr)': ['capacity (ltr)', 'capacity'],
  'Selling Price': ['selling price'],
  'D2C Image Link (Client)': ['d2c (webp)', 'd2c image link (client)'],
};

/** One entry per client. Add a brand or tab here; nothing else changes. */
const BRANDS: { brand: string; file: RegExp; tabs: string[]; headerRow: number; eanLookup?: { tab: string; headerRow: number } }[] = [
  // VIP's latest tab has no EAN column, so EANs are looked up by Seller SKU from its 'Listing Data' tab.
  { brand: 'VIP', file: /^VIP/i, tabs: ['Updated 19-Nov'], headerRow: 1, eanLookup: { tab: 'Listing Data', headerRow: 3 } },
  { brand: 'Caprese', file: /^Caprese/i, tabs: ['Sheet1'], headerRow: 3 },
  { brand: 'Aristocrat', file: /^ARISTOCRAT/i, tabs: ['HL', 'SL', 'BP', 'DF'], headerRow: 1 },
  { brand: 'ALFA', file: /^ALFA/i, tabs: ['Updated-18th Nov'], headerRow: 1 },
  { brand: 'Skybags', file: /^Skybags/i, tabs: ['23rd Nov'], headerRow: 1 },
];

const ALLOWED_GENDER = new Set(['Unisex', 'Men', 'Women', 'Boys', 'Girls', 'Girl', 'Boy', 'Kids']);
const FORBIDDEN = new Set(['stock', 'inventory', 'inventory quantity', 'qty', 'quantity', 'on hand', 'available stock']);

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (typeof v === 'object') {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[]; error?: string };
    if (o.error) return o.error;                       // "#N/A" etc.
    if ('result' in o) return o.result == null ? '' : String(o.result);  // formula -> resolved value
    if (o.richText) return o.richText.map((t) => t.text).join('').trim();
    if (o.text != null) return String(o.text).trim();
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

/** The D2C cell shows the SKU as text; the real SharePoint/Drive link is the cell's hyperlink. */
function linkText(v: ExcelJS.CellValue): string {
  const h = v && typeof v === 'object' && 'hyperlink' in v ? String((v as { hyperlink?: string }).hyperlink ?? '') : '';
  if (!h) return cellText(v);
  return h.startsWith('http') ? h : h.replace(/^(\.\.\/)+/, 'https://vipbags1-my.sharepoint.com/');
}

const num = (s: string) => (s !== '' && !Number.isNaN(Number(s.replace(/,/g, ''))) ? Number(s.replace(/,/g, '')) : NaN);

async function readTab(file: string, tab: string, headerRow: number) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet(tab);
  if (!ws) throw new Error(`Tab "${tab}" not found in ${path.basename(file)} (has: ${wb.worksheets.map((w) => w.name).join(', ')})`);
  const hdr = (ws.getRow(headerRow).values as ExcelJS.CellValue[]).map((v) => cellText(v).toLowerCase());
  const rows: Row[] = [];
  ws.eachRow((r, n) => {
    if (n <= headerRow) return;
    const rec: Row = { __row: String(n) };
    (r.values as ExcelJS.CellValue[]).forEach((v, i) => {
      if (!hdr[i]) return;
      rec[hdr[i]] ??= hdr[i] === 'd2c (webp)' ? linkText(v) : cellText(v);
    });
    if (Object.entries(rec).some(([k, v]) => k !== '__row' && v)) rows.push(rec);
  });
  return { hdr, rows };
}

function toMaster(rec: Row, brand: string, file: string, tab: string): Row {
  const out: Row = {};
  for (const h of MASTER_HEADERS) {
    const names = ALIASES[h] ?? [h.toLowerCase()];
    out[h] = names.map((n) => rec[n] ?? '').find(Boolean) ?? '';
  }
  for (const c of ['MRP', 'LP']) {                     // strip float noise such as 2699.4000000000005
    const n = num(out[c]);
    if (!Number.isNaN(n)) out[c] = String(Math.round(n * 100) / 100);
  }
  const sp = num(out['Selling Price']);
  if (!Number.isNaN(sp)) out['Selling Price'] = String(Math.round(sp * 100) / 100);
  const d = num(out['Consumer Discount']);
  if (!Number.isNaN(d) && d > 0 && d <= 1) out['Consumer Discount'] = `${Math.round(d * 10000) / 100}%`;   // 0.7 -> 70%
  out['Brand'] = brand;
  out['Source File'] = path.basename(file);
  out['Source Tab'] = tab;
  out['Last Updated'] = new Date().toISOString().slice(0, 10);
  return out;
}

/** Hard errors reject the row; warnings accept it but are listed. */
function check(r: Row): { errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  if (!r['Seller SKU']) errors.push('missing Seller SKU');
  if (!r['Product Name for PDP']) errors.push('missing Product Name for PDP');
  if (!/^\d{13}$/.test(r['EAN'])) errors.push(`EAN not 13 digits: "${r['EAN']}"`);
  for (const c of ['MRP', 'LP']) {
    if (r[c].startsWith('#')) errors.push(`${c} is a sheet error (${r[c]})`);
    else if (!(num(r[c]) > 0)) errors.push(`${c} not a positive number: "${r[c]}"`);
  }
  if (num(r['LP']) > num(r['MRP'])) errors.push(`LP ${r['LP']} is higher than MRP ${r['MRP']}`);
  if (r['Gender'] && !ALLOWED_GENDER.has(r['Gender'])) warnings.push(`unusual Gender "${r['Gender']}"`);
  if (!r['Gender']) warnings.push('Gender blank');
  if (/�/.test(Object.values(r).join(''))) warnings.push('garbled character (�) in client text - ask client to re-save as UTF-8');
  if (!r['Product Description']) warnings.push('Product Description blank');
  if (!r['Monobrand Category']) warnings.push('Monobrand Category blank');
  if (/\s{2,}|^\s|\s$/.test(r['Product Name for PDP'])) warnings.push('extra spaces in title');
  return { errors, warnings };
}

const csv = (rows: string[][]) => rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');

async function main() {
  const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const dir = path.resolve(arg('--dir') ?? 'data/client-sheets');
  if (!fs.existsSync(dir)) throw new Error(`Folder not found: ${dir}`);
  const existing: Row[] = arg('--existing') ? JSON.parse(fs.readFileSync(arg('--existing')!, 'utf8')) : [];
  const existingByKey = new Map(existing.map((r) => [`${r['Brand']}|${r['Seller SKU']}`, r]));

  const files = fs.readdirSync(dir).filter((f) => /\.(xlsx|xlsm)$/i.test(f) && !f.startsWith('~$'));
  const accepted: Row[] = [], rejected: string[][] = [['Brand', 'Tab', 'Client row', 'Seller SKU', 'Title', 'EAN', 'MRP', 'LP', 'Reason']], warned: string[][] = [['Brand', 'Tab', 'Client row', 'Seller SKU', 'Warning']];
  const summary: string[] = [];
  const seen = new Map<string, string>();

  for (const b of BRANDS) {
    const f = files.find((x) => b.file.test(x));
    if (!f) { summary.push(`${b.brand}: file not found in ${dir}`); continue; }
    const counts = { new: 0, changed: 0, unchanged: 0, rejected: 0 };
    const eanBySku = new Map<string, string>();
    if (b.eanLookup) {
      const { rows } = await readTab(path.join(dir, f), b.eanLookup.tab, b.eanLookup.headerRow);
      rows.forEach((r) => r['seller sku'] && r['ean'] && eanBySku.set(r['seller sku'], r['ean']));
    }
    for (const tab of b.tabs) {
      const { hdr, rows } = await readTab(path.join(dir, f), tab, b.headerRow);
      const bad = hdr.filter((h) => FORBIDDEN.has(h));
      if (bad.length) summary.push(`${b.brand}/${tab}: inventory columns ignored (${bad.join(', ')}) - inventory lives in Unicommerce`);
      for (const rec of rows) {
        const m = toMaster(rec, b.brand, path.join(dir, f), tab);
        if (!m['EAN'] && eanBySku.has(m['Seller SKU'])) m['EAN'] = eanBySku.get(m['Seller SKU'])!;
        const { errors, warnings } = check(m);
        const key = `${b.brand}|${m['Seller SKU']}`;
        if (m['Seller SKU'] && seen.has(key)) errors.push(`duplicate SKU (first seen in tab ${seen.get(key)})`);
        if (errors.length) { counts.rejected++; rejected.push([b.brand, tab, rec.__row, m['Seller SKU'], m['Product Name for PDP'], m['EAN'], m['MRP'], m['LP'], errors.join('; ')]); continue; }
        seen.set(key, tab);
        warnings.forEach((w) => warned.push([b.brand, tab, rec.__row, m['Seller SKU'], w]));
        const old = existingByKey.get(key);
        if (!old) counts.new++;
        else {
          for (const h of CONTROL) m[h] = old[h] ?? '';          // never overwrite control columns
          const diff = MASTER_HEADERS.some((h) => !['Last Updated', 'Source Tab', 'Source File'].includes(h) && (old[h] ?? '') !== m[h]);
          diff ? counts.changed++ : counts.unchanged++;
          if (!diff) continue;
        }
        accepted.push(m);
      }
    }
    summary.push(`${b.brand}: new ${counts.new}, changed ${counts.changed}, unchanged ${counts.unchanged}, rejected ${counts.rejected}`);
  }

  const out = path.resolve('exports/master-sync');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'accepted.json'), JSON.stringify(accepted, null, 1));
  fs.writeFileSync(path.join(out, 'rejected.csv'), csv(rejected));
  fs.writeFileSync(path.join(out, 'warnings.csv'), csv(warned));
  const why = new Map<string, number>();
  rejected.slice(1).forEach((r) => r[8].split('; ').forEach((p) => {
    const k = `${r[0]}: ${p.replace(/[:(].*$/, '').trim()}`;
    why.set(k, (why.get(k) ?? 0) + 1);
  }));
  summary.push('', 'Rejected, and why (every rejected row is listed in rejected.csv with its SKU, title, EAN, MRP, LP):',
    ...[...why].sort().map(([k, v]) => `  ${v} x ${k}`));
  fs.writeFileSync(path.join(out, 'summary.txt'), summary.join('\n'));
  console.log(summary.join('\n'));
  console.log(`\nAccepted ${accepted.length} | Rejected ${rejected.length - 1} | Warnings ${warned.length - 1}\nReports in ${out}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
