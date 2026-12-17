# Archive: code removed from `images-to-live.mjs` in 0.6.0 (2026-12-17)

Nothing is deleted; each block below was replaced, with the reason. Source: `skills/vip-images-to-live/scripts/images-to-live.mjs` at 0.5.6.

## 1. Removed because: The query could not tell that a product has more than 30 media items, so counts were silently capped. Now hasNextPage is read and noted.

```js
media(first:30){ nodes{ mediaContentType ... on MediaImage { image{ width height } } } } } } }'
```

## 2. Removed because: (addition, nothing removed; kept here so the edit is traceable)

```js
    if (badSize) r.Notes.push(
```

## 3. Removed because: Unknown online-store visibility was treated as live (anything but 'no'). Unknown must now stop the SKU instead.

```js
    const live = p.status === 'ACTIVE' && r['On store'] !== 'no';
```

## 4. Removed because: The queue step logged DONE for every row before the sheet write happened, so a failed write left a completed entry.

```js
  const data = [];
  for (const r of todo) {
    const h = idx[r.SKU][0];
    data.push({ range: cellRange(h, 'Automation Status'), values: [['Image Upload']] });
    appendCsv(LOG, LOG_H, [istNow(), 'queue', r.SKU, r.Product, h.tab, h.row, cellVal(h, 'Automation Status'), 'Image Upload', 'DONE', '']);
  }
  if (data.length) await writeRanges(data);
  const back = indexBySku(await readTabs());
  const bad = todo.filter((r) => String(back[r.SKU][0].values[tabs[back[r.SKU][0].tab].col('Automation Status')]) !== 'Image Upload');
```

## 5. Removed because: golive trusted the check file for sibling blocks, marked every checked SKU of a product live in the sheet (not only approved SKUs), logged DONE before the sheet write, and could not resume a sheet-only failure.

```js
if (cmd === 'golive') {
  const check = readCsv(CHECK);
  const blockedProducts = new Set(check.filter((r) => r.Verdict === 'BLOCKED' && r.Product).map((r) => r.Product));
  const done = new Set(log.filter((l) => l.Action === 'golive' && l.Result === 'DONE').map((l) => l.Product));
  let todo = check.filter((r) => r.Verdict === 'READY TO GO LIVE' && (!only || only.has(r.SKU)) && !done.has(r.Product));
  const skipped = todo.filter((r) => blockedProducts.has(r.Product));
  todo = todo.filter((r) => !blockedProducts.has(r.Product));
  todo = [...new Map(todo.map((r) => [r.Product, r])).values()];
  if (opt.limit) todo = todo.slice(0, Number(opt.limit));
  skipped.forEach((r) => console.log(`skip ${r.SKU}: another colour of this product is BLOCKED in the sheet`));
  console.log(`golive: ${todo.length} product(s): ${todo.map((r) => `${r.SKU} (${r.Colours} colour(s))`).join(', ') || 'none'}`);
  if (!opt.apply) { console.log('Dry run. Nothing was changed. Going live makes every colour of each product live (hidden colours stay hidden).'); await exit(0); }
  let bad = 0; const data = []; const stamp = istNow();
  for (const r of todo) {
    try {
      const after = await setLive(r.Product, true);
      if (after.status !== 'ACTIVE' || after.publishedOnPublication === false) throw new Error(`read back: ${after.status}, on store ${after.publishedOnPublication}`);
      const url = storefront() ? `${storefront()}/products/${after.handle}` : '';
      const skus = check.filter((c) => c.Product === r.Product).map((c) => c.SKU);
      for (const sku of skus) for (const h of idx[sku] || []) {
        const before = ['Automation Status', 'Product Status', 'Product URL'].map((n) => cellVal(h, n)).join(' | ');
        data.push({ range: cellRange(h, 'Automation Status'), values: [['GO live']] }, { range: cellRange(h, 'Product Status'), values: [['Active']] });
        if (url) data.push({ range: cellRange(h, 'Product URL'), values: [[url]] });
        if (tabs[h.tab].has('Last Updated')) data.push({ range: cellRange(h, 'Last Updated'), values: [[`'${stamp}`]] });
        appendCsv(LOG, LOG_H, [stamp, 'golive', sku, r.Product, h.tab, h.row, before, `GO live | Active | ${url}`, 'DONE', '']);
      }
    } catch (e) { bad++; appendCsv(LOG, LOG_H, [istNow(), 'golive', r.SKU, r.Product, '', '', '', '', 'FAILED', e.message.slice(0, 300)]); }
  }
  if (data.length) await writeRanges(data);
  console.log(`Live: ${todo.length - bad} product(s) (read back from Shopify OK), ${bad} failed. Sheet rows updated: ${data.filter((d) => d.values[0][0] === 'GO live').length}. Log: ${LOG}`);
  await exit(bad ? 1 : 0);
}
```

## 6. Removed because: Undo must also set a product back to Draft when only the Shopify step was logged (sheet step pending).

```js
if (l.Action === 'golive' && !productsBack.has(l.Product))
```

## 7. Removed because: the self-check line was stale. On 17 Dec 2026 the read-only check gave Klique `BLOCKED` (sheet says "Not to take"), not `NEEDS IMAGES` / `QUEUE IMAGE UPLOAD` as written on 10 Dec. Source: `skills/vip-images-to-live/SKILL.md`.

```text
Run step 1 on `SHOCEDCBSGN,KLIQSTCBPEB`. Expect Shock Edge Cabin `LIVE`, and Klique Peach `NEEDS IMAGES` or `QUEUE IMAGE UPLOAD` (it was Draft waiting for images on 10 Dec), unless they have changed since.
```

