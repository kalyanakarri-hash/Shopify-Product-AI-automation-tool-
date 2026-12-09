# Server Scripts (`server/src/scripts`)

## Overview
Provides standalone executable verification scripts for exercising the server automation pipeline end-to-end in simulation mode.

## Interface
- `main()` ([testPipeline.ts:main](./testPipeline.ts)): Unexported async CLI entry point invoked directly at module top level via `main().catch(...)`. No symbols are exported.

## Invariants
- `[testPipeline.ts:main]`: Asserts via `node:assert/strict` that `stateStore.getBrands()` returns 6 brands in exact order: `'VIP'`, `'ALFA'`, `'Skybags'`, `'Aristocrat'`, `'Caprese'`, `'Savoy Paris'`.
- `[testPipeline.ts:main]`: Asserts `parseTableRowsToMasterRows` maps SKU `'VEROS55LVB'` to `price === 3690`, `compareAtPrice === 5275`, `automationStatus === 'Price Update'`, and `vipMetafields['custom.hsn'] === '42021220'`.
- `[testPipeline.ts:main]`: Asserts `buildUpgradedVipTemplateWorkbook()` and `buildMasterMultiSheetWorkbook()` each produce buffers longer than 5000 bytes.
- `[testPipeline.ts:main]`: Asserts `runAutomationPipeline` completes with `status === 'completed'`, `scanned === 7`, `eligibleForUpload === 6`, `priceUpdatesCompleted === 1`, `qaPassedAndWentLive === 4`, and `qaRejectedNotToTake === 2`.
- `[testPipeline.ts:main]`: Asserts SKU `'VEROS55CPA'` reaches `finalStatus === 'GO live'`, `productStatus === 'Active'`, `images[0].processedWidth === 1920`, and exists on disk via `fs.existsSync(vipRes.images[0].localPath)`.
- `[testPipeline.ts:main]`: Asserts SKU `'SGAARMDBMN'` reaches `finalStatus === 'GO live'` with `images.length === 0` and updates Shopify variant `price` to `'799.80'`.
- `[testPipeline.ts:main]`: Asserts SKU `'AERSTDATS'` fails QA with reasonCodes `'INVALID_PRICING'` and `'MISSING_OR_BROKEN_IMAGES'`, and SKU `'ENVOYS75OCB'` fails QA with `'COMPARE_AT_PRICE_INVALID'`, `'IMAGE_LOW_RESOLUTION'`, and `'AI_QUALITY_GATE_FAILED'`.
- `[testPipeline.ts:main]`: Asserts `buildExportFileBuffer({ entity: 'products', format: 'csv' })` UTF-8 output includes `'VEROS55CPA'`.

## Side Effects
- `[testPipeline.ts:main]`: Mutates `stateStore` at startup via `stateStore.updateStoreConnection({ mode: 'simulation' })` and `stateStore.loadSampleTestState()`.
- `[testPipeline.ts:main]`: Executes `runAutomationPipeline({ triggeredBy: 'VIP 6-Brand E2E Test' })`, mutating `stateStore` Shopify product variants and writing processed image files to disk.
- `[testPipeline.ts:main]`: Clears all workspace state before exit via `stateStore.clearAllData()`.
- `[testPipeline.ts:main]`: Writes progress and summary output to stdout via `console.log`; logs errors to stderr and exits with code `1` on failure.

## Verification
- Run: `npm run test:pipeline`
