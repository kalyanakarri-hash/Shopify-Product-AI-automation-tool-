# Server Services (`server/src/services`)

## Overview
Implements the core business logic and external integrations for authentication, Claude AI normalization/auditing, Google Sheets/Microsoft Excel master sheet syncing, Google Drive sheet generation, image downloading and Sharp processing, Shopify Admin GraphQL catalog mutations, VIP schema mapping, automated QA gating, Slack notifications, Matrixify-compatible exports, and pipeline orchestration.

## Interface
- Auth (`authService.ts`): `getClientIp`, `checkLoginRateLimit`, `recordFailedLogin`, `clearFailedLogins`, `sanitizeUser`, `authenticateCredentials`, `createUserAccount`, `updateUserAccount`, `changeUserPassword`, `AuthedRequest`, `requireAuth`, `requireRoles` ([authService.ts](./authService.ts)).
- Claude AI (`claudeService.ts`): `isClaudeCliAvailable`, `getClaudeRuntimeStatus`, `slugify`, `toStoreTitleCase`, `normalizeProductWithClaude`, `generateImageAltTextWithClaude`, `runClaudeQAAudit` ([claudeService.ts](./claudeService.ts)).
- Drive Sheet Generator (`driveSheetGeneratorService.ts`): `DriveSkuFolderEntry`, `listDriveSkuFolders`, `parseListingWorkbookBuffer`, `generateMasterSheetFromDrive` ([driveSheetGeneratorService.ts](./driveSheetGeneratorService.ts)).
- Exports (`exportService.ts`): `ExportEntity`, `ColumnDef`, `ExportFilterParams`, `EXPORT_COLUMNS`, `getExportPreviewData`, `buildExportFileBuffer`, `buildMasterMultiSheetWorkbook` ([exportService.ts](./exportService.ts)).
- Images (`imageService.ts`): `detectCloudProvider`, `extractGoogleDriveFileId`, `extractGoogleDriveFolderId`, `resolveDriveFolderSkuImages`, `processProductImages` ([imageService.ts](./imageService.ts)).
- Pipeline (`pipelineService.ts`): `getPipelineRunningState`, `startAutomationPipelineAsync`, `runAutomationPipeline` ([pipelineService.ts](./pipelineService.ts)).
- QA (`qaService.ts`): `runAutomatedQA`, `runAutomatedPriceUpdateQA` ([qaService.ts](./qaService.ts)).
- Sheets (`sheetsService.ts`): `parseTableRowsToMasterRows`, `readMasterSheet`, `updateMasterSheetControlColumns`, `testBrandSheetConnection`, `detectForbiddenInventoryColumns`, `buildUpgradedVipTemplateWorkbook`, `syncMasterSheetWithShopifyLiveStatus`, `buildUpdatedMasterSheetWorkbook` ([sheetsService.ts](./sheetsService.ts)).
- Shopify (`shopifyService.ts`): `testShopifyStoreConnection`, `listShopifyProducts`, `listShopifyCollections`, `getShopifyProductById`, `createOrUpdateShopifyProductGroupDraft`, `createOrUpdateShopifyDraftWithMedia`, `activateAndPublishShopifyProduct`, `updateShopifyVariantPricingOnly`, `uploadImagesOnlyToExistingShopifyProduct` ([shopifyService.ts](./shopifyService.ts)).
- Slack (`slackService.ts`): `sendGoLiveSlackNotification`, `sendExceptionReportSlackNotification` ([slackService.ts](./slackService.ts)).
- VIP Schema (`vipSchemaService.ts`): `VipStandardProductType`, `MetafieldDefEntry`, `CustomCollectionRef`, `getMetafieldDefinitionsMap`, `getCustomCollectionsReference`, `normalizeVipVendor`, `getBrandTemplateSuffix`, `getBrandHandlePrefix`, `normalizeStandardProductType`, `slugifyHandle`, `cleanVipProductTitle`, `buildProductHandleAndGroupKey`, `stripUnitsToDecimal`, `resolveMetafieldType`, `formatMetafieldValueForType`, `splitRowMetafields`, `matchCustomCollectionHandles` ([vipSchemaService.ts](./vipSchemaService.ts)).

## Invariants
- `[authService.ts:checkLoginRateLimit]`: Blocks an IP after `>= 10` failed attempts within 15 minutes (`15 * 60 * 1000` ms); `authenticateCredentials` signs 12h JWTs with `env.jwtSecret` and `bcrypt` cost 10.
- `[pipelineService.ts:isPipelineRunning]`: Single-run concurrency lock; `executePipelineRun` always resets `isPipelineRunning = false` in `finally`. Eligible SKUs are filtered by `onlySkus` or `automationStatus in ('Upload', 'Image Upload', 'Price Update')`; `'Upload'` rows are grouped by `${brandId}::${(productGroupKey || handle || sku).toLowerCase()}` and only published when all group QA checks pass.
- `[sheetsService.ts:FORBIDDEN_INVENTORY_HEADERS]` & `[shopifyService.ts:createOrUpdateShopifyProductGroupDraft]`: Unicommerce inventory boundary — stock/inventory columns are flagged as forbidden and Shopify mutations never send or modify inventory quantities; new/updated product drafts always start as `'DRAFT'`.
- `[qaService.ts:runAutomatedQA]` & `[qaService.ts:runAutomatedPriceUpdateQA]`: Decision is `'GO live'` iff `blockers.length === 0`; otherwise `'Not to take'`.
- `[imageService.ts:processProductImages]`: Rejects `text/html` download responses, enforces `minSourceWidth`/`minSourceHeight` when `skipImageProcessing` is false, and formats SEO filenames with 2-digit 1-based positions and handles truncated to 48 chars.
- `[exportService.ts:buildExportFileBuffer]`: CSV output prepends UTF-8 BOM (`\uFEFF`) with CRLF (`\r\n`) line endings; `products` exports emit `'MERGE'` commands and at least one row per product.
- `[vipSchemaService.ts:slugifyHandle]` & `[vipSchemaService.ts:matchCustomCollectionHandles]`: Handles are lowercase `[a-z0-9-]` capped at 90 chars; collection matching returns at most 8 handles matching the brand's `templateSuffix`.
- `[claudeService.ts:normalizeProductWithClaude]` & `[claudeService.ts:runClaudeQAAudit]`: Caps `seoTitle` at 70 chars, `seoDescription` at 155 chars, alt text at 125 chars, and requires both AI pass and zero deterministic placeholder/length findings for QA pass.
- `[slackService.ts:postSlackPayload]`: Skips empty result arrays (`null`) and falls back to `{ delivered: true, mode: 'simulated' }` when no webhook URL is configured.

## Side Effects
- **Disk I/O**: `imageService.ts` creates `env.processedImagesDir` subdirectories and writes processed images; `vipSchemaService.ts` lazily reads `data/shopify-reference/Metafield_Definitions.csv` and `Custom_Collections.csv`; `sheetsService.ts` and `driveSheetGeneratorService.ts` read `env.googleServiceAccountKeyPath` when configured.
- **Network & External APIs**: `shopifyService.ts` executes Shopify Admin GraphQL queries/mutations and staged media uploads; `sheetsService.ts`, `imageService.ts`, and `driveSheetGeneratorService.ts` call Google Sheets/Drive APIs and Microsoft Graph OAuth/OneDrive endpoints; `claudeService.ts` calls Anthropic Messages API or spawns `claude` CLI; `qaService.ts` sends `HEAD`/`GET` requests to preview URLs; `slackService.ts` posts JSON payloads to Slack webhooks.
- **Process & State**: `claudeService.ts` spawns synchronous (`--version`) and asynchronous child processes; `pipelineService.ts`, `shopifyService.ts`, `sheetsService.ts`, `exportService.ts`, `authService.ts`, and `slackService.ts` mutate `stateStore` records and in-memory caches (`failedLoginMap`, `cliCheckCache`, `driveFolderChildrenCache`, `resolvedMyshopifyCache`).

## Verification
- Run: `npm run build:server`
- Run: `npm run test:pipeline`
