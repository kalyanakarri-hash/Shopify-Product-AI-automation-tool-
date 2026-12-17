---
name: vip-shopify-field-patch
description: Change content fields on existing VIP Bags Shopify products by SKU (title, description, vendor, product type, tags or tags added or removed, SEO title and description, template suffix, barcode, and product or variant metafields) with a plan that shows old and new values, a 3-SKU pilot, a per-change log, a read-back and an undo. Refuses price, status, publishing, inventory, SKU and handle. Use for "fix the titles", "fill the descriptions", "add this tag", "set the metafield", "correct the barcode", or any small content fix on products that are already on Shopify.
---

# VIP Shopify field patch

Read the `vip-ops-core` skill first. Its rules apply here, and so does its change protocol.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/field-patch/<brand-or-batch>-<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## What it changes, and what it refuses

| Field in `changes.csv` | Level | Notes |
|---|---|---|
| `title`, `descriptionHtml`, `vendor`, `productType`, `templateSuffix` | product | `vendor` must be one of `VIP`, `Alfa`, `Skybags`, `Aristocrat`, `Caprese`, `Savoy`. `templateSuffix`: `""` for VIP, `savoy-paris` for Savoy (see `vip-metafields-collections`) |
| `tags` | product | replaces all tags |
| `tags+` / `tags-` | product | adds / removes only the listed tags |
| `seo.title`, `seo.description` | product | |
| `barcode` | variant | the EAN |
| `product:<namespace>.<key>` / `variant:<namespace>.<key>` | metafield | type comes from the store's definition; a blank value deletes the metafield |

Refused, with the skill to use instead: price and MRP (`vip-client-price-update`), status and publishing (`vip-images-to-live`, `vip-variant-publish-control`), inventory (never), SKU and handle (never).

Product-level fields belong to the whole product, so every colour (SKU) of that product gets the change. When two SKUs of one product ask for different values, the plan marks them `CONFLICT` and nothing is written for them.

## Steps

### 1. Build changes.csv
Columns `SKU, Field, Value`, one change per line. Take the values from the user, the master sheet or the client file, never invented. For a title, follow the title rules in `vip-ops-core` (brand prefix, no colour in a grouped product's title). Save it as `<work>/changes.csv`.

### 2. Plan (read only)
```
node <skill-dir>/scripts/field-patch.mjs plan --in <work>/changes.csv --out <work>/patch
```
It writes `<work>/patch-plan.csv` with the old and new value of each change. Actions: `CHANGE`, `SAME` (already right), `SAME PRODUCT` (written once through another SKU), `CONFLICT`, `NOT ON SHOPIFY`, `DUPLICATE`, `BLOCKED` (refused field, unknown field, or no metafield definition).

### 3. Confirm
Show the user the counts and a few `CHANGE` rows as old → new. Ask before writing.

### 4. Pilot 3, then the rest
```
node <skill-dir>/scripts/field-patch.mjs apply --out <work>/patch --limit 3
node <skill-dir>/scripts/field-patch.mjs verify --out <work>/patch
```
Show the pilot's product links. After the user says go on:
```
node <skill-dir>/scripts/field-patch.mjs apply --out <work>/patch
node <skill-dir>/scripts/field-patch.mjs verify --out <work>/patch
```
`apply` skips rows that are already `DONE`, so it is safe to run again. Before each write it re-reads the field; if someone changed it since the plan, it is `SKIPPED`, not overwritten. The log is `<work>/patch-log.csv`.

### 5. Report
Counts (done, failed, skipped, already right, not on Shopify), the verify result, and anything left for the user (conflicts, missing SKUs). For a description fill, say how many products now have a description.

### 6. Undo (only if asked)
```
node <skill-dir>/scripts/field-patch.mjs undo --out <work>/patch
```
Puts back the old value for every `DONE` row whose field still holds the new value. Use `--only SKU1,SKU2` for some SKUs.

## Check this skill still works (read only)
Write a `changes.csv` with the header `SKU,Field,Value` and one line `SHOCEDCBSGN,tags+,vip-ops-selfcheck`, then run step 2 only. Expect one `CHANGE` row whose new tags are the old tags plus `vip-ops-selfcheck`. Do not apply it; delete `<work>` afterwards.
