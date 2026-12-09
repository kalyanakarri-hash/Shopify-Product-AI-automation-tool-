# Dummy Shopify Store Connection & 6-Brand Master Sheet Setup Guide

This guide walks you through safely testing the **AI Product Upload Automation (Image Processing + Automated QA & Go-Live)** and **Matrixify-Pro Export Portal** on a **free Shopify Dummy / Development Store** before connecting your production store.

---

## Part 1: Create a Free Shopify Dummy Store (5 Minutes)

1. Go to [Shopify Partners](https://partners.shopify.com/) and sign up / log in (100% free).
2. In the left sidebar, click **Stores** → **Add store** → **Create development store**.
3. Choose **Create a store to test and build**, give it a name like `my-brand-catalog-dummy`, and click **Create development store**.
4. Your dummy store domain will look like: `my-brand-catalog-dummy.myshopify.com`.

---

## Part 2: Generate an Admin API Access Token (`shpat_...`)

Inside your **Dummy Store Shopify Admin**:

1. Click **Settings** (bottom-left) → **Apps and sales channels** → **Develop apps**.
2. Click **Allow custom app development** (if prompted), then click **Create an app**.
3. Name it `Shopify AI Catalog Automation` and click **Create app**.
4. Click **Configure Admin API scopes** and enable ONLY these scopes:
   - `read_products`
   - `write_products`
   - `read_publications`
   - `write_publications`
   - `read_files`
   - `write_files`
   - `read_inventory` *(strictly read-only — **DO NOT** enable `write_inventory` to protect the Unicommerce boundary!)*
5. Click **Save** → click **Install app** (top-right).
6. Under **API credentials**, click **Reveal token once** and copy the token starting with `shpat_...`.

---

## Part 3: Connect Your Dummy Store Inside the Portal UI

1. Start the application:
   ```bash
   npm run dev
   ```
2. Open `http://localhost:5173` and sign in (`admin@storeops.local` / `admin123`).
3. Go to **Store & Sheet Setup** in the left sidebar.
4. Under **Shopify Dummy / Production Store Connection**:
   - Paste your dummy store domain (e.g., `my-brand-catalog-dummy.myshopify.com`).
   - Paste your `shpat_...` Admin API token.
   - Click **Test Dummy Store Connection** — you should immediately see a green confirmation with your dummy store name, currency, product count, and **Online Store Channel: Ready ✓**.
   - Switch the toggle at the top-right of the card from **Sandbox Mode** to **Live / Dummy Store** and click **Save & Activate Connection**.

> **Tip:** Once connected to your Dummy Store, you can test right away! Open a **Brand Sheet**, add a test product row (or edit an existing one with a real public Google Drive / OneDrive / HTTPS image link), set status to `Upload`, and click **Run** on that single SKU. You will see the processed 1920×2400 WebP image and product appear directly inside your Dummy Shopify Admin, undergo Automated AI QA, and auto-publish Live (or stay Draft with itemized `Reason` if any check fails)!

---

## Part 4: Connect All 6 Brands (6 Master Sheets)

> **Live store:** we use **Option B** (one file, one tab per brand). See [MASTER_SHEET_SETUP.md](MASTER_SHEET_SETUP.md) for the actual sheet, tab names and current status.

You have two supported options for your 6 Brands (and you can also add or remove brands anytime from the UI):

### Option A: 6 Separate Google Spreadsheets (1 Spreadsheet per Brand)
- Paste each brand's unique **Google Spreadsheet ID** (from `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`) and its **Tab Name** (e.g. `Master Sheet`) in the **6 Brands — Master Google Sheets Mapping** panel.

### Option B: 1 Master Google Spreadsheet with 6 Brand Tabs
- Paste the **same Google Spreadsheet ID** across all 6 Brands, and enter each brand's **Tab Name** (live store: `VIP`, `ALFA`, `Skybags`, `Aristocrat`, `Caprese`, `Savoy Paris`).
- Each tab must hold **only that brand's rows**: the tool does not filter by the `Brand` column.

### Google Service Account Setup (One-Time)
1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Google Sheets API** and **Google Drive API**.
2. Create a **Service Account** → download its JSON key file.
3. Copy the Service Account's `client_email` (e.g. `catalog-bot@your-project.iam.gserviceaccount.com`) and **Share** your brand Google Sheet(s) (as **Editor**) and raw product image Drive folders (as **Viewer**) with that email.
4. Paste the Service Account JSON into the **Google Service Account JSON** box in **Store & Sheet Setup**, save, and click **Test** next to each of your 6 Brands!

### Required Master Sheet Headers (Every Brand Sheet)
`SKU`, `Title`, `Description`, `Vendor`, `Product Type`, `Tags`, `Price`, `Compare At Price`, `Option1 Name`, `Option1 Value`, `Option2 Name`, `Option2 Value`, `Barcode`, `Image Links`, `Automation Status`, `Reason`, `Product URL`, `Product Status`

*(Never add Stock / Inventory columns — Unicommerce owns inventory exclusively.)*
