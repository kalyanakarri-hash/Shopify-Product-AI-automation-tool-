# Shopify Product Automation (VIP Bags)

Project instructions for every agent (Claude Code reads them through `CLAUDE.md`).

## ui-sdk

Before using ui-sdk, follow the `ui-sdk` skill if installed and read `node_modules/@ui-sdk/react/docs/llms.txt`.
When building a new component, also search `node_modules/@ui-sdk/react/docs/core.md` by heading and read `node_modules/@ui-sdk/react/docs/rendering.md`.

## Ops skills: `vip-ops-skills` pack
Catalog operations use the `vip-*` skills. The pack's source is the `skills-pack/` folder in this repo (versioned with it; no separate repo). It is installed for Claude Code (`.claude/skills/`) and Codex / Antigravity (`.agents/skills/`) with `npx skills add ./skills-pack -a claude-code -a codex -a antigravity -s "*" -y -p --copy`. The installed copies are git-ignored, so re-run that command after every pull. Do not edit the installed copies: change `skills-pack/`, run `node skills-pack/tools/check.mjs`, then reinstall.
- `vip-ops-core`: rules for every catalog task. Read first.
- `vip-ops-setup`: read-only setup check (tools, skills, where keys come from, Shopify and sheet access). Agents never create, edit or print keys; the user sets them.
- `vip-client-price-update`: re-price existing products from a client sheet's highlighted rows. Records the source file (`plan.csv.meta.json`), flags repeated EANs, `queue-check` shows Auto-Poll and queued rows, `apply --retry` redoes only mismatches.
- `vip-sku-status-audit`: live / draft / missing status of SKUs on Shopify and in the master sheet.
- `vip-new-sku-onboarding`: new SKUs from a client listing file into the master sheet and onto Shopify. Blocks a new colour of an existing style (it is a variant review, never `Upload`); `Upload` needs the guard file and a live handle check.
- `vip-shopify-field-patch`: content fixes by SKU (title, description, tags, SEO, barcode, metafields) with undo.
- `vip-master-sheet-backfill`: fill blank master-sheet cells (URL, status, product ID) from Shopify.
- `vip-variant-publish-control`: hide or show one colour on the store, or keep products in Draft; marks rows `Not to take`.
- `vip-images-to-live`: readiness check, queue `Image Upload`, take ready Draft products live. Rechecks siblings and holds right before going live, marks only approved SKUs, and can resume a sheet-only failure.
- `vip-daily-product-update-report`: the daily product update text and a links file. Read only.
- `vip-session-handover`: handover notes in `docs/handover/`; read them at the start of a session. That folder is git-ignored: a note is only in git if it is added with `git add -f`.
- `vip-slack-task-intake`: finds Slack tasks that tag the user, drafts a plan and estimate for approval; posts in the thread only after the user says yes.

## Shopify draft review before publishing

- Create new Shopify products as Draft and keep existing Draft products in Draft when adding variants or images for review.
- Use a draft-only upload path. Any workflow that automatically makes the product Active or publishes it must wait until review is approved.
- Verify every requested SKU in Shopify and provide the Shopify-generated preview links for review. Publish only after the user explicitly approves the reviewed products.

## Project skills (`.claude/skills/`)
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
