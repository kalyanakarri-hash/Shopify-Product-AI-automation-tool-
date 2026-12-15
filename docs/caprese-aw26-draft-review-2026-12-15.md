# Caprese AW26 Draft review and release

On 15 December 2026, the 16 missing Caprese AW26 SKUs were created in Shopify, and images were added to the existing Noa Draft. The review covered 17 SKUs across eight Draft products. Shopify confirmed the variant thumbnails and all 187 gallery images at 1920 × 2400.

Shopify preview links by SKU (`exports/onboarding/caprese-aw26-2026-12-15/preview-links.md`) · SKU status audit (`exports/onboarding/caprese-aw26-2026-12-15/shopify-status.csv`) · Operation log (`exports/onboarding/caprese-aw26-2026-12-15/operations.jsonl`)

| Shopify Draft | SKUs prepared for review | WebP images |
| --- | --- | ---: |
| [Noa Wallet Medium](https://admin.shopify.com/store/vip-bags-bdc/products/7657930096711) | `SLNOAMFPK` | 17 |
| [Clayton Sling Small](https://admin.shopify.com/store/vip-bags-bdc/products/9305314033735) | `SGCLAYSMDBE` | 10 |
| [Clayton Tote Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9305314230343) | `TECLAYMDBRN`, `TECLAYMDOLV` | 20 |
| [Clayton Tote Small](https://admin.shopify.com/store/vip-bags-bdc/products/9305314394183) | `TECLAYSMBLK`, `TECLAYSMBRN`, `TECLAYSMDBE`, `TECLAYSMOLV` | 40 |
| [Bliss Clutch Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9305313542215) | `CHBLISMDBLK`, `CHBLISMDMRN` | 22 |
| [Promise Clutch Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9305314558023) | `CHPRMSMDBLK`, `CHPRMSMDGLD`, `CHPRMSMDMRN` | 33 |
| [Luna Satchel Large](https://admin.shopify.com/store/vip-bags-bdc/products/9305314852935) | `SLLUNLGBLK`, `SLLUNLGBRN`, `SLLUNLGBGE` | 33 |
| [Luna Laptop Tote Large](https://admin.shopify.com/store/vip-bags-bdc/products/9188046405703) | `TELULPLGBLK` | 12 |

Three new Clayton colours were staged separately for preview because their [Sling Small](https://admin.shopify.com/store/vip-bags-bdc/products/9188042637383) and [Tote Medium](https://admin.shopify.com/store/vip-bags-bdc/products/9188042735687) products were already live. The Luna Laptop Tote preview included Brown and Beige alongside Black. The Black preview rendered all 12 images in Chrome and displayed Sold out.

The shared Bliss description uses colour-neutral wording for Black and Maroon. The Noa gallery excludes an internal product-label reference photo.

## Workbook price check and master sheet

The 11 December Caprese workbook `(7)` has all 17 SKUs on `Sheet1`. Column J MRP matches Shopify for all 17. Column L selling price differs for all 17. Noa shows ₹679.60 at 60% off in the workbook and ₹1,019.40 at 40% off in Shopify. The other 16 workbook rows show full MRP with `NEED TO MAKE LIVE` in the Discount column. Their Shopify Draft prices are at 40% off, matching the Caprese master LP.

During review, the Caprese master tab recorded each Shopify Draft status and product ID, the `Dont Upload` hold, and the two selling prices in the Reason column. All 17 rows passed read-back. Price comparison (`exports/onboarding/caprese-aw26-2026-12-15/workbook-price-comparison.csv`) · Master sheet update log (`exports/onboarding/caprese-aw26-2026-12-15/master-draft-price-log-applied.csv`)

## Go-live release

After approval on 15 December 2026, the automation tool’s Go Live service published the reviewed Drafts to the Online Store at the confirmed 40% discount. All 17 approved SKUs were verified live across eight listings with the same 187 WebP images. The Caprese master tab was updated and read back for all 17 rows, including the live variant URLs. Live SKUs and storefront links (`exports/onboarding/caprese-aw26-2026-12-15/live-verified.csv`) · Release operations (`exports/onboarding/caprese-aw26-2026-12-15/release-operations.jsonl`)

The three Clayton colours moved into their existing live listings with their approved galleries. The two temporary preview Drafts were archived. The Luna Laptop Tote shows Black only on the Online Store. Brown and Beige are still hidden. [Shopify variant publishing](https://shopify.dev/docs/apps/build/sales-channels/product-publishing#variant-level-publishing) · Variant visibility read-back (`exports/onboarding/caprese-aw26-2026-12-15/post-release-variants-status.csv`)

Shopify reported zero inventory on the 17 released SKUs. The live Black Luna Laptop Tote and Olive Clayton Tote pages rendered their galleries, 40% discounts, and Out of Stock messages in Chrome.

Follow-up storefront checks covered the [Clayton Tote Medium gallery and thumbnails](caprese-clayton-tote-medium-gallery-2026-12-15.md) and the [Promise Clutch Medium Gold front photo](caprese-promise-clutch-gold-framing-2026-12-15.md).

## Learnings

- Keep product uploads and publication separate. The [project instructions](../AGENTS.md#shopify-draft-review-before-publishing) require Shopify preview review and explicit user approval before publishing.
- Normalize the relative Clayton hyperlinks with the SharePoint base path before fetching their SKU folders. Check the variant thumbnail and the `custom.gallery` references in Shopify after upload.
- The generic Image Upload AI audit supplies the first variant even for another SKU on the same product. The approved-Draft release verified the exact variant SKU, barcode, price, gallery and visibility for each row. That audit also flagged the client-supplied `Metalic` spelling on Bliss and Promise and the two material descriptions on Promise.
