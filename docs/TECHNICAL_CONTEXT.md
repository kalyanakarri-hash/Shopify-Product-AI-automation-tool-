# Technical Context

## Stack
TypeScript, ESM. Server: Express 4, `tsx`, node-cron, zod, jsonwebtoken/bcryptjs auth, multer, exceljs, `sharp`, `googleapis`, `@anthropic-ai/sdk`. Client: React 19 + Vite (`client/`). Deploy config for Vercel in `vercel.json` (client built to `dist/client`, `api/index.ts` as function with `data/shopify-reference/**` included, maxDuration 60).

## Layout
- `server/src/index.ts`, `routes/api.ts`
- `server/src/services/`: `pipelineService` (run orchestration), `qaService` (checks, go-live), `shopifyService` (Admin GraphQL), `sheetsService` (Google Sheets read/write), `imageService`, `claudeService`, `vipSchemaService` (metafields, collections, grouping/handles), `exportService`, `slackService`, `authService`, `driveSheetGeneratorService`
- `server/src/store/stateStore.ts`: runtime state persisted to `data/runtime/state.json` (brands, sheet mapping, users; not in git)
- `server/src/scripts/`: `runOnce.ts`, `testPipeline.ts`, `syncClientSheets.ts`
- `client/`: UI (MasterSheetView, Export page, Store & Sheet Setup, Admin/Audit log)
- Each folder has a `README.md`.

## Commands
```
npm run dev            # API + Vite web
npm run build          # client + server
npm start              # node dist/server/index.js
npm run run:once       # tsx server/src/scripts/runOnce.ts
npm run test:pipeline
```
Dev proxy follows the `PORT` setting.

## Config (`.env`, see `.env.example`; never commit)
`AUTOMATION_MODE` (`simulation` | `live`), `AUTO_POLL_*` (cron scan), `CLAUDE_MODE` (`cli` | `api` | `auto`; CLI is used when no `ANTHROPIC_API_KEY`), Shopify (`SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_ACCESS_TOKEN`, `SHOPIFY_API_VERSION`, optional publication ID), Google service account (JSON/path), optional MS Graph for private OneDrive, `SLACK_WEBHOOK_URL`, `IMAGE_*`, `QA_*`.
Google access can also be set by pasting the service account key in **Store & Sheet Setup**.

## Google Sheet
Spreadsheet `VIP D2C - Productsheet`, ID `1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg`, one tab per brand, 66 identical columns, control columns BH-BN, read range `A1:CZ` (no row limit). Full setup in [MASTER_SHEET_SETUP.md](MASTER_SHEET_SETUP.md).

## Git
Repo remote branches: `main` (PR base), `perf/low-end-automation` (current). Last commits (to 2026-12-11) document VIP capacity update and Savoy Paris parking.

## Known doc drift
Root `README.md` is partly stale (brand count 5 vs 6, missing `Image Upload`/`Price Update`, scopes list). See `2026-12-08_DRIFT_REPORT.md`.
