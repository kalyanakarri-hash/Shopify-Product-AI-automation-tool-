# Shopify AI Bulk Product Upload Automation & Self-Hosted Export Portal

## System Overview

An end-to-end AI catalog operations platform implementing and upgrading the **Shopify Bulk Product Upload Automation & Export Portal** blueprint with:

1. **Automated Image Processing Pipeline (Point 3 Upgrade)** — Pulls raw images directly from **Google Drive**, **Microsoft OneDrive / SharePoint**, or direct URLs; validates resolution; standardizes aspect ratio to **1920×2400 (4:5)**; compresses to **WebP/JPEG** via `sharp`; auto-generates **SKU-based SEO filenames** and **Claude AI SEO Alt Text**; and uploads media directly to Shopify via Staged Uploads before/during Draft push.
2. **Zero-Manual-QA Automated Verification & Go-Live Engine** — Completely eliminates manual QA testing. Immediately after Shopify Draft upload and Preview `Product URL` generation, the AI QA Engine fetches the product back from Shopify and compares **all content**, **pricing**, **compare-at pricing**, **processed images**, **preview URL**, **Unicommerce inventory boundary compliance**, and **Claude AI copy/quality checks** against the Unified Master Sheet:
   - **PASS** → Automatically sets Sheet `Automation Status` = `GO live`, activates the product (`Product Status` = `Active`) & publishes to the Online Store channel, writes the live `Product URL`, and sends a **Slack Go-Live Alert**.
   - **FAIL** → Keeps the product in `Draft`, sets Sheet `Automation Status` = `Not to take`, writes itemized, coded reasons into the **`Reason`** column explaining *why* it could not go live, and dispatches an **Unpublished SKU Exception Report** to Slack + downloadable `.xlsx`.
3. **Strict Unicommerce Inventory Boundary** — Stock/inventory is owned exclusively by Unicommerce. The upload automation **never** mutates inventory counts and guards against accidental stock columns in the Master Sheet. Stock visibility is strictly **read-only** inside the Export Portal.
4. **Matrixify-Pro Self-Hosted Analytics & Export Portal** — Role-based authenticated internal portal (`Admin`, `Ops/PM`, `Developer`, `Viewer`) connected directly to the Shopify Admin GraphQL API with **unlimited cursor pagination**, **5 dedicated export modules** (**Products Matrixify Format**, **Variants & Pricing Audit**, **Collections**, **Images & SEO Audit**, **Metafields**), **All-in-One 6-Sheet Executive Health + Master Workbook (`.xlsx`)**, saved custom presets, multi-filter toolbar (vendor, status, publish state, read-only stock, media health), custom column picker & ordering, and one-click **CSV / XLSX / JSON** downloads.

---

## Upgraded End-to-End Automated Workflow

| Stage | Owner / Engine | Action & Automated Behavior | Master Sheet Transition |
|---|---|---|---|
| **Step 1** | Client / Vendor | Supplies raw product catalog & Google Drive / Microsoft OneDrive image links | External Input |
| **Step 2** | Project Manager | Adds rows to Unified Master Sheet (zero stock columns) | `Dont Upload` |
| **Step 3** | Shopify Dev | Audits structural accuracy & flips status to trigger automation | `Upload` |
| **Step 3B** | **Automated Image Engine (`sharp` + Claude)** | Downloads from Google Drive / OneDrive, validates min resolution, standardizes 1920×2400 WebP/JPEG, generates SEO filename & AI Alt Text | Remains `Upload` |
| **Step 4** | **Claude AI + Shopify GraphQL** | Normalizes title/handle/SEO to store conventions, uploads staged media, creates Draft product (zero inventory writes) | `Uploaded` (`Draft`) |
| **Step 5** | **URL Generator** | Extracts Shopify Preview `Product URL` and writes it to the sheet | Populates `Product URL` |
| **Step 6** | **Automated AI QA Engine (No Manual QA)** | Refetches product from Shopify; diffs title, description, vendor, type, SKU, **price**, **compare-at price**, media status, alt text, preview URL & AI copy gate vs Master Sheet | Automated Audit |
| **Step 7A** | **Auto Go-Live (QA Pass)** | Activates product (`ACTIVE`), publishes to Online Store, updates live `Product URL`, sends Slack Go-Live Alert | `GO live` (`Active`) |
| **Step 7B** | **Auto Rejection & Reasons (QA Fail)** | Keeps `Draft`, writes categorized failure codes & reasons into `Reason` column explaining why it did not go live | `Not to take` (`Draft`, Populates `Reason`) |
| **Step 8** | **Exception Report & Loop** | Sends Unpublished SKU Exception Report to Slack & Excel download; Ops fixes Master Sheet & resets to `Upload` | Fix & Reset to `Upload` |

---

## Automated "Why Not Go Live" Failure Reason Codes

Every blocked SKU is logged with structured machine-readable codes and human-readable explanations in the Master Sheet `Reason` column:

- `PRICE_MISMATCH` — Shopify price or compare-at price differs from the Master Sheet.
- `INVALID_PRICING` — Selling price is `<= 0` or invalid.
- `COMPARE_AT_PRICE_INVALID` — Compare-at price is lower than the selling price.
- `CONTENT_TITLE_MISMATCH` / `CONTENT_DESCRIPTION_MISMATCH` / `CONTENT_METADATA_MISMATCH` — Shopify content, SKU, vendor, or product type does not align with the Master Sheet.
- `MISSING_OR_BROKEN_IMAGES` — No image links supplied or uploaded media failed to reach `READY` status on Shopify.
- `IMAGE_DOWNLOAD_FAILED` — Google Drive / OneDrive link inaccessible (e.g., private permissions returning HTML login page) or broken URL.
- `IMAGE_LOW_RESOLUTION` — Source image below configured minimum dimensions (default `500×500px`).
- `AI_QUALITY_GATE_FAILED` — Claude AI detected placeholder copy (`TBD`, `Lorem ipsum`, stub text) or semantic issues.
- `MISSING_REQUIRED_FIELDS` — Required Master Sheet fields (SKU, Title, Description, Vendor, Product Type) missing.
- `FORBIDDEN_INVENTORY_COLUMN` — Master Sheet contained a stock/inventory column violating the Unicommerce boundary.
- `DUPLICATE_SKU_OR_HANDLE` — SKU or URL handle collides with an existing catalog item.
- `URL_GENERATION_FAILED` / `URL_UNREACHABLE` — Preview URL failed format validation or live HTTP reachability check.
- `SHOPIFY_UPLOAD_FAILED` / `SHOPIFY_PUBLISH_FAILED` — Shopify Admin GraphQL mutation rejected the draft push or Online Store publish.
- `ZERO_STOCK_READONLY_GATE` — Optional read-only stock gate (if enabled in Settings) flagged 0 stock from Unicommerce sync.

---

## Quick Start (Local, 6 Brands & Dummy Store Testing)

> **Want to test safely on a free Shopify Dummy Store and connect all 6 Brand Master Sheets?** Follow the step-by-step guide in [docs/DUMMY_STORE_SETUP.md](docs/DUMMY_STORE_SETUP.md) or open **Store & Sheet Setup** inside the web app. The live product sheet (one tab per brand) and its Google access are documented in [docs/MASTER_SHEET_SETUP.md](docs/MASTER_SHEET_SETUP.md).

1. **Install dependencies** (already installed if built in this workspace):
   ```bash
   npm install
   ```
2. **Create `.env` from `.env.example`** (optional — defaults to `simulation` sandbox mode out of the box):
   ```bash
   copy .env.example .env
   ```
3. **Start the full-stack application** (Express API on `:3001` + React Portal on `:5173`):
   ```bash
   npm run dev
   ```
4. **Sign in** at `http://localhost:5173` using any role account:
   - **Admin**: `admin@storeops.local` / `admin123`
   - **Project Manager (Ops)**: `ops@storeops.local` / `ops123`
   - **Shopify Developer**: `dev@storeops.local` / `dev123`
   - **Export Viewer**: `viewer@storeops.local` / `viewer123`
5. Click **Run Automation Pipeline** in the Command Center to test the full pipeline immediately against the seeded Master Sheet (2 valid SKUs auto-publish live with real `sharp`-processed 1920×2400 WebP images, and 3 faulty SKUs demonstrate automatic rejection reasons for pricing, low-res image + placeholder text, and missing images).

---

## Switching to Live Production Mode

Edit `.env` and set `AUTOMATION_MODE=live` along with your credentials:

- **Claude AI**: `ANTHROPIC_API_KEY`
- **Shopify Admin API**: `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_ACCESS_TOKEN`, `SHOPIFY_STOREFRONT_URL` (requires `read_products`, `write_products`, `read_publications`, `write_publications`, `read_inventory` — never writes inventory!)
- **Google Sheets & Google Drive**: `GOOGLE_SPREADSHEET_ID`, `GOOGLE_SHEET_NAME`, and `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` (or `GOOGLE_SERVICE_ACCOUNT_JSON`). Share your Master Sheet and Drive folders with the Service Account email. The live setup pastes the key in **Store & Sheet Setup** instead; see [docs/MASTER_SHEET_SETUP.md](docs/MASTER_SHEET_SETUP.md).
- **Microsoft OneDrive / SharePoint**: Public "Anyone with the link" URLs work automatically; for private organizational drives, set `MS_GRAPH_TENANT_ID`, `MS_GRAPH_CLIENT_ID`, and `MS_GRAPH_CLIENT_SECRET`.
- **Slack**: `SLACK_WEBHOOK_URL` and `SLACK_CHANNEL_NAME`.
- **Auto-Polling Cron**: Set `AUTO_POLL_ENABLED=true` and `AUTO_POLL_CRON=*/5 * * * *` (or toggle directly in the UI).

### Production Build & Single-Port Self-Hosting
```bash
npm run build
npm start
```
The compiled Express server serves both `/api/*` and the built React frontend from a single port (`PORT=3001`).

### Automated Verification Test
```bash
npm run test:pipeline
```

---

## Subdirectories & System Boundaries

- `api`: [./api/README.md](./api/README.md) - Thin Vercel serverless entry point re-exporting the default Express `app` from `../server/src/index.js`.
- `client`: [./client/README.md](./client/README.md) - Vite + React + TypeScript + Tailwind CSS frontend portal (`../dist/client` build output, proxying `/api` and `/processed-images` to `http://localhost:3001` in dev).
- `server`: [./server/README.md](./server/README.md) - Backend TypeScript package (`../dist/server` build output) hosting Express routes, pipeline/QA/image/Shopify/Claude/Sheets/export services, JSON state persistence, and CLI verification.

## Global Invariants

- **Strict Unicommerce Inventory Boundary**: `FORBIDDEN_INVENTORY_HEADERS` in `server/src/services/sheetsService.ts` rejects inventory/stock columns, `getIntegrationReadiness()` and `/api/system/*` hardcode `shopify.inventoryWriteBlocked: true`, `client/src/components/MasterSheetView.tsx` omits stock/inventory fields on new rows, and Shopify mutations never modify inventory quantities.
- **Single-Run Pipeline Lock & QA Gate**: `server/src/services/pipelineService.ts` enforces a single-run `isPipelineRunning` concurrency lock; `Upload` rows are grouped by `brandId` + `productGroupKey`/`handle`/`sku` and published to Online Store only when `runAutomatedQA` returns `decision === 'GO live'` (`blockers.length === 0`).
- **Role-Based Access & Self-Modification Guards**: Client (`client/src/App.tsx`, `AdminAuditView.tsx`, `MasterSheetView.tsx`, `PipelineDashboard.tsx`, `SettingsView.tsx`) and server (`server/src/services/authService.ts`, `server/src/routes/api.ts`) enforce role checks (`admin`, `ops`, `developer`, `viewer`), prevent admins from disabling/demoting themselves, and require `brands.length > 1` before brand deletion.
- **State Persistence & Re-Import Guard**: `server/src/store/stateStore.ts` persists `RuntimeState` to `path.join(env.runtimeDir, 'state.json')` (under `/tmp/shopify-product-automation` on Vercel or `data/runtime` locally) and preserves `'GO live'`/`'Active'` rows on re-import unless incoming status is `Upload`, `Price Update`, or `Not to take`.

## Global Side Effects

- **Disk I/O**: Reads `.env` and `data/shopify-reference/*.csv`; creates `env.runtimeDir` and `env.processedImagesDir`; persists `state.json` on mutations; writes processed WebP/JPEG images and production build outputs (`dist/client`, `dist/server`).
- **External Integrations**: Issues outbound HTTP/GraphQL/API requests to Shopify Admin API, Google Sheets & Drive APIs, Microsoft Graph API, Anthropic Claude API/CLI, Slack webhooks, and preview URLs.
- **Background & Browser State**: Runs `node-cron` auto-poll schedules when `!process.env.VERCEL`, polls `/api/pipeline/runs/:id` every `650ms` in the browser while running, and stores `shopify_automation_token` in `localStorage`.

## System Verification

- Run: `npm run build`
- Run: `npm run test:pipeline`

