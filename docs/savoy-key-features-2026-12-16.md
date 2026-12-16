# Savoy Paris key features · 16 December 2026

The live Savoy product section now reads the existing Shopify product metafield `custom.feature_list_titles` and displays a Key Features accordion above Specifications. The section previously read Savoy-specific highlights and omitted the listing's feature list.

All 84 populated feature cells across 18 colour SKUs matched the New tab export and the 15 December Shopify snapshot. The live storefront returned the expected 80 undisputed entries across all [18 variant links](savoy-online-store-launch-2026-12-15.md) after deployment. Verification checked the HTML list and order, with punctuation and spacing normalized.

## Browser verification

The initial browser review covered VIP theme commit `d783ef1b` on live theme `162415444039`. Chromium passed all 36 checks across nine products and two colours per product.

| Browser layout | Variants passed |
| --- | ---: |
| Desktop, 1440 × 900 | 18/18 |
| Mobile touch emulation, 390 × 844 | 18/18 |

For each product, the tester opened and closed the accordion, switched colours and repeated the checks. The displayed text and order matched the expected list. The expanded content fit without clipping or horizontal overflow. Four mobile colour switches encountered a connection verification page and passed on individual retries.

## Final listing decision

The approved listing displays the New tab as supplied. Both colours of Marais Medium and Large now show the 3.5 cm expander alongside `Expandable = No`. [VIP theme change](https://github.com/bombaydc/vip/commit/31307448)

The four hold notes were removed. All 18 master-sheet rows matched the supplied capacity, Expandable and Key Feature 7 values. A fresh HTML check verified all 84 feature entries across the 18 variant URLs.

The original and deployed copies of `sections/ui-savoy-pdp.liquid`, sheet note changes and storefront checks are under `data/runtime/savoy-features-2026-12-16/`. The local VIP theme checkout matches the deployed section.
