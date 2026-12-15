# Caprese price update - final report (14 Dec 2026)

## Summary

3,005 highlighted rows: **1,047 updated**, **1,937 already correct**, **21 held** (duplicate SKU), **0 MRP changes**. Read-back after the run: **2,984 OK, 0 mismatch**.

The operator later confirmed manual completion of all 21 held rows. The counts above describe the automated run and its read-back. See the [VIP Ops handover](handover/2026-12-15-vip-ops.md) for the open pricing follow-ups.

## Source

- File: `CAPRESE shopify-products-export-2026-12-14- disc (2).xlsx` (the `(3)` file has the same SKUs), sheet `Products Export`, header row 3, 3,005 data rows.
- Google Sheet `1ZukmUSJunkE75Zykd9A1izzDxQ3YNuU3MfYIdVpP2BA` (gid 2026855405) is the same sheet but private, so the attached files were used.
- Columns: `M` SKU, `S` MRP (compare-at), `T` Revised Discount % (highlighted light blue on every row), `R` price = formula `=S*(1-T)`.
- Current prices and MRP were read from the live Shopify store.

## Results

| Item | Rows |
|---|---|
| Highlighted rows | 3,005 |
| Updated on Shopify | 1,047 |
| Already correct (no change needed) | 1,937 |
| Held (duplicate SKU) | 21 |
| MRP changes | 0 |
| Read-back after the run | 2,984 OK, 0 mismatch |

- Updates: 927 price down, 120 price up; 14 of them Draft (Drafts follow the sheet).
- Every row not on hold is confirmed at the revised price.

## Pilots

- Pilot 1: `SGGIKMDPBL`, `SGBBBMDBLU`, `TESHWMDOWH` - updated, then **reverted** on request.
- Pilot 2: `TERYNMDTBG`, `HKDAHPEWHT`, `SGBBBMDRED` - updated and verified.
- The full run then re-updated Pilot 1's 3 SKUs (they were part of the 1,044). Undo is available from `update-log-rest.csv` if they should stay reverted.

## MRP decision

`SGCLAYSMBRN` (Caprese Clayton Sling Small) keeps MRP **1,999**: the 11-Dec sheet had 1,999 and Shopify was updated later. With 40% off, its price (1,199.40) was already correct, so no change was made.

## Rows held during the automated run (21)

Each SKU is shared by two products (base + size version), so a price update by SKU could hit the wrong product. Both products carry the same MRP and the same revised price:

| SKU | Product pair |
|---|---|
| SLMRNLGGRN, SLMRNLGPNK | Miranda Satchel + Miranda Satchel Large |
| LPSJTLGBRN | Siji Tresna Laptop Bag + Large |
| TESHILGBLU | Shibori Tote + Large |
| TEVVILGRED | Vivian Tote Large (Draft) + Vivian Tote |
| SGAVAMDBLK | Ava Sling + Medium |
| TEAMIMDTAN | Amelia Tote + Medium |
| TEHAVLGYLW | Havana Tote + Large |
| CYAVAMDFUS | Ava Crossbody + Medium |
| LPBRSMDPBL | Braxton Laptop Sleeve + Medium |
| SGSCRSMBYW | Scarlet Sling + Small - **already at the revised price** |

At the time of the run, 19 of the 21 rows needed a price change and 2 already matched. The operator confirmed completion of the manual follow-up. The automated read-back did not cover those rows.

## Open follow-up

- Master sheet (Caprese tab) sync for the revised discounts is awaiting go-ahead.
- The later run moved `HORAYMDBLK`, `SGOMNSMMMS` and `TEOSTLGBLK` from 40% to 60% off and `SLBASSMCRD` from 40% to 70% off. Confirm which discounts apply before syncing the affected prices.

## Undo

```
node .agents/skills/vip-client-price-update/scripts/shopify-price.mjs undo exports/price-update/caprese-2026-12-14/update-log-rest.csv exports/price-update/caprese-2026-12-14/undo-rest.csv [--only SKU1,SKU2]
```

## Files

- `exports/price-update/caprese-2026-12-14/plan-final.csv` - final list
- `exports/price-update/caprese-2026-12-14/compare-final.csv` - sheet vs Shopify before the run
- `exports/price-update/caprese-2026-12-14/update-log-rest.csv` - old/new price per SKU
- `exports/price-update/caprese-2026-12-14/update-log-pilot2.csv` - pilot 2 log
- `exports/price-update/caprese-2026-12-14/verify-final.csv` - read-back
- `exports/price-update/caprese-2026-12-14/caprese-2026-12-14-flagged.xlsx` - sheet with the `Update Flag` column

## Learnings (for the skill pack)

- The export's Selling Price column can be a formula (`=S*(1-T)`), so the current price must come from Shopify, not the sheet.
- The column T fill covered all 3,005 rows: a highlight is not always a subset.
- A product page opens on its default variant; a price "mismatch" can be the wrong colour selected.
- Client MRP in the sheet can be stale; Shopify may be newer.
- Shared SKUs across a base product and its size version are common in Caprese; check both products before updating by SKU.
