---
name: vip-new-sku-onboarding
description: Bring new VIP Bags SKUs from a client listing file (.xlsx, any brand) into the master sheet and onto Shopify safely. Checks every row first (already on Shopify or in the sheet, EAN, MRP/LP, MRP = LP, capacity vs dimensions, Yes/No fields such as Tablet Sleeve, swapped colour titles, URL handle length), previews how colours group into Shopify products using the tool's own handle rules, adds only clean rows to the right brand tab, sets Automation Status with a guard that refuses Upload for SKUs already on Shopify, then pilots 3 and runs the rest. Use for "add these new products", "new SKUs from this listing file", "add the purple / highlighted rows as new products", or a new brand batch (e.g. the Savoy Paris batch).
---

# VIP new SKU onboarding

Read the `vip-ops-core` skill first. Its rules apply here.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/onboarding/<brand>-<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## Rules from past runs

- **Check Shopify before adding anything.** `Upload` on an existing SKU makes a duplicate product. If Shopify cannot be checked, nothing is marked READY and `Upload` is refused.
- **A new SKU of an existing style is not a new product.** If the product handle already exists on Shopify (any status, including Archived), or a sibling colour is already there, the row is `BLOCKED` as `NEW COLOUR OF AN EXISTING PRODUCT`. Never `Upload` it: it would create a second product. It goes through a variant review instead. If the handle lookup fails, the row is blocked too.
- **Right tab only**: a Savoy Paris row goes in `Savoy Paris`, never `VIP`, even if both are in one client file.
- **Capacity must fit the dimensions.** VIP 10 Dec: the client sent 1.87 / 2.861 / 4.239 L; the real values were 45 / 69 / 103 L. Clear or fix a capacity that doesn't fit before upload.
- **Tablet / Laptop Sleeve are Yes/No.** `4.6"` is not a valid value: ask the client.
- **Swapped colour titles**: Savoy Orsay and Sienne had titles naming the other colour. The client must fix them.
- **MRP = LP** (no discount) is legal but must be confirmed.
- **Colours of one style become one product.** The tool titles it from the first row, so the product title keeps that colour (e.g. "VIP Shock Edge Cabin Green"). Plan to rename it without the colour after upload. Size goes in the title so Cabin / Medium / Large stay separate products.
- `Style code` must be the SKU's own style code (Klique Peacock Blue had the Metallic Grey code).

## Steps

### 1. Look at the file (read only)
Find the tab and header row. For highlighted rows, use `vip-client-price-update`'s `extract.py scan` to get the fill key. Agree with the user on: the tab, the header row, the brand tab it goes into, and which rows (a SKU list, a colour, or all rows).

### 2. Check the rows (read only)
```
node <skill-dir>/scripts/onboard-check.mjs --file "<client.xlsx>" --tab "<tab>" --header-row 1 --brand "<BrandTab>" --all --out <work>
```
Instead of `--all`, use `--skus SKU1,SKU2` or `--fill theme:5:0.6`. It writes `<work>/check.csv`, `groups.csv`, `master-rows.json`, `unmapped-columns.txt` and `summary.txt`.

It also writes `upload-guard.json` (SKU to product handle), used in step 5.

Statuses:
- `READY`: clean.
- `REVIEW`: can go in, but the user must see the warnings.
- `BLOCKED`: not added; the reason is listed.

**Stop.** Report:
- one line of counts (READY / REVIEW / BLOCKED);
- the Shopify products the rows will make (`groups.csv`: product, colours, title to use);
- BLOCKED and REVIEW reasons grouped, each with what to ask the client;
- `unmapped-columns.txt`: client columns that won't be carried over. Ask if any matter.

Ask: "Add the N READY rows (and which REVIEW rows) to the <BrandTab> tab?" Fix or hold the rest. After the client fixes the file, run step 2 again.

### 3. Add the rows to the master sheet
```
node <skill-dir>/scripts/master-rows.mjs append <BrandTab> <work>/master-rows.json --only SKU1,SKU2
node <skill-dir>/scripts/master-rows.mjs append <BrandTab> <work>/master-rows.json --only SKU1,SKU2 --apply
```
Run the first (dry run), show the row numbers, then run with `--apply`. Leave out `--only` to add every READY/REVIEW row. Rows are added after the last used row with `Automation Status` blank; SKUs already in any brand tab are skipped; every row is read back.

### 4. Images
New products need images before they can go live. Follow the `pdp-image-processing` rules:
- One Drive folder, with one subfolder per SKU named exactly as the SKU.
- Share the folder with the service account.
- Put the folder link in `Raw Image Links`.

A product with no images yet can be uploaded as a Draft and get images later with `Image Upload` (Klique, 10 Dec).

### 5. Pilot 3, then the rest
Pick one whole product (all its colours), or up to 3 SKUs.
```
node <skill-dir>/scripts/master-rows.mjs status <BrandTab> --only SKU1,SKU2,SKU3 --set Upload --guard <work>/upload-guard.json
node <skill-dir>/scripts/master-rows.mjs status <BrandTab> --only SKU1,SKU2,SKU3 --set Upload --guard <work>/upload-guard.json --apply
```
`--set Upload` is refused if any SKU is already on Shopify, if a product of the same style (handle) already exists, if the SKU is not in the guard file, if `--guard` is missing, or if Shopify can't be checked. The handle check runs again right at this step, so it catches a product created after step 2.

Then tell the user, in plain steps:
1. Open the tool, go to **Automation Center**, and run for this brand.
2. Wait for the run to finish.
3. Check the rows' `Automation Status` and `Reason`.

Check the result with the `vip-sku-status-audit` skill. **Stop.** Give the product URLs, wait for a yes, then do the same for the rest.

QA marks a row `Not to take` with a reason code when a check fails (e.g. AI check on multi-colour products, capacity). Fix the cause. Never set `Upload` again on a SKU that now exists: use `Image Upload`.

### 6. After go-live
- Rename grouped products so the title has no colour.
- Fix any URL handle that was cut.
- Write `docs/<brand>-<ddmon>-new-skus.md`: what went live, what's Draft and why, what the client must fix, and **Learnings**.

## Check this skill still works (read only)
Run step 2 with `--skus` on SKUs that are already listed, such as Caprese 11 Dec (`Caprese-BOMBAY DC listing details-11TH DEC.xlsx`, tab `Sheet1`, header row 3, `--skus SGBETTMDBGE,SGBETTMDBLK,SGBETTMDBSH,SGBETTMDMRN`). All of them must be `BLOCKED` ("already in master sheet"). `groups.csv` must show 1 product `caprese-betty-medium-sling-bag-for-women` with 4 colours.
