# Savoy Paris variant thumbnails

This report records the Draft review. See the [Savoy Paris Online Store launch report](savoy-online-store-launch-2026-12-15.md) for the verified Online Store release.

On 15 December 2026, all 18 listed Savoy Paris colour variants across nine Shopify products were corrected and verified. All nine products were Draft and unpublished during verification.

Each variant image uses the original `0.webp`. The product-page Gallery metafield starts at the original `1.webp` and retains the remaining images in order. For the 16 Montre and Marais variants, a comparison with the exact SKU folders in Drive verified that Shopify had stored source `0.webp` as `-01.webp` and source `1.webp` as `-02.webp`. Concorde retained the original zero and one numbering.

| Shopify product | Verified colour SKUs | Main gallery images per colour |
| --- | --- | ---: |
| [Savoy Paris Montre Hybrid](https://admin.shopify.com/store/vip-bags-bdc/products/9302180790343) | `MONHBDCBGRN`, `MONHBDCBNVY` | 7 |
| [Savoy Paris Montre Cabin](https://admin.shopify.com/store/vip-bags-bdc/products/9302184296519) | `MONT8WCBGRN`, `MONT8WCBNVY` | 6 |
| [Savoy Paris Montre Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9302187507783) | `MONT8WMDGRN`, `MONT8WMDNVY` | 6 |
| [Savoy Paris Montre Large](https://admin.shopify.com/store/vip-bags-bdc/products/9302190850119) | `MONT8WLGGRN`, `MONT8WLGNVY` | 6 |
| [Savoy Paris Marais Rolling Tote](https://admin.shopify.com/store/vip-bags-bdc/products/9302193504327) | `TEMARACRBLK`, `TEMARACRIVY` | 7 |
| [Savoy Paris Marais Cabin](https://admin.shopify.com/store/vip-bags-bdc/products/9302195732551) | `MARACLCBBLK`, `MARACLCBIVY` | 6 |
| [Savoy Paris Marais Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9302199304263) | `MARACLMDBLK`, `MARACLMDIVY` | 6 |
| [Savoy Paris Marais Large](https://admin.shopify.com/store/vip-bags-bdc/products/9302202056775) | `MARACLLGBLK`, `MARACLLGIVY` | 6 |
| [Savoy Paris Concorde Cabin](https://admin.shopify.com/store/vip-bags-bdc/products/9302209462343) | `CONCSTCBBLK`, `CONCSTCBGRN` | 8 |

Shopify read-back confirmed the variant image and gallery order for every SKU. Each of the 18 Draft previews also showed the expected variant box thumbnail and first large image.

- SKU-by-SKU verification (`data/runtime/savoy-variant-thumbnails-2026-12-15/verification.csv`)
- Before snapshot for undo (`data/runtime/savoy-variant-thumbnails-2026-12-15/before.json`)
- Operation log (`data/runtime/savoy-variant-thumbnails-2026-12-15/operations.jsonl`)
- Final Shopify read-back (`data/runtime/savoy-variant-thumbnails-2026-12-15/after-batch.json`)
