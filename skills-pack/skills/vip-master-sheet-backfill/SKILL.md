---
name: vip-master-sheet-backfill
description: Fill missing cells in a VIP Bags master-sheet brand tab from Shopify (Product URL, Product Status, Shopify Product ID, and on request MRP, LP, Selling Price or EAN) for a whole tab, a row range or a SKU list. Blank cells only by default; never overwrites prices or EAN; dry run first, then write with Last Updated, read-back and undo. Use for "add product URLs to the sheet", "fill the Shopify IDs", "sync the sheet status with Shopify", "the sheet is missing links", or after an upload or go-live run.
---

# VIP master sheet backfill

Read the `vip-ops-core` skill first. Its rules apply here.

Changes the master sheet only, never Shopify. `<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/sheet-backfill/<tab>-<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## What it fills

| Column | From Shopify | Overwrite a filled cell? |
|---|---|---|
| Product URL | live page link, Active products only | only with `--overwrite` |
| Product Status | `Active` / `Draft` / `Archived` | only with `--overwrite` |
| Shopify Product ID | `gid://shopify/Product/...` | only with `--overwrite` |
| MRP, LP, Selling Price | compare-at price, price | never: Draft prices follow the sheet; use `vip-client-price-update` to change prices |
| EAN | variant barcode | never: the client owns EAN |

The default columns are Product URL, Product Status and Shopify Product ID. Rows whose SKU is twice in the tab, missing on Shopify, or on two Shopify products are left alone and listed. Every written row gets Last Updated (IST).

## Steps

### 1. Dry run
```
node <skill-dir>/scripts/backfill.mjs --tab Caprese --out <work>/backfill
```
Narrow it with `--rows 2700-2800` or `--skus SKU1,SKU2`. Pick columns with `--cols "Product URL,Shopify Product ID"`. It writes `<work>/backfill-plan.csv` and prints counts: `FILL`, `OVERWRITE`, `SAME`, `DIFFERENT (kept)`, `NO VALUE ON SHOPIFY`, `NOT ON SHOPIFY`, `DUPLICATE ON SHOPIFY`, `IN SHEET TWICE`.

### 2. Confirm
Tell the user how many cells on how many rows will be filled, and list the `DIFFERENT (kept)` cells. When status or URL differ, ask whether to overwrite (`--overwrite`). Prices that differ are a question for the user, not something to fix here.

### 3. Write
Run step 1 again with `--apply` added. It first saves `<work>/backfill-before.csv` (the old value of every cell it is about to change, including each row's Last Updated stamp), then writes, then reads every cell back. The log is `<work>/backfill-log.csv`, with each cell's value before the write. If a run stops half way there is no log, but the before file is enough to undo.

### 4. Report
Cells, rows and unique SKUs written (the scripts print all three; do not mix them), read-back result, and the lists the user must look at: not on Shopify, duplicates, rows in the sheet twice, prices that differ.

### 5. Undo (only if asked)
```
node <skill-dir>/scripts/backfill.mjs --tab Caprese --out <work>/backfill --undo
node <skill-dir>/scripts/backfill.mjs --tab Caprese --out <work>/backfill --undo --apply
```
Puts back the old value of each cell that still holds what was written, including Last Updated. It uses the log, or the before file when there is no log.

## Check this skill still works (read only)
Run step 1 with `--tab VIP --skus SHOCEDCBSGN,KLIQSTCBPEB`. Expect 2 rows in scope and no error; Shock Edge (Active) has a URL from Shopify and Klique (Draft) shows `NO VALUE ON SHOPIFY` for Product URL. Do not add `--apply`.
