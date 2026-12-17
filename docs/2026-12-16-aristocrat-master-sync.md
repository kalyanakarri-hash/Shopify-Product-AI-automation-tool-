# Aristocrat master sheet sync

Verified 16 December 2026 at 19:33 IST on the [Aristocrat tab](https://docs.google.com/spreadsheets/d/1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg/edit?gid=1005#gid=1005). The source was the supplied workbook tab “Updated by Brand Team - 14 Dec”. No Shopify or inventory changes were made.

All 565 unique SKUs read back as `Dont Upload`. The 522 existing rows include the three approved pilot rows. Rows 524–549 cover 26 existing Shopify variants, and rows 550–566 cover 17 new codes. Client status and remarks are in Reason, separate from Shopify Product Status.

MRP, LP and Consumer Discount match client MRP, CP and discount on 504 non-delist rows. The 61 delist candidates include 57 explicit remarks and four status-only cases. Existing prices were retained on 47 and price fields left blank on 14 added records. No products were taken offline.

Six added rows need confirmed EANs. ENVOYS75OCB, RANGHS55OCB, RANGHS66OCB, RANGHS76OCB, SLAYS55JBK and SLAYS66JBK were left without an EAN. Other additions use validated Shopify barcodes for existing products or the client EAN for new codes. Check shared Aura barcodes and the two missing Sydney Plus codes before onboarding. The 17 new codes still need description and image review.

The local audit directory `exports/sku-status/aristocrat-2026-12-16-phase1/` contains the pilot backup, master-sync-before.json, master-sync-plan.csv and master-sync-verified.json. The main backup follows the pilot. Use pilot-before.json for the original six pilot cells.
