# Caprese listings: final report (9 Dec 2026)

**Task:** (1) check the purple SKUs are live, and make them live if not; (2) make the yellow styles live.
**Source of truth:** `Caprese-BOMBAY DC listing details-9TH DEC (2).xlsx` and the Betty gift set file.

## Result

| SKU | Product | Result |
|---|---|---|
| BERACMDCRD | Rachyl (purple) | Live. Price 1,124.10 (sheet price), MRP 2,498, 9 images |
| BEPUPMDTAN | Pupa | Live |
| SLPOPMDDRD | Poppy | Live |
| SLTEXSMAOT | Texas Alpine Oat | Live |
| SLTEXSMCRD | Texas Cherry Red | Live. Shows sold out (stock is read from Unicommerce) |
| TEELCLGDBE | Evelyn | Live |
| SGBTYSLGBSH | Betty Sling + Scarf gift set | Live. 11 images, 4,999 / 4,999 |
| SGINDSMEAQU | Indiana | Live. 7 images, 2,599 / 2,599 |
| SGCHLMDBGE | Charlot | Draft, kept as is on the client's request ("do not activate") |
| SGILOMDBLK | Lilo | Draft, kept as is on the client's request ("do not activate") |
| TEALIMDTBN | Alison (yellow) | **Not live: no images supplied** |

8 of 11 are live, 2 are Draft by instruction, 1 is waiting on Caprese.

## What Caprese needs to send

1. **Alison (TEALIMDTBN): product images.** The Drive folder has none for this SKU. Once they
   arrive, she is run through the same steps and made live.

## Corrections made to the source data

| SKU | Issue in the source file | What was done |
|---|---|---|
| Indiana | Description said "Indi Sling Medium Black" and "sleek black", but the bag is Aqua and Small | Corrected to "Indiana Mobile Sling Small Aqua" in the sheet and on the store. **Please correct it in the source file too** |
| Betty | Title listed both "Large" (scarf) and "Medium" (bag); the AI check read this as two sizes | Title is now "Caprese Betty Sling with Scarf Blush GIFT SET Medium" |
| Betty | No. of External Pockets was "1/ Scarf" | Set to 1. **Please correct it in the source file too** |
| All 11 | Capacity (Ltr) was blank in the master sheet | Filled from the source file |

## Other notes

- Rachyl was first a Draft at 999.20 on Shopify, against 1,124.10 in the sheet. The sheet price
  was applied, per the rule that Draft products use the sheet price.
- Betty's URL handle was cut off mid-word; it was corrected to
  `caprese-betty-medium-sling-with-satin-scarf-blush`.
- Not yet checked: description, features and material text, and Gender, Age Group and Year, were
  not compared line by line against the source file.

## Tool changes made during this task (internal)

- Image Upload can be re-run safely: images already on Shopify are not uploaded again.
- A Draft product now takes its price and title from the sheet; an empty description is filled.
- The QA title check accepts the row's colour words (for example "Blush").
- The QA Exceptions re-run button uses Image Upload for products already in Shopify and asks
  for confirmation first.
- Open to-dos are in `docs/caprese-9dec-todo.md`.
