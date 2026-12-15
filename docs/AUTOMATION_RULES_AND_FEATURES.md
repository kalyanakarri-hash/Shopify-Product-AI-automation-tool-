# Automation Tool: Rules & Features

This page lists what the VIP Bags product automation tool does and the rules it follows.
It is for the people who run the tool day to day. For sheet setup, see
[MASTER_SHEET_SETUP.md](MASTER_SHEET_SETUP.md).

The tool uses the Master Sheet to create, update and check products in Shopify.
On the live store, review Shopify previews and obtain explicit approval before publishing new or updated Drafts.

## Review Drafts before publishing

1. Use a draft-only upload path to create new products and to add variants or images to existing Drafts. Keep rows at `Dont Upload` during review. A passing `Upload` or `Image Upload` run can automatically make a Draft Active and publish it to the Online Store.
2. Read back each requested SKU in Shopify. Verify its price, variant thumbnail and gallery, then share the Shopify-generated preview links for review.
3. After explicit approval, publish only the reviewed SKUs using the automation tool's Go Live workflow. Verify the approved variants on the Online Store and record their live URLs, statuses and Shopify product IDs in the brand tab of the master sheet.

See the [project publishing rule](../AGENTS.md#shopify-draft-review-before-publishing) and the [Caprese AW26 release record](caprese-aw26-draft-review-2026-12-15.md).

---

## 1. Where the tool reads from

- **One Google Sheet**, `VIP D2C - Productsheet`, with **one tab per brand**: `VIP`, `ALFA`,
  `Skybags`, `Aristocrat`, `Caprese`, `Savoy Paris`.
  - The `Master Sheet` tab is a backup. The tool does not read it.
  - The tool does not filter by the `Brand` column, so each tab must hold only that brand's rows.
- **The tool writes only to these control columns** (columns BH–BN):

| Column | What it holds |
|---|---|
| Automation Status | What you want the tool to do (see section 2). The tool updates it after each run. |
| Raw Image Links (Drive / OneDrive) | The Google Drive folder link for the images. |
| Reason | Why a row did not go live, as numbered reasons. Empty when it went live. |
| Product URL | Live link, or a preview link while the product is still a Draft. |
| Product Status | `Draft` or `Active`, as in Shopify. |
| Shopify Product ID | Shopify's ID for the product. |
| Last Updated | When the tool last touched the row. |

---

## 2. Automation Status values

**Statuses you set:**

| Status | What the tool does |
|---|---|
| **Upload** | Creates a **new** product in Shopify from the row, with its details, metafields, collections and images. Rows of the same style in different colours become one product with colour options. |
| **Image Upload** | Adds images to a product that **already exists** in Shopify (found by SKU), then checks it and makes it live if it passes. Safe to run again (see section 4). |
| **Price Update** | Changes only the selling price and MRP of an existing product. |
| **Dont Upload** | The tool skips the row. |

**Statuses the tool sets:**

| Status | Meaning |
|---|---|
| **Uploaded** | Pushed to Shopify as a Draft and waiting for the check. |
| **GO live** | Passed every check and is live on the store. |
| **Not to take** | Failed at least one check. It stays a Draft, and the **Reason** column says why. |

> **Upload always creates a new product.** For an existing product, use **Image Upload** or **Price Update** when appropriate. Use the draft-only workflow above for edits awaiting preview approval.

---

## 3. What a run does, step by step

1. Reads the rows queued as **Upload**, **Image Upload** or **Price Update** (one brand, or all brands).
2. **Upload rows:**
   - Tidies the title and details into the store style.
   - Prepares the images.
   - Creates the product as a **Draft**, with metafields, colour options, a gallery for each colour, and collections.
3. **Image Upload rows:** adds the images from the SKU's Drive folder to the existing product.
4. **Price Update rows:** updates the price and MRP only.
5. Runs the **automatic quality check** (section 5) on every product.
6. If the check passes, it makes the product **Active** and publishes it to the Online Store.
   If not, the product stays a **Draft** and the reasons go in the Reason column.
7. Writes the results back to the sheet. It also sends Slack messages for products that went live and for exceptions.

---

## 4. Image rules

### Image format (store standard)
- **Size:** 1920 × 2400 px (4:5).
- **Format:** WebP.
- **File size:** 200 KB or less for each image. Lifestyle briefs can ask for 100 KB.
- **Names** in gallery order: `0.webp` (main and listing image), `1.webp`, `2.webp`, …
- Never stretch or crop the product itself. Never add anything that isn't in the original photo.

### How the tool finds images
- Put **one Drive folder link** in *Raw Image Links*. Inside it, make **one subfolder per SKU**,
  named **exactly** as the SKU (for example `SGCHLMDBGE`).
- The tool takes the images in that subfolder in name order (`0.webp`, `1.webp`, …).
- Share the folder with the tool's **Google service account** (Viewer is enough).

### Image Upload Mode (Pipeline Dashboard)
- **Pre-Processed (Upload As-Is):** uploads the Drive images exactly as they are. Use this when
  the images are already 1920 × 2400 WebP. This is the default.
- **Process Images:** resizes and compresses raw images before uploading.

### No duplicate images
- If a SKU **already has its images** on Shopify, Image Upload skips the download and upload.
  It still re-checks the product and can publish a Draft on a pass. Rerun Image Upload on reviewed Drafts after approval.
- For a product with several colours, each colour's images are linked to that colour (its own
  gallery), so the store page can show that colour's photos when a shopper picks it.

### Caprese gallery rules
1. The images must match the exact SKU, size and colour.
2. Use a clean, straight-on photo of the product on its own for each colour's first gallery image and variant thumbnail. Keep the product and any handles fully visible and align the framing across colours. Exclude models, tags, barcodes and feature callouts from the lead photo. Hold the SKU and record the reason if a suitable photo is missing.
3. **Next, the product angles:** side, back, base, and open/inside. Remove duplicates and tight detail zooms.
4. **Then one features image:** dimensions or callouts on a single product photo. Remove
   four-panel grids and other collages.
5. **Last, up to two lifestyle shots.** If fewer than two are supplied, flag the gap.
6. Leave out tag, barcode and sample-card photos. Keep the original backgrounds and colours.
7. Name each subfolder with the SKU only, number the images in gallery order, and keep a
   separate issue list.

---

## 5. The automatic quality check

A product goes live **only if every blocker check passes**. Warnings are reported but do not stop it.

| Area | What is checked |
|---|---|
| **Required fields** | SKU, title, description, vendor and product type are in the sheet. |
| **No duplicates** | No other Shopify product uses the same SKU or URL handle. |
| **Stock boundary** | The sheet has no stock columns. Stock belongs to Unicommerce, and the tool never changes it. |
| **Images** | The sheet has an image link, every image downloaded, and at least 1 image is READY on Shopify. *(Warning: images without alt text.)* |
| **Price** | Selling price is above 0 and valid. MRP is equal to or higher than the selling price. Shopify's price and MRP match the sheet. |
| **Barcode** | The EAN is not in scientific notation (for example `8.9E+12`). *(Warning)* |
| **Title** | The Shopify title matches the sheet title. See the note below. |
| **Description** | The Shopify description is at least the minimum length and matches the sheet description. |
| **SKU, vendor, product type** | Shopify matches the sheet. |
| **Product link** | A valid product or preview URL exists and opens. |
| **AI quality gate** | Claude reviews the content and policy, and can block a product with a written reason. |

**Title rule.** The tool shortens long marketplace titles to the store style, for example
"Caprese Charlot Sling Medium". A Shopify title passes if **either**:
- at least 75% of the sheet title's words are in it, **or**
- every word in it comes from the sheet title or the row's **Colour**, and it has at least
  3 words that aren't colour words.

Example: "Caprese Betty Sling Medium **Blush** with Soft Satin Scarf" passes because Blush is the
row's colour. A title with a different colour (for example "Navy") fails.

When a row fails, the reasons are written as `1) [CODE] explanation | 2) …`, for example
`[PRICE_MISMATCH]`, `[MISSING_OR_BROKEN_IMAGES]` or `[CONTENT_TITLE_MISMATCH]`.

---

## 6. Price rules

- **The Master Sheet price is the source of truth for Draft products.** When Image Upload runs
  on a product that is still a **Draft**, the tool sets its selling price and MRP from the sheet
  before the check.
- **Active (live) products are never repriced** by Image Upload. To change a live price, use **Price Update**.
- A price is only pushed if it is valid: above 0, not `#N/A`, and with MRP equal to or above the selling price.
- **Price Update** changes only price and MRP. It doesn't change images, content or stock.

---

## 7. Content rules

- **Upload** builds the store title, handle, description, SEO fields, product type and tags
  from the sheet row, using Claude, or the built-in standardiser when Claude is off.
- **Draft products follow the sheet for content too.** When Image Upload runs on a **Draft**:
  - if its Shopify title no longer matches the sheet (it would fail the title check), the tool
    renames it to the sheet's **Product Name for PDP** (column F). A store-style shortened
    title that already matches is kept.
  - if its description is **empty**, the tool fills it from the sheet. A description that's
    already there is kept.
- **Active (live) products** never have their title or description rewritten by Image Upload.
- **To change a Draft's title:** write the new title in column F, set the row to
  *Image Upload*, and run.
- Each brand uses its own Shopify page template (for example VIP uses the default template and
  Savoy uses `savoy-paris`). Products get the brand's metafields, standard type codes and
  collections from the store schema.

---

## 8. Stock (Unicommerce)

- Stock levels are owned by **Unicommerce**. The tool **only reads** stock and never changes it.
- A sheet that contains stock or inventory columns fails the check (`FORBIDDEN_INVENTORY_COLUMN`).

---

## 9. Other features

| Feature | Where | What it does |
|---|---|---|
| **Check SKU status** | Export page, at the top | Paste up to 2,000 SKUs and see for each one: Live, Draft, Archived, Active but not published, or Not in Shopify. Problems are listed first. Download as CSV. |
| **Exports** | Export page | Download products, variants, collections, images or metafields from Shopify. Save your own column presets. |
| **Exceptions report** | QA Exceptions | Download every SKU that didn't go live, with its reasons and preview link (Excel). |
| **QA reports** | QA Exceptions | Each check, its result and the reason, per SKU. |
| **Re-run button** | QA Exceptions | For a product already in Shopify, it shows **Re-Check Existing Product & Re-Run QA** and uses *Image Upload*, so there's no duplicate. Only a product not yet in Shopify gets **Reset to Upload & Re-Run QA**. |
| **Live progress** | Pipeline Dashboard | Progress and recent log lines while a run is going. |
| **Auto-poll** | Pipeline Dashboard | Runs the pipeline automatically on a schedule when switched on. |
| **Slack messages** | Automatic | One message for products that went live and one exception report. |
| **Store & Sheet Setup** | Settings | Shopify store connection, Google service-account key, brands and their tabs, image and QA settings. |
| **Users & audit log** | Admin | Roles (admin, ops, developer, viewer) and a log of every action, which you can download. |

---

## 10. Known limits (open tool to-dos)

- **Title of a merged colour product:** when colours are merged into one product, the title
  still includes the first colour (for example "Texas Satchel Small Alpine Oat"). Rename it in
  Shopify for now.
- **Adding a colour to an existing style:** Upload makes a new product instead of adding the
  colour to the live one.
- **AI check on multi-colour products:** the AI check can look at the wrong colour and raise a
  false "SKU/variant mismatch" (seen on Texas Cherry Red).
- **Price Update on a Draft product:** marks the row `GO live` but does not make the product
  live. For Draft products, use Image Upload, which sets the sheet price and then activates.
- **Description text** is matched by words, not meaning. A wrong colour inside the description
  (for example "Black" on an Aqua bag) is not caught, so check it by eye.

---

## 11. Quick how-to

**New product**
1. Fill the row in the brand's tab.
2. Put the Drive folder link in *Raw Image Links*.
3. Set **Automation Status = Upload**.
4. Pipeline Dashboard → choose the brand → **Run Automation Pipeline**.

**Product already in Shopify, needs images (or a re-check)**
1. Put the Drive folder link in *Raw Image Links*.
2. Set **Automation Status = Image Upload**.
3. Choose **Pre-Processed (Upload As-Is)** → **Run Automation Pipeline**.

**Change a price**
1. Update the price and MRP in the sheet.
2. Set **Automation Status = Price Update**.
3. Click **Run Automation Pipeline**.

**After every run**
1. Look at the **Reason** column, or download the **Exceptions report**.
2. Fix what it says, then set the row back to *Image Upload* to re-check it.
