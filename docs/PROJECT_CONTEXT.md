# Project Context

## Purpose
Replace manual/Matrixify-based catalog work for **VIP Bags** (Shopify store, storefront `vipbags.com`) with an in-house tool. An operator marks rows in a Google Sheet; the tool creates/updates Shopify products, processes images, runs automatic QA and makes products live only if every check passes.

## Users
The operator (non-developer) drives everything through the tool's web UI (Master Sheet view, Import CSV/XLSX, Store & Sheet Setup, Export page). Give them plain numbered UI steps, not code detail.

## Main capabilities (details: [AUTOMATION_RULES_AND_FEATURES.md](AUTOMATION_RULES_AND_FEATURES.md))
1. **Pipeline** on Master Sheet rows by `Automation Status`: `Upload` (new product, always creates), `Image Upload` (add images to existing product / safe re-check), `Price Update` (price + MRP only), `Dont Upload`. Tool sets `Uploaded`, `GO live`, `Not to take`.
2. **Image engine**: Drive/OneDrive/SharePoint source, 1920x2400 (4:5) WebP, SEO names, Claude alt text.
3. **QA + go-live**: fetches product back from Shopify, compares with sheet, Claude quality check; PASS activates and publishes, FAIL stays Draft with coded reasons in `Reason`.
4. **Export portal** (role-based: Admin, Ops/PM, Developer, Viewer): Shopify GraphQL exports (products, variants/pricing, collections, images/SEO, metafields), all-in-one workbook, bulk SKU status check.
5. **Client-sheet sync** (`/sync-client-sheets` skill): validates client files in `data/client-sheets/` and prepares rows for the master sheet (nothing is added until approved).
6. Slack go-live and exception alerts.

## Hard boundary
Inventory belongs to **Unicommerce**. The tool never writes stock; stock is read-only.

## Catalog schema
98 metafield definitions (56 Product, 36 Variant, 6 Collection), 5 metaobject schemas, 22 Smart + 234 Custom Collections, 5 product Type codes (`HL`,`SL`,`BP`,`DF`,`FS`), template suffix `""` for VIP and `savoy-paris` for Savoy. Full detail: `.claude/skills/vip-metafields-collections` and `data/shopify-reference/*.csv`.
