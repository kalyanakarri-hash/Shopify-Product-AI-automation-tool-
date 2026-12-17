# Archive: backfill.mjs lines replaced to record and restore Last Updated (2026-12-17)

Nothing is deleted; each block was replaced, with the reason.

## 1. Because: The before-snapshot listed only the filled cells. The row's Last Updated stamp is also overwritten, and undo could not put it back. The snapshot now includes it (first line kept here).

```
// Snapshot first: old value of every cell about to change, so a failed or half-finished write can still be undone.
writeCsv(`${OUT}-before.csv`, ['Tab', 'Row', 'SKU', 'Column', 'Before', 'Written', 'Read back', 'Result', 'Time'], todo.map(
```

## 2. Because: The read-back covered only the filled cells; it now also reads the Last Updated cells.

```
ranges: todo.map((p) => `'${tab}'!${p.Cell}`), valueRenderOption
```

## 3. Because: The results list and money check ignored the Last Updated cells (SOURCES has no entry for them).

```
const results = todo.map((p, i) => {
  const got = back.data.valueRanges[i].values?.[0]?.[0] ?? '';
  const ok = SOURCES[p.Column].money ? same(got, p.Shopify)
```

## 4. Because: The OK count compared results against the filled cells only, which is wrong once Last Updated cells are in the list.

```
Read back: ${todo.length - mism} OK, ${mism} mismatch.
```

## 5. Because: (unchanged; shown for the record: Last Updated is compared as text)

```
return SOURCES[l.Column]?.money ? same(now, l.Written) : String(now).trim() === String(l.Written).trim();
```

## 6. Because: Undo wrote the old value as typed, so a text date could turn into a different date format. A Last Updated value is now written back as text, like the tool writes it.

```
values: [[l.Before]] })));
```

