// Read-only summary of a task attachment (.xlsx, .csv, .txt) so every agent describes it the same way.
// Run from the tool repo root:
//   node <skill-dir>/scripts/inspect-file.mjs <file> [--rows 5] [--out summary.md]
// Prints, per sheet: size, header row, first rows, blank cells per column, repeated values in the first
// filled column (SKU-like), and highlighted (coloured) row counts. Never changes the file.
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, requireFromTool, readCsv, parseArgs, exit } from './vipops.mjs';

const { pos: [file], opt } = parseArgs();
if (!file || !fs.existsSync(file)) { console.error('Usage: inspect-file.mjs <file.xlsx|.csv|.txt> [--rows 5] [--out summary.md]'); await exit(2); }
assertToolRepo();
const SHOW = Number(opt.rows || 5);
const out = [];
const say = (s = '') => { out.push(s); console.log(s); };
const txt = (v) => {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.text) return String(v.text);
    if (v.richText) return v.richText.map((x) => x.text).join('');
    if (v.result !== undefined) return String(v.result);
    if (v.hyperlink) return String(v.hyperlink);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return JSON.stringify(v);
  }
  return String(v).replace(/\s+/g, ' ').trim();
};

function summarise(name, rows, rowFills = []) {
  const cols = Math.max(0, ...rows.map((r) => r.length));
  say(`\n## ${name}: ${rows.length} rows x ${cols} columns`);
  // header = first row with at least half its cells filled
  const hi = rows.findIndex((r) => r.filter((c) => c !== '').length >= Math.max(2, cols / 2));
  if (hi < 0) { say('(empty)'); return; }
  const header = rows[hi].map((h, i) => h || `col${i + 1}`);
  say(`Header row ${hi + 1}: ${header.join(' | ')}`);
  const fills = rowFills.slice(hi + 1).filter(Boolean);
  const body = rows.slice(hi + 1).filter((r) => r.some((c) => c !== ''));
  say(`Data rows: ${body.length}`);
  body.slice(0, SHOW).forEach((r, i) => say(`  ${hi + 2 + i}: ${r.map((c) => c.slice(0, 40)).join(' | ')}`));
  const blanks = header.map((h, c) => [h, body.filter((r) => (r[c] ?? '') === '').length]).filter(([, n]) => n > 0);
  if (blanks.length) say(`Blank cells per column: ${blanks.map(([h, n]) => `${h} ${n}`).join(', ')}`);
  const key = header.findIndex((_, c) => body.filter((r) => (r[c] ?? '') !== '').length >= body.length * 0.8 && !/^(brand|category|state|city)/i.test(header[c]));
  if (key >= 0) {
    const seen = {}; body.forEach((r) => { const v = r[key]; if (v) seen[v] = (seen[v] || 0) + 1; });
    const dups = Object.entries(seen).filter(([, n]) => n > 1);
    say(`Key column "${header[key]}": ${Object.keys(seen).length} distinct, ${dups.length} repeated${dups.length ? ` (e.g. ${dups.slice(0, 3).map(([v]) => v).join(', ')})` : ''}`);
  }
  if (fills.length) {
    const by = fills.reduce((m, f) => ((m[f] = (m[f] || 0) + 1), m), {});
    say(`Highlighted rows (fill colour: rows): ${Object.entries(by).map(([k, n]) => `${k}: ${n}`).join(', ')}`);
  }
}

const ext = path.extname(file).toLowerCase();
say(`# ${path.basename(file)} (${(fs.statSync(file).size / 1024).toFixed(1)} KB)`);
if (ext === '.xlsx') {
  const ExcelJS = requireFromTool('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  for (const ws of wb.worksheets) {
    const rows = [], fills = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells = []; for (let c = 1; c <= ws.columnCount; c++) cells.push(txt(row.getCell(c).value));
      rows.push(cells);
      const f = row.getCell(1).fill || row.getCell(2).fill;
      const argb = f?.fgColor?.argb || (f?.fgColor?.theme !== undefined ? `theme${f.fgColor.theme}` : '');
      fills.push(argb && argb !== 'FFFFFFFF' ? argb : '');
    });
    summarise(`Sheet "${ws.name}"${ws.state !== 'visible' ? ' (hidden)' : ''}`, rows, fills);
  }
} else if (ext === '.csv') {
  const recs = readCsv(file);
  const header = recs.length ? Object.keys(recs[0]) : [];
  summarise('CSV', [header, ...recs.map((r) => header.map((h) => txt(r[h])))]);
} else {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  say(`\n${lines.length} lines`); lines.slice(0, SHOW).forEach((l) => say(`  ${l.slice(0, 120)}`));
}
if (opt.out) { fs.mkdirSync(path.dirname(String(opt.out)), { recursive: true }); fs.writeFileSync(String(opt.out), out.join('\n')); console.log(`\nSaved: ${opt.out}`); }
await exit(0);
