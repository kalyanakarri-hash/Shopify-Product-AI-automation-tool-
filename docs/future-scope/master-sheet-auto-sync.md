# Future scope: Automatic client-sheet to master-sheet sync

Status: **Planned, not implemented.** This document records the options so one can be picked later. The check-and-prepare part already exists; only the last step (writing rows into the Google master sheet) is manual.

## Where things stand today

- Client sheets (VIP, Caprese, Aristocrat, ALFA, Skybags) are downloaded by hand into `data/client-sheets/`.
- `/sync-client-sheets` runs `server/src/scripts/syncClientSheets.ts`. It validates every row, matches on **Brand + Seller SKU**, never overwrites control columns, and writes reports to `exports/master-sync/`:
  `accepted.json`, `rejected.csv` (every held-back row with its reason), `warnings.csv`, `summary.txt`.
- Accepted rows are loaded into the Google master sheet by hand (CSV import, or in small batches through the Google Sheets connector).
- The tool has no Google credentials yet (`GOOGLE_SERVICE_ACCOUNT_JSON` is empty in `.env`).

## Problem

1. Writing about 4,000 rows through a chat connector is impractical (about 8.8 MB of text).
2. A plain CSV import only appends, so running it twice creates duplicates and cannot update changed rows.
3. Client files still have to be downloaded by hand each time.

## Options

| # | Option | One-time setup | Hands-off? | Best when |
|---|---|---|---|---|
| 1 | Service account + `--push` flag | Create a Google service account and JSON key, share the master sheet with it as Editor | Yes: one command checks and upserts | Simplest reliable path |
| 2 | Own Google login (OAuth) | One-time browser sign-in; no key file or sharing step | Yes, after sign-in | Company blocks service-account keys |
| 3 | Apps Script inside the sheet | Paste a script into the master sheet | Semi: menu button or timed trigger reads a Drive folder and upserts | It should run without a laptop |
| 4 | Drive-folder watcher (Apps Script trigger) | As option 3, plus a shared Drive folder | High: dropping a file in the folder updates the sheet | Several people supply files |
| 5 | Pull straight from SharePoint (Microsoft Graph) | Register an Azure app in the VIP and BDC tenants, admin consent | Full: no manual downloads | Remove the download step |
| 6 | Claude Google Sheets connector for deltas | None | Semi | Only changed rows (after first load) |
| 7 | Intake tabs + formulas | One tab per brand | Low: still a manual CSV import; control columns cannot be formulas | No credentials available |

### Notes

- **Option 5 removes the download step.** `server/src/services/sheetsService.ts` already contains Microsoft Graph code for reading SharePoint links (`MS_GRAPH_TENANT_ID`, `MS_GRAPH_CLIENT_ID`, `MS_GRAPH_CLIENT_SECRET`). Two tenants are involved (`vipbags1` and `bdcpl`), so an IT admin must approve the app in both.
- **Option 6 only works after the first load.** The script already classifies rows as new, changed or unchanged, so a normal client update is a small delta that fits through the connector.
- **Option 7 is the weakest.** A re-import replaces a whole tab and can wipe control columns.
- The service account in option 1 is also what the tool needs to write `Automation Status`, `Product URL` and `Product Status` back to the sheet, so it is not extra work.

## Recommended path

1. Option 1 (or option 2 if service-account keys are blocked) to automate the write.
2. Option 5 later to remove the manual downloads.

## Setup steps for option 1

1. In Google Cloud Console, select or create a project and enable the **Google Sheets API**.
2. IAM & Admin, Service Accounts, Create service account. Open it, then Keys, Add key, JSON, and download the file.
3. Save the JSON in a git-ignored folder, for example `server/secrets/`.
4. In `.env`, set `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` to that file.
5. Copy `client_email` from the JSON and share the master Google Sheet with it as **Editor**.
6. Add a `--push` flag to `syncClientSheets.ts` that upserts `accepted.json` into the sheet by Brand + Seller SKU, leaving control columns untouched, and stops with a clear message when credentials are missing.

## Open data-quality items to settle at the same time

- Aristocrat `Consumer Discount` holds LP divided by MRP (for example `75.07`), not a discount.
- `Consumer Discount` uses different formats per brand (`0.34`, `0.16`, blank for Caprese).
- Caprese titles are very long, contain a `|` separator, and have blank Nickname, Range Descriptor and Monobrand Category (2,848 warnings).
- ALFA key features contain tab characters, and Outer Material is spelled "Polyproylene".
- `Capacity (Ltr)` is `34L` for ALFA but a plain number for other brands.
- Decide which of these the script cleans automatically and which it only flags for the client.
