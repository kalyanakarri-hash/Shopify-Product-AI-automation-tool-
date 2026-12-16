# Savoy Paris Online Store launch

On 15 December 2026, all 9 Savoy Paris products covering 18 colour SKUs were activated and published on the Online Store. All 18 public variant links showed the expected product and colour, and each product was read back as Active and published in Shopify.

The 18 Savoy master-sheet rows were verified as `GO live` and `Active`, with the live product URL and release timestamp. The old AI QA hold reasons were cleared.

| Shopify product | Live colour SKUs |
| --- | --- |
| [Savoy Paris Montre Hybrid](https://vipbags.com/products/savoy-paris-montre-hybrid) | [`MONHBDCBGRN`](https://vipbags.com/products/savoy-paris-montre-hybrid?variant=50640926736455), [`MONHBDCBNVY`](https://vipbags.com/products/savoy-paris-montre-hybrid?variant=50640927752263) |
| [Savoy Paris Montre Cabin](https://vipbags.com/products/savoy-paris-montre-cabin) | [`MONT8WCBGRN`](https://vipbags.com/products/savoy-paris-montre-cabin?variant=50640969695303), [`MONT8WCBNVY`](https://vipbags.com/products/savoy-paris-montre-cabin?variant=50640969728071) |
| [Savoy Paris Montre Medium](https://vipbags.com/products/savoy-paris-montre-medium) | [`MONT8WMDGRN`](https://vipbags.com/products/savoy-paris-montre-medium?variant=50641009737799), [`MONT8WMDNVY`](https://vipbags.com/products/savoy-paris-montre-medium?variant=50641010262087) |
| [Savoy Paris Montre Large](https://vipbags.com/products/savoy-paris-montre-large) | [`MONT8WLGGRN`](https://vipbags.com/products/savoy-paris-montre-large?variant=50641055580231), [`MONT8WLGNVY`](https://vipbags.com/products/savoy-paris-montre-large?variant=50641056104519) |
| [Savoy Paris Marais Rolling Tote](https://vipbags.com/products/savoy-paris-marais-rolling-tote) | [`TEMARACRBLK`](https://vipbags.com/products/savoy-paris-marais-rolling-tote?variant=50641095163975), [`TEMARACRIVY`](https://vipbags.com/products/savoy-paris-marais-rolling-tote?variant=50641095688263) |
| [Savoy Paris Marais Cabin](https://vipbags.com/products/savoy-paris-marais-cabin) | [`MARACLCBBLK`](https://vipbags.com/products/savoy-paris-marais-cabin?variant=50641123016775), [`MARACLCBIVY`](https://vipbags.com/products/savoy-paris-marais-cabin?variant=50641123901511) |
| [Savoy Paris Marais Medium](https://vipbags.com/products/savoy-paris-marais-medium) | [`MARACLMDBLK`](https://vipbags.com/products/savoy-paris-marais-medium?variant=50641153261639), [`MARACLMDIVY`](https://vipbags.com/products/savoy-paris-marais-medium?variant=50641153785927) |
| [Savoy Paris Marais Large](https://vipbags.com/products/savoy-paris-marais-large) | [`MARACLLGBLK`](https://vipbags.com/products/savoy-paris-marais-large?variant=50641187864647), [`MARACLLGIVY`](https://vipbags.com/products/savoy-paris-marais-large?variant=50641188388935) |
| [Savoy Paris Concorde Cabin](https://vipbags.com/products/savoy-paris-concorde-cabin) | [`CONCSTCBBLK`](https://vipbags.com/products/savoy-paris-concorde-cabin?variant=50641237377095), [`CONCSTCBGRN`](https://vipbags.com/products/savoy-paris-concorde-cabin?variant=50641237966919) |

## Follow-up on 16 December

The [Key Features fix and browser checks](savoy-key-features-2026-12-16.md) cover both colours of all nine products.

The collection handover confirmed that Marais Rolling Tote was already in Savoy Hard Luggage. The team added the other eight products and saved the nine new products after the original nine in the manual order.

## Final collection decisions · 16 December

**Pagination.** Keep the shared Savoy template at 18 products per page. All 18 Hard Luggage products fit on one page at review. Shopify synced the change from 12 to 18 independently of the Key Features release. [Theme setting change](https://github.com/bombaydc/vip/commit/6a6e345e)

**Orsay Large.** Keep availability sorting. Shopify’s manual order placed Orsay Large ninth. At review, both colours were unavailable and the other 17 products were available. The theme groups available products first within each page and preserves manual order within each group. This put Orsay Large 18th. Its displayed position can change with availability. [Savoy collection sorting](https://github.com/bombaydc/vip/blob/026d3679/blocks/ui-savoy-collection-new.liquid#L1226-L1238)

Both decisions are closed. Any future change requires development testing and approval before deployment.

## Client confirmations

- **Expander.** For both colours of Marais Medium and Large, the New tab says `Expandable = No` while Key Feature 7 lists a 3.5 cm expander. Confirm whether each size expands and by how much. The storefront holds back this claim for all four SKUs pending confirmation. [Sheet notes](https://docs.google.com/spreadsheets/d/1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg/edit?gid=1006#gid=1006&range=AE14:AE17)
- **Capacity and dimensions.** For both colours of the five products below, confirm the listed litres and dimensions, including whether they refer to the same expansion state. The box volume is a cross-check calculated from height × length × width in centimetres divided by 1,000. [Launch readiness review](savoy-launch-readiness-final-2026-12-15.md#capacity-confirmations)

| Product | Listed dimensions (cm) | Listed capacity | Calculated box volume |
| --- | --- | ---: | ---: |
| Montre Hybrid | 49 × 35 × 23.5 | 45 L | 40.30 L |
| Montre Cabin | 49 × 35 × 23.5 | 45 L | 40.30 L |
| Marais Cabin | 48.5 × 35 × 24 | 41 L | 40.74 L |
| Marais Medium | 59 × 43 × 27.5 | 73 L | 69.77 L |
| Marais Large | 69 × 49 × 31 | 110 L | 104.81 L |

## Local operation records

- All 18 verified storefront variant links (`data/runtime/savoy-shopify-launch-2026-12-15/live-by-sku.csv`)
- Publication plan and pre-launch values (`data/runtime/savoy-shopify-launch-2026-12-15/before-and-plan.json`)
- Shopify and master-sheet operation log (`data/runtime/savoy-shopify-launch-2026-12-15/operations.jsonl`)
- [Savoy master sheet](https://docs.google.com/spreadsheets/d/1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg/edit?gid=1006#gid=1006&range=BH2%3ABN19)
