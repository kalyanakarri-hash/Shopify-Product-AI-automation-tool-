# Savoy Paris key features · 16 December 2026

The live Savoy product section now reads the existing Shopify product metafield `custom.feature_list_titles` and displays a Key Features accordion above Specifications. The section previously read Savoy-specific highlights and omitted the listing's feature list.

All 84 populated feature cells across 18 colour SKUs matched the New tab export and the 15 December Shopify snapshot. The live storefront returned the expected 80 undisputed entries across all [18 variant links](savoy-online-store-launch-2026-12-15.md) after deployment. Verification checked the HTML list and order, with punctuation and spacing normalized.

## Browser verification

VIP theme commit `d783ef1b` matches the section deployed to live theme `162415444039`. Chromium passed all 36 checks across nine products and two colours per product.

| Browser layout | Variants passed |
| --- | ---: |
| Desktop, 1440 × 900 | 18/18 |
| Mobile touch emulation, 390 × 844 | 18/18 |

For each product, the tester opened and closed the accordion, switched colours and repeated the checks. The displayed text and order matched the expected list. The expanded content fit without clipping or horizontal overflow. Four mobile colour switches encountered a connection verification page and passed on individual retries.

## Pending client confirmation

Both colours of Marais Medium and Large list a 3.5 cm expander while Expandable says No. The section suppresses that claim while the specification says No. QA notes in [AE14–AE17](https://docs.google.com/spreadsheets/d/1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg/edit?gid=1006#gid=1006&range=AE14:AE17) request confirmation.

The original and deployed copies of `sections/ui-savoy-pdp.liquid`, sheet note changes and storefront checks are under `data/runtime/savoy-features-2026-12-16/`. The local VIP theme checkout matches the deployed section.
