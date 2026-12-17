# Automation sheet cleanup and Aristocrat readiness, 17 December 2026

At 13:47 IST, the six automation tabs contained 4,541 unique SKUs. The cleanup filled 3,435 missing product IDs, 3,327 product statuses and 3,039 live variant links across 3,435 rows. It set 93 blank Caprese automation statuses to Dont Upload. All 9,894 cells matched on readback. Existing timestamps, prices, remarks and holds were preserved. The queue was empty across all six tabs. No Shopify writes were made.

| Brand | Unique Shopify matches | Matching prices | Differences | Incomplete prices |
| --- | ---: | ---: | ---: | ---: |
| VIP | 116 | 108 | 8 | 0 |
| ALFA | 111 | 50 | 61 | 0 |
| Skybags | 522 | 417 | 105 | 0 |
| Aristocrat | 544 | 49 | 481 | 14 |
| Caprese | 3092 | 1678 | 1414 | 0 |
| Savoy Paris | 18 | 18 | 0 | 0 |

Price differences are observations only. The approved planning scope has 480 Aristocrat corrections, including 7 MRP changes. One additional difference and 14 incomplete prices fall outside that list. The 480 include 273 live, 110 Draft, 44 hidden and 53 unpublished variants. No SKUs were queued. Keep automatic polling paused for manual staging and check the queue before running.

The exceptions file separates 127 missing codes, 11 duplicate Shopify matches, 5 publication or status conflicts and one free gift mapping. Preserve intentional holds and verify ambiguous mappings before changing them.

Local files in exports/sheet-backfill/all-brands-2026-12-17/cleanup/ include undo.json, verified.json, ready.csv, exceptions.csv and prices.csv.
