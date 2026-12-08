# API Routes (`server/src/routes`)

## Overview
Exposes the Express HTTP API router mounted under `/api`, handling authentication, user administration, audit logs, system configuration, brand sheet management, master sheet import/sync/generation, automation pipeline execution, QA reports, Slack notifications, and catalog exports.

## Interface
- Default Export: Express `Router` ([api.ts:default](./api.ts)).
- Auth & Admin:
  - `POST /auth/login` (public)
  - `GET /auth/me` (`requireAuth`)
  - `POST /auth/change-password` (`requireAuth`)
  - `GET /admin/users`, `POST /admin/users`, `PATCH /admin/users/:userId` (`requireAuth`, `requireRoles('admin')`)
  - `GET /audit-logs`, `GET /audit-logs/export` (`requireAuth`, `requireRoles('admin', 'ops', 'developer')`)
- System & Brands:
  - `GET /system/status` (`requireAuth`)
  - `GET /system/connection`, `PATCH /system/connection`, `POST /system/test-shopify`, `PATCH /system/config`, `POST /system/reset-demo` (`requireAuth`, `requireRoles('admin', 'developer')`)
  - `GET /brands` (`requireAuth`), `PUT /brands/:brandId` (`requireAuth`, `requireRoles('admin', 'ops', 'developer')`), `POST /brands`, `DELETE /brands/:brandId`, `POST /brands/:brandId/test` (`requireAuth`, `requireRoles('admin', 'developer')`)
- Master Sheet, Pipeline, QA & Slack:
  - `GET /sheet`, `GET /sheet/template/download`, `GET /sheet/export-updated` (`requireAuth`)
  - `POST /sheet/row`, `PATCH /sheet/row/:brandId/:rowNumber/status`, `POST /sheet/generate-from-drive` (`upload.single('file')`), `POST /sheet/sync-shopify`, `POST /sheet/import` (`upload.single('file')`) (`requireAuth`, `requireRoles('admin', 'ops', 'developer')`)
  - `POST /pipeline/run` (`requireAuth`, `requireRoles('admin', 'ops', 'developer')`), `GET /pipeline/runs`, `GET /pipeline/runs/:runId` (`requireAuth`)
  - `GET /qa/reports`, `GET /qa/exceptions/download`, `GET /slack/notifications` (`requireAuth`)
- Exports:
  - `GET /export/presets`, `POST /export/presets`, `DELETE /export/presets/:id`, `GET /export/history`, `POST /export/workbook/download`, `GET /export/:entity/preview`, `POST /export/:entity/download` (`requireAuth`)

## Invariants
- `[api.ts:upload]`: Uses `multer.memoryStorage()` with a `15 * 1024 * 1024` byte (15 MB) file size limit.
- `[api.ts:getDynamicIntegrations]`: Hardcodes `shopify.inventoryWriteBlocked` to `true`.
- `[api.ts:router.post('/auth/change-password')]` & `[api.ts:router.post('/admin/users')]`: Passwords must be at least 8 characters (`z.string().min(8)`), `name` min 2 chars, and `role` in `['admin', 'ops', 'developer', 'viewer']`.
- `[api.ts:router.patch('/admin/users/:userId')]`: An authenticated admin cannot disable their own account (`active === false`) or demote their own role away from `'admin'`.
- `[api.ts:router.get('/audit-logs')]`: Returned log `limit` is clamped to a maximum of `1000` (default `250`).
- `[api.ts:router.patch('/system/connection')]`: `mode` accepts only `'live' | 'simulation'`; `claudeMode` accepts only `'auto' | 'cli' | 'api'`; `shopifyStoreDomain` strips `https?://` and trailing slashes; `googleServiceAccountJson` must pass `JSON.parse`.
- `[api.ts:router.delete('/brands/:brandId')]`: Rejects deletion with HTTP 400 if `stateStore.getBrands().length <= 1`.
- `[api.ts:router.post('/sheet/row')]`: `sku` and `title` are required.
- `[api.ts:router.patch('/sheet/row/:brandId/:rowNumber/status')]`: `automationStatus` is required; `reason` is forced to `''` when `automationStatus` is `'Upload'` or `'Price Update'`.
- `[api.ts:parseEntity]` & `[api.ts:router.post('/export/presets')]`: `entity` must be one of `'products' | 'variants' | 'collections' | 'images' | 'metafields'`; preset creation requires non-empty `name` and at least 1 column.

## Side Effects
- `[api.ts:logAudit]`: Appends `AuditLogEntry` records to `stateStore.addAuditLog` across auth, user admin, settings, brand, sheet, pipeline, and export endpoints.
- `[api.ts:router.post('/auth/login')]`: Updates IP login rate-limit state via `recordFailedLogin`/`clearFailedLogins`.
- Mutates `stateStore` users, store connection, image/QA config, auto-poll toggle, brands, master sheet rows, and export presets/history.
- Triggers external/async operations: `testShopifyStoreConnection`, `testBrandSheetConnection`, `generateMasterSheetFromDrive`, `syncMasterSheetWithShopifyLiveStatus`, `startAutomationPipelineAsync` / `runAutomationPipeline`, `buildMasterMultiSheetWorkbook`, and `buildExportFileBuffer`.

## Verification
- Run: `npm run build:server`
- Run: `npm run test:pipeline`
