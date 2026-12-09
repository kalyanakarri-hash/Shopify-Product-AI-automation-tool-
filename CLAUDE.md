# Shopify Product Automation (VIP Bags)

## Project Skills (`.claude/skills/`)
- `pdp-image-processing`: PDP Image Processing Rules (`1920x2400` 4:5 WebP, `<=200KB` standard / `<=100KB` lifestyle, `0.webp` / `1.webp` naming, Skybags background exception, Set of 2 / Set of 3 rules).
- `vip-metafields-collections`: VIP Bags Shopify catalog schema, 98 metafield definitions (56 Product, 36 Variant, 6 Collection), 5 metaobject schemas, brand-wise template suffixes (`VIP` -> `""`, `Savoy` -> `savoy-paris`), 5 standard `Type` codes (`HL`, `SL`, `BP`, `DF`, `FS`), 22 Smart Collections, and 234 Custom Collections.

## Live Store Reference CSVs (`data/shopify-reference/`)
- `Metafield_Definitions.csv`
- `Metaobject_Definitions.csv`
- `Smart_Collections.csv`
- `Custom_Collections.csv`

## Live Master Sheet (`docs/MASTER_SHEET_SETUP.md`)
- One Google Sheet (`VIP D2C - Productsheet`), one tab per brand: `VIP`, `ALFA`, `Skybags`, `Aristocrat`, `Caprese`, `Savoy Paris`. The `Master Sheet` tab is a backup and is not read.
- The tool does not filter by the `Brand` column: each brand tab must hold only that brand's rows.
- Google access is a service account key pasted in **Store & Sheet Setup**.

## Claude Execution Mode
This project supports **Claude CLI** (`CLAUDE_MODE=cli` or `auto` without `ANTHROPIC_API_KEY`) in addition to the Anthropic SDK.
