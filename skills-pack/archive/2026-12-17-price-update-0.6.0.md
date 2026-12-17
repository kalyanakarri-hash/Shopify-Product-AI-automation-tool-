# Archive: code replaced in `vip-client-price-update` scripts in 0.6.0 (2026-12-17)

Nothing is deleted; each block below was replaced, with the reason. Source: skills/vip-client-price-update/scripts/ at 0.5.6.

## 1. extract.py. Replaced because: Two new options were added to the extract arguments (EAN column, approved exceptions). The original line is kept for the record.

```
    e.add_argument("--header-row", type=int, default=3); e.add_argument("--out", required=True)
```

## 2. extract.py. Replaced because: The SKU-repeat flag loop was widened to also flag repeated EANs (Aristocrat repeats EANs, so a barcode is not a safe match key).

```
    for row in out:
        if seen[row[1]] > 1:
            row[7] = "; ".join(x for x in [row[7], "SKU repeated in sheet"] if x)
```

## 3. extract.py. Replaced because: (addition; line kept so the edit is traceable)

```
    print(f"sheet '{f.title}': {len(out)} highlighted rows with a SKU -> {a.out}")
```

## 4. shopify-price.mjs. Replaced because: Import line extended (fs, readTabs) for the new queue-check command and --retry.

```
import { assertToolRepo, gql, variantsBySku, productUrl, readCsv, writeCsv, appendCsv, parseArgs, skuSet, money, same , exit } from './vipops.mjs';
```

## 5. shopify-price.mjs. Replaced because: apply had no way to retry only the SKUs that verify flagged: it skipped every SKU already logged UPDATED, even when the read-back showed MISMATCH. Replaced with the --retry version (same code plus the retry filter).

```
async function apply(comparePath, logPath) {
  const rows = pick(readCsv(comparePath).filter((r) => r.Action === 'UPDATE')).slice(0, limit);
  let done = new Set();
  try { done = new Set(readCsv(logPath).filter((r) => r.Result === 'UPDATED').map((r) => r.SKU)); } catch { /* no log yet */ }
```

## 6. shopify-price.mjs. Replaced because: The old end of verify printed counts only. The new end also lists mismatches, rows not covered, and exits 1 on any mismatch so a run cannot look clean.

```
  console.log({ ok, mismatch: bad, file: outPath });
}
```

## 7. shopify-price.mjs. Replaced because: The usage check only knew four commands that all need two file arguments; queue-check needs one tab name, so the check was replaced and the usage text extended.

```
const run = { compare, apply, verify, undo }[cmd];
if (!run || !a || !b) { console.error('usage: compare|apply|verify|undo <in.csv> <out.csv> [--only SKU1,SKU2] [--limit N]'); await exit(1); }
```

## 8. shopify-price.mjs (queue-check, new in this release). Replaced because: `GO live` is the status the tool writes after a product is live, so counting it as a queued row made 335 finished Aristocrat rows look like pending work. Only Upload, Image Upload and Price Update are run.

```
RUN = ['upload', 'image upload', 'price update', 'go live', 'golive']
```

