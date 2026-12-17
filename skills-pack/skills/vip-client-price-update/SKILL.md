---
name: vip-client-price-update
description: Re-price existing VIP Bags Shopify products from a client price or discount sheet (.xlsx) whose rows to change are marked by a fill colour (green, peach, purple...), such as "Caprese-BOMBAY DC listing details-<date>.xlsx" or a "price parity" workbook. Finds the highlighted rows, confirms the MRP and selling price columns, flags typed (non-formula) prices, compares with Shopify, pilots 3 SKUs, updates the rest with a per-SKU log, reads every price back, can undo, syncs the brand tab of the master sheet and writes a final report. Use for "update the discounts / prices for the highlighted rows", "price update from this sheet", "re-price these SKUs".
---

# VIP client price update

Read the `vip-ops-core` skill first. Its rules apply here.

Changes **price** and **compare-at price (MRP)** on variants that already exist on Shopify. Never creates products and never changes titles, status or inventory.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/price-update/<brand>-<YYYY-MM-DD>` in the tool repo. Run every command from the tool repo root.

## Rules from past runs

- **Scope = highlighted rows only.** A run over all rows on 11 Dec had to be undone (42 SKUs).
- **The user picks the colour and the columns.** Colours seen: green `theme:9` (8 Dec), purple (9 Dec), peach `theme:5:0.6` (11 Dec).
- **Price = the sheet's Selling Price column as it is**, MRP column = compare-at (user decision, 11 Dec). Show every **typed** selling price: it ignores the discount. On 11 Dec, 70 typed cells equalled MRP (0% off).
- Keep **2 decimals**. Don't round to rupees unless told.
- Draft products follow the sheet too. **MRP changes on Active products** are shown before applying.
- Do not use the tool's `Price Update` import for big batches unless the user asks for it.

## Steps

### 1. Scan the sheet (read only)
```
python -I <skill-dir>/scripts/extract.py scan "<file.xlsx>"
```
Tell the user the sheets, fill colours with row counts, and the header row. Find Seller SKU, MRP, Selling Price and Discount in the header row (Caprese: header row 3, columns G, J, L, K).

**Stop.** Confirm in one small table: colour, row count, SKU / MRP / price columns, rounding.

### 2. Extract the highlighted rows (read only)
```
python -I <skill-dir>/scripts/extract.py extract "<file.xlsx>" --fill theme:5:0.6 --sku G --mrp J --price L --discount K --header-row 3 --ean B --exceptions SKU1,SKU2 --out <work>/plan.csv
```
`--ean` flags repeated EANs (some client files repeat them, so match by Seller SKU only, never by barcode). `--exceptions` records SKUs the user approved as exceptions. A `plan.csv.meta.json` is written next to the plan: file path, sha256, modified time, sheet, header row, columns and header text, fill, approved exceptions. Keep it with the report: it is the record of which file revision the prices came from.

Report rows found, price source (formula / typed / no cached value) and every flag. "No cached value" usually means a link to another workbook: ask the client for a values-only copy.

### 3. Compare with Shopify (read only)
```
node <skill-dir>/scripts/shopify-price.mjs compare <work>/plan.csv <work>/compare.csv
```
Actions: `UPDATE`, `ALREADY CORRECT`, `NOT ON SHOPIFY`, `DUPLICATE SKU ON SHOPIFY`, `SKIP: SHEET VALUE BLANK`.

If the tool's own `Price Update` import will be used for any of this work, first run `node <skill-dir>/scripts/shopify-price.mjs queue-check <BrandTab>` (read only). It shows Auto-Poll as saved on disk and every row in that brand tab the tool would run. If rows are listed, **stop**: the import runs all of them. Pause Auto-Poll (the user does this on the tool's Pipeline page) and note its original state to put back afterwards.

**Stop.** Show counts by action, UPDATE by Active/Draft and up/down, MRP changes, and flagged UPDATE rows. Ask: "Update these N SKUs?" If the user holds some back, use `--only` with the rest.

### 4. Pilot 3 SKUs
Pick 3 Active SKUs with no flag.
```
node <skill-dir>/scripts/shopify-price.mjs apply <work>/compare.csv <work>/update-log.csv --only SKU1,SKU2,SKU3
node <skill-dir>/scripts/shopify-price.mjs verify <work>/compare.csv <work>/verify-pilot.csv --only SKU1,SKU2,SKU3
```
**Stop.** Give the 3 product URLs (compare.csv, column Product URL). Wait for the user's go.

### 5. The rest
```
node <skill-dir>/scripts/shopify-price.mjs apply <work>/compare.csv <work>/update-log.csv
node <skill-dir>/scripts/shopify-price.mjs verify <work>/compare.csv <work>/verify.csv
```
`apply` skips SKUs already `UPDATED` in the log, so re-running after a stop is safe. `verify` checks every `UPDATE` and `ALREADY CORRECT` row, prints the SKUs it did not cover (not on Shopify, blank, duplicate), and exits with an error if any price does not match. On `MISMATCH`, retry only those SKUs, then verify again:
```
node <skill-dir>/scripts/shopify-price.mjs apply <work>/compare.csv <work>/update-log.csv --retry <work>/verify.csv
node <skill-dir>/scripts/shopify-price.mjs verify <work>/compare.csv <work>/verify.csv
```
Report what is left. Even when the queue is empty and the sheet looks right, the read-back is what proves Shopify (on 17 Dec, 2 of 477 Aristocrat prices were wrong this way).

Undo (all, or `--only` some):
```
node <skill-dir>/scripts/shopify-price.mjs undo <work>/update-log.csv <work>/undo-log.csv
```

### 6. Master sheet sync
```
node <skill-dir>/scripts/sheet-sync.mjs <BrandTab> <work>/compare.csv <work>/sheet-sync-plan.csv
node <skill-dir>/scripts/sheet-sync.mjs <BrandTab> <work>/compare.csv <work>/sheet-sync-plan.csv --apply
```
Run the first (dry run), show the counts, then run with `--apply`. It writes MRP, LP, Consumer Discount (only where it had a value), Product URL (Active only), Product Status, Shopify Product ID and Last Updated, then reads every row back. SKUs on Shopify but missing from the tab are listed and **not added**: ask the user. On 11 Dec, 9 were added as `Dont Upload` rows after asking.

### 7. Final report
Write `docs/<brand>-<ddmon>-price-update-report.md` and copy `compare.csv` and the logs next to it. Include:
- the source file, sheet, colour, columns used and date;
- a results table: highlighted / on Shopify and now matching / changed / already correct / not on Shopify / failed;
- what changed: up vs down, MRP changes, and the discount now showing, grouped by %;
- **needs a client check**: typed prices, 0% off, MRP conflicts, duplicates;
- what was not done and why;
- a list of the files;
- **Learnings** (see `vip-ops-core`).

## Check this skill still works (read only)
Re-run steps 1-3 and the sheet-sync dry run on an old, finished batch. On the 11 Dec Caprese file (peach, G/J/L/K, header row 3), the expected counts are: 355 rows (285 formula, 70 typed), 296 `ALREADY CORRECT`, 59 `NOT ON SHOPIFY`, a verify of 296 OK, and a dry run of 296 rows in the `Caprese` tab.
