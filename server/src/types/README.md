# Shared Server Types (`server/src/types`)

## Overview
Defines the canonical TypeScript domain types and interfaces shared across server routes, services, persistence, and scripts, covering authentication, brand sheet configuration, master catalog rows, image processing, automated QA, Shopify records, pipeline runs, exports, and audit logging.

## Interface
- Status & Auth: `AutomationStatus`, `ProductStatus`, `UserRole`, `AuthUser`, `StoredUser` ([index.ts](./index.ts)).
- Configuration & Sheets: `SheetProvider`, `BrandSheetConfig`, `StoreConnectionSettings`, `MasterSheetRow`, `ImageConfig`, `QAConfig` ([index.ts](./index.ts)).
- Media & AI Normalization: `CloudStorageProvider`, `ProcessedImageResult`, `NormalizedProductPayload` ([index.ts](./index.ts)).
- QA & Reporting: `QAFailureReasonCode`, `QACheckItem`, `QAReport` ([index.ts](./index.ts)).
- Shopify & Pipeline: `ShopifyProductRecord`, `ShopifyCollectionRecord`, `PipelineStepLog`, `SKUExecutionResult`, `PipelineProgressStepId`, `PipelineStepState`, `PipelineProgress`, `PipelineRunRecord`, `SlackNotificationRecord` ([index.ts](./index.ts)).
- Exports & Auditing: `ExportPreset`, `ExportHistoryEntry`, `ExportProductRow`, `ExportCollectionRow`, `ExportImageRow`, `AuditAction`, `AuditLogEntry` ([index.ts](./index.ts)).

## Invariants
- None

## Side Effects
- None

## Verification
- Run: `npm run build:server`
- Run: `npm run test:pipeline`
