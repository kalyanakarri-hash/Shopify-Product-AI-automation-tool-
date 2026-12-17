# VIP operations retrospective · 14–17 December 2026

**The most useful change is to make every completion claim answer three questions. Which exact SKUs changed? Which system confirmed it? What still needs checking?** The Aristocrat run shows why. All 477 remaining rows had the expected sheet prices and the queue was empty, yet two Shopify prices were wrong. Reading them back and retrying only those two worked.

This review covers all 15 earlier Codex chats returned for this project, including an archived-history search. There were 239 recorded turns, 206 unique by turn ID after removing shared history. The count includes interrupted turns. Outcomes below are historical reports from those chats and the linked project records. This was a review of the conversations and pack source, with no fresh Shopify, Sheets or storefront audit.

## What we did and what we could have done earlier

| Work | Recorded outcome | Better approach next time |
|---|---|---|
| Aristocrat master | Reconciled 565 SKUs. First staged all 565 as `Dont Upload` without changing Shopify. Later, 480 prices changed, 3 already matched, 61 were delist cases, 17 needed onboarding and 4 needed clarification. | Keep the approved workbook revision, tab, column mapping and Seller SKU on each row. Repeated EANs make barcode-only matching unsafe. Separate sheet staging, execution and verification. |
| Aristocrat execution | Paused Auto-Poll for a manual run. Verified 3 pilots, then 475 of 477, then the two retries. A later website check covered 5 of 276 live SKUs. A checklist covered the remaining 271. | Snapshot every executable row before the pilot. Compare expected MRP and selling price against Admin and the exact selected website variant. Keep the 271 open until evidence arrives. |
| Delisting | 20 SKUs were removed from Online Store visibility. The final report counted 13 Draft and 48 Active but unpublished across all 61. | The later instruction described Draft as the goal. Report the 48 separately. Confirm intended channels and sibling impact before any product-wide status change. Never interpret delist as delete. |
| Six-brand cleanup | The run reported 9,894 cells updated across IDs, statuses, URLs and blank automation states. | Count cells, rows and unique SKUs separately. Preserve valid manual fields, keep a before snapshot and record any price differences separately from backfill. |
| Caprese AW26 | Released 17 SKUs on 8 pages at the approved 40% discount. Luna Black was released while Brown and Beige stayed hidden. Clayton gallery order and Promise Gold thumbnail needed follow-up. | Match the 16 previously missing SKUs and one existing Draft back to their original lists. Compare the 34 unreleased originals with the 33 image requests by SKU. Check the thumbnail, first gallery frame and remaining media independently. |
| Savoy launch | Released 9 pages covering 18 colours. Corrected colour imagery and titles, confirmed Rolling Tote classification and separated inventory from the requested content review. | Use the approved source for questionable specifications. Flag conflicts without guessing replacements. Test one colour change and one size change before repeating across the batch. |
| Savoy product pages | Existing feature data needed theme rendering. A first visual implementation differed from Eiffel Cabin. Later cleanup hid 17 incomplete cards and kept 25 complete. Delivery, terms, support and size links followed. | Compare against a reference before coding. Check title, description and asset together. Test two-card mobile swipe, padding, larger sets and colour retention. Record what the 36 desktop/mobile checks actually assert. |
| Savoy collections | Removed eight incorrect Hard memberships from Soft size pages. The recorded parent totals were 18 Hard and 6 Soft. Hard sizes totalled 17 because Rolling Tote belonged only in the parent. | Check type before size, test forbidden memberships and compare actual handles across all pages. Check display order separately. An earlier preview-only pagination note was superseded by a recorded theme sync from 12 to 18 per page. |
| Curated Collection | Nine new Drafts plus one existing product. Four missing image matches led to temporary substitutions. Later work hid cart and wishlist controls for the ten Unlisted products. | Track replacements by exact size and colour with approval and a replacement owner. Report direct URL access, discovery, visible controls and checkout enforcement separately. Checkout blocking was outside the recorded change. |
| Store locator and homepage | Verified 120 store codes across 45 city filters, corrected the Kurla phone and released the Savoy filter/icon. Separately repaired VIP and Skybags desktop arrows and checked mobile swipe. | Compare sets of store codes, test contact fields and verify the intended preview theme before live QA. Check unaffected brands and shared components. |
| Automation UI and performance | Merged the UI redesign and export improvements. Selecting all columns went from 2,642 ms to 98 ms in the reported five-run comparison with 2,000 synthetic rows and 34 columns. | Preserve the benchmark setup. Measure API load and rendering separately. Caching was skipped. Action/status separation was put on hold. The duplicate prevention plan and operator guide were proposals. |

## What to change in the skill pack

The pack was at 0.5.6 when this review was written and already had 12 skills (the 0.6.0 release of 17 Dec starts on the proposals below; see [the changelog](../skills-pack/CHANGELOG.md)). Keep the existing read-only plan, explicit approval, pilot, readback, undo, stock ownership and scope rules. Improve their enforcement first. The examples below are proposed tests.

### First priority · prevent unintended changes

1. **Harden [vip-images-to-live](../skills-pack/skills/vip-images-to-live/scripts/images-to-live.mjs).** Its check counts up to 30 product media items and treats unknown publication as potentially live. Blocked siblings are drawn from the supplied check file. The release path selects products and then marks every checked SKU on each selected product as live in Sheets. The queue and release paths can record DONE before the sheet write succeeds. These are code risks, not evidence that a particular past release corrupted data.
   - Separate Draft media review from release. Flag any image route that can activate a Draft. Require Shopify-generated previews and approval tied to exact SKU and variant IDs. Refresh all siblings, channel state and holds immediately before applying. Stop on unknown visibility, ambiguous sheet rows or changed scope.
   - Test Luna Black alone with Brown omitted from the input and Beige included but hidden. Neither sibling may change in Shopify or Sheets. If isolation cannot be guaranteed, stop before publishing.
   - Simulate a sheet failure after Shopify succeeds. Record Shopify verified and sheet pending. Resume only the sheet step, read back each row, then mark complete. Test an image queue write failure too.
2. **Extend vip-new-sku-onboarding and the application together.** The skill already refuses existing SKUs. The duplicate review identified a separate gap in the live creation path. Recheck existing SKUs across statuses and existing styles at creation time. Route new colours to variant review. Block ambiguous matches and unavailable lookups. Add server-side protection against concurrent runs and timeouts. Test two simultaneous requests and a retry after a lost response. Expect at most one Draft and no edits to existing products.
3. **Extend vip-client-price-update and vip-variant-publish-control.** Record the approved source revision and explicit exceptions. Show Auto-Poll, other queued actions, channel scope and sibling impact before execution. Reconcile all rows after a run. Test a 477-row run with two mismatches and ensure only those two enter the retry plan. Test a Draft and an Active unpublished product against a Draft-only requirement.

### Second priority · add two reusable read-only skills

| Proposed skill | Input and output | Acceptance test |
|---|---|---|
| `vip-storefront-qa` | Read the approved SKU list, variant IDs, expected prices, imagery and page requirements. Open exact variant URLs, confirm the selected SKU, compare rendered values and save timestamped results. Use pass, mismatch, blocked and unchecked. Resume after rate limits. | Reject a default colour showing another SKU's price. Report 5 checked and 271 unchecked accurately. Catch a missing description even when the card renders. |
| `vip-collection-audit` | Compare desired parent, size and excluded collections with Shopify membership and all public listing pages. Include duplicate handles, order, pagination and approved exceptions. Produce a proposed change list only. | Catch the eight wrong Savoy memberships, preserve Rolling Tote and distinguish ordering from missing products. Replay the [existing collection tests](../server/tests/savoyCollections.test.ts). |

### Third priority · improve handovers and specialist workflows

- Extend vip-sku-status-audit, vip-session-handover and vip-daily-product-update-report with a shared record per SKU. Include source revision, product and variant IDs, intended action, approved scope, before/after values, Admin, sheet and website results, evidence time, blocker, owner and next step. Group by product only for reporting. Keep operational records in ignored exports.
- Generate a short client update from verified results. Example wording for the historical price run follows.

> We updated 480 Aristocrat prices and verified them in Shopify Admin and the automation sheet. Five of 276 live SKUs also passed website checks. The remaining 271 website checks are pending.

- Start store locator work with a checklist for workbook codes, city totals, duplicate matches, phone changes, preview, sync delay and live results. Promote it to a dedicated skill when the workflow repeats. Keep theme deployment and performance benchmarks in their respective engineering guides.
- Refresh stale handover items against later evidence. For example, a later Caprese check matched the ₹1,999 Clayton MRP to the 11 December workbook. That settles the workbook comparison, while any request for separate client confirmation should retain its own status.

## Evidence and coverage

[December handover](handover/2026-12-15-vip-ops.md) · [Caprese release](caprese-aw26-draft-review-2026-12-15.md) · [Savoy readiness](savoy-launch-readiness-final-2026-12-15.md) · [Feature checks](savoy-key-features-live-qa-2026-12-16.csv) · [Collection correction](savoy-size-collections-2026-12-17.md) · [Deferred automation redesign](future-scope/automation-action-and-status.md)

| Codex chat | Recorded turns | Main evidence |
|---|---:|---|
| Savoy Paris 18prds 261215 QA | 48 | Feature content, size links, collection correction and pagination history |
| Draft master sheet guide | 3 | Operator guide and duplicate prevention proposal |
| Clarify lisy request | 2 | Consolidated backlog and unresolved inputs |
| Fix preview theme issue | 3 | VIP and Skybags homepage navigation |
| Check D2C sheet update status | 28 | Six-brand cleanup, pricing, delists and website checklist |
| Audit Shopify export performance | 15 | Export benchmark, connection feedback and deferred workflow redesign |
| Plan Savoy Paris store locator data check | 15 | Store assignments, phone correction and rollout |
| Plan Aristocrat product master updates | 5 | Client reconciliation and sheet-only staging |
| Plan Savoy Paris store locator ui check | 8 | Store locator preview and branch work |
| Check 17 AW26 products | 16 | Caprese release, galleries and conflicting prices |
| UI Update | 12 | Automation UI redesign and merge |
| Savoy Paris 18prds 261215 | 29 | Savoy launch QA, reference design and mistake review |
| Curated Collection 261215 | 28 | Image sourcing, Unlisted products and purchase controls |
| Review today's VIP ops log | 4 | Daily reporting, corrections and handover |
| Check product draft status | 23 | Draft review, thumbnails, classification and release approval |

## Learnings

Make the smallest safe change, verify the customer-facing result when that is the goal, and keep unresolved checks visible. Start with the release script and its failure tests. Then build the two read-only audits. No skill files or application behaviour were changed by this review.
