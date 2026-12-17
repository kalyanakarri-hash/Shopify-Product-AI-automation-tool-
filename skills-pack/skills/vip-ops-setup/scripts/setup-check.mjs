// Read-only setup check for the vip-* skills. Changes nothing; never prints a key or token.
// Run from the tool repo root:
//   node <skill-dir>/scripts/setup-check.mjs            full check, including one read from Shopify and the sheet
//   node <skill-dir>/scripts/setup-check.mjs --offline  skip the network reads
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, SHEET_ID, BRAND_TABS, env, envSources, gql, googleKey, readTabs, parseArgs, exit } from './vipops.mjs';

const { opt } = parseArgs();
const rows = [];   // [area, item, result, detail, fix]
const add = (area, item, ok, detail, fix = '') => rows.push([area, item, ok, detail, ok === 'OK' ? '' : fix]);

// ---- 1. computer ----
const major = Number(process.versions.node.split('.')[0]);
add('Computer', 'Node.js', major >= 18 ? 'OK' : 'FAIL', `v${process.versions.node}`, 'Install Node.js 18 or newer from nodejs.org.');
let py = '';
for (const cmd of ['python', 'python3']) {
  try { execFileSync(cmd, ['-I', '-c', 'import openpyxl'], { stdio: 'pipe' }); py = cmd; break; } catch (e) { if (e.code !== 'ENOENT') py = py || `${cmd} (no openpyxl)`; }
}
add('Computer', 'Python + openpyxl', py && !py.includes('no openpyxl') ? 'OK' : 'FAIL', py || 'python not found',
  py ? 'Run: pip install openpyxl' : 'Install Python 3 from python.org, then run: pip install openpyxl');

// ---- 2. tool repo ----
const isTool = fs.existsSync(path.join(ROOT, 'package.json')) && fs.existsSync(path.join(ROOT, 'server')) && fs.existsSync(path.join(ROOT, 'client'));
add('Tool repo', 'Working folder', isTool ? 'OK' : 'FAIL', ROOT, 'Open the terminal or agent in the Shopify automation tool\'s folder and run again.');
for (const mod of ['googleapis', 'exceljs']) {
  const ok = fs.existsSync(path.join(ROOT, 'node_modules', mod));
  add('Tool repo', `package ${mod}`, ok ? 'OK' : 'FAIL', ok ? 'installed' : 'missing', 'In the tool folder run: npm install');
}
let envIgnored = 'unknown';
try { execFileSync('git', ['check-ignore', '-q', '.env'], { cwd: ROOT, stdio: 'pipe' }); envIgnored = 'yes'; } catch (e) { if (e.status === 1) envIgnored = 'no'; }
add('Tool repo', '.env kept out of git', envIgnored === 'no' ? 'FAIL' : 'OK', envIgnored === 'yes' ? 'ignored by git' : envIgnored,
  'Add a line ".env" to the tool repo\'s .gitignore so keys are never committed.');

// ---- 3. installed skills ----
const want = ['vip-ops-core', 'vip-ops-setup', 'vip-client-price-update', 'vip-sku-status-audit', 'vip-new-sku-onboarding',
  'vip-shopify-field-patch', 'vip-master-sheet-backfill', 'vip-variant-publish-control', 'vip-images-to-live', 'vip-daily-product-update-report', 'vip-session-handover', 'vip-slack-task-intake'];
for (const [agent, dir] of [['Claude Code', '.claude/skills'], ['Codex / Antigravity', '.agents/skills']]) {
  const missing = want.filter((s) => !fs.existsSync(path.join(ROOT, dir, s, 'SKILL.md')));
  add('Skills', agent, missing.length ? 'MISSING' : 'OK', missing.length ? `missing: ${missing.join(', ')}` : `${want.length} vip-* skills found`,
    'Install the pack: see "Install" in skills-pack/README.md (npx skills add ./skills-pack ...).');
}

// installed copies versus the pack source (read only): a stale install means old rules are being followed
const srcDir = path.join(ROOT, 'skills-pack', 'skills');
if (fs.existsSync(srcDir)) {
  for (const [agent, dir] of [['Claude Code', '.claude/skills'], ['Codex / Antigravity', '.agents/skills']]) {
    const stale = want.filter((s) => {
      const a = path.join(srcDir, s, 'SKILL.md'), b = path.join(ROOT, dir, s, 'SKILL.md');
      return fs.existsSync(a) && fs.existsSync(b) && fs.readFileSync(a, 'utf8').replace(/\r\n/g, '\n') !== fs.readFileSync(b, 'utf8').replace(/\r\n/g, '\n');
    });
    add('Skills', `${agent} up to date`, stale.length ? 'WARN' : 'OK', stale.length ? `older than skills-pack/: ${stale.join(', ')}` : 'matches skills-pack/',
      'Re-run the install command from the repo AGENTS.md (npx skills add ./skills-pack ...).');
  }
}

// tool state the price and upload skills must respect (read only; the saved value may lag a running server)
let poll = 'unknown';
try { poll = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'runtime', 'state.json'), 'utf8')).autoPollEnabled ? 'ON' : 'OFF'; } catch { /* keep unknown */ }
add('Tool state', 'Auto-Poll (as saved)', poll === 'ON' ? 'WARN' : 'INFO', poll,
  'Auto-Poll is ON: rows set to Upload or Price Update run on their own. Pause it on the tool\'s Pipeline page before queueing a batch, and put it back afterwards. Confirm on that page: this is the saved value.');

// ---- 4. Shopify settings (names and sources only) ----
const e = env(), src = envSources();
const required = { SHOPIFY_STORE_DOMAIN: true, SHOPIFY_ADMIN_ACCESS_TOKEN: true, SHOPIFY_API_VERSION: false, SHOPIFY_STOREFRONT_URL: false, SHOPIFY_ONLINE_STORE_PUBLICATION_ID: false };
for (const [k, req] of Object.entries(required)) {
  add('Shopify settings', k, e[k] ? 'OK' : req ? 'MISSING' : 'OPTIONAL', e[k] ? `set (from ${src[k]})` : 'not set',
    req ? 'See "Setting the keys" in the vip-ops-setup skill. The user sets it; the agent never does.'
      : k === 'SHOPIFY_ONLINE_STORE_PUBLICATION_ID' ? 'Needed by vip-images-to-live: without it, online-store visibility is unknown and nothing goes live. The user sets it.'
        : 'Optional: product URLs / online-store check need it.');
}

// ---- 5. Google key ----
const g = googleKey();
add('Google Sheets', 'Service account key', g.key ? 'OK' : 'MISSING', g.key ? `found (from ${g.source}), account ${g.key.client_email || '?'}` : 'not found',
  'Paste the key in the tool\'s Store & Sheet Setup, or point VIP_OPS_GOOGLE_KEY_FILE at the JSON file (see the skill).');

// ---- 6. live reads (read only) ----
if (!opt.offline) {
  if (e.SHOPIFY_STORE_DOMAIN && e.SHOPIFY_ADMIN_ACCESS_TOKEN) {
    try {
      const d = await gql('{ shop { name myshopifyDomain } }');
      add('Shopify access', 'Read test', 'OK', `connected to "${d.shop.name}" (${d.shop.myshopifyDomain})`);
    } catch (err) {
      const m = err.message;
      const fix = /IP address/.test(m) ? 'Ask the store admin to allow this network\'s IP in the Shopify app, or use an allowed network.'
        : /token/i.test(m) ? 'The token is wrong or revoked: create a new Admin API token and set it again.'
          : 'Check the store domain and the network.';
      add('Shopify access', 'Read test', 'FAIL', m.replace(/ Nothing was changed\.$/, ''), fix);
    }
  } else add('Shopify access', 'Read test', 'SKIPPED', 'Shopify settings missing');

  if (g.key) {
    try {
      const tabs = await readTabs();
      const bad = BRAND_TABS.filter((t) => !tabs[t].has('Seller SKU'));
      add('Google Sheets', 'Master sheet read', bad.length ? 'FAIL' : 'OK',
        bad.length ? `tabs without a Seller SKU header: ${bad.join(', ')}` : `${BRAND_TABS.length} brand tabs read (${BRAND_TABS.map((t) => `${t} ${Math.max(tabs[t].rows.length - 1, 0)}`).join(', ')})`,
        'Check the tab names and header row in the master sheet.');
    } catch (err) {
      add('Google Sheets', 'Master sheet read', 'FAIL', err.message.slice(0, 160),
        `Share the sheet (id ${SHEET_ID}) with ${g.key.client_email || 'the service account'} as Editor.`);
    }
  } else add('Google Sheets', 'Master sheet read', 'SKIPPED', 'no key');
}

// ---- report ----
const w = [16, 36, 9];
console.log(['Area'.padEnd(w[0]), 'Item'.padEnd(w[1]), 'Result'.padEnd(w[2]), 'Detail'].join(' '));
for (const r of rows) console.log([r[0].padEnd(w[0]), r[1].padEnd(w[1]), r[2].padEnd(w[2]), r[3]].join(' '));
const todo = rows.filter((r) => ['FAIL', 'MISSING'].includes(r[2]));
const warn = rows.filter((r) => r[2] === 'WARN');
console.log(todo.length ? `\nTo do (${todo.length}):` : '\nAll required checks passed. Nothing was changed.');
todo.forEach((r, i) => console.log(`${i + 1}. ${r[1]}: ${r[4]}`));
if (warn.length) { console.log(`\nWarnings (${warn.length}, do not fail the check):`); warn.forEach((r, i) => console.log(`${i + 1}. ${r[1]}: ${r[4]}`)); }
await exit(todo.length ? 1 : 0);
