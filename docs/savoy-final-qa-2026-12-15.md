# Savoy Paris pre-launch QA

This report records the Draft review. See the [Savoy Paris Online Store launch report](savoy-online-store-launch-2026-12-15.md) for the verified Online Store release.

All 18 SKUs passed local field, price, barcode, product description, and image checks. All 9 products were unpublished Drafts at review, with colour-neutral titles and both colour tags verified in Shopify Admin.

At review, all 18 sheet rows showed `Not to take` and retained the earlier AI QA failure note. Shopify reported zero online sellable units for all 18 variants, and nine variants had inventory tracking enabled.

Capacity needs confirmation for both colours on the five products below. The comparison uses the outside box volume implied by the recorded dimensions.

| Product | Listed capacity | Box volume from listed dimensions |
| --- | ---: | ---: |
| Savoy Paris Montre Hybrid | 45 L | 40.30 L |
| Savoy Paris Montre Cabin | 45 L | 40.30 L |
| Savoy Paris Marais Cabin | 41 L | 40.74 L |
| Savoy Paris Marais Medium | 73 L | 69.77 L |
| Savoy Paris Marais Large | 110 L | 104.81 L |

At review, the alt text for 58 images across 8 SKUs named the other colour. The [framing and alt-text update](savoy-framing-and-alt-2026-12-15.md) records the correction. The current variant galleries, thumbnails, and first images matched the expected Shopify media.

All 16 accessible master-sheet previews verified the thumbnail and first gallery image. 16 showed the earlier colour-specific page heading even though Shopify Admin shows the corrected title. The two other master-sheet page requests were rate-limited. Their current Shopify image assignments matched the previously verified preview. Shopify returned HTTP 429 for the current Admin preview links, so the rendered heading could not be reconfirmed through those links.

At review, Shopify stored colour-specific SEO titles for 7 products and colour-specific SEO descriptions for 9. The active Savoy theme builds the product page heading and displayed page metadata from the shared product title.

- SKU-by-SKU checks (`data/runtime/savoy-final-qa-2026-12-15/qa-by-sku.csv`)
- [Savoy master-sheet status and product links](https://docs.google.com/spreadsheets/d/1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg/edit?gid=1006#gid=1006&range=BH2%3ABK19)
