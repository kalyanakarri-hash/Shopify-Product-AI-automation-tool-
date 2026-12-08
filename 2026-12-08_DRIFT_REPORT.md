## README.md

- **Seeded Master Sheet & Sample SKU Count Mismatch (Quick Start, line 75):** `README.md` states that clicking **Run Automation Pipeline** immediately tests against a seeded Master Sheet with "2 valid SKUs" and "3 faulty SKUs". In `server/src/store/stateStore.ts`, `createSeedMasterSheet()` returns `[]` (empty by default until sample data is loaded via `loadSampleTestState()`), and `createSampleTestMasterSheet()` contains **7** rows (3 valid `Upload` rows, 2 faulty `Upload` rows, 1 `Price Update` row, and 1 `Dont Upload` row).
- **Brand Count Mismatch (Quick Start, lines 54 & 56):** `README.md` refers to "5 Brands" / "5 Brand Master Sheets", whereas `createSeedBrands()` in `server/src/store/stateStore.ts` seeds **6** brands (`VIP`, `ALFA`, `Skybags`, `Aristocrat`, `Caprese`, `Savoy Paris`).
- **Missing Workflow Statuses (Upgraded End-to-End Automated Workflow, lines 16–30):** The workflow table omits `Image Upload` and `Price Update`, both of which are defined in `AutomationStatus` (`server/src/types/index.ts`) and handled by the pipeline/QA engine (`server/src/services/qaService.ts`).
- **Missing Failure Reason Code (lines 33–50):** `IMAGE_PROCESSING_FAILED` is defined in `QAFailureReasonCode` (`server/src/types/index.ts`) but is omitted from the documented failure reason codes list.
- **Incomplete Shopify API Scopes (line 84):** `README.md` lists `read_products`, `write_products`, `read_publications`, `write_publications`, `read_inventory`, omitting `read_files` and `write_files` documented in `docs/DUMMY_STORE_SETUP.md`.

## api/README.md

No drift detected.

## client/README.md

No drift detected.

## client/src/README.md

- **Invariant mismatch (`[App.tsx:App]`):** `client/src/README.md` states it *"Renders `LoginView` until `authChecked` is true and `user` is authenticated"*, whereas `client/src/App.tsx` renders a loading screen (`"Initializing Shopify Automation Portal..."`) while `!authChecked`, and only renders `LoginView` once `authChecked` is `true` and `user` is null.

## client/src/components/README.md

No drift detected.

## client/src/lib/README.md

No drift detected.

## server/README.md

No drift detected.

## server/src/README.md

No drift detected.

## server/src/config/README.md

No drift detected.

## server/src/routes/README.md

No drift detected.

## server/src/scripts/README.md

No drift detected.

## server/src/services/README.md

No drift detected.

## server/src/store/README.md

No drift detected.

## server/src/types/README.md

No drift detected.
