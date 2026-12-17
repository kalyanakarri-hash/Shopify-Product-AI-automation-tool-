---
name: vip-variant-publish-control
description: Hide or show a single colour (variant) of a VIP Bags Shopify product on the online store while the other colours stay live, or keep whole products in Draft, by SKU, then mark the master-sheet rows "Not to take" with a reason so the tool cannot make them live again. Status report per SKU (Live, Variant hidden, Product Draft, not on store, not on Shopify), dry run, 3-SKU pilot, read-back, log and undo. Use for "keep this SKU unpublished", "hide this colour", "take these off the site", "keep these in draft on client request", "make it live again".
---

# VIP variant publish control

Read the `vip-ops-core` skill first. Its rules apply here, and so does its change protocol.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/publish-control/<brand-or-batch>-<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## What to know

- Status and Draft belong to the **whole product**. Drafting one SKU drafts every colour of that product.
- One colour can be hidden on its own: the variant is unpublished from the Online Store. That needs Admin API `2026-07` or newer; the script uses it for these calls only.
- Hiding every colour of a product leaves an empty page, so the script refuses it: use `draft` instead.
- It needs `SHOPIFY_ONLINE_STORE_PUBLICATION_ID` (see `vip-ops-setup`).
- The tool only acts on rows set to `Upload`, `Image Upload` or `Price Update`. A row set to `Not to take` is skipped, so `--sheet-block` stops a later run from making the SKU live again.

## Steps

### 1. Status (read only)
```
node <skill-dir>/scripts/publish-control.mjs status --skus SKU1,SKU2 --out <work>/publish
```
A long list can come from a file: `--file <work>/skus.txt`. States: `LIVE`, `VARIANT HIDDEN`, `PRODUCT DRAFT`, `PRODUCT NOT ON STORE`, `NOT ON SHOPIFY`, `DUPLICATE`. Each SKU line also shows how many colours its product has and the sheet's Automation Status.

### 2. Decide with the user
For each SKU on a product with other colours, ask: hide only this colour (`hide`), or draft the whole product (`draft`)? Never draft a product that has other live colours without the user's clear yes.

### 3. Dry run, pilot, rest
```
node <skill-dir>/scripts/publish-control.mjs hide --skus SKU1,SKU2 --out <work>/publish --sheet-block
node <skill-dir>/scripts/publish-control.mjs hide --skus SKU1,SKU2 --out <work>/publish --sheet-block --limit 3 --apply
node <skill-dir>/scripts/publish-control.mjs hide --skus SKU1,SKU2 --out <work>/publish --sheet-block --apply
```
Use `draft` in place of `hide` for whole products, and `show` to make a hidden colour visible again (`show` does not change the sheet; set the row's Automation Status back by hand only if the user asks). Each change is read back from Shopify. SKUs already done are skipped, so a re-run is safe. The log is `<work>/publish-log.csv`.

### 4. Report
A numbered list in the user's order: `SKU - title - new state (sheet: Not to take)`. Then SKUs skipped and why, SKUs with no sheet row, and how to undo.

### 5. Undo (only if asked)
```
node <skill-dir>/scripts/publish-control.mjs undo --out <work>/publish
node <skill-dir>/scripts/publish-control.mjs undo --out <work>/publish --apply
```
Reverses every logged change, newest first. The sheet is not changed by undo.

## Check this skill still works (read only)
Run step 1 on `SGJANMDEBLK,SGCHLMDBGE,TEAZLLGBLK`. On 9 Dec they were `VARIANT HIDDEN`, `PRODUCT DRAFT` and `NOT ON SHOPIFY`, with the first two set to `Not to take` in the Caprese tab, unless they have been changed since.
