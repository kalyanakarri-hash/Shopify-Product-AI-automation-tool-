# VIP 10th Dec listings (Shock Edge + Klique): plan & to-do

Goal: get the 8 new VIP SKUs onto Shopify, take Shock Edge live **without capacity**, keep
Klique as a Draft until its images arrive, then fix the tool gaps the run showed.

Source: `Listing data - SP.xlsx` (tab `New`). Master sheet: **VIP** tab, rows 110-117.

## Products

| Product | SKU (variant) | Sheet row | Shopify ID | Status |
|---|---|---|---|---|
| VIP Shock Edge Cabin | SHOCEDCBSGN (Green), SHOCEDCBWDB (Blue) | 110, 111 | 9275041284167 | **Live** (no capacity, no tablet sleeve) |
| VIP Shock Edge Medium | SHOCEDMDSGN (Green), SHOCEDMDWDB (Blue) | 112, 113 | 9275062583367 | **Live** (no capacity) |
| VIP Shock Edge Large | SHOCEDLGSGN (Green), SHOCEDLGWDB (Blue) | 114, 115 | 9275082276935 | **Live** (no capacity) |
| VIP Klique | KLIQSTCBMGY (Metallic Grey), KLIQSTCBPEB (Peacock Blue) | 116, 117 | 9275153809479 | **Draft** (no images, no capacity, no tablet sleeve) |

Live URLs: `https://vipbags.com/products/vip-shock-edge-cabin` / `-medium` / `-large`.
Klique preview: see `Product URL` on rows 116-117.

## Done 10 Dec

- [x] 8 rows added to the VIP tab. `KLIQSTCBPEB` Style code corrected from `KLIQSTCBMGY` to `KLIQSTCBPEB`.
- [x] Size added to the Shock Edge titles so Cabin / Medium / Large are separate products, colours as variants.
- [x] Shock Edge image folders linked in `Raw Image Links` (13 images per SKU, `0.webp`-`12.webp`).
- [x] Upload run: 3 Shock Edge + 1 Klique Draft created. QA marked all 8 rows `Not to take`.
- [x] Capacity (Ltr) cleared on rows 110-117 (client values 1.87 / 2.861 / 4.239 / 1.83 L were wrong).
- [x] Shopify: `dimension.capacity_l` removed from all 8 variants; `custom.tablet_sleeve` (`4.6"`) removed from Cabin and Klique.
- [x] Shock Edge Cabin, Medium, Large set Active and published; rows 110-115 marked `GO live` / `Active`.
- [x] Tablet Sleeve cleared in the sheet on rows 110, 111, 116, 117.

## To-do: capacity (open, same as the 9 Dec capacity gap)

- [ ] **Get real capacity (litres) from VIP** for Shock Edge Cabin, Medium, Large and Klique Cabin.
      The client sheet had 1.87 / 2.861 / 4.239 / 1.83, which cannot be right (box volume is about
      40 / 64 / 98 L for Shock Edge). Do not estimate from the dimensions.
- [ ] Put the values in `Capacity (Ltr)` (column W) on rows 110-117, then set the metafield
      `dimension.capacity_l` on the 8 variants in Shopify. **Do not re-run `Upload`** (see tool to-do).
- [ ] **Tablet sleeve:** client sheet had `4.6"` on Cabin and Klique (a size, not Yes/No). Ask VIP if
      the Cabin and Klique cases have a tablet sleeve, then fill the sheet and Shopify.

## To-do: Klique

- [ ] Get Klique images (Metallic Grey + Peacock Blue). No folder was sent on 10 Dec.
- [ ] Put the Drive folder links in `Raw Image Links` (rows 116, 117) and share the folder with the tool's service account.
- [ ] Process to PDP rules (1920x2400 WebP, <=200 KB, `0.webp`, `1.webp`...), then add images
      to the **existing** Draft with `Image Upload` (not `Upload`).
- [ ] Take Klique live once images and capacity are in.

## To-do: checks

- [ ] Product titles carry the first colour ("VIP Shock Edge Cabin Green"). Rename the 3 live products
      and Klique to drop the colour (same item as the 9 Dec merged-colour title).
- [ ] Check the Medium / Large weight (7.8 kg / 8.2 kg vs 3.3 kg for Cabin) with VIP. It looked high to the AI check but was accepted on 10 Dec.

## Tool to-do

- [ ] **Duplicate guard on `Upload`:** the live create step (`createOrUpdateShopifyProductGroupDraft`) always
      runs `productCreate`. Re-running `Upload` on a SKU that already exists creates a second product.
      Look the SKU up first and update, or refuse.
- [ ] **Capacity sanity check at upload time:** reject a capacity that does not fit the dimensions
      before the product is created (today the AI gate finds it after).
- [ ] **Blank capacity must not block QA** when the field is intentionally empty.
- [ ] **AI check on multi-colour products** shows the first colour for the second colour's row
      ("wrong variant" / title mismatch on every Blue row). Same item as 9 Dec (Texas Cherry Red).
- [ ] **Merged-colour title:** drop the colour from a grouped product's title (`buildProductHandleAndGroupKey`).
- [ ] Add the aliases `no. of compartments`, `no. of zips`, `no. of pockets` (done in `syncClientSheets.ts`, **not committed yet**).
- [ ] `Raw Image Links`, `Reason`, `Product URL` for Shock Edge were set by hand on 10 Dec (QA marked `Not to take`; live via script).
