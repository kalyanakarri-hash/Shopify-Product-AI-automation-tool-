# Caprese Clayton Tote Medium gallery and thumbnails

On 15 December 2026, I reordered the 35 existing images for the four colours of the [live Clayton Tote Medium listing](https://vipbags.com/products/caprese-clayton-tote-medium). Each colour starts with a straight-on image. Alternate views and interior photos follow, with feature graphics and lifestyle photos later in the gallery.

| Colour | SKU | Listing or variant thumbnail | Images |
| --- | --- | --- | ---: |
| Black | `TECLAYMDBLK` | Straight-on Black front, also the default product listing image | 7 |
| Dark Beige | `TECLAYMDDBE` | Straight-on front moved ahead of the four-panel collage | 8 |
| Brown | `TECLAYMDBRN` | Verified straight-on front | 10 |
| Olive | `TECLAYMDOLV` | Verified straight-on front | 10 |

Shopify read-back confirmed the product media order, four colour galleries and four variant thumbnails. The [linked Dark Beige page](https://vipbags.com/products/caprese-clayton-tote-medium?variant=50195814645831) displayed all eight photos in the new order. The [Caprese search card](https://vipbags.com/search?type=product&brand=caprese&filter.p.vendor=Caprese&q=Clayton) displayed the new Black front shot.

Original gallery and thumbnail settings (`exports/onboarding/caprese-aw26-2026-12-15/clayton-tote-medium-gallery/before.json`) · Final sequencing (`exports/onboarding/caprese-aw26-2026-12-15/clayton-tote-medium-gallery/verified.json`) · Operation log (`exports/onboarding/caprese-aw26-2026-12-15/clayton-tote-medium-gallery/operations.jsonl`)

## Learnings

- The Caprese product card can use the selected variant's featured image or the default product featured media. Update the variant thumbnails, the first product media item and each variant's `custom.gallery` to make the displays agree. [Shopify media reordering](https://shopify.dev/docs/api/admin-graphql/latest/mutations/productReorderMedia)
