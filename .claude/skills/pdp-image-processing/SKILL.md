---
name: pdp-image-processing
description: Prepare, validate, resize, compress, order, and QA product detail page (PDP) images for VIP Bags / Skybags / Caprese / Aristocrat / Alfa / Savoy according to the PDP Image Processing Rules (1920x2400 4:5 WebP, <=200KB / <=100KB lifestyle, 0.webp/1.webp naming, background & set-of-2/set-of-3 rules). Use when processing product images, auditing image folders, or updating image pipeline configs.
---

# PDP Image Processing Rules

A practical guide for preparing product images for product detail pages (PDPs). Follow the current client brief and approved references whenever they specify different requirements.

## 1. Confirm the Source and SKU

- Use client-supplied original images or previously approved processed images.
- Verify the **product name, exact SKU, size, and colour** before processing.
- Use the highest-quality suitable original available.
- **Never invent** product angles, details, or missing variants.
- If a size or colour cannot be matched with confidence, **keep it pending and report it**.
- Keep each SKU in a separate, clearly named folder (`<SKU>/`).
- Record missing images and any incomplete galleries.

## 2. Canvas and File Specifications

| Rule | Standard Product Batch | Lifestyle Brief |
|---|---|---|
| **Canvas** | `1920 × 2400` px (portrait `4:5`) | `1920 × 2400` px (portrait `4:5`) |
| **Proportions** | Keep proportions; **never stretch** the product | Keep proportions; crop carefully to fill frame when requested |
| **Format** | **WebP** | **WebP** |
| **Max File Size** | `<= 200 KB` (or lower if client requests) | `<= 100 KB` (recent lifestyle brief) |
| **Framing** | Complete bag, wheels, and handles inside frame with balanced margin; consistent across gallery | Keep product and key subject visible; report any source text that must be cropped |

> **Repo Note**: In `Shopify Product Automation`, `.env` defaults (`IMAGE_TARGET_WIDTH=1600`, `IMAGE_TARGET_HEIGHT=1600`) can be overridden per batch to `1920 × 2400` WebP with a 200 KB / 100 KB size cap when running VIP/Skybags PDP batches.

## 3. Background and Product Accuracy

- **Follow the batch brief**:
  - Some product batches require a **transparent cutout and a natural shadow**.
  - **Skybags exception**: The later Skybags batch specifically **retained original client backgrounds** because background removal was unsatisfactory. Always confirm before stripping backgrounds on Skybags.
- **Cutout quality** (when removing background):
  - Inspect edges closely around **handles, wheels, zippers, straps, and light-coloured areas**.
  - Keep the whole product and a realistic shadow; avoid halos and stray background artifacts.
- **Product fidelity**:
  - Match the supplied client reference for colour and product details (logo, wheel design, zipper, handles, materials, proportions).
  - Do **not** add text, badges, accessories, or features that are not present or requested.
- **Targeted client corrections**:
  - Apply only the requested corrections; preserve original dimensions, placement, shadows, and product details.

## 4. Image Order and Filenames

- Place the clearest, correct **front or front-angle** product shot first.
- **Filename sequence**:
  - `0.webp` — listing thumbnail
  - `1.webp` — first PDP image
  - `2.webp`, `3.webp`, `4.webp`... — subsequent PDP gallery images
- **Skybags workflow**: `0.webp` is an **identical copy of `1.webp`**. Retain the existing order when reusing an approved gallery unless the brief asks for a change.
- **Logical view order**: Front/front-angle → side → back → handle → open/interior → detail → feature → lifestyle.
- Include only images available for the exact SKU; do not add marketing copy unless specifically requested.

## 5. Set of Two and Set of Three

- Use the approved set reference for the first PDP image (`1.webp`) and listing thumbnail (`0.webp`).
- **Do not** place three bags in a simple flat row when the approved reference calls for an overlapping arrangement:
  - **Set of 3**: Small bag at the **front**, medium **behind on the left**, large **behind on the right** in a realistic side view. Keep side width natural and allow overlap matching the approved reference.
  - **Set of 2**: Smaller bag in **front**, larger bag **behind**, with **both fronts visible** and overlap, relative sizes, and positioning matching the approved reference.
- Keep bags upright, proportional, and complete, with neat cutout edges, **no unwanted extended trolley handles**, and a natural shadow.
- Use the matching **medium-size gallery** after the set cover when that is the agreed brief.
- If a size photo is missing, reuse a scaled matching medium photo **only when the client has approved it** for that set. Never mix colours or designs.

## 6. Final Review and Delivery Checklist

Before marking a batch complete:
1. Verify every SKU and image against source + brief: size, colour, correct image order, complete product, logo, details, edges, background, and shadow.
2. Verify all `.webp` files open cleanly, dimensions are `1920 × 2400`, file sizes are within cap (`<= 200 KB` or `<= 100 KB` lifestyle), and filenames are sequential (`0.webp`, `1.webp`, `2.webp`...).
3. Visually inspect both the thumbnail (`0.webp`) and full-size images after compression.
4. Deliver **one final folder** containing a separate subfolder per SKU, plus a **ZIP archive** for easy download.
5. List any **missing, mismatched, or unverified** images.
6. **Do not upload to a store** unless explicitly requested.
