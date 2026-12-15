# Caprese AW26 / AW 26 40% off price update: final report

**Date:** 14 Dec 2026
**Source:** `VIP D2C Devsheet - Product Sheet` (`1ZukmUSJunkE75Zykd9A1izzDxQ3YNuU3MfYIdVpP2BA`), tab `Caprese - AW 26 PriceCheck`
**Scope:** all `531` Caprese `AW26` / `AW 26` rows (`277` `AW 26`, `250` `AW26`, `4` `AW26 `)
**Rule:** Shopify price = **`New SP (40% off)` (column BL, `round(MRP * 0.60, 2)`)**. Shopify compare-at price = **`MRP` (column J)**.
**Method:** updated directly on Shopify via Admin API (`productVariantsBulkUpdate`). `3`-SKU pilot on Active SKUs first, then remaining `357` SKUs, followed by read-back verification of all `481` Shopify variants and live refresh of `Web SP`, `Web Status`, and `Web == New?` in `Caprese - AW 26 PriceCheck`.
**Master sheet (`VIP D2C - Productsheet`):** Shopify pricing ran first. The Caprese tab was synced and verified later on 14 December, as recorded below.

**15 December follow-up:** [17 SKUs published after Draft review](caprese-aw26-draft-review-2026-12-15.md), including 16 from the missing list below and the existing Noa Draft. The operator reported 33 SKUs awaiting requested client images. See the [handover](handover/2026-12-15-vip-ops.md#waiting-on) for the remaining count reconciliation.

## Result

| | SKUs |
|---|---|
| `AW26` / `AW 26` rows in sheet | `531` |
| On Shopify, now matching `40%` off `MRP` (`BL` & `J`, verified) | **`481`** (`445` Active, `36` Draft) |
| Of these: updated by this run | **`360`** (`324` Active, `36` Draft) |
| Of these: already at `40%` off `MRP`, untouched | `121` (`121` Active, `0` Draft) |
| Not on Shopify, nothing to update | `50` |
| Failed or mismatched on read-back | **`0`** |

### Pilot (`3` Active SKUs, verified before bulk run)
| SKU | Old SP -> New SP | MRP (Compare-at) | Check | Storefront Link |
|---|---|---|---|---|
| `HOKAILGFPK` | `1799.60` -> `2699.40` | `4499.00` | `OK` | https://vipbags.com/products/caprese-kairo-hobo-large-fuchsia |
| `SGKAICMDBEG` | `1547.64` -> `2579.40` | `4299.00` | `OK` | https://vipbags.com/products/caprese-kairo-convertible-sling-medium |
| `TEKAICMDFPK` | `4949.10` -> `3299.40` | `5499.00` | `OK` | https://vipbags.com/products/caprese-kairo-laptop-cp-tote-md-fuchsia |

### What changed on the `360` updated SKUs
| Change | SKUs | Notes |
|---|---|---|
| Price went **up** | `167` | Previously discounted deeper than `40%` on Shopify |
| Price went **down** | `193` | Previously discounted less than `40%` on Shopify |
| MRP (compare-at) also changed | `1` | `SGCLAYSMBRN`: `2199.00` -> `1999.00` (SP `1319.40` -> `1199.40`) |

### Discount now showing on Shopify (all `481`)
- All `481` `AW26` / `AW 26` SKUs on Shopify now show **flat `40%` off `MRP`** (`round(MRP * 0.60, 2)` with `0` mismatches in read-back verification and `0` mismatches on live Google Sheet re-check).

## Needs a client check

1. **`1` SKU with MRP change on Shopify (`SGCLAYSMBRN`):** Shopify compare-at MRP changed from `2199.00` to `1999.00` (new SP `1199.40`). Confirm with client if `1999.00` is the latest MRP.
2. **`36` `DRAFT` SKUs updated:** Prices were updated to `40%` off `MRP` in Shopify Draft state; check readiness/images before publishing.
3. **`50` SKUs not on Shopify:** Confirm with client whether these `50` SKUs are still pending upload or excluded.

## Master-sheet sync and outstanding work on 14 December

### Missing from Shopify at the time of the price run (`50` SKUs)
`SGCLAYSMDBE`, `TECLAYMDBRN`, `TECLAYMDOLV`, `TECLAYSMBLK`, `TECLAYSMBRN`, `TECLAYSMDBE`, `TECLAYSMOLV`, `CHBLISMDBLK`, `CHBLISMDMRN`, `CHPRMSMDBLK`, `CHPRMSMDGLD`, `CHPRMSMDMRN`, `SLLUNLGBLK`, `SLLUNLGBRN`, `SLLUNLGBGE`, `TELULPLGBLK`, `CSBLALGAOT`, `CSBLALGMUS`, `CSBLALGTAN`, `CSBRULGBGE`, `CSBRULGBLK`, `CSBRULGOGN`, `SGKALGBLK`, `SGKALGBSH`, `SGKALGTAN`, `TEKALGBLK`, `TEKALGBSH`, `TEKALGTAN`, `TEKAIMDBLK`, `TEKAMDBSH`, `TEKAMDTAN`, `WTKAZALGBSH`, `WTKAZALGTAN`, `WTKAZAMDBLK`, `WTKAZAMDBSH`, `WTKAZAMDTAN`, `SLLIVMDBGE`, `SLLIVMDBSH`, `SLLIVMDTAN`, `TELIVLGBGE`, `TELIVLGBSH`, `TELIVLGTAN`, `SLNAALGBSH`, `SLNAALGTAN`, `SLNAAMDBSH`, `SLNAAMDTAN`, `SGNAAMDBSH`, `SGNAAMDTAN`, `TENAALGBSH`, `TENAALGTAN`

### Master Sheet (`VIP D2C - Productsheet` -> `Caprese` tab)
Synced and verified at `2026-12-14 14:46` IST across all `531` `AW26` / `AW 26` SKUs (`totalVerifiedOk: 531`, `badCount: 0`, `skuCountInMasterNotOne: 0`):
- **Updated existing rows (`269`):** Synced `MRP`, `LP` (`40%` off), `Consumer Discount` (`'40%`), `Product URL` (`Active` only), `Product Status`, `Shopify Product ID`, `Last Updated`; cleared the `19` stale `Price Update` statuses to `GO live`. Undo backup saved.
- **Appended new rows (`262`, rows `2947–3208`):**
  - `212` `ACTIVE` Shopify SKUs appended with `Automation Status = GO live`, `Product Status = Active`, `Product URL`, and `Shopify Product ID` (`24` with full client details; `188` backfilled from Shopify for title, colour, and `118` barcodes).
  - `50` `NOT ON SHOPIFY` SKUs appended with complete client details and blank `Automation Status` (`pending upload`, awaiting Drive image links).

## Files

| File | What it is |
|---|---|
| [caprese-14dec-aw26-compare.csv](caprese-14dec-aw26-compare.csv) | Pre-update sheet vs Shopify comparison across all `531` SKUs |
| [caprese-14dec-aw26-update-log.csv](caprese-14dec-aw26-update-log.csv) | Old and new price/compare-at for all `360` updated SKUs (for undo) |
| [caprese-14dec-aw26-verify.csv](caprese-14dec-aw26-verify.csv) | Post-update read-back verification (`481` `OK`, `0` `MISMATCH`) |
| [caprese-14dec-aw26-master-sync-undo.csv](caprese-14dec-aw26-master-sync-undo.csv) | Old Master Sheet values for the `269` updated existing rows (for undo) |
| [caprese-14dec-aw26-master-appended.csv](caprese-14dec-aw26-master-appended.csv) | Log of all `262` newly appended rows (`2947–3208`) in `Caprese` tab |

## Learnings
- The client collection tag uses inconsistent spacing (`AW 26`, `AW26`, and trailing space `AW26 `), so filtering must normalize whitespace before matching.
- For dev-sheet checks (`VIP D2C Devsheet`), writing live `Web SP`, `Web Status`, and `Web == New?` directly alongside conditional formatting on `Web Status` (`ACTIVE` light green, `DRAFT` light warm yellow) lets ops review pricing parity before touching the Master Sheet.
