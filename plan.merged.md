# VIP Ops improvement plan: merged (A + B)

Date: 2026-12-17 · Baseline: `skills-pack/` v0.5.6 · Inputs: [plan.md](plan.md) (Proposal A), [plan.claude.md](plan.claude.md) (Proposal B) · Status: **proposal, nothing implemented**

## How the plans compare

The two proposals agree on nearly everything. A is the more detailed and carries the release schedule, so **A is the base**. Three things from B are added or moved earlier.

| Decision | Detail |
|---|---|
| Base | Proposal A (A1-A9) and its milestones |
| Added from B | B6: every completion claim states which SKUs, which system confirmed it and what is still unchecked |
| Moved earlier | B6 lands in 0.6.0, not 0.9.0, because it costs little and applies to every skill |
| Kept from B | Explicit tests: Luna Black alone (Brown omitted, Beige hidden); 477-row run with 2 mismatches; two simultaneous creation requests |
| Deferred | Theme release QA (A7, theme half) stays with the theme project. Action/status redesign stays on hold |

## Merged work, in order

### 0.6.0: safety (A1-A4 + B6)

1. **Completion-claim rule** in `vip-ops-core`: SKUs changed, confirming system, unchecked items. Count cells, rows and unique SKUs separately.
2. **Draft and sibling safety** (`vip-images-to-live`, `vip-variant-publish-control`): separate Draft review from release; recheck siblings, holds, channels and sheet rows right before applying; stop on unknown visibility. Test: approving Luna Black leaves Brown and Beige unchanged in Shopify and Sheets.
3. **Recoverable runs** (release script first, then other write skills): save scope and old values before writing; record Shopify and sheet results separately; resume only unresolved steps. Test: sheet write fails after publish, so only the sheet step reruns; failed queue write never logs DONE.
4. **Duplicate guard** (`vip-new-sku-onboarding` + app): check SKU across all statuses and style/colour; new colour goes to variant review; block ambiguous lookups; coordinate concurrent runs. Test: two simultaneous requests and a lost-response retry create at most one Draft. App safeguard ships as its own release.
5. **Price batches** (`vip-client-price-update`, `vip-ops-setup`, `vip-master-sheet-backfill`): record workbook revision, tab and exceptions; match on Seller SKU; show Auto-Poll and all executable rows before queueing; reconcile all rows after. Test: 477 rows with 2 mismatches retries only those 2.

### 0.7.0: read-only audits (A5-A6)

6. **`vip-storefront-qa`**: exact variant URLs; pass / mismatch / blocked / unchecked; resumable. Tests: default-colour fallback fails; 5 of 276 reports 271 unchecked.
7. **`vip-collection-audit`**: required vs forbidden membership, order, pagination. Tests: catches the 8 wrong Savoy memberships; Rolling Tote stays parent-only; replay `server/tests/savoyCollections.test.ts`.

### 0.8.0: media quality (A7, image half)

8. Image audit as a module of `vip-images-to-live`: exact SKU folder, thumbnail, first frame, gallery order, dimensions and size checked separately. Test: correct gallery with wrong thumbnail fails.

### 0.9.0: reporting and handover (A8-A9)

9. Shared per-SKU record (revision, IDs, action, scope, before/after, Admin/sheet/website evidence, owner, next step) across status audit, handover and daily report. Handovers re-check open items against later evidence.
10. Store-locator checklist; promote to a skill only if it repeats.

### 1.0.0

11. Cross-skill regression suite and operating guide.

## Per-change routine

Synthetic fixtures first, then read-only checks. Any later live run follows the existing plan, approval, three-item pilot, readback, approval for the balance, verification and undo protocol, with Draft review kept throughout. After each change: update manifest, version and changelog, run `node skills-pack/tools/check.mjs`, reinstall from `skills-pack/` with the `npx skills add` command in AGENTS.md.

## Needs your decision

1. **One owner per item.** Both agents must not edit the same skill. Suggest: one agent owns 0.6.0 items 2-3 (the release script), the other items 1, 4 and 5.
2. **Where the shared record lives** (item 9): CSV in a git-ignored folder, or a sheet tab.
3. **Open data work** that is not skill work: the Caprese 34 vs 33 image-request reconciliation and the 271 unchecked website SKUs.
