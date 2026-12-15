# Savoy Paris title, tag, and QA update

This report records the Draft review. See the [Savoy Paris Online Store launch report](savoy-online-store-launch-2026-12-15.md) for the verified Online Store release.

The shared title on each of the 9 products now omits the colour suffix. Each product received its missing second-colour tag from the Savoy master sheet. All 9 products were read back as Draft and unpublished.

| Shopify product | Tag added | Verified status |
| --- | --- | --- |
| [Savoy Paris Montre Hybrid](https://admin.shopify.com/store/vip-bags-bdc/products/9302180790343) | SAVOY PARIS MONTRE HYBRID 8W CABIN NAVY | Draft |
| [Savoy Paris Montre Cabin](https://admin.shopify.com/store/vip-bags-bdc/products/9302184296519) | SAVOY PARIS MONTRE  8W STR.CABIN NAVY | Draft |
| [Savoy Paris Montre Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9302187507783) | SAVOY PARIS MONTRE  8W STR.MEDIUM NAVY | Draft |
| [Savoy Paris Montre Large](https://admin.shopify.com/store/vip-bags-bdc/products/9302190850119) | SAVOY PARIS MONTRE  8W STR.LARGE NAVY | Draft |
| [Savoy Paris Marais Rolling Tote](https://admin.shopify.com/store/vip-bags-bdc/products/9302193504327) | SAVOY MARAIS CLASS 8W ROLLING TOTE IVORY | Draft |
| [Savoy Paris Marais Cabin](https://admin.shopify.com/store/vip-bags-bdc/products/9302195732551) | SAVOY MARAIS CLASS 8W STR.CABIN IVORY | Draft |
| [Savoy Paris Marais Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9302199304263) | SAVOY MARAIS CLASS 8W STR.MEDIUM IVORY | Draft |
| [Savoy Paris Marais Large](https://admin.shopify.com/store/vip-bags-bdc/products/9302202056775) | SAVOY MARAIS CLASS 8W STR.LARGE IVORY | Draft |
| [Savoy Paris Concorde Cabin](https://admin.shopify.com/store/vip-bags-bdc/products/9302209462343) | SAVOY CONCORDE 8W STR. CABIN GREEN | Draft |

The local QA checks passed for all 18 exact SKUs. The checks covered titles, tags, descriptions, prices, colours, barcodes, image readiness, and the rendered variant thumbnail and first slide in each Shopify Draft preview.

At review, all 18 master-sheet rows showed `Not to take`. Shopify reported zero online sellable units for all 18 variants, and nine variants had inventory tracking enabled. Capacity exceeds the box-volume estimate from the recorded dimensions for 10 variants across 5 products and needs confirmation.

The separate Claude wording review requires explicit approval to send the applicable master-sheet rows and Shopify Draft details to Claude. Automatic approval review blocked that step before execution. The QA results in this report are from local checks.

- SKU-by-SKU local QA results (`exports/field-patch/savoy-content-2026-12-15/local-qa-results.csv`)
- Shopify title and tag read-back (`exports/field-patch/savoy-content-2026-12-15/verified-complete.csv`)
- Patch log and previous values (`exports/field-patch/savoy-content-2026-12-15/patch-log.csv`)
