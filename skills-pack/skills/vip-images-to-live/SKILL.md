---
name: vip-images-to-live
description: Take VIP Bags products from Draft or no-images to live. Checks each SKU's readiness (on Shopify, image count and 1920x2400 size, description, price, image link in the master sheet, client "keep in Draft" or "Not to take" blocks), sets "Image Upload" on rows whose images still have to be fetched by the tool, and makes ready Draft products Active and visible on the online store, writing GO live, Active and the product URL to the sheet. Dry run, 3-product pilot, read-back, log and undo. Use for "make these live", "images are in, take them live", "why is this not live", "queue image upload", "go live".
---

# VIP images to live

Read the `vip-ops-core` skill first. Its rules apply here, and so does its change protocol. Image rules (size, order, naming): the `pdp-image-processing` skill.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/images-to-live/<brand-or-batch>-<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## How it fits the tool
- Rows set to `Image Upload` are picked up by the tool's run: it fetches the Drive images, uploads only the images (no content overwrite), checks them, and on a pass sets the product Active, publishes it and writes `GO live`.
- Existing products are **never** set to `Upload` (that makes a duplicate).
- `golive` here is for Draft products that already have their images on Shopify, for example after the client approves a held product.
- Going live is per **product**: every colour goes live together. Colours hidden with `vip-variant-publish-control` stay hidden. If any colour of the product is blocked in the sheet, the product is skipped.

## Steps

### 1. Check (read only)
```
node <skill-dir>/scripts/images-to-live.mjs check --skus SKU1,SKU2 --out <work>/live
```
Or `--file <work>/skus.txt`. `--min-images 3` (default) sets how many images count as enough. Each SKU gets one verdict:

| Verdict | Next |
|---|---|
| `LIVE` | nothing (a note if it has few images) |
| `READY TO GO LIVE` | step 3 |
| `QUEUE IMAGE UPLOAD` | step 2 |
| `NEEDS IMAGES` / `FEW IMAGES` | ask the client for images (no image link in the sheet) |
| `NOT READY` | description or price missing: `vip-shopify-field-patch` or `vip-client-price-update` |
| `BLOCKED` | the sheet says `Not to take` / `Dont Upload` or the reason says keep in Draft; ask the user |
| `NOT ON SHOPIFY` | `vip-new-sku-onboarding` |
| `DUPLICATE` | the user picks which product to keep |
| `UNKNOWN VISIBILITY` | the online store state could not be read; run the `vip-ops-setup` check. Do not queue or go live |

Images that are not 1920x2400 (4:5) are listed as notes.

### 2. Queue Image Upload
```
node <skill-dir>/scripts/images-to-live.mjs queue --out <work>/live
node <skill-dir>/scripts/images-to-live.mjs queue --out <work>/live --apply
```
Sets Automation Status to `Image Upload` on the `QUEUE IMAGE UPLOAD` rows, with a read-back. Then tell the user to run the tool. Afterwards, run step 1 again to see what went live.

### 3. Go live: dry run, pilot, rest
```
node <skill-dir>/scripts/images-to-live.mjs golive --out <work>/live
node <skill-dir>/scripts/images-to-live.mjs golive --out <work>/live --limit 3 --apply
node <skill-dir>/scripts/images-to-live.mjs golive --out <work>/live --apply
```
Show the dry run and get a yes. Right before writing, each product is looked at again: its status, its sibling colours, holds in the sheet and sheet rows. Any problem prints `STOP` with the reason and that product is skipped (unknown visibility, no longer Draft, a sibling blocked or in the sheet twice). After the pilot, send the user the 3 live links to look at before the rest. Each product is read back from Shopify. Only the approved SKUs get `GO live`, `Active`, the URL and Last Updated in the sheet; sibling rows are not touched. The log says `DONE` only after the sheet is read back. If the sheet step fails after Shopify went live, the log shows `SHEET_PENDING`: run the same command again and it redoes the sheet step only. Products already done are skipped.

### 4. Report
A numbered list in the user's order: `SKU - title - verdict or new state - link`. Then what is waiting and on whom (client images, user's tool run, blocked rows).

### 5. Undo (only if asked)
```
node <skill-dir>/scripts/images-to-live.mjs undo --out <work>/live
node <skill-dir>/scripts/images-to-live.mjs undo --out <work>/live --apply
```
Sets products back to Draft and puts the sheet cells back as they were.

## Check this skill still works (read only)
Run step 1 on `SHOCEDCBSGN,KLIQSTCBPEB`. Expect Shock Edge Cabin `LIVE`, and Klique Metallic Grey `BLOCKED` (the sheet says `Not to take`; checked 17 Dec 2026), unless they have changed since. Nothing is changed by this check.
