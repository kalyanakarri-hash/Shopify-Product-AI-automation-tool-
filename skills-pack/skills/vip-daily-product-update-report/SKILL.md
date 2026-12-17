---
name: vip-daily-product-update-report
description: Write the daily VIP Bags product update ("Today's Product Update") from facts read live from Shopify and the master sheet, in the house format (brand, one-line summary, time-slot sections, what is needed from the client, product sheet link), plus a links file of every product touched for internal review (storefront and admin links, state, images, description). Read only. Use for "daily update", "today's product update", "EOD report", "give me all product links updated today", "report for the client", "what went live today".
---

# VIP daily product update report

Read the `vip-ops-core` skill first. Its rules apply here.

Read only. `<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/daily-report/<YYYY-MM-DD>` in the tool repo. Run from the tool repo root.

## Steps

### 1. Collect what was done today
Ask for, or take from this session and its logs under `exports/` (price-update, onboarding, publish-control, images-to-live, field-patch, sheet-backfill), the day's tasks with their time slot and SKUs. Write `<work>/day.txt`:
```
## 12 PM: 9 Dec listings
BERACMDCRD, BEPUPMDTAN, SLPOPMDDRD
## 5 PM: Purple SKUs
SGJANMDEBLK SGKATMDEBLK ...
```
When the work is not known, use the rows the tool or a skill stamped today instead: `--from-sheet-date <YYYY-MM-DD>` (optionally `--tabs Caprese`).

### 2. Read the facts
```
node <skill-dir>/scripts/daily-report.mjs --plan <work>/day.txt --out <work>/report
```
It writes `<work>/report.md` (per section: products by state, with client-request notes and missing images) and `<work>/report-links.csv` (one line per product with storefront and admin links). If Shopify cannot be reached, add `--no-shopify` and say in the report that states come from the sheet.

### 3. Write the update in this format
Use only the facts from step 2 and the session's own logs. Count products and SKUs exactly; say "of" totals.

```
Today's Product Update (<D Mon>): <Brand>
<Brand> <one sentence: what moved today, with counts, e.g. "9 Dec listings: 8 of 11 are live. 2 are Draft on the client's request, and Alison is waiting for images.">

<Time>: <task name>

* Live (<n> of <total>): <product names>.
* Draft on client request (<n>): <names>.
* Not live (<n>): <name>, because <reason>.
* Needed from <client>: <what, with SKU>.

<Time>: <next task>
...

Product sheet: <Product Master Sheet link>
```
Rules: plain words, product names not SKUs in the lines (SKUs only where the client must act), no internal tool names, and no promises. Price, description and image work get their own bullets with counts (for example "Prices: 37 SKUs were updated to the sheet price, and 8 already matched, so 45 of 51 now match.").

### 4. Hand over
Show the update text for the user to copy, and the path of `report-links.csv` for internal review. Do not post it anywhere; the user sends it.

## Check this skill still works (read only)
Write a `day.txt` with `## Test` and `SHOCEDCBSGN, SHOCEDMDSGN, KLIQSTCBPEB` and run step 2. Expect Shock Edge as `Live` (one product holding both sizes' colours or separate products, as on Shopify) and Klique as `Draft`, and a links file with one line per product.
