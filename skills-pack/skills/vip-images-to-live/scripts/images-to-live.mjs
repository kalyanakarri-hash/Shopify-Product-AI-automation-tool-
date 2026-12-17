// From images to live: readiness check per SKU, queue "Image Upload" rows for the tool, and take ready Draft products live.
// Run from the tool repo root.
//   node <skill-dir>/scripts/images-to-live.mjs check  --skus A,B | --file skus.txt  --out <work>/live [--min-images 3]
//   node <skill-dir>/scripts/images-to-live.mjs queue  --out <work>/live [--only A,B] [--apply]
//   node <skill-dir>/scripts/images-to-live.mjs golive --out <work>/live [--only A,B] [--limit 3] [--apply]
//   node <skill-dir>/scripts/images-to-live.mjs undo   --out <work>/live [--apply]
import fs from 'node:fs';
import path from 'node:path';
import { assertToolRepo, gql, variantsBySku, onlineStorePub, noUserErrors, storefront, readTabs, indexBySku, writeRanges, readCsv, writeCsv, appendCsv,
  parseArgs, skuSet, istNow, colLetter, exit } from './vipops.mjs';

const { pos: [cmd], opt } = parseArgs();
if (!['check', 'queue', 'golive', 'undo'].includes(cmd) || !opt.out) {
  console.error('Usage: images-to-live.mjs check --skus A,B (or --file) --out <work>/live [--min-images N] | queue|golive|undo --out <work>/live [--only] [--limit N] [--apply]');
  await exit(2);
}
assertToolRepo();
const OUT = String(opt.out), CHECK = `${OUT}-check.csv`, LOG = `${OUT}-log.csv`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const LOG_H = ['Time', 'Action', 'SKU', 'Product', 'Tab', 'Row', 'Before', 'After', 'Result', 'Error'];
const BLOCK_STATUS = ['not to take', 'dont upload', "don't upload"];
const CHECK_H = ['SKU', 'Verdict', 'Next', 'Title', 'Product', 'Colours', 'Shopify status', 'On store', 'Images', 'Image size issues', 'Sheet', 'Automation Status', 'Image link', 'Description', 'MRP', 'LP', 'Notes'];

async function media(productIds) {
  const out = {};
  for (let i = 0; i < productIds.length; i += 25) {
    const d = await gql('query($ids:[ID!]!){ nodes(ids:$ids){ ... on Product { id descriptionHtml media(first:30){ pageInfo{ hasNextPage } nodes{ mediaContentType ... on MediaImage { image{ width height } } } } } } }', { ids: productIds.slice(i, i + 25) });
    for (const n of d.nodes) if (n) out[n.id] = n;
  }
  return out;
}

// ---------- check ----------
if (cmd === 'check') {
  const list = opt.skus ? [...skuSet(opt.skus)] : opt.file
    ? [...new Set(fs.readFileSync(String(opt.file), 'utf8').split(/\r?\n/).map((l) => (l.match(/\b[A-Z][A-Z0-9]{5,}\b/) || [''])[0]).filter(Boolean))] : [];
  if (!list.length) { console.error('Give --skus A,B or --file skus.txt'); await exit(2); }
  const minImages = Number(opt['min-images'] || 3);
  const found = await variantsBySku(list);
  const tabs = await readTabs();
  const idx = indexBySku(tabs);
  const m = await media([...new Set(Object.values(found).flat().map((v) => v.product.id))]);
  const val = (h, name) => (h && tabs[h.tab].has(name) ? String(h.values[tabs[h.tab].col(name)] ?? '').trim() : '');
  // sheet rows of every SKU on the same product (to respect client "keep in Draft" on sibling colours)
  const rows = list.map((sku) => {
    const v = found[sku] || [], hits = idx[sku] || [], h = hits[0];
    const r = { SKU: sku, Sheet: hits.map((x) => `${x.tab}!${x.row}`).join(' ') || 'not in sheet', 'Automation Status': val(h, 'Automation Status'),
      'Image link': val(h, 'Raw Image Links (Drive / OneDrive)') || val(h, 'D2C Image Link (Client)') ? 'yes' : 'no',
      MRP: val(h, 'MRP'), LP: val(h, 'LP'), Notes: [] };
    if (hits.length > 1) r.Notes.push('SKU is in the sheet more than once');
    const reason = val(h, 'Reason');
    if (!v.length) return { ...r, Verdict: 'NOT ON SHOPIFY', Next: 'create it with vip-new-sku-onboarding (Upload)' };
    if (v.length > 1) return { ...r, Verdict: 'DUPLICATE', Next: 'two products share this SKU; the user picks one to keep' };
    const x = v[0], p = x.product, mm = m[p.id] || { media: { nodes: [] } };
    const imgs = mm.media.nodes.filter((n) => n.mediaContentType === 'IMAGE');
    const badSize = imgs.filter((n) => n.image && (n.image.width < 1920 || n.image.height < 2400 || Math.abs(n.image.width / n.image.height - 0.8) > 0.01)).length;
    const desc = String(mm.descriptionHtml || '').replace(/<[^>]+>/g, '').trim() ? 'yes' : 'no';
    Object.assign(r, { Title: p.title, Product: p.id, Colours: p.totalVariants, 'Shopify status': p.status, 'On store': p.publishedOnPublication === undefined ? '?' : p.publishedOnPublication ? 'yes' : 'no',
      Images: imgs.length, 'Image size issues': badSize, Description: desc });
    if (mm.media.pageInfo?.hasNextPage) r.Notes.push('more than 30 media items; only the first 30 were counted and size-checked');
    if (badSize) r.Notes.push(`${badSize} image(s) not 1920x2400 (4:5); see pdp-image-processing`);
    if (desc === 'no') r.Notes.push('no description');
    if (!(Number(x.price) > 0)) r.Notes.push('no price on Shopify');
    const blocked = BLOCK_STATUS.includes(r['Automation Status'].toLowerCase()) || /keep|kept|do not activate|draft on client/i.test(reason);
    if (blocked) return { ...r, Verdict: 'BLOCKED', Next: `sheet says "${r['Automation Status']}"${reason ? ` (${reason})` : ''}; ask the user before any change` };
    if (r['On store'] === '?') return { ...r, Verdict: 'UNKNOWN VISIBILITY', Next: 'online store visibility could not be read (publication id missing); run the vip-ops-setup check. Do not queue or go live' };
    const live = p.status === 'ACTIVE' && r['On store'] === 'yes';
    if (live && imgs.length) return { ...r, Verdict: 'LIVE', Next: imgs.length < minImages ? `only ${imgs.length} image(s); queue Image Upload if more exist` : '' };
    if (!imgs.length || imgs.length < minImages) {
      if (r['Image link'] === 'yes') return { ...r, Verdict: 'QUEUE IMAGE UPLOAD', Next: 'set Automation Status to Image Upload; the tool fetches the images, checks them and takes the product live' };
      return { ...r, Verdict: imgs.length ? 'FEW IMAGES' : 'NEEDS IMAGES', Next: 'no image link in the sheet; ask the client for images' };
    }
    if (desc === 'no' || !(Number(x.price) > 0)) return { ...r, Verdict: 'NOT READY', Next: 'fix the description / price first' };
    return { ...r, Verdict: 'READY TO GO LIVE', Next: 'golive' };
  });
  writeCsv(CHECK, CHECK_H, rows.map((r) => CHECK_H.map((h) => (h === 'Notes' ? r.Notes.join('; ') : r[h] ?? ''))));
  const c = rows.reduce((a, r) => ((a[r.Verdict] = (a[r.Verdict] || 0) + 1), a), {});
  rows.forEach((r, i) => console.log(`${i + 1}. ${r.SKU} - ${r.Title || ''} - ${r.Verdict}${r.Next ? `: ${r.Next}` : ''}${r.Notes.length ? ` [${r.Notes.join('; ')}]` : ''}`));
  console.log(`\n${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(' | ')}\nTable: ${CHECK}. Nothing was changed.`);
  await exit(0);
}

// ---------- shared for queue / golive / undo ----------
if (!fs.existsSync(CHECK) && cmd !== 'undo') { console.error(`No check at ${CHECK}. Run check first.`); await exit(2); }
const only = skuSet(opt.only);
const tabs = await readTabs();
const idx = indexBySku(tabs);
const cellRange = (h, name) => `'${h.tab}'!${colLetter(tabs[h.tab].col(name))}${h.row}`;
const cellVal = (h, name) => (tabs[h.tab].has(name) ? h.values[tabs[h.tab].col(name)] ?? '' : '');
const log = fs.existsSync(LOG) ? readCsv(LOG) : [];

if (cmd === 'queue') {
  const todo = readCsv(CHECK).filter((r) => r.Verdict === 'QUEUE IMAGE UPLOAD' && (!only || only.has(r.SKU)) && (idx[r.SKU] || []).length === 1);
  console.log(`queue: ${todo.length} row(s) to set to "Image Upload": ${todo.map((r) => r.SKU).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }
  const data = [], before = {};
  for (const r of todo) {
    const h = idx[r.SKU][0];
    before[r.SKU] = cellVal(h, 'Automation Status');
    data.push({ range: cellRange(h, 'Automation Status'), values: [['Image Upload']] });
  }
  if (data.length) await writeRanges(data);
  const back = indexBySku(await readTabs());
  const bad = todo.filter((r) => String(back[r.SKU][0].values[tabs[back[r.SKU][0].tab].col('Automation Status')]) !== 'Image Upload');
  // The log says DONE only after the read-back matched; anything else is FAILED so a resume or undo never trusts it.
  for (const r of todo) {
    const h = idx[r.SKU][0], failed = bad.includes(r);
    appendCsv(LOG, LOG_H, [istNow(), 'queue', r.SKU, r.Product, h.tab, h.row, before[r.SKU], 'Image Upload', failed ? 'FAILED' : 'DONE', failed ? 'read-back did not show Image Upload' : '']);
  }
  console.log(`Set ${todo.length - bad.length} row(s) to Image Upload (read back OK)${bad.length ? `; NOT SET: ${bad.map((r) => r.SKU).join(', ')}` : ''}.`);
  console.log('Next: the user runs the tool (Run Automation). Then run check again: products whose images pass go live.');
  await exit(bad.length ? 1 : 0);
}

const pub = onlineStorePub();
async function setLive(productId, live) {
  const d = await gql('mutation($p:ProductUpdateInput!){ productUpdate(product:$p){ userErrors{ field message } } }', { p: { id: productId, status: live ? 'ACTIVE' : 'DRAFT' } });
  noUserErrors(d.productUpdate, 'productUpdate');
  if (live) {
    const e = await gql('mutation($id:ID!,$in:[PublicationInput!]!){ publishablePublish(id:$id, input:$in){ userErrors{ field message } } }', { id: productId, in: [{ publicationId: pub }] });
    noUserErrors(e.publishablePublish, 'publishablePublish');
  }
  const r = await gql('query($id:ID!,$pub:ID!){ product(id:$id){ status handle publishedOnPublication(publicationId:$pub) } }', { id: productId, pub });
  return r.product;
}

if (cmd === 'golive') {
  const check = readCsv(CHECK);
  const doneSku = new Set(log.filter((l) => l.Action === 'golive' && l.Result === 'DONE').map((l) => l.SKU));
  const undoneShop = new Set(log.filter((l) => l.Action === 'undo golive-shopify' && l.Result === 'UNDONE').map((l) => l.Product));
  // Products already made Active in Shopify whose sheet step is not finished: a rerun does the sheet step only.
  const shopDone = new Set(log.filter((l) => l.Action === 'golive-shopify' && l.Result === 'DONE' && !undoneShop.has(l.Product)).map((l) => l.Product));
  const isBlocked = (h) => BLOCK_STATUS.includes(String(cellVal(h, 'Automation Status')).toLowerCase()) || /keep|kept|do not activate|draft on client/i.test(String(cellVal(h, 'Reason')));
  const byProduct = new Map();
  for (const r of check.filter((x) => x.Verdict === 'READY TO GO LIVE' && x.Product && (!only || only.has(x.SKU)) && !doneSku.has(x.SKU))) {
    if (!byProduct.has(r.Product)) byProduct.set(r.Product, []);
    byProduct.get(r.Product).push(r.SKU);
  }
  let products = [...byProduct.keys()];
  if (opt.limit) products = products.slice(0, Number(opt.limit));

  // Fresh look at the product, its sibling colours and the sheet, run right before anything is applied.
  async function preflight(pid) {
    const skus = byProduct.get(pid), resume = shopDone.has(pid), why = [];
    const r = await gql('query($id:ID!,$pub:ID!){ product(id:$id){ status handle publishedOnPublication(publicationId:$pub) variants(first:100){ pageInfo{ hasNextPage } nodes{ sku } } } }', { id: pid, pub });
    const p = r.product;
    if (!p) return { why: ['product not found on Shopify'], skus, resume };
    if (p.publishedOnPublication === null || p.publishedOnPublication === undefined) why.push('online store visibility is unknown');
    if (!resume && p.status !== 'DRAFT') why.push(`status is ${p.status} now, not Draft (the check is stale; run check again)`);
    if (p.variants.pageInfo.hasNextPage) why.push('more than 100 colours/variants; cannot check every sibling');
    const sibs = p.variants.nodes.map((v) => String(v.sku || '').toUpperCase()).filter(Boolean);
    for (const s of skus) {
      if (!sibs.includes(s)) why.push(`${s} is not on this product any more`);
      if ((idx[s] || []).length !== 1) why.push(`${s} has ${(idx[s] || []).length} sheet rows (need exactly 1)`);
    }
    for (const s of sibs) {
      const hits = idx[s] || [];
      if (hits.length > 1) why.push(`sibling ${s} is in the sheet ${hits.length} times`);
      if (hits.some(isBlocked)) why.push(`${skus.includes(s) ? '' : 'sibling '}${s} is blocked or kept in Draft in the sheet`);
    }
    return { why, skus, resume, handle: p.handle };
  }

  const plan = new Map();
  for (const pid of products) plan.set(pid, await preflight(pid));
  const ok = products.filter((pid) => !plan.get(pid).why.length);
  for (const pid of products) if (plan.get(pid).why.length) console.log(`STOP ${plan.get(pid).skus.join(',')}: ${plan.get(pid).why.join('; ')}`);
  console.log(`golive: ${ok.length} product(s): ${ok.map((pid) => `${byProduct.get(pid).join('+')}${plan.get(pid).resume ? ' (sheet step only)' : ''}`).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed. Going live makes every colour of each product live (hidden colours stay hidden). Only the listed SKUs get GO live in the sheet; sibling rows are not touched.'); await exit(0); }

  let bad = 0, pending = 0, live = 0;
  for (const pid of ok) {
    const skus = byProduct.get(pid);
    try {
      const pf = await preflight(pid); // again, right before writing
      if (pf.why.length) { bad++; console.log(`STOP ${skus.join(',')}: ${pf.why.join('; ')}`); continue; }
      if (!pf.resume) {
        const after = await setLive(pid, true);
        if (after.status !== 'ACTIVE' || after.publishedOnPublication !== true) throw new Error(`read back: ${after.status}, on store ${after.publishedOnPublication}`);
        appendCsv(LOG, LOG_H, [istNow(), 'golive-shopify', skus[0], pid, '', '', 'DRAFT', 'ACTIVE + online store', 'DONE', '']);
      }
    } catch (e) { bad++; appendCsv(LOG, LOG_H, [istNow(), 'golive-shopify', skus[0], pid, '', '', '', '', 'FAILED', e.message.slice(0, 300)]); continue; }
    // Sheet step: approved SKUs only, read back before it counts as DONE.
    const stamp = istNow(), handle = (await gql('query($id:ID!){ product(id:$id){ handle } }', { id: pid })).product.handle;
    const url = storefront() ? `${storefront()}/products/${handle}` : '';
    const data = [], before = {};
    for (const sku of skus) {
      const h = idx[sku][0];
      before[sku] = ['Automation Status', 'Product Status', 'Product URL'].map((n) => cellVal(h, n)).join(' | ');
      data.push({ range: cellRange(h, 'Automation Status'), values: [['GO live']] }, { range: cellRange(h, 'Product Status'), values: [['Active']] });
      if (url) data.push({ range: cellRange(h, 'Product URL'), values: [[url]] });
      if (tabs[h.tab].has('Last Updated')) data.push({ range: cellRange(h, 'Last Updated'), values: [[`'${stamp}`]] });
    }
    let err = '';
    try { await writeRanges(data); } catch (e) { err = e.message.slice(0, 300); }
    const back = err ? {} : indexBySku(await readTabs());
    let allOk = true;
    for (const sku of skus) {
      const h = idx[sku][0], bh = (back[sku] || []).find((x) => x.tab === h.tab && x.row === h.row);
      const good = bh && String(bh.values[tabs[h.tab].col('Automation Status')]) === 'GO live' && String(bh.values[tabs[h.tab].col('Product Status')]) === 'Active';
      if (!good) allOk = false;
      appendCsv(LOG, LOG_H, [stamp, 'golive', sku, pid, h.tab, h.row, before[sku], `GO live | Active | ${url}`, good ? 'DONE' : 'SHEET_PENDING', good ? '' : err || 'read-back did not match']);
    }
    if (allOk) live++; else pending++;
  }
  console.log(`Live and recorded: ${live} product(s). Shopify done but sheet pending: ${pending} (run golive --apply again: it redoes the sheet step only). Stopped or failed: ${bad}. Log: ${LOG}`);
  await exit(bad || pending ? 1 : 0);
}

if (cmd === 'undo') {
  const undone = new Set(log.filter((l) => l.Result === 'UNDONE').map((l) => `${l.Action.replace('undo ', '')}|${l.SKU}`));
  const todo = log.filter((l) => l.Result === 'DONE' && !undone.has(`${l.Action}|${l.SKU}`) && (!only || only.has(l.SKU)));
  console.log(`Undo: ${todo.length} logged change(s): ${todo.map((l) => `${l.SKU} ${l.Action}`).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed.'); await exit(0); }
  const data = []; const productsBack = new Set();
  for (const l of todo) {
    const h = (idx[l.SKU] || []).find((x) => x.tab === l.Tab && String(x.row) === String(l.Row));
    if ((l.Action === 'golive' || l.Action === 'golive-shopify') && !productsBack.has(l.Product)) { await setLive(l.Product, false); productsBack.add(l.Product); }
    if (h) {
      const before = l.Before.split(' | ');
      const names = l.Action === 'queue' ? ['Automation Status'] : ['Automation Status', 'Product Status', 'Product URL'];
      names.forEach((n, i) => data.push({ range: cellRange(h, n), values: [[before[i] ?? '']] }));
    }
    appendCsv(LOG, LOG_H, [istNow(), `undo ${l.Action}`, l.SKU, l.Product, l.Tab, l.Row, l.After, l.Before, 'UNDONE', '']);
  }
  if (data.length) await writeRanges(data);
  console.log(`Undone: ${todo.length}. Products set back to Draft: ${productsBack.size}.`);
  await exit(0);
}
