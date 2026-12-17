# Catalog operations status through 17 December 2026

See the [VIP Ops handover](handover/2026-12-15-vip-ops.md) for the next checks and client dependencies. For the skill pack (now 0.6.0) see the [17 December handover](handover/2026-12-17-skill-pack-0.6.0.md) and the [merged plan](../plan.merged.md).

Since 15 December: Aristocrat master sync, 480 price updates and a 20-SKU delisting; Savoy Paris feature cards, size collections and store locator; the automation UI redesign. Records are listed in the [docs index](README.md).

## Verified on 15 December 2026

- Caprese AW26 released 17 SKUs across eight listings at the approved 40% discount. This covered 16 SKUs from the original missing list and the existing Noa Draft. The 17 Caprese master-sheet rows were updated and verified. Shopify reported zero stock for the released SKUs. [AW26 release record](caprese-aw26-draft-review-2026-12-15.md)
- The Clayton Tote Medium gallery and thumbnails were corrected for all four colours. The Promise Clutch Medium Gold first gallery image and swatch use the aligned straight-on photo. [Clayton Tote Medium](caprese-clayton-tote-medium-gallery-2026-12-15.md) · [Promise Clutch Medium Gold](caprese-promise-clutch-gold-framing-2026-12-15.md)
- Savoy Paris launched nine products covering 18 colour SKUs. Shopify publication and the 18 master-sheet rows were verified. [Savoy Paris launch](savoy-online-store-launch-2026-12-15.md)

## Completed through 11 December 2026
- Live one-tab-per-brand sheet and Google service-account access (2026-12-09).
- Caprese price re-pricing: 96 green SKUs pushed (2026-12-08).
- Added Image Upload rechecks, Draft sync from the sheet, Sheets quota handling, the `Last Updated` timestamp and 1920 × 2400 image sizing.
- VIP 10 Dec: Shock Edge Cabin / Medium / Large live (capacity 45/69/103 L set); Klique created as Draft ([vip-10dec-todo.md](vip-10dec-todo.md)).
- Caprese 9 Dec images processed (85 images); see [caprese-9dec-todo.md](caprese-9dec-todo.md).

## Open from the 14–15 December work

- **Caprese AW26 uploads:** 33 SKUs were reported as awaiting images already requested from the client. Reconcile that list against the 34 rows from the 14 December missing list outside the 15 December release. Noa was also released, leaving 35 of the 36 priced Drafts from the 14 December check to recheck. [Handover](handover/2026-12-15-vip-ops.md)
- **Caprese revised discounts:** The operator completed the 21 shared-SKU rows manually. Approval for the broader master-sheet sync and the AW26 pricing confirmations remain open in the [handover](handover/2026-12-15-vip-ops.md#open).
- **Savoy Paris:** Confirm the five capacity or measurement discrepancies identified in the [final readiness report](savoy-launch-readiness-final-2026-12-15.md#capacity-confirmations). Check the current status of the 30 SKUs from the original plan outside the verified launch.

## Product follow-ups recorded on 11 December 2026
- **Klique** (Draft, ID 9275153809479) was awaiting images. Use the [preview review workflow](AUTOMATION_RULES_AND_FEATURES.md#review-drafts-before-publishing) when the images arrive.
- Tablet sleeve for Cabin and Klique: ask VIP.
- The earlier Savoy intake plan covered 48 SKUs and flagged swapped Orsay and Sienne colour titles, pricing and capacity checks. The verified 15 December launch covered the 18 colour SKUs listed in the launch record above.
- Check Klique’s title and confirm Shock Edge Medium/Large weights with VIP. The live Shock Edge titles are already colour-neutral. [VIP to-do](vip-10dec-todo.md)
- Caprese: Betty (fix handle and pocket value, then Image Upload), Indiana (paste description, then Image Upload), Alison (no images; report to Caprese). Verify Rachyl/Betty status.

## Tool follow-ups recorded on 11 December 2026
- Duplicate guard on `Upload`: **skill side done in 0.6.0** (`vip-new-sku-onboarding` blocks existing SKUs and new colours of existing styles, and `Upload` needs a live handle check). **App side not built, on purpose:** the server's create path has no lookup, so never set `Upload` by hand on an existing SKU in the web app. If ever built, it must be log-only and off by default.
- Capacity sanity check at upload; blank capacity must not block QA.
- AI check wrong-colour on multi-colour products; gift-set size wording.
- Merged-colour title (`buildProductHandleAndGroupKey` in `vipSchemaService.ts`); optional "join existing style".
- Handle cut at 48 chars mid-word.
- Wrong (non-empty) Draft descriptions still fixed by hand (decision 9 Dec).
- Future scope, unbuilt: [master-sheet auto sync](future-scope/master-sheet-auto-sync.md), [Slack status/price reports](future-scope/slack-status-and-price-reports.md).
- **On hold from 17 December 2026.** [Automation action, execution status and Shopify status](future-scope/automation-action-and-status.md). Resume only after the operator reopens the work.
- Root `README.md` is stale (see drift report).

## Gaps in this knowledge base
Past chat transcripts were not reviewed; unverified: current state of `.env` values, deployment state on Vercel, and whether the `perf/low-end-automation` branch work is merged.
