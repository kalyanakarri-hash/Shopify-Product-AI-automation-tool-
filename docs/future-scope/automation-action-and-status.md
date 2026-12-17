# Separate automation actions, execution results and Shopify status

**On hold since 17 December 2026.** The operator deferred further improvements. This proposal records the review at commit 42c1c36. It authorizes no implementation, migration, queue changes or publication. No rollout is scheduled.

## Why the distinction matters

The 17 December price pilot recorded 3 successes. The next run recorded 475 successes out of 477, including 365 Active products and 110 Drafts. The tool marked the successful Drafts `Not to take`. A successful price update should read `Price Update / Completed / Draft` without lifting a client hold.

Two failed requests illustrate why a retry needs a price check. At review time, ENVOYS55OCB had a sheet price of ₹2,200 and a Shopify price of ₹2,230. APEXNDJBK had ₹3,450 and ₹3,409 respectively. Both had been requeued by the final check. These observations are historical. Recheck the live queue before planning any work.

## Proposed fields

| Field | Owner | Proposed values |
|---|---|---|
| Automation Action, BH, currently Automation Status | Operator or authorized tool | None, Upload, Image Upload, Price Update |
| Execution Status, new BQ | Tool | Idle, Queued, Processing, Completed, Failed, Blocked, On Hold, Needs Review |
| Shopify Status, BL, currently Product Status | Shopify readback | Active, Draft, Archived, Unlisted, Not Found, Unknown |

Append BQ after the client image link. Keep BI through BP in place. Show the three fields together in Brand Sheets. Preserve the original Reason, timestamps, IDs and URLs. Keep intentional holds independent of the last execution result. Decide how to store that hold before migration. Track channel publication and colour visibility separately because Active alone cannot establish either.

**Open decision.** The recommended option is to queue a selected action, review the exact SKUs, then explicitly run them. The alternative is automatic execution on selection. Neither option has been approved. Define how an operator deliberately repeats a completed action without triggering it on every refresh.

## Evidence from the six brand tabs

The 17 December snapshot covered 4,541 SKU rows across VIP (116), ALFA (111), Skybags (524), Aristocrat (565), Caprese (3,207) and Savoy Paris (18). At 15:36 IST the counts were 3,519 Dont Upload, 891 GO live, 129 Not to take and 2 Price Update. During the audit, 112 Draft rows had price success notes alongside earlier reasons, including 110 Aristocrat and 2 Caprese.

All six tabs had 68 columns. The inspected SKU rows showed no formulas and the control range returned no dropdown validation. ALFA and Skybags filters ended at BN. Savoy Paris covered only the first two rows through BN. Preserve the Caprese filter view and review all filter ranges, permissions and external integrations before adding validation or protections. Leave the backup Master Sheet tab untouched.

## Blast radius

| Area | Risk and proposed safeguard |
|---|---|
| [Pipeline](../../server/src/services/pipelineService.ts) | In-memory tests showed explicit SKU selection bypassed eligibility and routed held, completed and unknown statuses into Upload. An empty list selected the normal queue. Require an explicitly recognized action, Queued state, matching brand and SKU, no hold and no concurrent execution. Reject empty explicit selections. Never default to creation. |
| [API](../../server/src/routes/api.ts), [scheduler](../../server/src/index.ts) and QA reruns | Saves, status edits, imports, manual runs, polling and QA can start work. An import can run the whole brand queue. Apply one eligibility check to every entry point. Prevent duplicate starts and disable all triggers during migration. |
| [Sheet service](../../server/src/services/sheetsService.ts) and [local state](../../server/src/store/stateStore.ts) | GO live can imply Active. Sync and import can overwrite holds, image actions and reasons. Separate readback from action and result writes. Support legacy headers, Google Sheets, Microsoft Excel, local state, templates, dropdowns and workbook round trips. |
| Shopify writes | Check exact SKUs and existing products before creating anything. Upload and Image Upload can publish after QA today. Require Draft review and explicit approval before publication. Keep price changes independent of publication and inventory. |
| Dashboard, Brand Sheets, QA, audit and Slack | Count results separately from product state. Preserve historical run records. Distinguish holds, validation blocks and technical failures. Show diagnostics on demand. |
| VIP operations skills | Update the source skill pack for pricing, onboarding, images, backfill, SKU audits, variant visibility, daily reporting and shared rules. Refresh installed copies afterward. Audit external sheet consumers before retiring old headers. |

## Migration proposal

1. When reopened, confirm the execution policy, hold representation and rollback owner. Re-audit the live tabs and pending runs. Work in an isolated checkout.
2. Fix eligibility first. Track each request by an execution ID and prevent overlapping claims. Reconcile interrupted or uncertain writes against Shopify before repeating them.
3. Add compatibility readers, independent writes, UI controls, reports, workbook changes and skill updates. Test with simulation and a separate sheet copy.
4. Produce a row-by-row dry run and backup. Preserve original values and reasons. Exclude ambiguous mappings from execution. Confirm every changed row by brand and SKU before writing.
5. After separate approval, pause all triggers, pilot the migration, verify readback and rollback, then seek approval for the remaining tabs. Migration must trigger zero automation runs and zero Shopify writes. Retire legacy readers only after verification.

| Legacy value | Proposed handling |
|---|---|
| Dont Upload | None and Idle, preserving explicit holds |
| Upload, Image Upload, Price Update | Preserve the request. Queue only after confirming it is still pending. |
| Uploaded, GO live | Recover the action from history. Mark Completed only with evidence. Verify Shopify status separately. |
| Not to take | Distinguish successful Draft updates, client holds, QA blocks and technical failures. Preserve any concurrent hold. |
| Missing, conflicting or uncertain evidence | Needs Review, with execution disabled. Use Unknown until verified. |

## Acceptance checks if resumed

- Reconcile all rows against a fresh baseline. Preserve ordering, reasons, historical values, filters and permissions. Restore the backup successfully in a rehearsal.
- Confirm held, completed, ambiguous and invalid rows never execute through any trigger. Test repeated imports, concurrent requests, crashes and empty selections.
- Verify successful Draft pricing remains Draft. Confirm no duplicate products, unauthorized publication or inventory writes. Check Shopify sync leaves queued work and holds intact.
- Verify both workbook versions, exception counts, reporting, the three-SKU pilot scenario and Exporter Phase 1 download integrity.

Later action ideas include Draft Upload, Add Variant, Image Replace, Thumbnail Update, Content Update, QA Only, Publish and Hide or Show Variant. Each needs its own scope and approval.
