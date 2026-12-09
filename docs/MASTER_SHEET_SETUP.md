# Master Sheet Setup (Live)

How the live VIP Bags product sheet is laid out, how the tool reads it, and how the tool gets Google access.

Set up on **2026-12-09**.

## The sheet

- **File:** `VIP D2C - Productsheet🚦` (Google Sheets)
- **Spreadsheet ID:** `1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg`
- **Layout:** one file with **one tab per brand**. Every tab has the same 66 columns and a frozen header row.

| Tab | Rows when split (2026-12-09) |
|---|---|
| `Master Sheet` | 4,046: the original combined tab, kept as a backup. **The tool no longer reads this tab.** |
| `VIP` | 108 |
| `Skybags` | 524 |
| `Caprese` | 2,781 |
| `ALFA` | 111 |
| `Aristocrat` | 522 |
| `Savoy Paris` | 0 (header only) |

The brand tabs add up to the 4,046 rows of the original `Master Sheet` tab.

### Working rules

1. **Add new products in their brand's tab.** Rows added to `Master Sheet` are ignored.
2. **Keep the columns identical across tabs.** If you add or rename a column, do it in every brand tab.
3. **Never add stock or inventory columns.** Unicommerce owns inventory, and the tool flags those columns.
4. **Don't rename a brand tab** unless you also change its **Tab Name** in **Store & Sheet Setup**.

## Why one tab per brand

- The tool reads each brand from its own tab (**Store & Sheet Setup** → brand → **Spreadsheet ID** + **Tab Name**). It does **not** filter rows by the `Brand` column. If several brands pointed at one shared tab, each brand would pick up every row.
- One file with 6 tabs means a single share with the service account and one place to change columns. Six separate files would mean six of each.

## Tool settings

All 6 brands in **Store & Sheet Setup** use:

- **Provider:** Google Sheets
- **Spreadsheet ID:** the ID above
- **Tab Name:** the brand's tab (`VIP`, `ALFA`, `Skybags`, `Aristocrat`, `Caprese`, `Savoy Paris`)

These settings are saved in `data/runtime/state.json`. That file is not in git, so a fresh install needs them entered again in **Store & Sheet Setup**.

### No row limit

The tool used to read only the first 2,500 rows of a tab, and the **Test connection** button counted only the first 499. Both now read every row (`A1:CZ` in `server/src/services/sheetsService.ts`). Caprese alone has more than 2,700 rows.

## Google access (service account)

The tool reads and writes the sheet through a Google **service account**. It writes back `Automation Status`, `Reason`, `Product URL` and `Product Status`.

### One-time setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Sheets API** and **Google Drive API**. The Drive API is needed for image links.
2. Go to **IAM & Admin → Service Accounts → Create service account**, then **Keys → Add key → Create new key → JSON**.
3. Share the sheet with the service account email (`…@….iam.gserviceaccount.com`) as **Editor**. Share any image Drive folders with it as **Viewer**.
4. Open the JSON key in Notepad and copy all of it. Paste it into **Store & Sheet Setup → Google Service Account JSON** and save. The heading should change to **(Configured ✓)**.

We use step 4 (pasting the key in the app). It's stored in the app's saved settings, not in `.env`.

> The tool checks the pasted key first, then `GOOGLE_SERVICE_ACCOUNT_JSON` in `.env`, then the file at `GOOGLE_SERVICE_ACCOUNT_KEY_PATH`. Keep only one set so it's clear which key is in use.

Treat the JSON key like a password. Never commit it or email it. If it leaks, delete it under **Keys** in Google Cloud and create a new one.

### Status

- [x] Brand tabs created in the sheet (2026-12-09)
- [x] All 6 brands pointed at their tabs in the tool
- [x] Row limit removed
- [x] Service account key added in **Store & Sheet Setup** (Option A, 2026-12-09)
- [ ] **Test connection** run for each brand, with row counts matching the table above
