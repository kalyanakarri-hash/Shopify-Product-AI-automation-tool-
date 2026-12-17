// Offline smoke test for the pack. Reads and writes nothing outside the OS temp folder; no Shopify, no Google.
//   node tools/test-offline.mjs
// 1. every script parses  2. extract.py writes its source record and flags repeated EANs
// 3. the 0.6.0 safeguards are still wired in (a revert of one would fail here)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0;
const ok = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : `  ${detail}`}`); if (!cond) fail++; };

// 1. syntax
const scripts = fs.readdirSync(path.join(root, 'skills')).flatMap((s) => {
  const d = path.join(root, 'skills', s, 'scripts');
  return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.mjs')).map((f) => path.join(d, f)) : [];
});
for (const f of scripts) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); ok(`parses ${path.relative(root, f)}`, true); }
  catch (e) { ok(`parses ${path.relative(root, f)}`, false, String(e.stderr || e).slice(0, 120)); }
}

// 2. extract.py on a generated workbook (needs python + openpyxl)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vip-pack-test-'));
const xlsx = path.join(tmp, 't.xlsx'), plan = path.join(tmp, 'plan.csv');
const py = ['python', 'python3'].find((c) => { try { execFileSync(c, ['-I', '-c', 'import openpyxl'], { stdio: 'pipe' }); return true; } catch { return false; } });
if (!py) console.log('SKIP  extract.py test (python with openpyxl not found)');
else {
  execFileSync(py, ['-I', '-c', `
import openpyxl
from openpyxl.styles import PatternFill
wb = openpyxl.Workbook(); ws = wb.active
ws.append([]); ws.append([]); ws.append(["Seller SKU","EAN","MRP","Disc","Price"])
for r in [("AAA111","890",1000,0.4,600),("BBB222","890",2000,0.4,1200),("CCC333","891",500,0.4,300)]: ws.append(list(r))
for r in (4,5):
    for c in ws[r]: c.fill = PatternFill("solid", fgColor="FF92D050")
wb.save(r"${xlsx.replace(/\\/g, '/')}")`], { stdio: 'pipe' });
  execFileSync(py, ['-I', path.join(root, 'skills', 'vip-client-price-update', 'scripts', 'extract.py'), 'extract', xlsx, '--fill', 'rgb:FF92D050', '--sku', 'A', '--mrp', 'C', '--price', 'E', '--discount', 'D', '--ean', 'B', '--header-row', '3', '--exceptions', 'bbb222', '--out', plan], { stdio: 'pipe' });
  const csv = fs.readFileSync(plan, 'utf8'), meta = JSON.parse(fs.readFileSync(`${plan}.meta.json`, 'utf8'));
  ok('extract: only the 2 highlighted rows', csv.trim().split(/\r?\n/).length === 3);
  ok('extract: repeated EAN flagged on both rows', (csv.match(/EAN repeated/g) || []).length === 2);
  ok('extract: meta has sha256, sheet and exceptions', /^[0-9a-f]{64}$/.test(meta.source_sha256) && meta.sheet === 'Sheet' && meta.approved_exceptions[0] === 'BBB222');
}
fs.rmSync(tmp, { recursive: true, force: true });

// 3. safeguards still wired in
const has = (rel, text) => fs.readFileSync(path.join(root, rel), 'utf8').includes(text);
ok('images-to-live: sibling preflight', has('skills/vip-images-to-live/scripts/images-to-live.mjs', 'async function preflight'));
ok('images-to-live: sheet-pending resume', has('skills/vip-images-to-live/scripts/images-to-live.mjs', 'SHEET_PENDING'));
ok('images-to-live: unknown visibility stops', has('skills/vip-images-to-live/scripts/images-to-live.mjs', 'UNKNOWN VISIBILITY'));
ok('price-update: --retry only mismatches', has('skills/vip-client-price-update/scripts/shopify-price.mjs', "r.Check === 'MISMATCH'"));
ok('price-update: queue-check exists', has('skills/vip-client-price-update/scripts/shopify-price.mjs', 'queue-check'));
ok('onboarding: Upload needs --guard', has('skills/vip-new-sku-onboarding/scripts/master-rows.mjs', '--set Upload needs --guard'));
ok('onboarding: new colour of existing product blocked', has('skills/vip-new-sku-onboarding/scripts/onboard-check.mjs', 'NEW COLOUR OF AN EXISTING PRODUCT'));
ok('backfill: Last Updated is recorded in the snapshot', has('skills/vip-master-sheet-backfill/scripts/backfill.mjs', "Column: 'Last Updated'"));
ok('backfill: before-snapshot written first', has('skills/vip-master-sheet-backfill/scripts/backfill.mjs', 'backfill-before.csv') || has('skills/vip-master-sheet-backfill/scripts/backfill.mjs', '-before.csv'));

console.log(fail ? `\n${fail} FAILED` : '\nAll offline checks passed.');
process.exit(fail ? 1 : 0);
