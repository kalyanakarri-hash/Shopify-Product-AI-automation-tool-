# Savoy Paris key features · 16 December 2026

## Approved carousel release

The live Savoy theme `162415444039` now displays the nine launch products' Key Features above Specifications using the Eiffel Cabin cards. The section reads `custom.feature_list_titles` when curated highlights are absent. It splits each entry at the first spaced hyphen and preserves title-only entries. The previous accordion remains available outside the nine products.

On screens up to 600px wide, Savoy lists with two or three cards now support horizontal swiping with 28px side padding, matching longer carousels. Concorde Cabin retains its two static desktop cards. The release changed only `sections/ui-savoy-pdp.liquid` and `assets/pages-ui-savoy-pdp.css`. Product data, pagination and collection order were unchanged.

Both files matched the Shopify readback byte for byte. The backups, deployed files and browser checks are under `data/runtime/savoy-carousel-review/release/`. Shopify [synced the Liquid and compiled CSS](https://github.com/bombaydc/vip/commit/6d7d8b4350dca8c1ae2bb093b3382cd5a09630e4). The [matching SCSS source](https://github.com/bombaydc/vip/commit/5b30a5ce95dc8dca5accd9888b3d1b9419723c81) preserves mobile swiping on future theme builds.

Live Chromium verification passed all 36 checks across 18 colour SKUs at 1440 × 900 and 390 × 844 with touch emulation. Checks covered the active variant, ordered feature text, absence of duplicate accordions, desktop controls and mobile swipes. Direct variant URLs passed on retry after some storefront requests showed a connection check or timed out.

## Earlier accordion release

The first fix displayed the existing Shopify product metafield `custom.feature_list_titles` in a Key Features accordion above Specifications. The section previously read Savoy-specific highlights and omitted the listing's feature list.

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

The earlier accordion files, sheet note changes and storefront checks are under `data/runtime/savoy-features-2026-12-16/`.
