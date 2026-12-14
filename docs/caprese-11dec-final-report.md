# Caprese 11 Dec peach discount update: final report

**Date:** 11 Dec 2026
**Source:** `Caprese-BOMBAY DC listing details-11TH DEC.xlsx`, Sheet1
**Scope:** the 355 rows highlighted in peach (all Caprese)
**Rule:** Shopify price = **Selling Price (column L)**. Shopify compare-at price = **MRP (column J)**.
**Method:** updated directly on Shopify (Admin API). 3-SKU pilot first, then the rest. Every SKU was read back from Shopify at the end.

## Result

| | SKUs |
|---|---|
| Peach rows in sheet | 355 |
| On Shopify, now matching J and L (checked) | **296** (291 Active, 5 Draft) |
| Of these: price changed by this update | 289 |
| Of these: already correct, not touched | 7 |
| Not on Shopify, nothing to update | 59 |
| Failed or left over | **0** |

### What changed on the 289 updated SKUs
| Change | SKUs |
|---|---|
| Price went **up** | 263 (most were at 55–70% off, now 40%) |
| Price went **down** | 26 (most were at 10% off, now 40%) |
| MRP (compare-at) also changed | 1 (SLZURILGBSH: 5,499 → 5,998) |

### Discount now showing on Shopify (all 296)
| Discount | SKUs | Why |
|---|---|---|
| 40% off | 285 | Column L is the formula `=J−J×K` |
| **0% off (full MRP)** | **11** | Column L is a **typed number equal to MRP** |

## Needs a client check: 11 SKUs with no discount

In these rows column L is a typed value, not the formula, so it ignores the 40% in column K. Following the rule (price = L), they're now at full MRP.

| SKU | Sheet row | Status | MRP | Price now | Price before | If 40% off |
|---|---|---|---|---|---|---|
| TEJELYMDNVY | 3207 | Active | 3,299 | 3,299.00 | 1,649.50 | 1,979.40 |
| CHAYRAMDGRN | 3217 | Active | 2,799 | 2,799.00 | 2,519.10 | 1,679.40 |
| CHROSMDRED | 3220 | Active | 2,799 | 2,799.00 | 2,519.10 | 1,679.40 |
| CHKYOBMDGRN | 3221 | Active | 2,799 | 2,799.00 | 2,519.10 | 1,679.40 |
| CHABRIMDSLR | 3222 | Active | 2,499 | 2,499.00 | 2,249.10 | 1,499.40 |
| SGTRICMDOPW | 3224 | Active | 4,999 | 4,999.00 | 4,499.10 | 2,999.40 |
| SGCHLMDBGE | 3038 | Draft | 2,499 | 2,499.00 | unchanged | 1,499.40 |
| SGILOMDBLK | 3039 | Draft | 3,299 | 3,299.00 | unchanged | 1,979.40 |
| BEPUPMDTAN | 3040 | Active | 3,799 | 3,799.00 | unchanged | 2,279.40 |
| SGINDSMEAQU | 3041 | Active | 2,599 | 2,599.00 | unchanged | 1,559.40 |
| TEELCLGDBE | 3045 | Active | 5,999 | 5,999.00 | unchanged | 3,599.40 |

**Ask the client:** should these be 40% off? If yes, they should fix column L in rows 3038–3224 to use the formula. Then we re-price these 11.

## Not done

### 1. Not on Shopify: 59 SKUs
There's no product on Shopify for these, so there was nothing to re-price. All 59 also have a typed Selling Price equal to MRP, so check their price when they're uploaded.

BECRESMDBGE, BECRESMDBLK, BECRESMDMRN, BESIMOMDBGE, BESIMOMDBLK, BESIMOMDBRN, CHBLISMDSLV, CHDAZZMDGLD, CHDAZZMDMUV, CHEVERMDRED, CHSATIMDRED, LPAGBLGBLK, LPAGBLGDBN, LPBPAPLGBGE, LPBPAPLGBLK, LPBPAPLGOGN, LPBPATLGBLK, LPBPCRLGBLK, SGAGASMDBN, SGBETTMDBGE, SGBETTMDBLK, SGBETTMDBSH, SGBETTMDMRN, SGCIKMDBSH, SGCIKMDMNT, SGJOSESMBLK, SGJOSESMCRD, SGKIKMDTAN, SGLASSMDBLU, SGLASSMDMRN, SGMRCSMBEG, SGPRIMSMFPK, SGPRIMSMPBL, SGROCMDTAN, SGROMISMBLK, SGROMISMPPK, SGTABBMDBUR, SGTABBMDDPK, SGTABIMDBLK, SGTESSMDBLK, SGTESSMDBUR, SGTESSMDLLC, SLAGAMDBLK, SLAGAMDDBN, SLIVAMDBLK, SLIVAMDCHY, SLIVAMDOLV, SLIVAMDTAN, TEAGLLGBLK, TEAGLLGDBN, TEALLILGBLK, TEALLILGBUR, TEAZLLGBLK, TEBRUNMDBLK, TEBRUNMDTAN, TELPRILGBLK, TELPRILGTAN, TERICKLGBGE, TERICKLGBLK

### 2. Master Sheet sync: done (11 Dec 2026)
The **Caprese tab** of `VIP D2C - Productsheet` was synced for the **287** peach SKUs that have a row there. Every row was read back and checked.

| Column | Written |
|---|---|
| N MRP | Column J |
| O LP | Column L |
| P Consumer Discount | New % (only where it already had a value) |
| BK Product URL | Live product page (Active products only) |
| BL Product Status / BM Shopify Product ID | From Shopify |
| BN Last Updated | `2026-12-11` |

- **Filter view:** "Caprese peach price update 11 Dec" shows just these 287 rows: https://docs.google.com/spreadsheets/d/1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg/edit#gid=1003&fvid=1696476510
- **9 SKUs that were on Shopify but in no Master Sheet tab were added** as rows 2879–2887 (Automation Status `Dont Upload`, with URL, status and product ID filled in). TEJELYMDNVY and SGTRICMDOPW came in fully through the tool's client import. The client rows for the other 7 have no title or EAN, so those are minimal rows: title, colour and EAN from Shopify, other details blank, and a note in Reason. SGMOACMDOCR and SGMOACMDRED have no barcode on Shopify, so their EAN is blank.
- The filter view now covers all **296** peach SKUs on Shopify. **293** have a Product URL; the 3 without are Drafts with no public page.
- Column BO (Selling Price) has a date format on older rows, so some show dates such as `1901-06-07` (row 2878, for example). The 9 new rows were set to number format. Older rows weren't changed.
- Old sheet values, for undoing the sync: [caprese-11dec-master-sheet-sync.csv](caprese-11dec-master-sheet-sync.csv)
- Product URLs for all 296 SKUs (119 product pages; 5 Drafts have none): [caprese-11dec-product-urls.csv](caprese-11dec-product-urls.csv)

## Rows outside the peach set: unchanged

An update of all sheet rows was started and then stopped. It had changed 42 SKUs, all outside the peach set. **All 42 were put back to their old prices** and checked on Shopify. No row outside the peach set has changed.

## Files
| File | What it is |
|---|---|
| [caprese-11dec-update-log.csv](caprese-11dec-update-log.csv) | Old and new price/compare-at for the 289 updated SKUs (for undoing a change) |
| [caprese-11dec-undo-42-log.csv](caprese-11dec-undo-42-log.csv) | The 42 non-peach SKUs put back to their old prices |
| [caprese-11dec-peach-vs-shopify.csv](caprese-11dec-peach-vs-shopify.csv) | Sheet vs Shopify comparison before the update |
| [caprese-11dec-typed-selling-price.csv](caprese-11dec-typed-selling-price.csv) | The 70 peach rows with a typed Selling Price |
| [caprese-11dec-price-column-note.md](caprese-11dec-price-column-note.md) | Why column L is unreliable in rows 3038–3224 |
