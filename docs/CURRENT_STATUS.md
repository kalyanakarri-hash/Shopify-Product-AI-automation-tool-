# Current Status (as of 2026-12-11)

Branch `perf/low-end-automation`; untracked `docs/caprese-9dec-updated-products.csv`. Details live in the plan files; this lists what matters.

## Completed
- Live one-tab-per-brand sheet and Google service-account access (2026-12-09).
- Caprese price re-pricing: 96 green SKUs pushed (2026-12-08).
- Image Upload as safe re-check; Draft sync from sheet; Sheets quota handling; "Last Updated" timestamp; image size 1920x2400.
- VIP 10 Dec: Shock Edge Cabin / Medium / Large live (capacity 45/69/103 L set); Klique created as Draft ([vip-10dec-todo.md](vip-10dec-todo.md)).
- Caprese 9 Dec images processed (85 images); see [caprese-9dec-todo.md](caprese-9dec-todo.md).

## Open: products
- **Klique** (Draft, ID 9275153809479): needs images (none sent), then `Image Upload`, then go live.
- Tablet sleeve for Cabin and Klique: ask VIP.
- **Savoy Paris batch (parked, not started)**: 48 SKUs from Drive file `1TYAqG74M4bnJOyNLL3uSbOgKQFtKrX9w` (tab `New`) to be added to the empty Savoy Paris tab. Client must fix swapped Orsay and Sienne colour titles; confirm MRP = LP; check capacity vs dimensions.
- Rename live Shock Edge products and Klique to drop first colour from title; check Medium/Large weight with VIP.
- Caprese: Betty (fix handle and pocket value, then Image Upload), Indiana (paste description, then Image Upload), Alison (no images; report to Caprese). Verify Rachyl/Betty status.

## Open: tool work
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
