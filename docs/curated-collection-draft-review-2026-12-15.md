# Curated Collection Draft review

On 15 December 2026, nine new products from the KPKB listing CSV were created as unpublished Shopify Drafts and added to Curated Collection. The existing Vanguard Plus 82 (`STVPW82CAST`) was excluded from the new batch. Shopify confirmed all 21 original products were still Draft. The public collection returned zero products, and all nine new public product endpoints returned 404. All nine Shopify-generated previews returned the expected product heading.

[Shopify preview links and prices](../exports/sku-status/curated-collection-2026-12-15/draft-previews.md)

| SKU | Drive photo used in the Draft |
|---|---|
| `LPBPFBPCGRY` | SKU-labelled grey Fox Business Pro backpack |
| `STVAP59CAST` | Bright Blue Vanguard Plus, 59 cm |
| `LEXUSC76AST` | Lexus 76 cm in Caster Grey, Atlantis Green and Coral Pink |
| `GLIPLC55AST` | SKU-labelled green Glider Plus, 55 cm |
| `GLIPLC67AST` | Blue Glider Plus, 67 cm |
| `STVAP71CAST`, `LEXUSC55AST`, `LEXUSC66AST`, `GLIPLC79AST` | Awaiting photos that match these sizes |

Seven unique Drive photos were attached across the five matching Drafts. Each folder's `0.webp` and `1.webp` were identical. Shopify confirmed the first image as the variant thumbnail and the unique photos in the variant gallery. The unlabelled sizes were matched using the front pocket layout for [Vanguard Plus 59](https://www.nykaafashion.com/skybags-vanguard-plus-8w-exp-str-59-bright-blue-s/p/8496334), the retailer photo labelled with the [Glider Plus 67 SKU](https://www.flipkart.com/vip-glider-plus-8w-strolly-67-360-ast-check-in-suitcase-8-wheels-26-inch/p/itmd2c9c6196b6cd), and the front moulding and handle position on the [Lexus 76 Coral](https://www.flipkart.com/vip-lexus-check-in-360-76-cm-large-8-wheels-trolley-bag-hard-luggage-coral-suitcase-30-inch/p/itm7f21e5ec64cdc) and [Lexus 76 Atlantis](https://www.flipkart.com/vip-lexus-check-in-360-76-cm-large-8-wheels-trolley-bag-hard-luggage-atlantis-suitcase-30-inch/p/itmfefb27117c8f4) listings. The shop galleries use the supplied Drive files.

## Draft placeholder update

After the first review, one same-style placeholder was added to each of the four Drafts that lacked an image. The Vanguard Plus 71 uses the Coral 82 cm photo, the Lexus 55 and Lexus 66 each use the Caster Grey 76 cm photo, and the Glider Plus 79 uses the Blue 67 cm photo. Each Draft preview displayed its placeholder and Shopify confirmed the thumbnail and gallery. The image descriptions identify the size actually shown. All 30 collection products remained Draft.

## Before release

- Confirm the Fox Business Pro's CSV values of 9,750 g and 0.25 L, and the Vanguard Plus 71's CSV weight of 416 g. These fields were left blank in the Drafts.
- Confirm Lexus shell material and lock. The CSV specifies polycarbonate and a 3-digit combination lock, while the public VIP Lexus range specifies polypropylene and a flush TSA lock. The Drafts omit those two specifications pending confirmation. [VIP Lexus Large](https://vipbags.com/products/vip-lexus-strolly-55-360-large)
- The live VIP theme uses the standard Shopify product loop for the Curated Collection. For the eventual launch, set the nine reviewed products to Unlisted and use a dedicated Curated Collection template with a product-reference list containing the nine Draft IDs. The custom template should render the referenced product cards directly. Shopify hides Unlisted products from its standard collection grids, search, recommendations, Catalog and sitemap. Three new Drafts already qualify for other automatic collections in Admin, so verify those pages, search, predictive search, recommendations, and the sitemap in the release review. [Shopify Unlisted product behavior](https://shopify.dev/docs/apps/build/product-merchandising/unlisted-products)
- Direct product-page URLs are still usable for Unlisted products. If direct URLs must also be blocked, confirm the access rule and review an access-control implementation before release.
- Replace the four size-mismatched placeholders with approved size-specific photos during release review.

During the Draft review, no products or themes were published and no master rows were queued.

## Online Store release

After approval, all ten products in the listing, including the existing Vanguard Plus 82, were made available on the Online Store as Unlisted. The dedicated [Curated Collection](https://vipbags.com/collections/curated-collection) grid displayed exactly those ten products. The other 20 collection products were verified as Draft. The ten products were absent from predictive search, the All Products feed and the three other automatic collections they matched in Admin. The Vanguard Plus 82's old Point of Sale and Bulk Upload channel assignments were removed. The four size-mismatched placeholders remain on the released products pending replacement.

The public collection uses a dedicated Shopify theme template and an explicit product-reference list. The default collection template was preserved. Direct product pages remain available to shoppers with their URLs, as requested.

## Curated Collection listing layout

On 15 December the dedicated template switched to `sections/curated-collection-plp.liquid`. It replaces the standalone grid and the empty listing beneath it with a single VIP listing. It uses the live theme's `ui-product-card` snippet and collection styles. The sidebar and mobile drawer filter the ten references locally. No product records or other collection templates changed.

Chrome checks on the public URL at 1440 and 390 pixels verified all ten product links and cards, the count, filter combinations, clearing and price sorting in both directions. Cabin returned three results, then one with the ₹2,500–₹5,000 price range. Blue returned six, then two with the 3–4 kg range. The Fox backpack and Vanguard Plus 71 have no recorded weight. The Bestsellers option stays hidden while no cards have bestseller tags.

The previous template, deployment log, verified section and screenshots are in `exports/sku-status/curated-collection-2026-12-15/release/plp/`. The temporary preview template was removed after publishing.

## Lexus gallery update

The three supplied Lexus photographs were matched to their prepared WebP copies and used across all sizes. The 55 cm and 66 cm grey placeholders were detached from those products. The 76 cm gallery already contained the three supplied photos and was retained. All three remain Unlisted. The photographs represent the range and are shared across sizes.

| SKU | First photo | Second | Third |
| --- | --- | --- | --- |
| LEXUSC55AST | Coral Pink | Atlantis Green | Caster Grey |
| LEXUSC66AST | Atlantis Green | Coral Pink | Caster Grey |
| LEXUSC76AST | Caster Grey | Atlantis Green | Coral Pink |

Shopify confirmed the thumbnail and gallery order for each size. The public collection showed the correct lead photos and all three product pages returned HTTP 200 in Chrome with three gallery images each. The snapshots and verification records are in `exports/images-to-live/curated-lexus-2026-12-15/`.
