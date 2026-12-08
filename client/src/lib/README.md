# client/src/lib

## Overview
Shared client-side API transport, browser token persistence, file download helper, and TypeScript domain contracts for authentication, multi-brand sheets, image processing, automated QA, pipeline execution, Slack notifications, and exports.

## Interface
- `[api.ts:UserRole]`, `[api.ts:AuthUser]`, `[api.ts:AdminUserRecord]`, `[api.ts:AuditLogEntry]`: Auth, user management, and audit log types.
- `[api.ts:AutomationStatus]`, `[api.ts:SheetProvider]`, `[api.ts:BrandSheetConfig]`, `[api.ts:MasterSheetRow]`: Sheet provider (`'google-sheets' | 'microsoft-excel'`), brand configuration, and product row models.
- `[api.ts:ExportPreset]`, `[api.ts:ExportHistoryEntry]`: Export preset and history types.
- `[api.ts:ProcessedImageResult]`, `[api.ts:QACheckItem]`, `[api.ts:QAReport]`, `[api.ts:SKUExecutionResult]`, `[api.ts:SlackNotificationRecord]`: Pipeline execution, image processing, QA, and notification models.
- `[api.ts:PipelineProgressStepId]`, `[api.ts:PipelineStepState]`, `[api.ts:PipelineProgress]`, `[api.ts:PipelineRunRecord]`: Pipeline step tracking and run record types.
- `[api.ts:ImageConfig]`, `[api.ts:QAConfig]`: Image normalization and QA policy configuration types.
- `[api.ts:getStoredToken]`: `() => string | null` — reads the auth token from `localStorage` under `'shopify_automation_token'`.
- `[api.ts:setStoredToken]`: `(token: string | null) => void` — writes or removes `'shopify_automation_token'` in `localStorage`.
- `[api.ts:apiFetch]`: `<T>(path: string, init?: RequestInit) => Promise<T>` — JSON/FormData `fetch` wrapper with Bearer token injection and error extraction.
- `[api.ts:downloadBlob]`: `(path: string, init?: RequestInit, fallbackName?: string) => Promise<void>` — authenticated `fetch` wrapper that downloads a binary response using `Content-Disposition` filename or `fallbackName`.

## Invariants
- `[api.ts:apiFetch]`: Injects `Authorization: Bearer <token>` when `getStoredToken()` is non-null, and sets `Content-Type: application/json` only when `!(init.body instanceof FormData)` and `Content-Type` is not already set.
- `[api.ts:apiFetch]`, `[api.ts:downloadBlob]`: On non-`ok` HTTP responses, parses JSON error payload (falling back to HTTP status text) and throws an `Error`.
- `[api.ts:downloadBlob]`: Extracts filename from `content-disposition` (`filename="..."`) with `fallbackName` (`'export.xlsx'`) as fallback.

## Side Effects
- `[api.ts:getStoredToken]`, `[api.ts:setStoredToken]`: Reads and mutates `window.localStorage` key `'shopify_automation_token'`.
- `[api.ts:apiFetch]`, `[api.ts:downloadBlob]`: Issues HTTP requests via `fetch`.
- `[api.ts:downloadBlob]`: Creates an object URL (`URL.createObjectURL`), appends and clicks a temporary `<a>` element on `document.body`, then removes it and calls `URL.revokeObjectURL`.

## Verification
- Run: `npm run build:client`
