# Project Knowledge Base: Shopify Product Automation (VIP Bags)

Internal tool that turns rows in a Google Master Sheet into Shopify products (images, metafields, collections, QA, go-live), plus an export portal. Brands: VIP, ALFA, Skybags, Aristocrat, Caprese, Savoy Paris.

This folder is the preserved knowledge base for continuing work in a new Claude account.

## Index

| File | Read it for |
|---|---|
| [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) | What the tool is for, who uses it, business scope |
| [TECHNICAL_CONTEXT.md](TECHNICAL_CONTEXT.md) | Stack, code layout, env config, integrations, commands |
| [DECISIONS_AND_RULES.md](DECISIONS_AND_RULES.md) | Rules, decisions and lessons that must be followed |
| [CURRENT_STATUS.md](CURRENT_STATUS.md) | Release and QA status through 15 December 2026, with earlier follow-ups |
| [15 December VIP Ops handover](handover/2026-12-15-vip-ops.md) | Verified releases, open decisions and client dependencies |

## 14–15 December 2026 catalog updates

- Caprese [AW26 pricing and master-sheet sync](caprese-14dec-aw26-price-update-report.md) and [wider revised discounts](caprese-14dec-price-update-report.md).

- Caprese AW26 preview review, workbook price reconciliation, release, zero-stock check and master-sheet verification. [AW26 release record](caprese-aw26-draft-review-2026-12-15.md)
- Caprese gallery and thumbnail corrections. [Clayton Tote Medium](caprese-clayton-tote-medium-gallery-2026-12-15.md) · [Promise Clutch Medium Gold](caprese-promise-clutch-gold-framing-2026-12-15.md)
- Savoy Paris Online Store publication and verified master-sheet updates. [Launch record](savoy-online-store-launch-2026-12-15.md) · [Final QA](savoy-final-qa-2026-12-15.md)

## Existing docs (not duplicated here)

- [AUTOMATION_RULES_AND_FEATURES.md](AUTOMATION_RULES_AND_FEATURES.md): operator-facing rules, statuses, image rules, QA checks.
- [MASTER_SHEET_SETUP.md](MASTER_SHEET_SETUP.md): live sheet layout, one tab per brand, Google service account setup.
- [DUMMY_STORE_SETUP.md](DUMMY_STORE_SETUP.md): test store setup.
- [Future scope](future-scope/) includes master-sheet auto sync, Slack status/price reports and the [automation action and status split](future-scope/automation-action-and-status.md). The split is on hold as of 17 December 2026.
- Work plans: [caprese-9dec-todo.md](caprese-9dec-todo.md), [vip-10dec-todo.md](vip-10dec-todo.md), reports [caprese-final-report-9dec.md](caprese-final-report-9dec.md), [caprese-purple-report-9dec.md](caprese-purple-report-9dec.md).
- Root: `CLAUDE.md` (project instructions), `README.md` (original blueprint; partly stale, see `2026-12-08_DRIFT_REPORT.md`).
- Project skills in `.claude/skills/`: `pdp-image-processing`, `vip-metafields-collections` (schema reference). Reference CSVs in `data/shopify-reference/`.

## Limitations of this knowledge base

- Built 2026-12-11 from repo files, `CLAUDE.md`, saved memory notes and git history only. Past chat transcripts were not reviewed, so reasoning that lived only in chats may be missing.
- No secrets are recorded. Credentials live in `.env` (git-ignored) and in `data/runtime/state.json` (not in git).
