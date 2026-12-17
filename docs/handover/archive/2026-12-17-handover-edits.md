# Archive: lines replaced in the 17 Dec handover doc

Nothing is deleted; each block was replaced, with the reason.

## 2. Because: The not-tested sentence did not yet cover the backfill write paths or mention the read-only setup and backfill runs.

```
`golive` and `queue` in `vip-images-to-live`, `apply --retry` and the new end of `verify` in `vip-client-price-update`. They write to Shopify or the sheet, so they need a throwaway change and the user's go-ahead.
```

## 3. Because: Done on 17 Dec in commit 9543b66 (see item 6 under 0.6.0 changes), so it is no longer open.

```
- **`vip-ops-setup` and `vip-master-sheet-backfill`** parts of the price-batch item.

```

## 4. Because: The list now includes the backfill write paths.

```
- **Write-path tests** for the two items above.
```

