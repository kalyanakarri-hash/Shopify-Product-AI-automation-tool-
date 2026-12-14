# Caprese price update - plan note (14 Dec 2026)

## Source

- File: `CAPRESE shopify-products-export-2026-12-14- disc (2).xlsx`, sheet `Products Export`, header row 3, 3,005 data rows.
- Same sheet shared as Google Sheet `1ZukmUSJunkE75Zykd9A1izzDxQ3YNuU3MfYIdVpP2BA` (gid 2026855405) - it is private, so the attached file is the source.
- Columns used: `M` Variant SKU, `S` Variant Compare At Price (MRP), `T` Revised Discount % (highlighted light blue on all 3,005 rows = the revised discounts), `R` Variant Price = formula `=S*(1-T)` (recalculated selling price, not the current price).
- Current Shopify price and MRP were read live from the store.

## Checks done (read-only)

- **Discount check** (current Shopify discount vs revised discount): **1,938 already correct**, **1,067 need correction** (817 by more than 5 pp, 233 by 2-5 pp, 17 by 0.5-2 pp).
- **MRP-SP check**: all **3,005** rows: SP = MRP x (1 - revised discount). No SP above MRP, no blanks, every Shopify variant has an MRP.
- One MRP difference: `SGCLAYSMBRN` sheet says 2,199, Shopify has 1,999.

## Decisions

- `SGCLAYSMBRN` **keeps MRP 1,999**: the sheet we received on 11 Dec had 1,999 and the MRP was updated later. With 40% off 1,999 the price is already 1,199.40, so this SKU needs no change.
- Scope = highlighted rows only.
- **Duplicate SKUs are held** (21 rows): 10 SKUs appear twice in the sheet on two different products (`SLMRNLGGRN`, `SLMRNLGPNK`, `LPSJTLGBRN`, `TESHILGBLU`, `TEVVILGRED`, `SGAVAMDBLK`, `TEAMIMDTAN`, `TEHAVLGYLW`, `CYAVAMDFUS`, `LPBRSMDPBL`) and `SGSCRSMBYW` matches several variants on Shopify. A price update by SKU could hit the wrong product.

## Final list (flagged sheet, column AE `Update Flag`)

| Update Flag | Rows |
|---|---|
| UPDATE PRICE DOWN | 927 |
| UPDATE PRICE UP | 120 |
| ALREADY CORRECT | 1,936 |
| HOLD - duplicate SKU | 21 |
| NO CHANGE - keep MRP 1999 | 1 |

- **1,047 rows to update** (1,033 Active, 14 Draft). Drafts follow the sheet.
- **0 MRP changes.**
- All recalculated prices have at most 2 decimals, so there is no rounding decision.

## What will change

- Variant price only, on the 1,047 rows. No MRP, no title, no status, no inventory, no new products.

## Steps

1. Pilot 3 Active SKUs, read back, give the 3 product links.
2. User says yes, then update the other 1,044. One log line per SKU, old price/MRP kept for undo.
3. Read back all 1,047 and report mismatches.
4. Final report with the flagged sheet and logs.
5. Optional afterwards: sync the Caprese tab of the master sheet.
6. Duplicate rows wait until the user decides which product each SKU belongs to.

## Files

- Flagged sheet: `exports/price-update/caprese-2026-12-14/caprese-2026-12-14-flagged.xlsx`
- Final list: `exports/price-update/caprese-2026-12-14/plan-flagged.csv`
- Compare with Shopify: `exports/price-update/caprese-2026-12-14/compare.csv`
