# Decisions and Rules

## Operating rules
- **Shopify Draft review precedes publication.** Use a draft-only upload path, verify the exact SKUs and share Shopify preview links. Run a publishing workflow only after explicit approval. The standard `Upload` and `Image Upload` pipeline can automatically publish on a QA pass. [Draft review workflow](AUTOMATION_RULES_AND_FEATURES.md#review-drafts-before-publishing)
- **Never set an existing product to `Upload`**: it always runs `productCreate` and makes a duplicate. Use `Image Upload` or `Price Update`.
- **Importing any file containing `Price Update` rows auto-starts the pipeline on live Shopify for every queued row of that brand.** Always import a small pilot file (about 3 SKUs) separately first, then the remainder.
- **No Matrixify** (decided 2026-12-09): use this tool's own pipeline/scripts for Shopify checks, exports, imports. Ask the user if no path exists.
- **Draft products: the Master Sheet is the source of truth** for price/LP, MRP and title; fix via the tool (Image Upload syncs them), not by hand in Shopify. Never change Active products this way; raise conflicts on Active products with the user.
- **Never write inventory** (Unicommerce owns it). No stock columns in the sheet.
- **One tab per brand**, columns identical across tabs, tool does not filter by `Brand` column. New rows go in the brand tab, never `Master Sheet` (backup, ignored). Do not rename a tab without updating Store & Sheet Setup.
- Do not commit secrets (`.env`, service account keys).
- Operator instructions: plain numbered UI steps, a table of expected results, a clear "stop here if X".

## Images (full rules in skill `pdp-image-processing`)
1920x2400 (4:5) WebP, <=200 KB (lifestyle <=100 KB), names `0.webp` (main), `1.webp`..., never stretch/crop product or invent content. Drive: one folder link in `Raw Image Links` with one subfolder per SKU named exactly as the SKU, shared with the service account.

## Data conventions
- Rows of the same style in different colours become one Shopify product with colour options.
- Client price sheets: Selling Price = MRP*(1-Discount); keep unrounded to 2 dp when the user says so; confirm rounding preference first. Colour (green fill) rows flag re-pricing; importers ignore colours, so extract flagged rows to a small file (Seller SKU, Brand, MRP, Selling Price, `Price Update`).
- Capacity values from clients must be sanity-checked against dimensions (a 1.87 L value for a cabin bag was wrong; real 45 L).
- Tablet sleeve is Yes/No-type, not a size such as `4.6"`.

## Google API
Sheets read quota is 60/min: the tool waits and retries, caches the header row, and the UI re-reads at most every 20 s.

## 17 December 2026 rules
- **Never set `Upload` by hand on an existing SKU in the web app.** The server's live create path (`createOrUpdateShopifyProductGroupDraft`) calls `productCreate` with no lookup of the SKU or handle, a run started for one SKU ignores the row's status, and saving `Upload` starts a run at once. The `vip-*` skills guard this; the web app does not.
- **Do not add blocking checks to the automation.** Any app-side guard must be log-only and off by default (user decision, 17 Dec).
- **Removed text is archived, not deleted.** Keep it in an archive file with the reason (user decision, 17 Dec).
- **A completion claim names the SKUs, the system that confirmed it, and what is still unchecked** (`vip-ops-core`, "Completion claims").

## Lessons learned
- AI quality check sees the first colour for later colour rows on multi-colour products, giving false "wrong variant"/title mismatches. Manual override of the sheet status was needed (open tool fix).
- QA title check accepts normalizer-shortened titles and the row's Colour word.
- Image Upload skips uploading existing SKU images. The run can still publish Drafts that pass QA.
- Price Update on a Draft keeps the row note and marks `Not to take` ("price updated; still Draft"), never `GO live`.
