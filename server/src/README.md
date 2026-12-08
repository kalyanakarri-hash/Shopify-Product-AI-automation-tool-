# Server Source (`server/src`)

## Overview
Bootstraps the Express application, security headers, static asset serving, `/api` router, and background `node-cron` auto-polling scheduler for the Shopify Product AI Automation backend.

## Interface
- `app` ([index.ts:default](./index.ts)): Default-exported Express application instance exposing:
  - `GET /api/health` (returns `{ ok: true, mode, timestamp }`)
  - `/processed-images` static file mount (`env.processedImagesDir`)
  - `/api` route mount (`apiRouter` from `./routes/api.js`)
  - `*` SPA fallback serving `dist/client/index.html` when built client assets exist
- Child Subsystems:
  - [config](./config/README.md) - Environment configuration (`env`, `getIntegrationReadiness`)
  - [routes](./routes/README.md) - Express `/api` HTTP endpoints and upload middleware
  - [scripts](./scripts/README.md) - Standalone simulation E2E pipeline verification script
  - [services](./services/README.md) - Domain services (auth, Claude AI, Drive/Sheets, images, Shopify, QA, Slack, exports, pipeline)
  - [store](./store/README.md) - JSON-backed runtime state store (`stateStore`) and seed factories
  - [types](./types/README.md) - Shared TypeScript domain interfaces and union types

## Invariants
- `[index.ts:app]`: Disables `x-powered-by` and enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`; JSON request bodies are limited to `10mb`.
- `[index.ts:cron.schedule]`: Background auto-polling and `app.listen(env.port)` are disabled when `process.env.VERCEL` is set; auto-poll runs only when `cron.validate(env.autoPollCron)` is true, `stateStore.isAutoPollEnabled()` is true, and `getPipelineRunningState()` is false.
- `[index.ts:cron.schedule]`: Auto-poll triggers `runAutomationPipeline({ triggeredBy: 'Auto-Poll Scheduler' })` only when master sheet rows have `automationStatus === 'Upload' | 'Price Update'` or `stateStore.getStoreConnection().mode === 'live'`.

## Side Effects
- `[index.ts:fs.mkdirSync]`: Synchronously creates `env.processedImagesDir` recursively on module load.
- `[index.ts:cron.schedule]` & `[index.ts:app.listen]`: Registers a recurring `node-cron` job and binds an HTTP server on `env.port` when `!process.env.VERCEL`.

## Verification
- Run: `npm run build:server`
- Run: `npm run test:pipeline`
