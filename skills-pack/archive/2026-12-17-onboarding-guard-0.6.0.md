# Archive: code replaced in `vip-new-sku-onboarding` and the shared helper in 0.6.0 (2026-12-17)

Nothing is deleted; each block below was replaced or extended, with the reason.

## 1. shared/vipops.mjs. Because: (addition; the original first line is kept so the edit is traceable)

```
export const productUrl = (v) =>
```

## 2. skills/vip-new-sku-onboarding/scripts/onboard-check.mjs. Because: Import extended with productsByHandle.

```
import { assertToolRepo, requireFromTool, variantsBySku, readTabs,
```

## 3. skills/vip-new-sku-onboarding/scripts/onboard-check.mjs. Because: (addition; kept for traceability)

```
// ---- checks ----
const seen = {};
```

## 4. skills/vip-new-sku-onboarding/scripts/onboard-check.mjs. Because: The SKU-only existence check was extended: it only caught the same SKU, so a new colour of an existing style would have passed and created a second product.

```
  const hits = inSheet[sku] || [];
  if (hits.length) errors.push(
```

## 5. skills/vip-new-sku-onboarding/scripts/onboard-check.mjs. Because: (addition; kept for traceability)

```
fs.writeFileSync(path.join(out, 'unmapped-columns.txt')
```

## 6. skills/vip-new-sku-onboarding/scripts/master-rows.mjs. Because: Import extended with productsByHandle.

```
import { assertToolRepo, readTabs, indexBySku, writeRanges, variantsBySku,
```

## 7. skills/vip-new-sku-onboarding/scripts/master-rows.mjs. Because: Usage line: --guard is now required for Upload.

```
//   node <skill-dir>/scripts/master-rows.mjs status <BrandTab> --only SKU1,SKU2 --set "Upload" [--apply]
```

## 8. skills/vip-new-sku-onboarding/scripts/master-rows.mjs. Because: The Upload guard only compared SKUs; it passed a new colour of an existing style. The handle check was added after the SKU check.

```
      await exit(1);
    }
  }
  const cs = t.col('Automation Status')
```

## 9. vip-new-sku-onboarding/SKILL.md. Because: Step 5 commands had no --guard and the text only described the SKU check, which let a new colour of an existing style through.

```
--only SKU1,SKU2,SKU3 --set Upload
node <skill-dir>/scripts/master-rows.mjs status <BrandTab> --only SKU1,SKU2,SKU3 --set Upload --apply
```
`--set Upload` is refused if any SKU is already on Shopify, or if Shopify can't be checked.
```

## 12. CHANGELOG.md. Because: the "not tested" sentence became untrue after the read-only tests.

```
Not tested: the full `onboard-check` run and the Upload refusal.
```

