# Caprese 11 Dec discount sheet: price column note

Source file: `Caprese-BOMBAY DC listing details-11TH DEC.xlsx`, Sheet1 (headers on row 3).
Rows in scope: the 355 rows highlighted in peach (Orange, Accent 2, Lighter 60%). All are Caprese, and all have Discount (K) = 40%.

## Decision (11 Dec 2026)

**Use Selling Price (column L) as it is** for the Shopify price. Decided by the user.

| Column | Header | Used for |
|---|---|---|
| G | Seller SKU | Finding the variant on Shopify |
| J | MRP | Shopify **compare-at price** |
| L | Selling Price | Shopify **price**, rounded to 2 decimals |
| K | Discount | Not used for the price |

## Typed Selling Price: checked cell by cell

Every peach row's column L was opened to see whether it holds a formula or a typed number.

| Column L holds | Peach rows | Value |
|---|---|---|
| Formula `=SUM(J−J×K)` | 285 | MRP × 0.6 (40% off) |
| **Typed number** | **70** (rows 3038–3224) | **Equal to MRP (0% off)** |

None of the 70 typed values equals the 40% price. All of them equal the full MRP.

**What this means with column L:** those 70 SKUs get price = MRP. Price and compare-at price are the same, so Shopify shows **no discount** on them, even though column K says 40%.

Full list of the 70: [caprese-11dec-typed-selling-price.csv](caprese-11dec-typed-selling-price.csv).

### The 11 typed-L SKUs that are on Shopify

| Seller SKU | Sheet row | Status | Shopify price now | Compare-at now | New price (col L) | Result |
|---|---|---|---|---|---|---|
| SGCHLMDBGE | 3038 | Draft | 2,499.00 | 2,499.00 | 2,499.00 | Already matches, skip |
| SGILOMDBLK | 3039 | Draft | 3,299.00 | 3,299.00 | 3,299.00 | Already matches, skip |
| BEPUPMDTAN | 3040 | Active | 3,799.00 | 3,799.00 | 3,799.00 | Already matches, skip |
| SGINDSMEAQU | 3041 | Active | 2,599.00 | 2,599.00 | 2,599.00 | Already matches, skip |
| TEELCLGDBE | 3045 | Active | 5,999.00 | 5,999.00 | 5,999.00 | Already matches, skip |
| TEJELYMDNVY | 3207 | Active | 1,649.50 | 3,299.00 | 3,299.00 | Goes up to full MRP |
| CHAYRAMDGRN | 3217 | Active | 2,519.10 | 2,799.00 | 2,799.00 | Goes up to full MRP |
| CHROSMDRED | 3220 | Active | 2,519.10 | 2,799.00 | 2,799.00 | Goes up to full MRP |
| CHKYOBMDGRN | 3221 | Active | 2,519.10 | 2,799.00 | 2,799.00 | Goes up to full MRP |
| CHABRIMDSLR | 3222 | Active | 2,249.10 | 2,499.00 | 2,499.00 | Goes up to full MRP |
| SGTRICMDOPW | 3224 | Active | 4,499.10 | 4,999.00 | 4,999.00 | Goes up to full MRP |

The other 59 typed-L SKUs are **not on Shopify yet**.

## Totals for the update (using column L)

| Group | Count |
|---|---|
| Update price and compare-at | 289 (286 Active, 3 Draft) |
| Already matches, skip | 7 (the 5 above, plus HOPERSMBLK and WTVEGBSMCBR) |
| Not on Shopify | 59 |
| Of the 289: price goes up | 263 |
| Of the 289: price goes down | 26 |

## Suggestion for the client

In rows 3038–3224, column L is a typed number. Ask that it be the same formula as the rows above (`=J−J×K`), so that Selling Price follows Discount.

## Related files
- Full comparison of all 355 peach rows against Shopify: [caprese-11dec-peach-vs-shopify.csv](caprese-11dec-peach-vs-shopify.csv)
- The 70 typed Selling Price rows: [caprese-11dec-typed-selling-price.csv](caprese-11dec-typed-selling-price.csv)
