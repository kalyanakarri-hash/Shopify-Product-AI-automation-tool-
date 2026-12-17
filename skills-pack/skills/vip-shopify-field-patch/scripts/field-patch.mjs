// Patch product / variant fields on Shopify by SKU, with plan, pilot, per-row log, verify and undo.
// Run from the tool repo root.
//   node <skill-dir>/scripts/field-patch.mjs plan   --in changes.csv --out <work>/patch
//   node <skill-dir>/scripts/field-patch.mjs apply  --out <work>/patch [--only SKU1,SKU2] [--limit 3]
//   node <skill-dir>/scripts/field-patch.mjs verify --out <work>/patch
//   node <skill-dir>/scripts/field-patch.mjs undo   --out <work>/patch [--only SKU1,SKU2]
// changes.csv columns: SKU, Field, Value   (one change per line; Value may be blank to clear)
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, gql, variantsBySku, readCsv, writeCsv, appendCsv, parseArgs, skuSet, istNow, noUserErrors, exit } from './vipops.mjs';

const PRODUCT_FIELDS = ['title', 'descriptionHtml', 'vendor', 'productType', 'tags', 'tags+', 'tags-', 'seo.title', 'seo.description', 'templateSuffix'];
const VARIANT_FIELDS = ['barcode'];
const REFUSED = {
  price: 'vip-client-price-update', compareatprice: 'vip-client-price-update', mrp: 'vip-client-price-update',
  status: 'vip-images-to-live or vip-variant-publish-control', published: 'vip-variant-publish-control',
  inventory: 'nobody: inventory is never written', inventoryquantity: 'nobody: inventory is never written',
  sku: 'nobody: SKUs are keys and are not changed here', handle: 'nobody: handle changes break links and grouping',
};

const { pos: [cmd], opt } = parseArgs();
if (!['plan', 'apply', 'verify', 'undo'].includes(cmd) || !opt.out) {
  console.error('Usage: field-patch.mjs plan --in changes.csv --out <work>/patch | apply|verify|undo --out <work>/patch [--only SKUS] [--limit N]');
  await exit(2);
}
assertToolRepo();
const OUT = String(opt.out);
const PLAN = `${OUT}-plan.csv`, LOG = `${OUT}-log.csv`, VERIFY = `${OUT}-verify.csv`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const PLAN_H = ['SKU', 'Level', 'Target', 'Product', 'Field', 'Type', 'Old', 'New', 'Action', 'Note'];
const LOG_H = ['Time', 'Mode', 'SKU', 'Target', 'Field', 'Type', 'From', 'To', 'Result', 'Error'];

// ---------- field helpers ----------
const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const tagList = (s) => [...new Set(String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean))];
function fieldInfo(raw) {
  const f = String(raw || '').trim();
  const low = f.toLowerCase().replace(/[^a-z+.:-]/g, '');
  if (REFUSED[low]) return { error: `not changed by this skill (use ${REFUSED[low]})` };
  const pf = PRODUCT_FIELDS.find((x) => x.toLowerCase() === f.toLowerCase());
  if (pf) return { level: 'product', field: pf };
  const vf = VARIANT_FIELDS.find((x) => x.toLowerCase() === f.toLowerCase());
  if (vf) return { level: 'variant', field: vf };
  const m = f.match(/^(product|variant):([\w-]+)\.([\w-]+)$/i);
  if (m) return { level: m[1].toLowerCase(), field: `${m[1].toLowerCase()}:${m[2]}.${m[3]}`, ns: m[2], key: m[3] };
  return { error: `unknown field "${f}". Use one of ${[...PRODUCT_FIELDS, ...VARIANT_FIELDS].join(', ')}, product:<namespace>.<key> or variant:<namespace>.<key>` };
}

/** Read current values for [{level, target, field, ns, key}] -> Map("target|field" -> {value, type}). */
async function readCurrent(items) {
  const out = new Map();
  for (const level of ['product', 'variant']) {
    const mine = items.filter((i) => i.level === level);
    if (!mine.length) continue;
    const mfs = [...new Map(mine.filter((i) => i.ns).map((i) => [`${i.ns}.${i.key}`, i])).values()];
    const alias = new Map(mfs.map((m, k) => [`${m.ns}.${m.key}`, `m${k}`]));
    const mfQ = mfs.map((m) => `${alias.get(`${m.ns}.${m.key}`)}: metafield(namespace:${JSON.stringify(m.ns)}, key:${JSON.stringify(m.key)}){ value type }`).join(' ');
    const body = level === 'product'
      ? `... on Product { id title descriptionHtml vendor productType tags templateSuffix seo{ title description } ${mfQ} }`
      : `... on ProductVariant { id barcode ${mfQ} }`;
    const ids = [...new Set(mine.map((i) => i.target))];
    for (let i = 0; i < ids.length; i += 50) {
      const d = await gql(`query($ids:[ID!]!){ nodes(ids:$ids){ ${body} } }`, { ids: ids.slice(i, i + 50) });
      for (const n of d.nodes) {
        if (!n) continue;
        const put = (field, value, type = '') => out.set(`${n.id}|${field}`, { value: value ?? '', type });
        if (level === 'product') {
          put('title', n.title); put('descriptionHtml', n.descriptionHtml); put('vendor', n.vendor);
          put('productType', n.productType); put('templateSuffix', n.templateSuffix);
          const tags = (n.tags || []).join(', ');
          put('tags', tags); put('tags+', tags); put('tags-', tags);
          put('seo.title', n.seo?.title); put('seo.description', n.seo?.description);
        } else put('barcode', n.barcode);
        for (const m of mfs) put(`${level}:${m.ns}.${m.key}`, n[alias.get(`${m.ns}.${m.key}`)]?.value, n[alias.get(`${m.ns}.${m.key}`)]?.type);
      }
    }
  }
  return out;
}

const defCache = new Map();
async function definitionType(level, ns, key) {
  const k = `${level}|${ns}.${key}`;
  if (!defCache.has(k)) {
    const d = await gql('query($o:MetafieldOwnerType!,$ns:String!,$k:String!){ metafieldDefinitions(first:1, ownerType:$o, namespace:$ns, key:$k){ nodes{ type{ name } } } }',
      { o: level === 'product' ? 'PRODUCT' : 'PRODUCTVARIANT', ns, k: key });
    defCache.set(k, d.metafieldDefinitions.nodes[0]?.type?.name || '');
  }
  return defCache.get(k);
}

/** Final value to store, given the requested value and the current one (tags+ / tags- are computed). */
function targetValue(field, requested, current) {
  if (field === 'tags') return tagList(requested).join(', ');
  if (field === 'tags+') return tagList([current, requested].join(',')).join(', ');
  if (field === 'tags-') { const drop = new Set(tagList(requested).map((x) => x.toLowerCase())); return tagList(current).filter((t) => !drop.has(t.toLowerCase())).join(', '); }
  return String(requested ?? '');
}

async function write(row, value) {
  const { Level: level, Target: id, Field: field, Type: type, Product: productId } = row;
  if (field.includes(':')) {
    const [, nk] = field.split(':'); const [ns, key] = [nk.slice(0, nk.indexOf('.')), nk.slice(nk.indexOf('.') + 1)];
    if (value === '') {
      const d = await gql('mutation($m:[MetafieldIdentifierInput!]!){ metafieldsDelete(metafields:$m){ userErrors{ field message } } }', { m: [{ ownerId: id, namespace: ns, key }] });
      return noUserErrors(d.metafieldsDelete, 'metafieldsDelete');
    }
    const d = await gql('mutation($m:[MetafieldsSetInput!]!){ metafieldsSet(metafields:$m){ userErrors{ field message } } }', { m: [{ ownerId: id, namespace: ns, key, type, value }] });
    return noUserErrors(d.metafieldsSet, 'metafieldsSet');
  }
  if (level === 'variant') {
    const d = await gql('mutation($p:ID!,$v:[ProductVariantsBulkInput!]!){ productVariantsBulkUpdate(productId:$p, variants:$v){ userErrors{ field message } } }',
      { p: productId, v: [{ id, [field]: value }] });
    return noUserErrors(d.productVariantsBulkUpdate, 'productVariantsBulkUpdate');
  }
  const input = { id };
  if (field.startsWith('tags')) input.tags = tagList(value);
  else if (field === 'seo.title') input.seo = { title: value };
  else if (field === 'seo.description') input.seo = { description: value };
  else input[field] = value;
  const d = await gql('mutation($p:ProductUpdateInput!){ productUpdate(product:$p){ userErrors{ field message } } }', { p: input });
  return noUserErrors(d.productUpdate, 'productUpdate');
}

// ---------- plan ----------
if (cmd === 'plan') {
  if (!opt.in) { console.error('plan needs --in changes.csv'); await exit(2); }
  const src = readCsv(String(opt.in));
  const get = (r, name) => r[Object.keys(r).find((k) => k.trim().toLowerCase() === name.toLowerCase())] ?? '';
  const asked = src.map((r) => ({ sku: String(get(r, 'SKU')).trim().toUpperCase(), rawField: get(r, 'Field'), value: String(get(r, 'Value')) })).filter((r) => r.sku);
  const found = await variantsBySku(asked.map((a) => a.sku));
  const rows = [];
  for (const a of asked) {
    const info = fieldInfo(a.rawField);
    const base = { SKU: a.sku, Field: info.field || a.rawField, New: a.value, Old: '', Type: '', Level: info.level || '', Target: '', Product: '', Note: '' };
    const v = found[a.sku] || [];
    if (info.error) { rows.push({ ...base, Action: 'BLOCKED', Note: info.error }); continue; }
    if (!v.length) { rows.push({ ...base, Action: 'NOT ON SHOPIFY' }); continue; }
    if (v.length > 1) { rows.push({ ...base, Action: 'DUPLICATE', Note: `${v.length} variants share this SKU; fix that first` }); continue; }
    rows.push({ ...base, ...info, field: info.field, Target: info.level === 'product' ? v[0].product.id : v[0].id, Product: v[0].product.id, _ns: info.ns, _key: info.key });
  }
  const live = rows.filter((r) => !r.Action);
  const cur = await readCurrent(live.map((r) => ({ level: r.Level, target: r.Target, field: r.Field, ns: r._ns, key: r._key })));
  for (const r of live) {
    const c = cur.get(`${r.Target}|${r.Field}`) || { value: '', type: '' };
    r.Old = c.value;
    if (r._ns) {
      r.Type = c.type || await definitionType(r.Level, r._ns, r._key);
      if (!r.Type) { r.Action = 'BLOCKED'; r.Note = 'no metafield definition on the store for this namespace.key; check the vip-metafields-collections skill'; continue; }
    }
    r.New = targetValue(r.Field, r.New, r.Old);
    r.Action = norm(r.New) === norm(r.Old) ? 'SAME' : 'CHANGE';
  }
  // product-level fields asked by several SKUs of one product must agree
  const byTarget = new Map();
  for (const r of rows.filter((x) => x.Level === 'product' && ['CHANGE', 'SAME'].includes(x.Action))) {
    const k = `${r.Target}|${r.Field}`; (byTarget.get(k) || byTarget.set(k, []).get(k)).push(r);
  }
  for (const group of byTarget.values()) {
    if (new Set(group.map((r) => norm(r.New))).size > 1) group.forEach((r) => { r.Action = 'CONFLICT'; r.Note = `SKUs ${group.map((g) => g.SKU).join(', ')} share this product but ask for different values`; });
    else group.slice(1).forEach((r) => { if (r.Action === 'CHANGE') { r.Action = 'SAME PRODUCT'; r.Note = `written once, through ${group[0].SKU}`; } });
  }
  writeCsv(PLAN, PLAN_H, rows.map((r) => PLAN_H.map((h) => r[h] ?? '')));
  const count = rows.reduce((m, r) => ((m[r.Action] = (m[r.Action] || 0) + 1), m), {});
  console.log(`Plan: ${PLAN}`);
  console.log(Object.entries(count).map(([k, n]) => `${k} ${n}`).join(' | '));
  console.log('Nothing was changed.');
  await exit(0);
}

// ---------- apply / verify / undo ----------
if (!fs.existsSync(PLAN)) { console.error(`No plan at ${PLAN}. Run plan first.`); await exit(2); }
const plan = readCsv(PLAN);
const only = skuSet(opt.only);
const log = fs.existsSync(LOG) ? readCsv(LOG) : [];
const lastResult = (r) => [...log].reverse().find((l) => l.Target === r.Target && l.Field === r.Field && ['DONE', 'UNDONE'].includes(l.Result));

if (cmd === 'verify') {
  const todo = plan.filter((r) => r.Action === 'CHANGE');
  const cur = await readCurrent(todo.map((r) => ({ level: r.Level, target: r.Target, field: r.Field, ns: r.Field.includes(':') ? r.Field.split(':')[1].split('.')[0] : '', key: r.Field.includes(':') ? r.Field.split(':')[1].split('.').slice(1).join('.') : '' })));
  const rows = todo.map((r) => { const now = cur.get(`${r.Target}|${r.Field}`)?.value ?? ''; const ok = norm(now) === norm(r.New); return [r.SKU, r.Field, r.New, now, ok ? 'OK' : (norm(now) === norm(r.Old) ? 'NOT CHANGED' : 'DIFFERENT')]; });
  writeCsv(VERIFY, ['SKU', 'Field', 'Expected', 'Now', 'Result'], rows);
  const c = rows.reduce((m, r) => ((m[r[4]] = (m[r[4]] || 0) + 1), m), {});
  console.log(`Verify: ${VERIFY}\n${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(' | ') || 'nothing to verify'}`);
  await exit(0);
}

const undo = cmd === 'undo';
let todo = plan.filter((r) => r.Action === 'CHANGE' && (!only || only.has(r.SKU)));
todo = todo.filter((r) => { const l = lastResult(r); return undo ? l?.Result === 'DONE' : l?.Result !== 'DONE'; });
if (opt.limit) todo = todo.slice(0, Number(opt.limit));
if (!todo.length) { console.log(undo ? 'Nothing to undo.' : 'Nothing left to apply (all CHANGE rows are DONE).'); await exit(0); }
const split = (f) => (f.includes(':') ? { ns: f.split(':')[1].split('.')[0], key: f.split(':')[1].split('.').slice(1).join('.') } : {});
const cur = await readCurrent(todo.map((r) => ({ level: r.Level, target: r.Target, field: r.Field, ...split(r.Field) })));
let ok = 0, bad = 0, skip = 0;
for (const r of todo) {
  const now = cur.get(`${r.Target}|${r.Field}`)?.value ?? '';
  const expectNow = undo ? r.New : r.Old, to = undo ? r.Old : r.New;
  const entry = { Time: istNow(), Mode: cmd, SKU: r.SKU, Target: r.Target, Field: r.Field, Type: r.Type, From: now, To: to };
  if (norm(now) !== norm(expectNow)) {
    skip++; appendCsv(LOG, LOG_H, LOG_H.map((h) => ({ ...entry, Result: 'SKIPPED', Error: 'changed on Shopify since the plan; re-run plan' })[h] ?? ''));
    continue;
  }
  try {
    await write(r, to);
    ok++; appendCsv(LOG, LOG_H, LOG_H.map((h) => ({ ...entry, Result: undo ? 'UNDONE' : 'DONE', Error: '' })[h] ?? ''));
  } catch (e) {
    bad++; appendCsv(LOG, LOG_H, LOG_H.map((h) => ({ ...entry, Result: 'FAILED', Error: e.message.slice(0, 300) })[h] ?? ''));
  }
}
console.log(`${undo ? 'Undo' : 'Apply'}: ${ok} ${undo ? 'undone' : 'done'}, ${bad} failed, ${skip} skipped (changed since plan). Log: ${LOG}`);
await exit(bad ? 1 : 0);
