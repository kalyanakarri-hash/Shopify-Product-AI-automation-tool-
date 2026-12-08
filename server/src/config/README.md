# Server Configuration (`server/src/config`)

## Overview
Centralizes runtime configuration loading and integration readiness reporting for the backend server. Parses environment variables from the repository `.env` file into typed paths, credentials, automation settings, image processing defaults, and QA thresholds.

## Interface
- `env` ([env.ts:env](./env.ts)): Exported configuration object exposing resolved paths (`rootDir`, `dataDir`, `runtimeDir`, `processedImagesDir`), server/auth (`port`, `nodeEnv`, `jwtSecret`), automation/polling (`automationMode`, `autoPollEnabled`, `autoPollCron`), Claude AI (`claudeMode`, `claudeCliPath`, `anthropicApiKey`, `claudeModel`), Shopify (`shopifyStoreDomain`, `shopifyAdminAccessToken`, `shopifyApiVersion`, `shopifyStorefrontUrl`, `shopifyOnlineStorePublicationId`), Google Sheets/Drive (`googleSpreadsheetId`, `googleSheetName`, `googleServiceAccountKeyPath`, `googleServiceAccountJson`), Microsoft Graph (`msGraphTenantId`, `msGraphClientId`, `msGraphClientSecret`), Slack (`slackWebhookUrl`, `slackChannelName`), `imageConfig` (`ImageConfig`), and `qaConfig` (`QAConfig`).
- `getIntegrationReadiness()` ([env.ts:getIntegrationReadiness](./env.ts)): Returns readiness flags and configuration summaries for `mode`, `claude`, `shopify`, `googleSheetsAndDrive`, `microsoftOneDrive`, and `slack`.

## Invariants
- `[env.ts:ROOT_DIR]`: Resolved relative to the module directory as `path.resolve(__dirname, '../../..')`; `env.dataDir` is always `path.join(ROOT_DIR, 'data')`.
- `[env.ts:WRITABLE_BASE_DIR]`: When `Boolean(process.env.VERCEL)` is true, `runtimeDir` and `processedImagesDir` resolve under `/tmp/shopify-product-automation`; otherwise they resolve under `path.join(ROOT_DIR, 'data')`.
- `[env.ts:env.automationMode]`: Constrained to `'live' | 'simulation'`; only `'live'` when `process.env.AUTOMATION_MODE === 'live'`, otherwise `'simulation'`.
- `[env.ts:env.claudeMode]`: Constrained to `'auto' | 'cli' | 'api'`; defaults to `'auto'` if `process.env.CLAUDE_MODE` is not one of those three values.
- `[env.ts:env.shopifyStorefrontUrl]`: Trailing `/` is stripped.
- `[env.ts:env.imageConfig]`: `outputFormat` is constrained to `'jpeg' | 'webp'` (defaults to `'webp'`) and `fitMode` to `'cover' | 'contain'` (defaults to `'contain'`).
- `[env.ts:parseNum]` & `[env.ts:parseBool]`: Numeric env values fall back to their default unless non-empty and `Number.isFinite(Number(val))`; boolean env values fall back to their default when `undefined` or `''`, evaluating to `true` only for `'true'` (case-insensitive) or `'1'`.
- `[env.ts:getIntegrationReadiness]`: Hardcodes `shopify.inventoryWriteBlocked: true` (`'Hard-enforced Unicommerce boundary'`) and `microsoftOneDrive.publicLinksSupported: true`.

## Side Effects
- `[env.ts:dotenv.config]`: Top-level call `dotenv.config({ path: path.join(ROOT_DIR, '.env') })` on module import, reading the `.env` file at `ROOT_DIR` and populating `process.env`.

## Verification
- Run: `npm run build:server`
- Run: `npm run test:pipeline`
