# Server State Store (`server/src/store`)

## Overview
Provides JSON-backed runtime persistence (`state.json`) and seed data factories for brands, master sheet rows, Shopify catalog snapshots, pipeline runs, QA reports, Slack notifications, export presets/history, users, and audit logs.

## Interface
- Seed Factories: `createSeedBrands()`, `createSeedMasterSheet()`, `createSampleTestMasterSheet()`, `createDefaultExportPresets()`, `createSeedShopifyCatalog()`, `createSampleShopifyCatalog()` ([stateStore.ts](./stateStore.ts)).
- Singleton Store: `stateStore` ([stateStore.ts:stateStore](./stateStore.ts)) exposing:
  - Lifecycle & Reset: `getState()`, `clearAllData()`, `loadSampleTestState()`, `resetDemoState()`.
  - Brands & Master Sheet: `getBrands()`, `getBrandById()`, `upsertBrand()`, `setBrands()`, `deleteBrand()`, `getMasterSheet()`, `setMasterSheetForBrand()`, `setMasterSheet()`, `upsertMasterRow()`, `upsertMasterRowsBulk()`, `updateMasterRowControlColumns()`.
  - Connection & Config: `getStoreConnection()`, `updateStoreConnection()`, `getImageConfig()`, `updateImageConfig()`, `getQAConfig()`, `updateQAConfig()`, `setAutoPollEnabled()`, `isAutoPollEnabled()`.
  - Shopify & Pipeline: `getShopifyProducts()`, `upsertShopifyProduct()`, `getShopifyCollections()`, `addPipelineRun()`, `updatePipelineRun()`, `getPipelineRuns()`, `addQAReport()`, `getQAReports()`, `addSlackNotification()`, `getSlackNotifications()`.
  - Exports, Users & Audit: `getExportPresets()`, `addExportPreset()`, `deleteExportPreset()`, `getExportHistory()`, `addExportHistory()`, `getUsers()`, `getUserById()`, `getUserByEmail()`, `upsertUser()`, `getAuditLogs()`, `addAuditLog()`.

## Invariants
- `[stateStore.ts:STATE_FILE]`: Persists `RuntimeState` to `path.join(env.runtimeDir, 'state.json')`.
- `[stateStore.ts:StateStore.load]`: Ensures `brands`, `exportPresets`, and `users` are non-empty arrays (falling back to seeded defaults), merges `imageConfig`, `qaConfig`, and `storeConnection` with `env` defaults, backfills missing `brandId`/`brandName` on legacy `masterSheet` rows with `brands[0]`, and falls back to `defaultState()` on read/parse errors.
- `[stateStore.ts:StateStore.deleteBrand]`: Always retains at least one brand (early return when `brands.length <= 1`) and removes associated `masterSheet` rows.
- `[stateStore.ts:StateStore.deleteExportPreset]`: Built-in presets (`p.builtIn === true`) cannot be deleted.
- `[stateStore.ts:StateStore.upsertBrand]`: Propagates updated `brand.name` to all `masterSheet` rows with matching `brandId`.
- `[stateStore.ts:StateStore.upsertMasterRow]` & `[stateStore.ts:StateStore.upsertMasterRowsBulk]`: Enforce the Conflict-Free Re-Import Guard so existing `'GO live'` rows with `shopifyProductId` or `productUrl` retain `automationStatus = 'GO live'`, `productStatus = 'Active'`, and `reason = ''` unless the incoming status is `'Upload'`, `'Price Update'`, or `'Not to take'`. Bulk upserts also assign monotonic per-brand `rowNumber` values.
- `[stateStore.ts:StateStore.clearAllData]`: Retains `storeConnection`, `users`, `auditLogs`, and existing brands (migrating `brand-6` `'carlton'` to `'Savoy Paris'`) while clearing catalog, sheet, run, QA, Slack, and export history arrays.
- Collection Caps: `pipelineRuns` capped at 50, `qaReports` deduplicated by `(sku, runId)` and capped at 300, `slackNotifications` capped at 100, `exportHistory` capped at 50, `auditLogs` capped at 1000.
- `[stateStore.ts:StateStore.persist]`: Writes compact JSON when `masterSheet.length > 200` and 2-space formatted JSON otherwise.

## Side Effects
- `[stateStore.ts:stateStore]`: Importing the module instantiates `StateStore` synchronously, creating `env.runtimeDir` and `env.processedImagesDir` (`fs.mkdirSync` recursive) and reading/initializing `STATE_FILE`.
- `[stateStore.ts:createSeedUsers]`: Synchronously runs `bcrypt.hashSync(..., 10)` for 4 seed users (reading `process.env.ADMIN_INITIAL_PASSWORD` for `usr-admin`) when `defaultState()` is constructed.
- `[stateStore.ts:StateStore.persist]`: Synchronously writes `STATE_FILE` via `fs.writeFileSync` on every mutating store call.

## Verification
- Run: `npm run build:server`
- Run: `npm run test:pipeline`
