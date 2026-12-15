# Catalog operations status through 15 December 2026

## Verified on 15 December 2026

- Caprese AW26 released 17 SKUs across eight listings at the approved 40% discount. The 17 Caprese master-sheet rows were updated and verified. Shopify reported zero stock for the released SKUs. [AW26 release record](caprese-aw26-draft-review-2026-12-15.md)
- The Clayton Tote Medium gallery and thumbnails were corrected for all four colours. The Promise Clutch Medium Gold first gallery image and swatch use the aligned straight-on photo. [Clayton Tote Medium](caprese-clayton-tote-medium-gallery-2026-12-15.md) · [Promise Clutch Medium Gold](caprese-promise-clutch-gold-framing-2026-12-15.md)
- Savoy Paris launched nine products covering 18 colour SKUs. Shopify publication and the 18 master-sheet rows were verified. [Savoy Paris launch](savoy-online-store-launch-2026-12-15.md)

## Completed through 11 December 2026
- Live one-tab-per-brand sheet and Google service-account access (2026-12-09).
- Caprese price re-pricing: 96 green SKUs pushed (2026-12-08).
- Added Image Upload rechecks, Draft sync from the sheet, Sheets quota handling, the `Last Updated` timestamp and 1920 × 2400 image sizing.
- VIP 10 Dec: Shock Edge Cabin / Medium / Large live (capacity 45/69/103 L set); Klique created as Draft ([vip-10dec-todo.md](vip-10dec-todo.md)).
- Caprese 9 Dec images processed (85 images); see [caprese-9dec-todo.md](caprese-9dec-todo.md).

## Product follow-ups recorded on 11 December 2026
- **Klique** (Draft, ID 9275153809479) was awaiting images. Use the [preview review workflow](AUTOMATION_RULES_AND_FEATURES.md#review-drafts-before-publishing) when the images arrive.
- Tablet sleeve for Cabin and Klique: ask VIP.
- The earlier Savoy intake plan covered 48 SKUs and flagged swapped Orsay and Sienne colour titles, pricing and capacity checks. The verified 15 December launch covered the 18 colour SKUs listed in the launch record above.
- Rename live Shock Edge products and Klique to drop first colour from title; check Medium/Large weight with VIP.
- Caprese: Betty (fix handle and pocket value, then Image Upload), Indiana (paste description, then Image Upload), Alison (no images; report to Caprese). Verify Rachyl/Betty status.

## Tool follow-ups recorded on 11 December 2026
- Duplicate guard on `Upload` (look up SKU first).
- Capacity sanity check at upload; blank capacity must not block QA.
- AI check wrong-colour on multi-colour products; gift-set size wording.
- Merged-colour title (`buildProductHandleAndGroupKey` in `vipSchemaService.ts`); optional "join existing style".
- Handle cut at 48 chars mid-word.
- Wrong (non-empty) Draft descriptions still fixed by hand (decision 9 Dec).
- Future scope, unbuilt: [master-sheet auto sync](future-scope/master-sheet-auto-sync.md), [Slack status/price reports](future-scope/slack-status-and-price-reports.md).
- Root `README.md` is stale (see drift report).

## Gaps in this knowledge base
Past chat transcripts were not reviewed; unverified: current state of `.env` values, deployment state on Vercel, and whether the `perf/low-end-automation` branch work is merged.
