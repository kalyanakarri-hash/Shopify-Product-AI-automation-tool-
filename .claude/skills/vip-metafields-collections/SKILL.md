---
name: vip-metafields-collections
description: Authoritative VIP Bags Shopify catalog schema, metafield definitions (56 Product, 36 Variant, 6 Collection), 5 metaobject schemas, brand-wise template suffixes, 5 standard Type codes (HL/SL/BP/DF/FS), 22 Smart Collections, and 234 Custom Collections. Use when mapping products, generating Matrixify/GraphQL payloads, creating collections, or auditing metafields.
---

# VIP Bags — Product Upload, Metafields & Collection Automation Reference

Verified against the live VIP Bags Shopify store (`vipbags.com`, 2,062 products, 22 Smart Collections, 234 Custom Collections, 98 Product/Variant/Collection metafield definitions) and storefront theme codebase.

## Live Reference Data Files

The full Matrixify CSV exports from the live store are stored in `data/shopify-reference/`:
- `data/shopify-reference/Metafield_Definitions.csv` — All 98 Product, Variant, and Collection metafield definitions with types, validations, and access options
- `data/shopify-reference/Metaobject_Definitions.csv` — All Metaobject schemas and field definitions
- `data/shopify-reference/Smart_Collections.csv` — All 22 Smart Collections with exact `Must Match` and `Rule` definitions
- `data/shopify-reference/Custom_Collections.csv` — All 234 Custom Collections with handles, titles, template suffixes, and image URLs

Query these CSVs directly whenever you need exact collection handles, metafield validations, or metaobject field keys.

---

## 1. Product Metafield Definitions (56 Total)

### 1.1 Key `custom.*` Product Metafields (47 Definitions)
- **Filtering & Taxonomy**: `custom.filter_product_type` (`single_line_text_field`, **Usable in Collection Condition**, primary PLP type filter), `custom.type` (`list.single_line_text_field`), `custom.product_type` (`list.mixed_reference` → `product_type_filter`), `custom.pattern` (`single_line_text_field`), `custom.brand_type` (`single_line_text_field`), `custom.custom_label_0` (`single_line_text_field`)
- **PDP Copy & Accordions**: `custom.description` (`single_line_text_field`), `custom.description_subtitle` (`single_line_text_field`), `custom.subtitle` (`single_line_text_field`), `custom.material_care` (`multi_line_text_field`), `custom.support_text` (`multi_line_text_field`)
- **Warranty / Delivery / Return**: `custom.warranty_title`, `custom.warranty_description` (`multi_line_text_field`), `custom.warranty_type`, `custom.warranty_duration`, `custom.delivery_title`, `custom.delivery_description` (`multi_line_text_field`), `custom.return_title`, `custom.return_description` (`multi_line_text_field`)
- **Features & Specs**: `custom.feature_list_title`, `custom.prod_features` (`list.metaobject_reference` → `product_features`), `custom.product_specification` (`list.metaobject_reference` → `product_specification`), `custom.spec_title` (`list.single_line_text_field`), `custom.spec_description` (`list.single_line_text_field`), `custom.feature_list_titles` (`list.single_line_text_field`), `custom.feature_list_descs` (`list.single_line_text_field`), `custom.feature_list_icons` (`list.file_reference` Image), `custom.feature_images` (`file_reference` Image), `custom.feature_image` (`file_reference`), `custom.featured_title`, `custom.feature_filters` (`metaobject_reference` → `filter_features`)
- **Product-Level Spec Fallbacks**: `custom.number_of_wheels`, `custom.locking_mechanism`, `custom.number_of_pockets`, `custom.number_of_zips`, `custom.inner_material`, `custom.laptop_size`, `custom.number_of_external_pockets`, `custom.side_pockets`
- **Merchandising & Cross-Sell**: `custom.size_compare_products` (`list.product_reference`), `custom.essential_products` (`list.product_reference`, max 5), `custom.video` (`file_reference` Video), `custom.home_products`
- **Savoy Paris**: `custom.savoy_featured_essentials` (`list.mixed_reference` → `savoy_featured_essentials`), `custom.savoy_featured_section_title`, `custom.savoy_the_essentials` (`multi_line_text_field`)
- **Avoid**: `custom.types` (unused duplicate of `custom.type`)

### 1.2 Other Product Namespaces (9 Definitions)
- `product.featured_description` (`multi_line_text_field`) — **Gotcha**: theme reads `custom.featured_description`!
- `mm-google-shopping.custom_product` (`boolean`)
- `shopify.color-pattern` (`list.metaobject_reference` → `shopify--color-pattern`)
- `shopify.carry-options` (`list.metaobject_reference` → `shopify--carry-options`)
- `shopify.disclosure` (`list.disclosure_reference`)
- `shopify--discovery--product_recommendation.complementary_products` (`list.product_reference`, max 10)
- `shopify--discovery--product_recommendation.related_products` (`list.product_reference`, max 10)
- `shopify--discovery--product_recommendation.related_products_display` (`single_line_text_field`: `ahead` / `only manual`)
- `shopify--discovery--product_search_boost.queries` (`list.single_line_text_field`, max len 100, max 10)

---

## 2. Variant Metafield Definitions (36 Total)

> **CRITICAL**: Almost all technical specifications and gallery media live on **Variants** (not Products). The storefront theme automatically loops through every non-blank key in `current_variant.metafields.custom` to render the PDP Specifications table (skipping `gallery`, `nickname_for_plp`, `nickname`, and `spec_*`).

### 2.1 `custom.*` Variant Metafields (20 Definitions)
`inner_material`, `outer_material`, `number_of_compartments`, `nickname_for_plp` (card title on PLP & related items — overrides product title/subtitle), `number_of_zips`, `gallery` (`list.file_reference` — per-variant PDP & card media gallery), `closure_type`, `strap_type`, `number_of_pockets`, `number_of_external_pockets`, `side_pockets`, `locking_mechanism`, `number_of_wheels`, `luggage_size`, `expandable`, `laptop_sleeve`, `rain_cover`, `laptop_size`, `tablet_sleeve`, `non_returnable` (`boolean`).

### 2.2 `dimension.*` Variant Metafields (5 Definitions — Pure Decimals Only!)
- `dimension.height_cm` (`number_decimal`)
- `dimension.length_cm` (`number_decimal`)
- `dimension.width_cm` (`number_decimal`)
- `dimension.weight_kg` (`number_decimal`)
- `dimension.capacity_l` (`number_decimal`)

**Strip all units** (`cm`, `kg`, `L`, `Litres`) before uploading; the theme appends units automatically.

### 2.3 `mm-google-shopping.*` Variant Metafields (11 Definitions)
`age_group`, `condition`, `gender`, `mpn`, `size_system`, `size_type`, `custom_label_0` … `custom_label_4`.

---

## 3. Collection Metafields (6) & Metaobject Schemas (5)

### Collection Metafields
1. `custom.bf_order_count` (`number_integer`)
2. `custom.sub_collections` (`list.collection_reference`) — PLP sub-collection pills/tabs
3. `custom.collection_subtitle` (`single_line_text_field`) — Savoy header also checks `custom.subtitle`
4. `custom.filters` (`list.metaobject_reference` → `product_features`) — PLP sidebar feature filters
5. `custom.product_type` (`list.mixed_reference` → `product_type_filter`) — PLP top visual type filter cards
6. `custom.banner` (`file_reference` Image) — **Gotcha**: theme looks for `custom.desktop_banner` / `custom.banner_desktop` / `custom.mobile_banner` / `custom.banner_mobile`, falling back to `collection.image`. Always set `collection.image` as reliable default.

### Metaobject Schemas
- `product_features`: `icon` (`file_reference`), `title` (`single_line_text_field`), `description` (`rich_text_field`), `filter_status` (`boolean`)
- `product_specification`: `title` (`single_line_text_field`), `value` (`single_line_text_field`)
- `product_type_filter`: `name` (`single_line_text_field`), `image` (`file_reference`), `vendor` (`single_line_text_field`)
- `savoy_featured_essentials`: `title` (`single_line_text_field`), `description` (`multi_line_text_field`), `image` (`file_reference`)
- `filter_features`: `interiors_that_do_the_organising_for_you` (`single_line_text_field`)

---

## 4. Product Organization & Brand Matrix

### Vendors (Exact Case-Sensitive Strings) & Template Suffixes
Never compute Template Suffix blindly as `vendor.toLowerCase()`.

| Vendor | Brand Slug / Handle Prefix | Standard Product & Collection Template Suffix | Black Friday Product Suffix | Black Friday Collection Suffix |
|---|---|---|---|---|
| `Caprese` | `caprese` | `caprese` | `caprese-black-friday` | `caprese-black-friday` |
| `Skybags` | `skybags` | `skybags` | `skybags-black-friday` | `skybags-black-friday` |
| `Aristocrat` | `aristocrat` | `aristocrat` | `aristocrat-black-friday` | `aristocrat-black-friday` |
| `VIP` | `vip` | `""` (empty = Default) | `vip-black-friday` | `vip-black-friday-plp` |
| `Alfa` | `alfa` | `alfa` | `alfa-black-friday` | `alfa-black-friday` |
| `Savoy` | `savoy-paris` (`savoy-` handles) | `savoy-paris` | *(none)* | *(none)* |

> Never assign `collection.test.json` in automation.

### Standard `Product Type` Codes (Use ONLY these 5!)
- `HL` — Hard Luggage / Hard Trolley (Aristocrat, Skybags, VIP, Alfa, Savoy)
- `SL` — Soft Luggage / Soft Trolley (Aristocrat, Skybags, VIP, Alfa, Savoy)
- `BP` — Backpack (Skybags, Alfa, Aristocrat, VIP)
- `DF` — Duffle / Duffle Trolley (Aristocrat, Skybags, VIP)
- `FS` — Fashion / Handbags & Accessories (Caprese)

Avoid legacy strings (`Luggage`, `Tote`, `Backpack`, `Wallet`, etc.) in `Type`; put granular sub-type in `custom.filter_product_type` and `Tags`.

### Special Tag Behaviors
- `AW26` → triggers AW26 badge
- `black-friday` → triggers Black Friday theme mode
- `featured` → adds `.featured` card class
- `feature` → enables `custom.video` on PLP
- `no-cod` → disables COD

---

## 5. Collections: Smart (22) vs. Custom (234)

**CRITICAL**: 91% of PLPs (234 of 256) are **Custom (Manual) Collections**. Simply setting `Vendor`, `Type`, and `Tags` only auto-populates the 22 Smart Collections. Automation **must explicitly link products** to the appropriate brand-wise Custom Collections (`collects` / `collectionAddProducts` or Matrixify `Custom Collections` / `Products -> Collections`).

Check `data/shopify-reference/Smart_Collections.csv` and `data/shopify-reference/Custom_Collections.csv` for exact handles before creating or assigning collections.

---

## 6. Key Automation Gotchas Checklist

1. **Variant Specs Auto-Render**: Do not store internal/system flags in `variant.metafields.custom.*` unless you want them printed in the PDP Specifications table.
2. **Pure Decimal Dimensions**: Strip units from `dimension.*` fields.
3. **`custom.featured_description` vs `product.featured_description`**: Align if populating PDP Highlights intro description.
4. **Collection Banner**: Set `collection.image` as the reliable default fallback.
5. **VIP & Savoy Template Suffixes**: VIP = `""`, Savoy = `"savoy-paris"`.
6. **Minimum Required Metafields for Clean Launch**:
   - **Product**: `Vendor`, `Type` (`HL`/`SL`/`BP`/`DF`/`FS`), `Template Suffix`, `Tags`, `custom.filter_product_type`, `custom.description_subtitle`, `custom.material_care`, `custom.warranty_title`, `custom.warranty_description`, `custom.warranty_type`, `custom.warranty_duration`, `custom.delivery_title`, `custom.delivery_description`, `custom.support_text`, `custom.feature_list_title`, `custom.prod_features`, `custom.size_compare_products` (for luggage), `shopify.color-pattern`.
   - **Variant**: `custom.gallery`, `custom.nickname_for_plp`, `dimension.height_cm`, `dimension.length_cm`, `dimension.width_cm`, `dimension.weight_kg`, `dimension.capacity_l`, plus relevant `custom.*` specs (`outer_material`, `inner_material`, `closure_type`, `number_of_compartments`, `number_of_zips`, `number_of_pockets`, `number_of_wheels`, `locking_mechanism`, `luggage_size`, `strap_type`, etc.).
