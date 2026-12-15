# VIP 10th Dec listings (Shock Edge + Klique): plan & to-do

Goal: get the 8 new VIP SKUs onto Shopify, take Shock Edge live **without capacity**, keep
Klique as a Draft until its images arrive, then fix the tool gaps the run showed.

Source: `Listing data - SP.xlsx` (tab `New`). Master sheet: **VIP** tab, rows 110-117.

## Products

| Product | SKU (variant) | Sheet row | Shopify ID | Status |
|---|---|---|---|---|
| VIP Shock Edge Cabin | SHOCEDCBSGN (Green), SHOCEDCBWDB (Blue) | 110, 111 | 9275041284167 | **Live** (45 L, no tablet sleeve) |
| VIP Shock Edge Medium | SHOCEDMDSGN (Green), SHOCEDMDWDB (Blue) | 112, 113 | 9275062583367 | **Live** (69 L) |
| VIP Shock Edge Large | SHOCEDLGSGN (Green), SHOCEDLGWDB (Blue) | 114, 115 | 9275082276935 | **Live** (103 L) |
| VIP Klique | KLIQSTCBMGY (Metallic Grey), KLIQSTCBPEB (Peacock Blue) | 116, 117 | 9275153809479 | **Draft** (no images; 31 L set, no tablet sleeve) |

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

## Capacity (done 11 Dec)

- [x] **Real capacity received from VIP (11 Dec):** Shock Edge Cabin 45 L, Medium 69 L, Large 103 L
      (Green and Blue the same); Klique Cabin 31 L. The first client sheet had 1.87 / 2.861 / 4.239 / 1.83.
- [x] Written to `Capacity (Ltr)` (column W) on rows 110-117, and set as `dimension.capacity_l` on the 8
      variants in Shopify with a one-off script (not `Upload`, which would create duplicates). The live
      Shock Edge pages now show "N Litres" under Weight & Capacity. Klique is still a Draft.

## To-do: tablet sleeve (open)

- [ ] **Tablet sleeve:** client sheet had `4.6"` on Cabin and Klique (a size, not Yes/No). Ask VIP if
      the Cabin and Klique cases have a tablet sleeve, then fill the sheet and Shopify.

## To-do: Klique

- [ ] Get Klique images (Metallic Grey + Peacock Blue). No folder was sent on 10 Dec.
- [ ] Put the Drive folder links in `Raw Image Links` (rows 116, 117) and share the folder with the tool's service account.
- [ ] Process to PDP rules (1920x2400 WebP, <=200 KB, `0.webp`, `1.webp`...), then add images
      to the **existing** Draft with `Image Upload` (not `Upload`).
- [ ] Take Klique live once images are in (capacity 31 L is already set).

## Savoy Paris batch (11 Dec plan, 15 Dec status)

The first 18 SKUs across nine Montre, Marais and Concorde products [went live on 15 December](savoy-online-store-launch-2026-12-15.md). Their Savoy Paris master-sheet rows were verified. Check the current status of the remaining 30 before starting another batch.

Source: the updated `Listing data - SP.xlsx` on Drive (file id `1TYAqG74M4bnJOyNLL3uSbOgKQFtKrX9w`, tab `New`).
It holds the 8 VIP SKUs above plus **48 Savoy Paris SKUs**.

- [x] First 18 rows verified in the **Savoy Paris** tab: Montre (8), Marais (8), Concorde (2).
- [ ] Check the remaining 30 rows: Orsay (6), Eiffel (6), Madeleine (6), Rivoli (6), Sienne (6).
- [ ] Prices: file has MRP = LP (no discount) for every Savoy row; confirm that is intended before upload.
- [ ] Ask the client to fix before upload: **Orsay** Medium and Large titles are swapped against the SKU colour
      (`ORSISTMDBLS` is titled "Poseidon", `ORSISTMDPSD` is titled "Blue Surf", same for `...LG...`);
      **Sienne** Grey / Deep Dive are swapped the same way (`SIENEW58DDE` is titled "Grey").
- [ ] Capacity for the Savoy rows is in the file (e.g. Montre 45 / 69 / 103 L); check it against the dimensions first.
- [ ] Then prepare images, upload through a Draft-only path and verify every SKU. Share Shopify preview links and publish after explicit approval (Savoy template suffix `savoy-paris`).

## Internal QC fixes (11 Dec, Shock Edge, live)

- [x] **Key features:** description bullets replaced with the sheet's key-feature lines (Cabin has the laptop line).
- [x] **Warranty box:** set `custom.warranty_description` (the theme's warranty box reads it). The client's Terms & Conditions
      cell is cut off at 255 characters, so only the complete sentences are shown.
- [x] **Cabin tablet sleeve:** `custom.tablet_sleeve` = `4.6"` on both Cabin variants.
- [ ] **Meta description (OPEN, reverted):** the live theme (`snippets/meta-tags.liquid`, line 50) gives every product page the
      same "30-day trial & lifetime warranty" sentence. A first fix (use the product's SEO description) changed 376 live
      products, about 190 of which have poor SEO text (raw HTML, all caps, very short), so it was **reverted** on 11 Dec and the
      file matches the original again. Needs a scoped fix by the theme developer; the Shock Edge SEO text is already stored in Shopify.
- [x] **H1 followed the colour wrongly:** product titles are now colour-neutral ("VIP Shock Edge Cabin"); Green/Blue stay variants.
      SEO title/description no longer say only "Green". Handles and URLs unchanged.
- [ ] Get the **full warranty claim steps** from the client (cell truncated at 255 characters), then add them.
- [ ] Theme still rounds `15.6"` to `15"` and `22.5` cm to `22` on the page (data is correct in Shopify).
- [ ] **Tool:** the sheet and tool still carry the old generic bullets and colour-in-title; a later `Upload` could undo these fixes.
      Make the tool write the sheet's key features and a colour-neutral title.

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
