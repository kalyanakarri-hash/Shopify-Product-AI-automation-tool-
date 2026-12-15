# Savoy Paris Concorde Cabin image replacement

This report records the Draft review. See the [Savoy Paris Online Store launch report](savoy-online-store-launch-2026-12-15.md) for the verified Online Store release.

The revised images replaced all 18 images on the Shopify product and in the two variant galleries on 14 December 2026. Shopify returned the product as Draft after the update. [Concorde Cabin in Shopify Admin](https://admin.shopify.com/store/vip-bags-bdc/products/9302209462343)

| Variant | Images replaced | Verified gallery |
| --- | ---: | --- |
| `CONCSTCBBLK` · Black | 9 | `0.webp` through `8.webp` in Drive order |
| `CONCSTCBGRN` · Green | 9 | `0.webp` through `8.webp` in Drive order |

All 18 revised images passed Shopify processing at 1920 × 2400. Ten source images were compressed to meet the 200 KB catalog limit before upload. The old images were detached from this product and remain available in Shopify Files. [Shopify file reference documentation](https://shopify.dev/docs/api/admin-graphql/latest/mutations/fileUpdate)

The local operation folder records the replacement plan (`data/runtime/concorde-image-replacement-2026-12-14/plan.csv`), original media order and gallery references (`data/runtime/concorde-image-replacement-2026-12-14/before.json`), and verified Shopify state (`data/runtime/concorde-image-replacement-2026-12-14/after.json`).
