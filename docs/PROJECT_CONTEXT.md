# Project Context

## Purpose
The in-house tool manages the **VIP Bags** catalog on Shopify (`vipbags.com`). It uses a Google Sheet to create and update products, process images and run automated QA. On the live store, operators review Shopify previews and obtain explicit approval before publishing Drafts.

## Users
The operator (non-developer) drives everything through the tool's web UI (Master Sheet view, Import CSV/XLSX, Store & Sheet Setup, Export page). Give them plain numbered UI steps, not code detail.

## Main capabilities (details: [AUTOMATION_RULES_AND_FEATURES.md](AUTOMATION_RULES_AND_FEATURES.md))
1. **Pipeline** uses the Master Sheet's `Automation Status`. `Upload` creates a new product, `Image Upload` adds images or rechecks an existing product, `Price Update` updates selling price and MRP, and `Dont Upload` skips the row. The tool records `Uploaded`, `GO live` or `Not to take`.
2. **Image engine**: Drive/OneDrive/SharePoint source, 1920x2400 (4:5) WebP, SEO names, Claude alt text.
3. **QA and publishing** compare Shopify against the master sheet and run a Claude quality check. The standard pipeline can publish a passing Draft. Failures appear in `Reason`. Use the [draft-only workflow](AUTOMATION_RULES_AND_FEATURES.md#review-drafts-before-publishing) for preview review.
4. **Export portal** (role-based: Admin, Ops/PM, Developer, Viewer): Shopify GraphQL exports (products, variants/pricing, collections, images/SEO, metafields), all-in-one workbook, bulk SKU status check.
5. **Client-sheet sync** (`/sync-client-sheets` skill): validates client files in `data/client-sheets/` and prepares rows for the master sheet (nothing is added until approved).
6. Slack go-live and exception alerts.

## Hard boundary
Inventory belongs to **Unicommerce**. The tool never writes stock; stock is read-only.

## Catalog schema
98 metafield definitions (56 Product, 36 Variant, 6 Collection), 5 metaobject schemas, 22 Smart + 234 Custom Collections, 5 product Type codes (`HL`,`SL`,`BP`,`DF`,`FS`), template suffix `""` for VIP and `savoy-paris` for Savoy. Full detail: `.claude/skills/vip-metafields-collections` and `data/shopify-reference/*.csv`.
