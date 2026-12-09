# Caprese 9th Dec listings: plan & to-do

Goal: get the 11 Draft SKUs live with processed images, then fix the tool so
merged colour products are titled correctly next time.

## Products that need images (all Draft in Shopify)

| SKU | Product | Caprese tab row | Source images |
|---|---|---|---|
| BERACMDCRD | Rachyl Baguette Medium Cherry Red | existing row | SharePoint D2C folder (14 JPGs, `_7` missing, skip `TAG.jpg`) |
| TEALIMDTBN | Alison Tote Medium Tan Brown | 2780 | **none — ask Caprese** |
| SGCHLMDBGE | Charlot Sling Medium Beige | 2781 | SharePoint (capresebagsindia account) |
| SGILOMDBLK | Lilo Sling Medium Black | 2782 | SharePoint |
| BEPUPMDTAN | Pupa Baguette Medium Tan | 2783 | SharePoint |
| SGINDSMEAQU | Indiana Mobile Sling S Aqua | 2784 | SharePoint |
| SLPOPMDDRD | Poppy Satchel Medium Dark Red | 2785 | SharePoint |
| SLTEXSMAOT | Texas Satchel Small Alpine Oat | 2786 | SharePoint (same Shopify product as Cherry Red) |
| SLTEXSMCRD | Texas Satchel Small Cherry Red | 2787 | SharePoint (same Shopify product as Alpine Oat) |
| TEELCLGDBE | Evelyn Laptop Tote Large Dark Beige | 2788 | SharePoint |
| SGBTYSLGBSH | Betty Sling + Scarf Gift Set | 2789 | SharePoint |

Image links are in the `D2C (WebP)` column of the 9th Dec client sheet / Betty file.

## Plan

### 1. Download originals: you
- [x] Download each SharePoint D2C folder (untick any `TAG.jpg`).
- [x] Downloaded as zips into `Downloads\261209 - caprese product\` (extracted to `extracted\<SKU>\`).

### 2. Process images: Claude
- [x] Check every image matches its SKU / colour; report missing angles (e.g. Rachyl `_7`).
- [x] Convert to PDP rules: 1920x2400 (4:5) WebP, <=200 KB, product not stretched.
- [x] Rename in gallery order: `0.webp` (main, from `_1`), `1.webp`, `2.webp`...
- [x] Save to `Downloads\261209 - caprese product\processed\<SKU>\` + a QA report.
- [ ] You review the processed images (or swap in the designer's versions).

> Done 9 Dec, redone to the Caprese image rules: 85 images in `Downloads\261209 - caprese product\processed\` (+ `caprese-processed-261209.zip`); issues in `caprese-issue-list.csv`. Old 120-image set kept in `processed-v1-superseded\`.

### 3. Put images in Google Drive: you
- [ ] Create one Drive folder, e.g. `Caprese D2C Images - 9 Dec`.
- [ ] Upload the processed SKU folders into it (subfolder name = SKU exactly).
- [ ] Share it with the tool's Google service account email (Viewer is enough),
      or set "Anyone with the link can view".

### 4. Update the master sheet: Claude (after your go-ahead)
- [ ] In the **Caprese** tab, for each SKU above (except Alison until images arrive):
      `Raw Image Links` = the Drive folder link, `Automation Status` = `Image Upload`.

### 5. Fix before running: you / Claude
- [ ] Texas Satchel: in Shopify, rename "Caprese Texas Satchel Small Alpine Oat"
      -> "Caprese Texas Satchel Small" (and its URL handle if it has `alpine-oat`).
- [ ] Decide: keep Texas as its own product, or add the colours to the live
      Navy Blue "Caprese Texas Satchel" (SLTEXSMNBL).
- [ ] Indiana Aqua: get corrected description from Caprese (current text says "Medium Black").
- [ ] Betty: title check fails because the tool added "Blush" (tool fix below, or
      switch Active by hand after the run).

### 6. Run & verify: you, then Claude
- [x] Automation Center -> Image Upload Mode: **pre-processed** (no resize) -> Run for Caprese.
- [x] Result 9 Dec: live = Charlot, Lilo, Pupa, Poppy, Evelyn, Texas (both colours; Cherry Red
      row was a false AI-check alarm, sheet set to GO live by hand).
- [ ] Rachyl + Betty: deploy the tool change below, set both rows to `Image Upload`, run once.
- [ ] Indiana: held until the description is corrected. Alison: waiting for images.

## Tool to-do (after step 6)

- [ ] **Merged-colour title:** when the tool groups several colours into one product,
      the title should drop the colour (today it uses the first row's colour,
      e.g. "Texas Satchel Small Alpine Oat"). Grouping: `buildProductHandleAndGroupKey`
      in `server/src/services/vipSchemaService.ts`; title from the group's first row.
- [ ] **Join existing style:** optionally add new colours to an existing Shopify
      product of the same style instead of creating a second product
      (today `createOrUpdateShopifyProductGroupDraft` always creates new).
- [x] **Title check & colour words:** QA title check accepts the row's Colour
      (Betty: "Blush" is in the Shopify title but not the sheet title).
- [x] **Image Upload re-run:** skips SKUs whose images are already on Shopify (no duplicates);
      for **Draft** products it sets price/MRP from the sheet and fills an empty description.
- [ ] **AI check on multi-colour products:** the AI quality gate was shown the wrong colour
      variant for Texas Cherry Red (false "SKU/variant mismatch").
- [x] **Price Update on Draft products:** a Draft now keeps its row note and is marked `Not to take`
      with "price updated; still Draft", never `GO live` (the product is not activated).
- [x] **Google read limit (60/min):** a run of fast Price Updates stopped with "Quota exceeded". Fixed: sheet
      calls wait and retry, the header row is cached, and the screen re-reads the sheet at most every 20s.
- [ ] **Cut-off URL handle:** the handle is cut at 48 characters mid-word (Betty:
      `...-crossbody-bag-with-adju`). Cut at a word boundary, or use a short store-style handle.
- [ ] **AI check on gift sets:** it reads "Scarf Large ... Medium" as two sizes (Betty). Tell it a
      gift set can list a different size per item.
- [ ] **Draft description that is wrong, not empty:** the tool only fills an empty description, so
      a wrong one (Indiana "Medium Black") must be pasted by hand. Decided 9 Dec: keep manual for now.
- [ ] **Open items 9 Dec:** Betty (fix handle + pocket value in Shopify, then Image Upload),
      Indiana (paste description, then Image Upload), Alison (no images; report to Caprese at the end).
