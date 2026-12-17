# Archive: code replaced in `vip-ops-setup` and `vip-master-sheet-backfill` in 0.6.0 (2026-12-17)

Nothing is deleted; each block below was replaced or extended, with the reason.

## 1. skills/vip-ops-setup/scripts/setup-check.mjs. Because: The optional-key hint was the same for every key. For the publication id it now says what breaks (vip-images-to-live reports UNKNOWN VISIBILITY), since 0.6.0 refuses to go live when visibility is unknown.

```
    req ? 'See "Setting the keys" in the vip-ops-setup skill. The user sets it; the agent never does.' : 'Optional: product URLs / online-store check need it.');
```

## 2. skills/vip-ops-setup/scripts/setup-check.mjs. Because: (addition; line kept for traceability)

```
// ---- 4. Shopify settings (names and sources only) ----
```

## 3. skills/vip-ops-setup/scripts/setup-check.mjs. Because: The report only listed FAIL and MISSING. Warnings (stale install, Auto-Poll ON) are now listed too, without changing the exit code.

```
const todo = rows.filter((r) => ['FAIL', 'MISSING'].includes(r[2]));
console.log(todo.length ? `\nTo do (${todo.length}):` : '\nAll required checks passed. Nothing was changed.');
todo.forEach((r, i) => console.log(`${i + 1}. ${r[1]}: ${r[4]}`));
await exit(todo.length ? 1 : 0);
```

## 4. skills/vip-master-sheet-backfill/scripts/backfill.mjs. Because: Undo needed the final log, which is only written after the whole write and read-back. A run that stopped mid-way had no undo data. Undo now falls back to the before-snapshot.

```
  const log = readCsv(`${OUT}-log.csv`).filter((l) => l.Result === 'OK');
```

## 5. skills/vip-master-sheet-backfill/scripts/backfill.mjs. Because: (addition; kept for traceability)

```
await writeRanges(data);
const back = await sheets(true)
```

## 6. skills/vip-master-sheet-backfill/scripts/backfill.mjs. Because: The summary counted only cells by action. It now also shows rows and unique SKUs, so a report cannot mix the units.

```
console.log(`Plan: ${OUT}-plan.csv`);
console.log(Object.entries(count).map(([k, n]) => `${k} ${n}`).join(' | '));
```

## 7. skills/vip-master-sheet-backfill/scripts/backfill.mjs. Because: Written-count line now includes unique SKUs.

```
console.log(`Wrote ${todo.length} cells on ${new Set(todo.map((p) => p.Row)).size} rows. Read back:
```

