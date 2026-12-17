# VIP Ops improvement plan — Proposal A

**17 December 2026 · Draft for comparison · Baseline [VIP Ops v0.5.6](skills-pack/pack.json)**

Start by making releases safe to retry and limiting each change to the approved SKUs. Then add read-only checks for what customers see. Keep the other agent’s proposal independent until both plans have been compared. This document authorizes no deployment, catalog change or sheet update.

[Project retrospective](docs/vip-ops-retrospective-2026-12-17.md) covers 15 project chats and 206 unique turns. The examples below are historical regression cases. Refresh live data before using any of them for operations.

## Decisions to make when comparing plans

1. Agree on which failures must block a write, which block a completion claim and which only warrant a warning.
2. Assign each control to one place. The application enforces safety for all entry points. Skills plan and verify operations. Theme checks belong with the theme release workflow.
3. Prefer extending an existing skill when the same inputs and approval rules apply. Introduce a separate skill for a reusable, independently runnable audit.
4. Compare by outcome and test case, even if the proposals use different names. Where approaches conflict, run the smaller read-only test first. Record the accepted approach, owner and release milestone before implementation.

## Proposed work in delivery order

P0 covers safety and verification gaps. P1 covers recurring quality and reporting work. P2 covers less frequent specialist workflows. Versions below are suggestions for the pack. Application and theme changes have separate releases.

### A1 · P0 · Protect Drafts and sibling colours

**Extend** `vip-images-to-live`, `vip-variant-publish-control` and `vip-ops-core`.

- Separate Draft media upload, review and publication. Show Shopify-generated previews for every requested SKU. Require explicit approval of the reviewed variant IDs before any activation or publication. Disable routes that can publish during Draft review.
- Immediately before applying, recheck product and variant IDs, all sibling colours including those outside the file, holds, channel state and unique sheet rows. Stop on unknown visibility, stale approval or ambiguous matches.
- Distinguish Draft, Active, Unlisted, channel publication and hidden variants. Show the impact of whole-product actions before approval. Never infer deletion from delisting.
- Verify the released variants and unchanged siblings independently. Update only approved, verified rows. Keep stock informational when the agreed scope is content and images. Unicommerce owns inventory.

**Pass when** approving Luna Black leaves Brown and Beige unchanged in Shopify and Sheets, even with one sibling omitted from the input. A Draft-only delist request must flag an Active but unpublished product. A changed hold must stop the release.

### A2 · P0 · Make interrupted runs recoverable

**Extend** the [release script](skills-pack/skills/vip-images-to-live/scripts/images-to-live.mjs) first, then reuse the pattern across write skills.

- Save the approved scope, old values and intended changes before writing. Record Shopify and sheet results independently. Log successful completion only after every required write has been read back.
- On restart, reconcile actual state before retrying. Retry only unresolved steps. Preserve evidence and an undo plan for partial results. Never undo an unrelated later edit.

**Pass when** a failed sheet write after successful publication resumes with sheet reconciliation alone. A failed image queue write cannot produce a completed entry. A second run on matching data performs no writes.

### A3 · P0 · Prevent duplicate products at creation time

**Extend** `vip-new-sku-onboarding` and the application’s live product creation path. The skill already checks for existing SKUs. The application must enforce the same protection for manual, scheduled and retried jobs.

- Check Seller SKU across all statuses and compare style, brand and colour. Skip existing products without changing them. Route a new colour of an existing style to variant review. Create only genuinely new products as Drafts.
- Block ambiguous or unavailable lookups. Coordinate concurrent requests and reconcile uncertain responses before retrying. Document each automation action, its side effects and the recovery steps in an operator guide.

**Pass when** simultaneous uploads and a retry after a lost response create at most one Draft. An existing Active, Draft or Archived SKU remains unchanged. A new colour never creates a second product automatically.

### A4 · P0 · Control price batches and reconcile source data

**Extend** `vip-client-price-update`, `vip-ops-setup` and `vip-master-sheet-backfill`.

- Capture workbook revision, tab, header mapping, highlighted scope, typed prices, rounding and approved exceptions. Match by Seller SKU. Flag repeated EANs and conflicting source rows. Preserve approved specifications pending clarification.
- Show server health, Auto-Poll state and every executable row in the affected brand before queueing. Isolate pilot files. Stop if unrelated rows would run. Record the original polling state and report its final state.
- Compare approved MRP and selling price against Shopify and the automation sheet after execution. Preserve valid manual values during backfill. Report cells, rows, unique SKUs and products separately.

**Pass when** the Aristocrat example reconciles 565 SKUs as 480 changed, 3 already matching, 61 delist cases, 17 new and 4 unresolved. After three pilots, detect two mismatches among 477 even with an empty queue. Retry only those two.

### A5 · P0 · Add read-only `vip-storefront-qa`

**Integrate with** `vip-sku-status-audit` and `vip-shopify-field-patch`.

- Open exact variant URLs and confirm the selected colour and SKU before comparing displayed prices, images, descriptions, features and size links. Separate backend metafields from rendered content.
- Record expected and observed values, device, timestamp, URL and screenshot evidence for failures. Distinguish passed, mismatched, blocked and unchecked results. Pause on rate limits and resume unfinished checks.
- For restricted collections, report discovery, direct URL access, cart and wishlist controls, and checkout enforcement separately. Hidden controls alone cannot establish checkout restrictions.

**Pass when** a default-colour fallback fails the correct variant check, missing descriptions are caught and 5 verified website prices out of 276 leave 271 unchecked regardless of Admin coverage.

### A6 · P0 · Add read-only `vip-collection-audit`

**Integrate with** onboarding. Reuse the [Savoy correction](docs/savoy-size-collections-2026-12-17.md) and [collection tests](server/tests/savoyCollections.test.ts).

- Validate brand and luggage type before size, including explicit collection handles. Compare required and forbidden memberships against Shopify and every public listing page. Report missing, extra, duplicate and misordered handles separately.
- Support parent-only exceptions. Check shared templates, pagination and sorting before suggesting changes. Output a proposed correction list for separate approval.

**Pass when** the audit detects eight incorrect Soft memberships, preserves the Rolling Tote in the Hard parent only and explains why 18 Hard products yield 17 size memberships. The six Soft products remain separate.

### A7 · P1 · Strengthen media and theme review

- Start `vip-image-audit` as a module of `vip-images-to-live`. Match exact SKU folders, size and colour. Verify thumbnail, first frame, full gallery order, duplicates, dimensions, format and file size independently. Track placeholder approval, owner and replacement status.
- Keep `vip-theme-release-qa` with the theme project. Compare the approved reference, development and production files. Confirm preview identity, shared-template impact and Git sync. Test desktop and mobile, minimum and typical card counts, swipe, spacing, complete content, colour retention and unaffected pages. Repeat after deployment.

**Pass when** a correct gallery with a wrong thumbnail fails, a two-card mobile layout is visually checked against the reference, and an incomplete feature card cannot pass solely because it rendered.

### A8 · P1 · Improve handovers and reporting

**Extend** `vip-daily-product-update-report`, `vip-session-handover` and `vip-sku-status-audit`. Add previous-task matching to `vip-slack-task-intake` at P2.

- Store one record per SKU with source revision, IDs, action, scope, before/after values, separate Admin, sheet and website evidence, verification date, blocker, owner and next step. Keep operational exports local and exclude secrets.
- Reconcile older pending lists with later results and user corrections. Separate client dependencies from internal work. Generate short updates with counts, links and explicit coverage. Keep drafts private until sending is approved.
- Use reporting stages for planned, awaiting approval, pilot completed, executing, partially completed, waiting for client, verification pending, completed and verified, failed and on hold. Keep the [automation action/status redesign](docs/future-scope/automation-action-and-status.md) on hold.
- Close each report with the mistake, cause, correction, prevention, affected skill and a regression case.

**Pass when** 17 Caprese SKUs are reported as eight product pages, 16 previously missing plus one existing Draft. Match the 34 remaining original SKUs to the 33 image requests by identity and list any differences without guessing.

### A9 · P2 · Add a store locator checklist

Start with a checklist. Promote to `vip-store-locator-audit` if the workflow repeats. Match workbook store codes to metaobjects, verify brand assignments, phone changes, duplicate and missing codes, city filters, preview identity, sync delay and live results.

**Pass when** the 120-store, 45-city example reconciles exact codes and the Kurla phone field. Equal totals with swapped store codes must fail.

## Delivery and verification

| Proposed milestone | Scope | Exit condition |
|---|---|---|
| 0.6.0 | A1–A4 | Failure, retry, scope and duplicate tests pass. Track the application safeguard separately until deployed. |
| 0.7.0 | A5–A6 | Both audits run read-only and produce reproducible exception lists. |
| 0.8.0 | A7 and deeper source validation | Image fixtures and visual checks catch the known defects. |
| 0.9.0 | A8–A9 | Reports reconcile earlier work and preserve unresolved checks. |
| 1.0.0 | Cross-skill regression suite and operating guide | Documented workflows pass across supported agents. |

Use synthetic fixtures first, then read-only checks. For any later approved live operation, follow the existing plan, approval, three-item pilot, readback, approval for the balance, verification and undo protocol. Preserve Draft review requirements throughout. Keep caching and unrelated UI changes outside this plan.

Implement pack changes in [skills-pack/](skills-pack/AGENTS.md). Sync shared helpers when changed, update the manifest, setup checks, version and changelog, run `node skills-pack/tools/check.mjs`, rerun affected read-only self-checks and reinstall from the source pack. Keep application and theme tests separate.

## Comparison worksheet

Proposal B is [plan.claude.md](plan.claude.md). Filled in on 2026-12-17; choices are **adopt**, **combine**, **defer** or **reject** for each row. Add rows for work unique to Proposal B. Record dependencies and a test for any new scope.

| ID | Proposal A outcome | Proposal B reference or difference | Decision and reason | Owner / milestone |
|---|---|---|---|---|
| A1 | Draft and sibling safety | B1 (sibling and Draft part), B3 (publish-control) | **Combine.** Keep A1 scope; add B1's Luna Black/Brown/Beige test. Block writes on unknown visibility or changed holds | `vip-images-to-live` owner / 0.6.0 |
| A2 | Safe recovery after partial writes | B1 (sheet-failure resume) | **Adopt A2.** B only covers the images script; A generalises it to all write skills | Release script owner / 0.6.0 |
| A3 | Duplicate prevention in every creation path | B2 | **Adopt A3.** Agree: guard in the app and the skill. Track app safeguard as a separate release | App + onboarding owner / 0.6.0 |
| A4 | Isolated pricing and source reconciliation | B3 | **Adopt A4.** It is a superset (revision, EAN conflicts, pilot isolation, Auto-Poll restore) | Price-update owner / 0.6.0 |
| A5 | Exact variant website checks | B4 | **Adopt A5.** Same skill; keep both acceptance tests (5 of 276; default colour fallback) | Storefront QA owner / 0.7.0 |
| A6 | Collection membership and discovery | B5 | **Adopt A6.** Same skill; replay `savoyCollections.test.ts` | Collection audit owner / 0.7.0 |
| A7 | Image and theme quality | none | **Adopt A7, defer theme part.** Image audit as a module of images-to-live; theme QA stays with the theme project | Image owner / 0.8.0 |
| A8 | Evidence, reporting and handover | B6, B7, B8 | **Combine.** Add B6 (every completion claim states SKUs, confirming system, unchecked items) to `vip-ops-core` at 0.6.0 instead of waiting for 0.9.0; keep the rest of A8 at 0.9.0 | Core + report owners / 0.6.0 and 0.9.0 |
| A9 | Store locator checks | B9 | **Adopt A9.** Checklist first, skill only if it repeats | Locator owner / 0.9.0 |

The final merged plan should retain one owner, one acceptance test set and one release target per agreed outcome. Resolve overlaps before assigning implementation so both agents do not edit the same workflow independently.
