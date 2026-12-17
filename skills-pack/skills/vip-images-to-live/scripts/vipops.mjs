// vipops.mjs: shared helpers for every vip-ops skill script.
// SOURCE OF TRUTH is skills-pack/shared/vipops.mjs in the automation repo. Each skill keeps an identical copy in its
// scripts/ folder (skills are installed one folder at a time). Edit the shared file, then run
// `node tools/sync-shared.mjs`; `node tools/check.mjs` fails if a copy differs.
//
// All scripts run from the ROOT OF THE SHOPIFY AUTOMATION TOOL REPO (for its node_modules: googleapis, exceljs).
//
// Keys are only READ, never written or printed. First place that has a value wins:
//   Shopify  SHOPIFY_STORE_DOMAIN, SHOPIFY_ADMIN_ACCESS_TOKEN, SHOPIFY_API_VERSION, SHOPIFY_STOREFRONT_URL,
//            SHOPIFY_ONLINE_STORE_PUBLICATION_ID
//            1. environment variables   2. the file named by VIP_OPS_ENV (.env format)   3. the tool repo's .env
//   Google   1. VIP_OPS_GOOGLE_KEY_FILE (service account JSON)   2. GOOGLE_APPLICATION_CREDENTIALS
//            3. the key saved in the tool's Store & Sheet Setup (data/runtime/state.json)
// `vip-ops-setup` checks all of this without changing anything.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const ROOT = process.cwd();
export const SHEET_ID = '1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg';   // VIP D2C - Productsheet
export const BRAND_TABS = ['VIP', 'ALFA', 'Skybags', 'Aristocrat', 'Caprese', 'Savoy Paris'];

export function assertToolRepo() {
  if (!fs.existsSync(path.join(ROOT, 'package.json')) || !fs.existsSync(path.join(ROOT, 'node_modules'))) {
    console.error(`Run this from the Shopify automation tool's repo root (with node_modules installed). cwd: ${ROOT}`);
    process.exit(2);
  }
}

export const requireFromTool = createRequire(path.join(ROOT, 'package.json'));

// ---------- env ----------
export const SHOPIFY_KEYS = ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_ADMIN_ACCESS_TOKEN', 'SHOPIFY_API_VERSION', 'SHOPIFY_STOREFRONT_URL', 'SHOPIFY_ONLINE_STORE_PUBLICATION_ID'];
const readEnvFile = (p) => (p && fs.existsSync(p) ? Object.fromEntries(fs.readFileSync(p, 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_][A-Z0-9_]*=/.test(l))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; })) : {});
let envCache, sourceCache;
/** Shopify settings, plus where each one came from (for vip-ops-setup). Values are never printed. */
export function env() {
  if (envCache) return envCache;
  const layers = [
    ['environment variable', process.env],
    [`VIP_OPS_ENV file (${process.env.VIP_OPS_ENV || 'not set'})`, readEnvFile(process.env.VIP_OPS_ENV)],
    ['tool repo .env', readEnvFile(path.join(ROOT, '.env'))],
  ];
  envCache = {}; sourceCache = {};
  for (const k of SHOPIFY_KEYS) {
    const hit = layers.find(([, vals]) => vals[k] && String(vals[k]).trim());
    if (hit) { envCache[k] = String(hit[1][k]).trim(); sourceCache[k] = hit[0]; }
  }
  return envCache;
}
export function envSources() { env(); return sourceCache; }
function needShopify() {
  const e = env();
  const missing = ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_ADMIN_ACCESS_TOKEN'].filter((k) => !e[k]);
  if (missing.length) throw new Error(`Shopify is not set up (missing ${missing.join(', ')}). Run the vip-ops-setup skill's check to see what is needed. Nothing was changed.`);
  return e;
}
export const storefront = () => (env().SHOPIFY_STOREFRONT_URL || '').replace(/\/$/, '');

// ---------- Shopify Admin GraphQL ----------
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
/** Admin GraphQL. opts.version overrides the API version for one call (variant publishing needs 2026-07+). */
export async function gql(query, variables = {}, opts = {}) {
  const e = needShopify();
  const domain = e.SHOPIFY_STORE_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const ver = opts.version || e.SHOPIFY_API_VERSION || '2025-01';
  for (let a = 0; a < 6; a++) {
    const r = await fetch(`https://${domain}/admin/api/${ver}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': e.SHOPIFY_ADMIN_ACCESS_TOKEN },
      body: JSON.stringify({ query, variables }),
    });
    if (r.status === 429 || r.status >= 500) { await sleep(2000 * (a + 1)); continue; }
    const j = await r.json();
    if (j.errors && JSON.stringify(j.errors).includes('THROTTLED')) { await sleep(2000 * (a + 1)); continue; }
    if (j.errors) {
      const msg = JSON.stringify(j.errors);
      const ip = msg.match(/requests from ([\d.:a-f]+)/i);
      if (ip) throw new Error(`Shopify blocked this computer's IP address (${ip[1].replace(/\.$/, '')}). The store's API app only allows listed IPs. `
        + 'Ask the store admin to add this IP to the app\'s allowed list, or run from an allowed network. Nothing was changed.');
      if (r.status === 401 || /invalid api key|access token/i.test(msg)) throw new Error('Shopify rejected the Admin API token in .env (SHOPIFY_ADMIN_ACCESS_TOKEN). Nothing was changed.');
      throw new Error(msg);
    }
    return j.data;
  }
  throw new Error('Shopify kept throttling; try again in a minute');
}

const pubId = () => env().SHOPIFY_ONLINE_STORE_PUBLICATION_ID || '';
/** Online Store publication id; throws a plain message when it is not set. */
export function onlineStorePub() {
  const id = pubId();
  if (!id) throw new Error('SHOPIFY_ONLINE_STORE_PUBLICATION_ID is not set, so the Online Store cannot be checked. Run the vip-ops-setup skill\'s check. Nothing was changed.');
  return id;
}
/** Throws if a mutation returned userErrors. */
export function noUserErrors(res, what) {
  const errs = res?.userErrors || [];
  if (errs.length) throw new Error(`${what}: ${errs.map((x) => `${(x.field || []).join('.')} ${x.message}`.trim()).join('; ')}`);
  return res;
}
const VARIANT_FIELDS = (withPub) => `id sku price compareAtPrice barcode
  product{ id title status handle totalVariants
    media(first:1){ edges{ node{ id } } }
    ${withPub ? 'publishedOnPublication(publicationId:$pub)' : ''} }`;

/** SKU (upper case) -> array of matching variants. Exact SKU match only. Batches of 40. */
export async function variantsBySku(skus) {
  const want = [...new Set(skus.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
  const withPub = Boolean(pubId());
  const found = {};
  for (let i = 0; i < want.length; i += 40) {
    const q = want.slice(i, i + 40).map((s) => `sku:"${s}"`).join(' OR ');
    const d = await gql(`query($q:String!${withPub ? ',$pub:ID!' : ''}){productVariants(first:250,query:$q){edges{node{${VARIANT_FIELDS(withPub)}}}}}`,
      withPub ? { q, pub: pubId() } : { q });
    for (const { node } of d.productVariants.edges) {
      const k = (node.sku || '').toUpperCase();
      if (want.includes(k)) (found[k] ??= []).push(node);
    }
  }
  return found;
}

/** handle -> { id, status, title, handle } for handles that already exist on the store, in any status.
 *  A Shopify-suffixed handle (handle-1, handle-2) counts as the same style. Throws if the lookup fails, so callers must stop. */
export async function productsByHandle(handles) {
  const want = [...new Set(handles.map((h) => String(h || '').trim().toLowerCase()).filter(Boolean))];
  const found = {};
  for (let i = 0; i < want.length; i += 20) {
    const chunk = want.slice(i, i + 20);
    const d = await gql(`query{ ${chunk.map((h, j) => `h${j}: products(first:5, query:${JSON.stringify(`handle:${h}*`)}){ nodes{ id status title handle } }`).join(' ')} }`);
    chunk.forEach((h, j) => {
      if (!d[`h${j}`]) throw new Error('Shopify handle lookup returned no result');
      const hit = d[`h${j}`].nodes.find((n) => n.handle === h || new RegExp(`^${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`).test(n.handle));
      if (hit) found[h] = hit;
    });
  }
  return found;
}

export const productUrl = (v) => (v && v.product.status === 'ACTIVE' && storefront() ? `${storefront()}/products/${v.product.handle}` : '');

// ---------- CSV ----------
export function readCsv(p) {
  const text = fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const [h, ...body] = rows.filter((r) => r.some((x) => x !== ''));
  return body.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
}
const cell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csvLine = (arr) => arr.map(cell).join(',');
export function writeCsv(p, header, rows) {
  fs.mkdirSync(path.dirname(path.resolve(p)), { recursive: true });
  fs.writeFileSync(p, [csvLine(header), ...rows.map(csvLine)].join('\n') + '\n');
}
/** Append one row right away (logs survive a stopped run). */
export function appendCsv(p, header, row) {
  if (!fs.existsSync(p)) { fs.mkdirSync(path.dirname(path.resolve(p)), { recursive: true }); fs.writeFileSync(p, csvLine(header) + '\n'); }
  fs.appendFileSync(p, csvLine(row) + '\n');
}

// ---------- args ----------
export function parseArgs(argv = process.argv.slice(2)) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const nxt = argv[i + 1]; if (nxt === undefined || nxt.startsWith('--')) opt[k] = true; else { opt[k] = nxt; i++; } }
    else pos.push(a);
  }
  return { pos, opt };
}
/** "--only A,B;C" -> Set of upper-case SKUs (commas or semicolons). */
export const skuSet = (s) => (s && s !== true ? new Set(String(s).toUpperCase().split(/[;,\s]+/).filter(Boolean)) : null);

// ---------- money / time ----------
export const money = (n) => (Math.round(Number(n) * 100) / 100).toFixed(2);
export const same = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) < 0.005;
export const istNow = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
export const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const colLetter = (i) => { let n = i + 1, s = ''; while (n) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };

// ---------- Google Sheets (master sheet) ----------
let sheetsApi;
export function sheets(write = false) {
  if (sheetsApi && (!write || sheetsApi.write)) return sheetsApi.api;
  const { google } = requireFromTool('googleapis');
  const { key } = googleKey();
  if (!key) throw new Error('Google Sheets is not set up (no service account key found). Run the vip-ops-setup skill\'s check. Nothing was changed.');
  const scope = write ? 'https://www.googleapis.com/auth/spreadsheets' : 'https://www.googleapis.com/auth/spreadsheets.readonly';
  const api = google.sheets({ version: 'v4', auth: new google.auth.GoogleAuth({ credentials: key, scopes: [scope] }) });
  sheetsApi = { api, write };
  return api;
}

/** Google service account key and where it came from. Never printed. */
export function googleKey() {
  const fromFile = (p, src) => { try { return p && fs.existsSync(p) ? { key: JSON.parse(fs.readFileSync(p, 'utf8')), source: src } : null; } catch { return null; } };
  return fromFile(process.env.VIP_OPS_GOOGLE_KEY_FILE, 'VIP_OPS_GOOGLE_KEY_FILE')
    || fromFile(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'GOOGLE_APPLICATION_CREDENTIALS')
    || (() => {
      try {
        const st = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'runtime', 'state.json'), 'utf8'));
        const j = st?.storeConnection?.googleServiceAccountJson;
        return j ? { key: JSON.parse(j), source: 'tool Store & Sheet Setup (data/runtime/state.json)' } : { key: null, source: '' };
      } catch { return { key: null, source: '' }; }
    })();
}

/** Read whole brand tabs in ONE call (Sheets read quota is 60/min).
 *  Returns { [tab]: { header: string[], col(name)->index, rows: any[][] (rows[0] = sheet row 1) } } */
export async function readTabs(tabs = BRAND_TABS) {
  const r = await sheets().spreadsheets.values.batchGet({
    spreadsheetId: SHEET_ID, ranges: tabs.map((t) => `'${t}'!A1:CZ`), valueRenderOption: 'UNFORMATTED_VALUE',
  });
  const out = {};
  r.data.valueRanges.forEach((vr, i) => {
    const rows = vr.values || [[]];
    const header = (rows[0] || []).map((h) => String(h).trim());
    const lower = header.map((h) => h.toLowerCase());
    out[tabs[i]] = {
      header, rows,
      col(name) { const k = lower.indexOf(name.toLowerCase()); if (k < 0) throw new Error(`header "${name}" not found in tab ${tabs[i]}`); return k; },
      has(name) { return lower.includes(name.toLowerCase()); },
    };
  });
  return out;
}

/** SKU (upper) -> [{ tab, row (1-based), values }] across the given tabs. */
export function indexBySku(tabsData) {
  const idx = {};
  for (const [tab, t] of Object.entries(tabsData)) {
    if (!t.has('Seller SKU')) continue;
    const c = t.col('Seller SKU');
    t.rows.slice(1).forEach((r, i) => {
      const s = String(r[c] ?? '').trim().toUpperCase();
      if (s) (idx[s] ??= []).push({ tab, row: i + 2, values: r });
    });
  }
  return idx;
}

/** Write [{range, values}] in batches of 500 (USER_ENTERED). */
export async function writeRanges(data) {
  const api = sheets(true);
  for (let i = 0; i < data.length; i += 500) {
    await api.spreadsheets.values.batchUpdate({ spreadsheetId: SHEET_ID, requestBody: { valueInputOption: 'USER_ENTERED', data: data.slice(i, i + 500) } });
  }
}

/** Exit without the Node-on-Windows crash ("Assertion failed ... async.c") that process.exit() can cause
 *  while network sockets are still closing. Use: await exit(1). */
export async function exit(code = 0) {
  process.exitCode = code;
  await new Promise((r) => setTimeout(r, 100));
  process.exit(code);
}

// Any error not caught by a script: print one plain line (no stack) and exit cleanly.
for (const ev of ['uncaughtException', 'unhandledRejection']) {
  process.on(ev, async (e) => { console.error(`ERROR: ${e?.message ?? e}`); await exit(1); });
}
