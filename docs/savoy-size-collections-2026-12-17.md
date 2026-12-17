# Savoy Paris size collections · 17 December 2026

Removed eight Hard Luggage memberships from three manual Soft Luggage collections. Cabin lost Montre Hybrid, Montre Cabin, Marais Cabin and Concorde Cabin. Medium and Large each lost the corresponding Montre and Marais products. Each Soft page now lists Rivoli and Sienne only.

Shopify readback preserved the three Hard collections (7 Cabin, 5 Medium, 5 Large) and both parent collections (18 Hard, 6 Soft). No products were deleted. No changes to publication, inventory, theme or master sheet.

All six public pages matched the Shopify product handles on desktop Chromium at 1440 × 900 and mobile touch emulation at 390 × 844. See the [eight approved removals](savoy-soft-luggage-fix-plan-2026-12-17.csv) and [collection QA results](savoy-size-collections-qa-2026-12-17.csv). Local backups, undo IDs, operation logs and screenshots are in `data/runtime/savoy-soft-audit-2026-12-17/`.

The local server build and seven tests passed. Replaying all 18 new colour rows with the compiled importer matched Shopify's corrected size memberships. Run `node --import tsx --test server/tests/savoyCollections.test.ts` from the repository root.

## Learnings

Both luggage types share the Savoy template. Size keywords alone matched both types. Check HL or SL before accepting typed collections, including explicit handles. Preserve shared size links and use Monobrand Category when Category is generic. Add this check to the VIP onboarding skill pack.
