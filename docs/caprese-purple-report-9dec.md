# Caprese purple SKUs: final report (9 Dec 2026)

**Task:** add the purple rows of `Caprese-BOMBAY DC listing details-9TH DEC (4).xlsx` (light purple fill, 51 rows) and no other row.
If a product is not on Shopify, add it; if it is, update its content.

## Result

- **All 51 purple SKUs were already on Shopify** (49 Active, 2 Draft kept on client request). None needed creating.
- **Master sheet:** all 51 rows were already in the Caprese tab; blanks were filled from the client file.
- **Descriptions:** 17 products (21 SKUs) had an empty description on Shopify; filled from the sheet.
- **Prices:** 37 SKUs now match the sheet price (35 Active, 2 Draft). MRP was already identical on all 51.

## Prices updated (Shopify now = sheet)

| SKU | Product | Before | Now | MRP |
|---|---|---|---|---|
| BEVALOMDBRN | Valour Baguette Medium | 1,574.65 | 1,124.75 | 4,499 |
| HONOLSMPBL | Nola Hobo | 1,574.65 | 1,349.70 | 4,499 |
| HONOLSMDGN | Nola Hobo Small (Draft, not activated) | 1,574.65 | 1,349.70 | 4,499 |
| LPHOLBLGBLK / BSH / OLV | Holly Laptop Bag Large | 4,499.10 | 2,999.40 | 4,999 |
| LPOSTLGBLK / MUS / OFW | Ostrich Laptop Bag | 2,279.40 | 1,899.50 | 3,799 |
| LPREXBMDBTU | Rexa Laptop Bag Medium | 4,319.10 | 2,879.40 | 4,799 |
| SGBEEMDOCR | Bree Sling Medium | 3,869.10 | 1,547.64 | 4,299 |
| SGCHLMDBLK | Charlot Sling Medium | 1,499.40 | 999.60 | 2,499 |
| SGFOWMDBGN | Flowy Sling Medium | 1,499.50 | 1,199.60 | 2,999 |
| SGKAICMDTAN | Kairo Convertible Sling Medium | 3,869.10 | 2,579.40 | 4,299 |
| SGKATMDENUD | Kattie Sling | 1,349.55 | 1,199.60 | 2,999 |
| SGMOANGBOCR | Moana Sling Medium Gift Box | 1,798.80 | 1,199.20 | 2,998 |
| SGRISMDTAN | Risto Sling Medium | 989.70 | 824.75 | 3,299 |
| SGROCMDBLK | Rochelle Sling | 1,599.60 | 1,199.70 | 3,999 |
| SGROCMDBSH | Rochelle Sling Medium (Draft, not activated) | 1,599.60 | 1,199.70 | 3,999 |
| SGROMLGPIN | Rommy Sling Large | 922.05 | 614.70 | 2,049 |
| SGVALOSMDBE | Valour Sling Small | 1,224.65 | 874.75 | 3,499 |
| SGVLRASMPBL | Valoura Sling Small | 1,294.65 | 924.75 | 3,699 |
| SLBEEMDBLK / OCR | Bree Satchel Medium | 5,219.10 | 2,609.55 | 5,799 |
| SLBEESMBLK / OLV | Bree Satchel Small | 4,499.10 | 2,249.55 | 4,999 |
| TEBEELGBLK / OCR / OLV | Bree Tote Large | 5,219.10 | 2,609.55 | 5,799 |
| TEOSTLGOFW | Ostrich Tote Large | 2,279.40 | 1,899.50 | 3,799 |
| TEPEONLGBLK | Peony Large Canvas Tote | 899.40 | 674.55 | 1,499 |
| TEVISMDBLK | Visalia Tote Medium | 1,749.30 | 1,499.40 | 4,998 |
| WTBEEFLGOCR | Bree Flap Wallet Large | 2,969.10 | 1,319.60 | 3,299 |
| WTBEESMOLV | Bree Wallet Small | 2,069.10 | 919.60 | 2,299 |
| WTBEEZLGBLK / OCR | Bree Zip Around Wallet Large | 2,699.10 | 1,109.63 | 2,999 |
| WTBEEZMDOCR | Bree Zip Around Wallet Medium | 2,699.10 | 1,109.63 | 2,999 |

Already matching, no change: BERACMDCRD, HOMADMDCRD, SGGIKMDBRN, SGGIKMDMNT, SGRYNMDBLK, SGRYNMDNVY, SGSIKMDBEG, SLMOASMBGE.

## Not changed (need a decision)

| SKU | Why |
|---|---|
| HONOLSMBSH, SGJANMDEBLK, SGPIKMDBEG, SGPIKMDBUR, TEVINMDBEG | Row note "Variant unpublished from Online Store"; price left as is until confirmed |
| SGSIKMDBLK | Sheet 989.70 vs 1,319.60 for Siko Beige in the same product; confirm the right price |

## For the client

1. **Mixed prices inside one product.** Only the purple colour got the new price; other colours of the same product
   kept the old price, e.g. Bree Zip Around Wallet Medium Ochre 1,109.63 vs Olive/Black 2,699.10; Ostrich Tote Large
   Off-White 1,899.50 vs Black/Mustard 2,279.40. Confirm whether the other colours should drop too.
2. **SGMOANGBOCR** (Moana Gift Box): Shopify title differs from the sheet title; not changed.
3. **HOMADMDCRD** D2C image link in the source file is a broken relative link; please resend it.

## Master sheet changes

- Two new columns in all 6 brand tabs: `Selling Price` (BO) and `D2C Image Link (Client)` (BP).
- 51 purple rows: filled Category, Sub Category, Collections, Discount, Short Product Name (Nickname for PLP),
  Size (Range Descriptor), Capacity, Selling Price and D2C link. Blank cells only; nothing overwritten.
- Status columns now show `GO live` for the 35 Active price updates; the 2 Drafts keep the client note plus
  "price updated; still Draft".

## Incident during the task

The 3-row Upload pilot created 2 duplicate empty Drafts (Visalia, Peony) because those SKUs were already live.
Both were deleted the same day; the live products were not affected.

## Tool changes (internal, not committed)

- `syncClientSheets.ts`: maps Category, Sub Category, Collections, Discount, Short Product Name, Size, Capacity;
  new Selling Price and D2C link columns; reads the D2C hyperlink, not the cell text.
- Google read limit: sheet calls retry on "Quota exceeded", the header row is cached, and the screen re-reads the
  sheet at most every 20s during a run.
- Price Update on a Draft keeps the row note and never marks it `GO live`.
- Still open: `Upload` checks for an existing SKU only after creating the product (caused the duplicates);
  URL handle is cut mid-word.
