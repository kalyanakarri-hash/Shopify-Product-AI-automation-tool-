# Master sheet columns (every brand tab, row 1)

Read on 2026-12-11 from the `Caprese` tab. All brand tabs share this header. Scripts look columns up by name; letters are for humans only and may move.

| Col | Header | Owner |
|---|---|---|
| A | Brand | client |
| B | Seller SKU | client (key) |
| C | EAN | client |
| D | Division | client (`HL`, `SL`, `BP`, `DF`, `FS`) |
| E | Style code | client / us |
| F | Product Name for PDP | client (title) |
| G | Nickname for PLP | client |
| H | Range Descriptor | client |
| I | Colour | client |
| J | Monobrand Category | client |
| K | Monobrand Sub Category | client |
| L | Product Tag | client |
| M | Collections | client |
| N | MRP | client (Shopify compare-at) |
| O | LP | client (Shopify price) |
| P | Consumer Discount | client, text like `40%` |
| Q | HSN Code | client |
| R | GST_High_Tax_Percent | client |
| S | Product Weight (gm) | client |
| T | Product Height (cm) | client |
| U | Product Length (cm) | client |
| V | Product Width (cm) | client |
| W | Capacity (Ltr) | client (check vs dimensions) |
| X | Product Description | client |
| Y-AE | Key Features 1-7 | client |
| AF | Outer Material | client |
| AG | Inner Material | client |
| AH | Material Care | client |
| AI | Closure Type | client |
| AJ | Strap Type | client |
| AK | Style Name | client |
| AL | Expandable | client |
| AM | Laptop Sleeve | client (Yes/No) |
| AN | Laptop Size | client |
| AO | Tablet Sleeve | client (Yes/No) |
| AP | Rain Cover | client |
| AQ | Water Proof | client |
| AR | Number of Compartments | client |
| AS | Number of Zips | client |
| AT | Number of Pockets | client |
| AU | Side Pockets | client |
| AV | Number of External Pockets | client |
| AW | Number of Wheels | client |
| AX | Locking Mechanism | client |
| AY | Warranty Type | client |
| AZ | Warranty Duration | client |
| BA | Country of Origin | client |
| BB | Gender | client |
| BC | AgeGroup | client |
| BD | Year | client |
| BE | Pattern | client |
| BF | Source File | sync |
| BG | Source Tab | sync |
| BH | Automation Status | **control**: `Upload`, `Image Upload`, `Price Update`, `Dont Upload`; tool sets `Uploaded`, `GO live`, `Not to take` |
| BI | Raw Image Links (Drive / OneDrive) | **control** |
| BJ | Reason | **control** (QA reason codes, notes) |
| BK | Product URL | **control** (live page, Active only) |
| BL | Product Status | **control** (`Active` / `Draft`) |
| BM | Shopify Product ID | **control** (`gid://shopify/Product/...`) |
| BN | Last Updated | tool, IST `YYYY-MM-DD HH:mm` |
| BO | Selling Price | client (some old rows are date-formatted by mistake) |
| BP | D2C Image Link (Client) | client |

Control columns are never overwritten by a client-sheet sync on existing rows.
