# VIP Ops improvement plan: Proposal B (Claude)

Date: 2026-12-17 · Baseline: `skills-pack/` v0.5.6 (12 skills) · Status: **proposal only, nothing implemented**

`plan.md` now holds the other agent's Proposal A, so this separate file keeps Claude's version untouched for comparison. The B-numbers map to A-numbers in section 5.

Sources: 20 Claude sessions (8-17 Dec, titles and project records only, not full transcripts), `docs/vip-ops-retrospective-2026-12-17.md` (15 Codex chats), `docs/handover/2026-12-15-vip-ops.md`, git history. Historical figures are regression cases; refresh live data before using them operationally.

## 1. What we did

| Area | Outcome |
|---|---|
| Setup (8-9 Dec) | Master Sheet (one tab per brand), Slack task intake, automation overview |
| Caprese (9-15 Dec) | BOMBAY DC listings, price parity, discounts. AW26: 17 SKUs released at 40%. 14 Dec run: 1,047 prices updated, 2,984 rows read back, 0 mismatches |
| Other brands | ALFA listings, VIP Urban/Vogue discount, Savoy Paris (9 pages, 18 colours, feature cards, size collections, store locator), Aristocrat (565 SKUs reconciled, 480 re-priced, 20 delisted), Curated Collection (9 new Drafts + 1) |
| Sheet cleanup | 9,894 cells updated across six brand tabs |
| Tool / process | UI redesign (select-all columns 2,642 ms to 98 ms), Draft-review-before-publish rule, `vip-*` skill pack |

## 2. What we could have done better

1. Match to the original SKU list before subtracting batch counts (Caprese 34 vs 33 image-request gap is still open).
2. Verify the exact colour variant (thumbnail, gallery, price), not the first variant (Luna Black live, Brown/Beige hidden).
3. Keep four states separate: staged in sheet, run in Shopify, read back, checked on website (475/477 correct; 5 of 276 website-checked).
4. Match rows on more than one key: SKU + workbook revision (Aristocrat EANs repeat).
5. Write negative tests first (eight wrong Hard memberships in Soft size pages).
6. Say exactly Draft vs Active-but-unpublished (13 Draft, 48 unpublished).
7. Refresh stale handover items against later evidence (Clayton MRP of 1,999 already settled).

## 3. Proposed changes

### P1: prevent unintended changes (existing skills)

| # | Skill | Change | Test |
|---|---|---|---|
| B1 | `vip-images-to-live` | Release must not touch hidden sibling colours. Separate Draft media review from release. Refresh siblings, channels and holds right before applying. Stop on unknown visibility. If the sheet write fails after Shopify succeeds, record "Shopify verified, sheet pending" and resume only the sheet step | Luna Black alone (Brown omitted, Beige hidden): neither sibling changes. Simulated sheet failure and queue write failure |
| B2 | `vip-new-sku-onboarding` (+ app) | Recheck existing SKUs and styles across all statuses at creation time. New colours go to variant review. Block ambiguous matches. Server-side guard against concurrent runs | Two simultaneous requests and a retry after a lost response: at most one Draft, no edits to existing products |
| B3 | `vip-client-price-update`, `vip-variant-publish-control` | Record source file revision and exceptions. Show Auto-Poll, queued actions, channel scope, sibling impact before running. Reconcile all rows afterwards and retry only mismatches | 477-row run with 2 mismatches: only those 2 retried. Draft vs Active-unpublished against a Draft-only requirement |

### P2: two new read-only skills

| # | Skill | What it does | Acceptance test |
|---|---|---|---|
| B4 | `vip-storefront-qa` | Open exact variant URLs, confirm selected SKU, compare price, imagery, description. States: pass / mismatch / blocked / unchecked. Resume after rate limits | Reject a default colour showing another SKU's price. Report "5 checked, 271 unchecked" accurately |
| B5 | `vip-collection-audit` | Compare intended vs actual membership, including order, pagination, duplicate handles. Proposes changes only | Catch the 8 wrong Savoy memberships, keep Rolling Tote parent-only. Replay `server/tests/savoyCollections.test.ts` |

### P3: cross-cutting rules and handovers

- B6, `vip-ops-core`: every completion claim answers **which SKUs, which system confirmed, what is still unchecked**. Count cells, rows and unique SKUs separately.
- B7: shared per-SKU record (source revision, product/variant IDs, intended action, approved scope, before/after, Admin/sheet/website results, evidence time, blocker, owner, next step) used by `vip-sku-status-audit`, `vip-session-handover`, `vip-daily-product-update-report`. Operational records stay in git-ignored exports.
- B8, `vip-session-handover`: re-check open items against later evidence before carrying them forward. Client updates generated from verified results only.
- B9: store-locator checklist (codes, city totals, duplicates, phone, preview theme, sync delay, live). Promote to a skill if it repeats.

## 4. Suggested order

1. B1 `vip-images-to-live` fixes and tests (highest risk of unintended publishing).
2. B6 completion-claim rule (cheap, applies everywhere).
3. B2 duplicate guard, B3 price-update and publish-control changes.
4. B4 `vip-storefront-qa`, then B5 `vip-collection-audit`.
5. B7 shared record and B8 handover refresh, then B9.
6. After each change: `node skills-pack/tools/check.mjs`, bump version, reinstall with the `npx skills add ./skills-pack ...` command from AGENTS.md.

## 5. Mapping to Proposal A (`plan.md`)

| Proposal B | Closest Proposal A | Note |
|---|---|---|
| B1 | A1 + A2 | A splits sibling safety (A1) from recovery after partial writes (A2) |
| B2 | A3 | Same idea |
| B3 | A4 | A adds workbook-revision capture, EAN conflicts and pilot isolation |
| B4 | A5 | Same skill name |
| B5 | A6 | Same skill name |
| B6 | A8 (partly) | A has no single "three questions" completion rule; worth adopting |
| B7 | A8 | Same idea |
| B8 | A8 | Same idea |
| B9 | A9 | Same idea |
| none | A7 (image and theme QA) | Only in A |
| none | A2 recovery pattern, release milestones 0.6.0 to 1.0.0 | Only in A |

## 6. Open questions

- Should the duplicate guard live in the skill only, or also in server code? (A says both.)
- Is the shared per-SKU record a CSV, JSON, or sheet tab?
- Who owns the 271 unchecked website SKUs and the Caprese 34 vs 33 reconciliation?
