# client/src/components

## Overview
Feature view and UI components for the Shopify AI Catalog Automation & Export Portal. Each view renders a distinct operational workflow (authentication, pipeline dashboard, live progress, brand master sheets, QA exceptions, export portal, settings, and admin audit/users) and communicates with the backend via `../lib/api` and parent callbacks.

## Interface
- `[AdminAuditView.tsx:AdminAuditView]`: Default-exported component `AdminAuditView({ currentUser, brands, onNotify })` for audit log inspection, Excel export, user management (`admin` only), and password changes. Calls `GET /api/audit-logs`, `GET /api/audit-logs/export`, `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:userId`, and `POST /api/auth/change-password`.
- `[ExportPortalView.tsx:ExportPortalView]`: Default-exported component `ExportPortalView()` for previewing and exporting Shopify catalog entities (`'products' | 'variants' | 'collections' | 'images' | 'metafields'`) and custom column presets. Calls `GET /api/export/presets`, `GET /api/export/history`, `GET /api/export/:entity/preview`, `POST /api/export/presets`, `POST /api/export/:entity/download`, and `POST /api/export/workbook/download`.
- `[LivePipelineProgress.tsx:ImportProgressState]`: Exported type `{ active: boolean; fileName: string; stage: 'uploading' | 'parsing' | 'done' | 'error'; percent: number; message: string }`.
- `[LivePipelineProgress.tsx:LivePipelineProgress]`: Default-exported component rendering real-time pipeline run progress or sheet import progress with QA inspection, updated-sheet download, and dismiss callbacks.
- `[LoginView.tsx:LoginView]`: Default-exported component `LoginView({ onLogin })` for email/password authentication via `POST /api/auth/login`.
- `[MasterSheetView.tsx:MasterSheetView]`: Default-exported component `MasterSheetView(Props)` for multi-brand product sheet viewing, row creation/editing, inline status changes, CSV/XLSX import, Drive sheet generation, Shopify status sync, and per-SKU/per-brand pipeline triggers (`/api/sheet/*` endpoints).
- `[PipelineDashboard.tsx:PipelineDashboard]`: Default-exported component `PipelineDashboard(Props)` for automation run controls, brand scope selection, auto-poll toggling, demo reset, run history, and Slack notification feed.
- `[QAExceptionsView.tsx:QAExceptionsView]`: Default-exported component `QAExceptionsView(Props)` for inspecting QA pass/fail reports, viewing `Not to take` blocked SKUs, downloading exceptions (`GET /api/qa/exceptions/download`), and resetting failed SKUs to `Image Upload` for existing products or `Upload` for new products (`PATCH /api/sheet/row/:brandId/:rowNumber/status`).
- `[SettingsView.tsx:SettingsView]`: Default-exported component `SettingsView(Props)` for configuring integration mode (`simulation` / `live`), Shopify/Claude/Slack/Google/MS Graph credentials (`/api/system/connection`, `/api/system/test-shopify`), brand sheets (`/api/brands/*`), and image/QA policies (`/api/system/config`).

## Invariants
- `[AdminAuditView.tsx:isAdmin]`: `currentUser.role === 'admin'` gates the `Users & Security` tab and `loadUsers()`; self-modification is disabled when `u.id === currentUser.id`.
- `[ExportPortalView.tsx:saveCustomPreset]`: Requires non-empty `newPresetName.trim()` and `selectedCols.length > 0`; download buttons disable when `selectedCols.length === 0 || downloading !== null`.
- `[LivePipelineProgress.tsx:LivePipelineProgress]`: Returns `null` when neither run progress nor import progress is active; clamps bar widths to `Math.max(8, importProgress.percent)` and `Math.max(6, percent)`; displays only the last 4 logs while running.
- `[LoginView.tsx:LoginView]`: Requires `email` and `password` inputs and disables submission while `loading` is true.
- `[MasterSheetView.tsx:MasterSheetView]`: `canEdit` gates all write/run/import/sync actions and renders `automationStatus` as read-only text when false; new rows omit stock/inventory fields (stock is managed by Unicommerce).
- `[PipelineDashboard.tsx:PipelineDashboard]`: `canRun` gates Auto-Poll toggle, Clear All Data, brand scope selector, Run Automation Pipeline, and Image Upload Mode; `selectedBrandScope` defaults to `'ALL'` and `skipImageProcessing` defaults to `true`.
- `[QAExceptionsView.tsx:latestBySku]`: Deduplicates QA reports to the first occurrence per `sku`; `Reset to Upload & Re-Run QA` renders only when `!activeReport.passed && canEdit`.
- `[SettingsView.tsx:canEdit]`: Guards `/api/system/connection` fetch and mode/config/brand mutations; blank secret fields serialize as `undefined`; brand deletion is disabled when `brands.length <= 1` and requires confirmation in a ui-sdk alert dialog.

## Side Effects
- Network requests via `apiFetch` and `downloadBlob` (from `../lib/api`) and direct `fetch` (`MasterSheetView.tsx:handleGenerateFromDrive`) to `/api/auth/*`, `/api/audit-logs/*`, `/api/admin/users/*`, `/api/export/*`, `/api/sheet/*`, `/api/qa/*`, `/api/brands/*`, and `/api/system/*`.
- Browser file downloads via `downloadBlob` and temporary `<a download>` + `URL.createObjectURL` / `URL.revokeObjectURL` (`MasterSheetView.tsx:handleGenerateFromDrive`).
- `localStorage` reads/writes via `setStoredToken` (`LoginView.tsx:handleSubmit`) and `localStorage.getItem` (`MasterSheetView.tsx:handleGenerateFromDrive`).
- Export filters and audit search use a 220 ms delay and discard obsolete responses. The shared ConfirmAction component handles QA and brand removal confirmations.

## Shared UI

MobileNavigation uses the ui-sdk drawer. Notifications uses its toaster. ViewBoundary offers a reload if a feature fails to render. Brand Sheets keeps the native row controls mounted while filtering and defers offscreen layout.

## Verification
- Run: `npm run build:client`
