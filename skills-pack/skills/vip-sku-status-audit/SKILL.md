---
name: vip-sku-status-audit
description: Check the live status of a list of VIP Bags SKUs on Shopify and in the master sheet (Live, Draft, Active but not on the online store, not on Shopify, or duplicate) with title, price, product URL, images, and the master-sheet tab, row and status. Lists mismatches (sheet says Uploaded but missing on Shopify, wrong status, blank URL, live without images, SKU in two tabs). Can fix the sheet's Product Status, Product URL and Shopify Product ID from Shopify after a dry run. Use for "check the status of these SKUs", "are these live?", "give me status in front of them", "add product URLs", or before any upload or price change.
---

# VIP SKU status audit

Read the `vip-ops-core` skill first. Its rules apply here.

Read only, unless the user asks to fix the sheet. Never changes Shopify.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/sku-status/<brand-or-batch>-<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## Steps

### 1. Get the SKUs
Take them from the user's message, a pasted list, a file, or highlighted rows (use `vip-client-price-update`'s `extract.py` to pull those). Save a pasted list to `<work>/skus.txt` as it is. The script finds the SKU in lines like `1. TEAZLLGBLK - AZZURA LAPTOP TOTE LARGE BLACK`.

### 2. Run the audit (read only)
```
node <skill-dir>/scripts/sku-status.mjs --file <work>/skus.txt --out <work>/status
```
or, for a short list:
```
node <skill-dir>/scripts/sku-status.mjs --skus SKU1,SKU2 --out <work>/status
```
It writes `<work>/status.csv` (full table) and `<work>/status.md` (numbered list).

### 3. Report
- One line of counts: Live / Draft / Active not on store / Not on Shopify / Duplicate.
- The numbered list from `status.md`, in the user's order: `SKU - title - status - URL`, with any issue under it. When the user asks for "status in front of them", this list is the answer.
- The issues, grouped, each with what to do:

| Issue | What to do |
|---|---|
| not in master sheet | ask the user; add it to the right brand tab |
| sheet says Uploaded/GO live but not on Shopify | the upload failed or the product was deleted; check before setting `Upload` again |
| Duplicate on Shopify | two products share the SKU, usually after `Upload` on an existing SKU; the user picks which to keep |
| sheet status / URL differs or blank | offer step 4 |
| live without images | `Image Upload` (see the `pdp-image-processing` rules) |
| Active but not on online store | publish it, or ask if it is meant to stay hidden (a hidden colour variant) |

### 4. Fix the sheet (only if the user asks)
```
node <skill-dir>/scripts/sku-status.mjs --file <work>/skus.txt --out <work>/status --write-sheet
node <skill-dir>/scripts/sku-status.mjs --file <work>/skus.txt --out <work>/status --write-sheet --apply
```
Run the first (dry run), show `<work>/status-sheet-plan.csv` counts, then run with `--apply`. Only Product Status, Product URL (Active only), Shopify Product ID and Last Updated are written, only on SKUs with exactly one sheet row and one Shopify variant. Every cell is read back.

## Check this skill still works (read only)
Run step 2 on the VIP 10 Dec SKUs: `SHOCEDCBSGN,SHOCEDCBWDB,SHOCEDMDSGN,SHOCEDMDWDB,SHOCEDLGSGN,SHOCEDLGWDB,KLIQSTCBMGY,KLIQSTCBPEB`. The expected result is 6 Live (Shock Edge Cabin/Medium/Large) and 2 Draft (Klique), all found in the `VIP` tab, unless they have been changed since.
