import { v4 as uuid } from 'uuid';
import { stateStore } from '../store/stateStore.js';
import {
  MasterSheetRow,
  ProcessedImageResult,
  QACheckItem,
  QAConfig,
  QAFailureReasonCode,
  QAReport,
  ShopifyProductRecord,
} from '../types/index.js';
import { runClaudeQAAudit } from './claudeService.js';
import { normalizeStandardProductType, normalizeVipVendor } from './vipSchemaService.js';

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function tokenOverlapRatio(source: string, target: string): number {
  const srcTokens = Array.from(new Set(tokenize(source)));
  if (srcTokens.length === 0) return 1;
  const tgtSet = new Set(tokenize(target));
  const matched = srcTokens.filter((t) => tgtSet.has(t)).length;
  return matched / srcTokens.length;
}

/**
 * Title check shared by QA and the Draft sync. The normalizer deliberately shortens long
 * marketplace titles to the store style ("Caprese Charlot Sling Medium") and may add the
 * row's colour ("... Blush ..."). A Shopify title is aligned if >=75% of the sheet title's
 * words are in it, or every word of it comes from the sheet title or the row's colour with
 * >=3 non-colour words (so a bare "Caprese Blush" does not pass).
 */
export function compareTitleWithSheet(
  sheetRow: Pick<MasterSheetRow, 'title' | 'colour' | 'option1Value'>,
  shopifyTitle: string
): { overlap: number; shopifyWordCount: number; matches: boolean } {
  const overlap = tokenOverlapRatio(sheetRow.title, shopifyTitle);
  const shopifyTitleWords = new Set(tokenize(shopifyTitle));
  const sheetTitleWords = new Set(tokenize(sheetRow.title));
  const colourWords = new Set(tokenize(`${sheetRow.colour || ''} ${sheetRow.option1Value || ''}`));
  const nonColourWords = [...shopifyTitleWords].filter((w) => !colourWords.has(w));
  const isShortenedFromSheet =
    nonColourWords.length >= 3 &&
    [...shopifyTitleWords].every((w) => sheetTitleWords.has(w) || colourWords.has(w));
  return {
    overlap,
    shopifyWordCount: shopifyTitleWords.size,
    matches: overlap >= 0.75 || isShortenedFromSheet,
  };
}

/**
 * Automated AI QA & Verification Engine (Replaces Manual QA completely):
 * Runs immediately after Shopify Draft upload & Product URL generation.
 * Compares ALL product content, pricing, images, preview URL, compliance,
 * and AI quality checks against the Master Sheet and outputs:
 *  - Decision: "GO live" or "Not to take"
 *  - Complete itemized reasons explaining WHY a product cannot go live.
 */
export async function runAutomatedQA(params: {
  runId: string;
  sheetRow: MasterSheetRow;
  shopifyProduct: ShopifyProductRecord | null;
  processedImages: ProcessedImageResult[];
  allCatalogProducts: ShopifyProductRecord[];
  qaConfig: QAConfig;
  uploadError?: string;
  /** Image Upload re-run: the SKU's images were already on Shopify, so none were re-downloaded. */
  imagesAlreadyAttached?: boolean;
}): Promise<QAReport> {
  const {
    runId,
    sheetRow,
    shopifyProduct,
    processedImages,
    allCatalogProducts,
    qaConfig,
    uploadError,
    imagesAlreadyAttached = false,
  } = params;

  const checks: QACheckItem[] = [];

  // --------------------------------------------------------------------------
  // 1. Compliance & Unicommerce Boundary Checks
  // --------------------------------------------------------------------------
  const missingFields: string[] = [];
  if (!sheetRow.sku?.trim()) missingFields.push('SKU');
  if (!sheetRow.title?.trim()) missingFields.push('Title');
  if (!sheetRow.description?.trim()) missingFields.push('Description');
  if (!sheetRow.vendor?.trim()) missingFields.push('Vendor');
  if (!sheetRow.productType?.trim()) missingFields.push('Product Type');

  checks.push({
    code: 'COMP_REQUIRED_FIELDS',
    category: 'compliance',
    name: 'Required Master Sheet Attributes',
    passed: missingFields.length === 0,
    severity: 'blocker',
    expected: 'SKU, Title, Description, Vendor, Product Type present',
    actual: missingFields.length === 0 ? 'All present' : `Missing: ${missingFields.join(', ')}`,
    message:
      missingFields.length === 0
        ? 'All mandatory product attributes are populated.'
        : `Missing required Master Sheet fields: ${missingFields.join(', ')}.`,
    reasonCode: missingFields.length ? 'MISSING_REQUIRED_FIELDS' : undefined,
  });

  const forbiddenCols = sheetRow.forbiddenInventoryColumnsDetected || [];
  checks.push({
    code: 'COMP_UNICOMMERCE_BOUNDARY',
    category: 'compliance',
    name: 'Unicommerce Inventory Boundary Guard',
    passed: forbiddenCols.length === 0,
    severity: 'blocker',
    expected: 'Zero inventory/stock columns in upload sheet',
    actual: forbiddenCols.length === 0 ? 'Compliant (no stock columns)' : `Detected: ${forbiddenCols.join(', ')}`,
    message:
      forbiddenCols.length === 0
        ? 'Unicommerce boundary respected: no stock columns in Master Sheet and zero inventory mutations.'
        : `Forbidden stock/inventory column(s) detected in Master Sheet (${forbiddenCols.join(', ')}). Stock is owned exclusively by Unicommerce.`,
    reasonCode: forbiddenCols.length ? 'FORBIDDEN_INVENTORY_COLUMN' : undefined,
  });

  if (uploadError || !shopifyProduct) {
    checks.push({
      code: 'SHOPIFY_DRAFT_EXISTENCE',
      category: 'compliance',
      name: 'Shopify Draft Creation',
      passed: false,
      severity: 'blocker',
      expected: 'Draft product created in Shopify',
      actual: uploadError || 'Draft product missing',
      message: `Shopify draft upload failed: ${uploadError || 'No Shopify product returned.'}`,
      reasonCode: 'SHOPIFY_UPLOAD_FAILED',
    });
  }

  // Duplicate SKU / Handle check across other catalog products
  if (shopifyProduct) {
    const duplicateSku = allCatalogProducts.find(
      (p) =>
        p.id !== shopifyProduct.id &&
        p.variants.some((v) => v.sku.toLowerCase() === sheetRow.sku.toLowerCase())
    );
    const duplicateHandle = allCatalogProducts.find(
      (p) => p.id !== shopifyProduct.id && p.handle.toLowerCase() === shopifyProduct.handle.toLowerCase()
    );
    const hasCollision = Boolean(duplicateSku || duplicateHandle);
    checks.push({
      code: 'COMP_DUPLICATE_CHECK',
      category: 'compliance',
      name: 'Catalog Uniqueness (SKU & Handle)',
      passed: !hasCollision,
      severity: 'blocker',
      expected: 'Unique SKU and URL handle in Shopify catalog',
      actual: hasCollision
        ? `Collision with ${duplicateSku?.id || duplicateHandle?.id}`
        : 'Unique SKU and handle',
      message: hasCollision
        ? `Duplicate ${duplicateSku ? `SKU (${sheetRow.sku})` : `handle (${shopifyProduct.handle})`} already exists on Shopify.`
        : 'No duplicate SKU or handle collisions detected.',
      reasonCode: hasCollision ? 'DUPLICATE_SKU_OR_HANDLE' : undefined,
    });
  }

  // --------------------------------------------------------------------------
  // 2. Automated Image Processing & Media QA
  // --------------------------------------------------------------------------
  const failedImages = processedImages.filter((i) => i.status === 'failed');
  const readyLocalImages = processedImages.filter((i) => i.status === 'processed');
  const shopifyReadyImages = shopifyProduct
    ? shopifyProduct.images.filter((i) => i.status === 'READY' && Boolean(i.url))
    : [];

  if (sheetRow.imageSources.length === 0) {
    checks.push({
      code: 'IMG_SOURCE_MISSING',
      category: 'images',
      name: 'Product Images Provided',
      passed: false,
      severity: 'blocker',
      expected: `At least ${qaConfig.minImagesRequired} image link(s) from Google Drive / OneDrive`,
      actual: '0 image links in Master Sheet',
      message: `No product image URLs supplied in Master Sheet (minimum ${qaConfig.minImagesRequired} required).`,
      reasonCode: 'MISSING_OR_BROKEN_IMAGES',
    });
  } else {
    for (const failImg of failedImages) {
      const isLowRes = (failImg.error || '').includes('LOW_RESOLUTION');
      checks.push({
        code: `IMG_FAIL_${failImg.index}`,
        category: 'images',
        name: `Image #${failImg.index} Processing (${failImg.provider})`,
        passed: false,
        severity: 'blocker',
        expected: 'Accessible high-resolution image processed cleanly',
        actual: failImg.error || 'Processing failed',
        message: `Image #${failImg.index} failed: ${failImg.error || 'Unable to process image.'}`,
        reasonCode: isLowRes ? 'IMAGE_LOW_RESOLUTION' : 'IMAGE_DOWNLOAD_FAILED',
      });
    }

    const enoughImages = imagesAlreadyAttached
      ? shopifyReadyImages.length >= qaConfig.minImagesRequired
      : readyLocalImages.length >= qaConfig.minImagesRequired &&
        (!shopifyProduct || shopifyReadyImages.length >= qaConfig.minImagesRequired);

    checks.push({
      code: 'IMG_COUNT_AND_READY',
      category: 'images',
      name: 'Processed & Shopify CDN Media Readiness',
      passed: enoughImages,
      severity: 'blocker',
      expected: `>= ${qaConfig.minImagesRequired} READY image(s) attached to Shopify`,
      actual: `${readyLocalImages.length} processed / ${shopifyReadyImages.length} Shopify READY`,
      message: enoughImages
        ? `${shopifyReadyImages.length} optimized image(s) processed and verified READY on Shopify.`
        : `Insufficient READY images on Shopify (${shopifyReadyImages.length} ready; minimum ${qaConfig.minImagesRequired} required).`,
      reasonCode: enoughImages ? undefined : 'MISSING_OR_BROKEN_IMAGES',
    });

    if (shopifyProduct && shopifyReadyImages.length > 0) {
      const missingAlt = shopifyReadyImages.filter((i) => !i.altText?.trim());
      checks.push({
        code: 'IMG_ALT_TEXT',
        category: 'images',
        name: 'SEO Alt Text Coverage',
        passed: missingAlt.length === 0,
        severity: 'warning',
        expected: 'All product images have AI-generated SEO alt text',
        actual: `${shopifyReadyImages.length - missingAlt.length}/${shopifyReadyImages.length} have alt text`,
        message:
          missingAlt.length === 0
            ? 'All uploaded product images include descriptive SEO alt text.'
            : `${missingAlt.length} image(s) missing SEO alt text.`,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 3. Pricing Verification (Master Sheet vs Shopify)
  // --------------------------------------------------------------------------
  const sheetPrice = Number(sheetRow.price);
  const sheetCompareAt =
    sheetRow.compareAtPrice !== null && sheetRow.compareAtPrice !== undefined
      ? Number(sheetRow.compareAtPrice)
      : null;

  const validSheetPrice =
    Number.isFinite(sheetPrice) && sheetPrice > 0 && !sheetRow.rawPriceInvalidNote;
  checks.push({
    code: 'PRICE_VALID_POSITIVE',
    category: 'pricing',
    name: 'Valid Positive Selling Price (LP / Updated LP / SP)',
    passed: validSheetPrice,
    severity: 'blocker',
    expected: 'Valid numeric Selling Price > 0 (no #N/A or 0)',
    actual: sheetRow.rawPriceInvalidNote
      ? sheetRow.rawPriceInvalidNote
      : Number.isFinite(sheetPrice)
      ? `${sheetPrice.toFixed(2)}`
      : 'Invalid / NaN',
    message: validSheetPrice
      ? `Selling price (${sheetPrice.toFixed(2)}) is valid.`
      : sheetRow.rawPriceInvalidNote
      ? `Invalid pricing cell in Master Sheet: ${sheetRow.rawPriceInvalidNote}.`
      : `Invalid selling price in Master Sheet (${sheetRow.price}). Must be greater than 0.`,
    reasonCode: validSheetPrice ? undefined : 'INVALID_PRICING',
  });

  if (sheetRow.barcode && /e\+\d+/i.test(sheetRow.barcode)) {
    checks.push({
      code: 'COMP_EAN_SCIENTIFIC_NOTATION',
      category: 'compliance',
      name: 'EAN Barcode Format Check',
      passed: false,
      severity: 'warning',
      expected: 'Full 13-digit numeric EAN barcode',
      actual: sheetRow.barcode,
      message: `EAN barcode "${sheetRow.barcode}" appears corrupted by Excel scientific notation (format column as Text in Excel).`,
    });
  }

  if (sheetCompareAt !== null && sheetCompareAt > 0) {
    const compareValid = sheetCompareAt >= sheetPrice;
    checks.push({
      code: 'PRICE_COMPARE_AT_SANITY',
      category: 'pricing',
      name: 'Compare-At Price >= Selling Price',
      passed: compareValid,
      severity: 'blocker',
      expected: `Compare-at price >= $${sheetPrice.toFixed(2)}`,
      actual: `$${sheetCompareAt.toFixed(2)}`,
      message: compareValid
        ? `Compare-at price ($${sheetCompareAt.toFixed(2)}) is valid relative to selling price ($${sheetPrice.toFixed(2)}).`
        : `Pricing error: Compare-at price ($${sheetCompareAt.toFixed(2)}) is LOWER than selling price ($${sheetPrice.toFixed(2)}).`,
      reasonCode: compareValid ? undefined : 'COMPARE_AT_PRICE_INVALID',
    });
  }

  if (shopifyProduct) {
    const primaryVariant =
      shopifyProduct.variants.find((v) => v.sku.toLowerCase() === sheetRow.sku.toLowerCase()) ||
      shopifyProduct.variants[0];
    const shopifyPrice = primaryVariant ? Number(primaryVariant.price) : NaN;
    const priceDiff = Math.abs(shopifyPrice - sheetPrice);
    const priceMatches =
      Number.isFinite(shopifyPrice) && priceDiff <= qaConfig.priceTolerance;

    checks.push({
      code: 'PRICE_SHEET_VS_SHOPIFY',
      category: 'pricing',
      name: 'Selling Price Match (Sheet vs Shopify)',
      passed: priceMatches,
      severity: 'blocker',
      expected: `$${sheetPrice.toFixed(2)}`,
      actual: Number.isFinite(shopifyPrice) ? `$${shopifyPrice.toFixed(2)}` : 'Missing',
      message: priceMatches
        ? `Shopify price ($${shopifyPrice.toFixed(2)}) matches Master Sheet ($${sheetPrice.toFixed(2)}).`
        : `Price mismatch: Master Sheet has $${sheetPrice.toFixed(2)}, but Shopify shows $${shopifyPrice.toFixed(2)}.`,
      reasonCode: priceMatches ? undefined : 'PRICE_MISMATCH',
    });

    if (sheetCompareAt !== null && sheetCompareAt > 0) {
      const shopifyCompare = primaryVariant?.compareAtPrice
        ? Number(primaryVariant.compareAtPrice)
        : NaN;
      const compareMatches =
        Number.isFinite(shopifyCompare) &&
        Math.abs(shopifyCompare - sheetCompareAt) <= qaConfig.priceTolerance;

      checks.push({
        code: 'COMPARE_PRICE_SHEET_VS_SHOPIFY',
        category: 'pricing',
        name: 'Compare-At Price Match (Sheet vs Shopify)',
        passed: compareMatches,
        severity: 'blocker',
        expected: `$${sheetCompareAt.toFixed(2)}`,
        actual: Number.isFinite(shopifyCompare) ? `$${shopifyCompare.toFixed(2)}` : 'Not set',
        message: compareMatches
          ? `Shopify compare-at price ($${shopifyCompare.toFixed(2)}) matches Master Sheet.`
          : `Compare-at price mismatch: Sheet has $${sheetCompareAt.toFixed(2)}, Shopify has ${
              Number.isFinite(shopifyCompare) ? `$${shopifyCompare.toFixed(2)}` : 'none'
            }.`,
        reasonCode: compareMatches ? undefined : 'PRICE_MISMATCH',
      });
    }

    // --------------------------------------------------------------------------
    // 4. All Content Comparison (Master Sheet vs Shopify)
    // --------------------------------------------------------------------------
    const {
      overlap: titleOverlap,
      shopifyWordCount,
      matches: titleMatches,
    } = compareTitleWithSheet(sheetRow, shopifyProduct.title);
    checks.push({
      code: 'CONTENT_TITLE_DIFF',
      category: 'content',
      name: 'Product Title Alignment (Sheet vs Shopify)',
      passed: titleMatches,
      severity: 'blocker',
      expected: sheetRow.title,
      actual: shopifyProduct.title,
      message: titleMatches
        ? titleOverlap >= 0.75
          ? `Shopify title aligns cleanly with Master Sheet (${Math.round(titleOverlap * 100)}% token match).`
          : `Shopify title is a shortened form of the Master Sheet title (all ${shopifyWordCount} words taken from the sheet title or colour).`
        : `Title mismatch (${Math.round(titleOverlap * 100)}% overlap): Sheet="${sheetRow.title}" vs Shopify="${shopifyProduct.title}".`,
      reasonCode: titleMatches ? undefined : 'CONTENT_TITLE_MISMATCH',
    });

    const plainShopifyDesc = shopifyProduct.descriptionHtml.replace(/<[^>]+>/g, ' ').trim();
    const descOverlap = tokenOverlapRatio(sheetRow.description, plainShopifyDesc);
    const descLenOk = plainShopifyDesc.length >= qaConfig.minDescriptionLength;
    const descOk = descOverlap >= 0.65 && descLenOk;
    checks.push({
      code: 'CONTENT_DESCRIPTION_DIFF',
      category: 'content',
      name: 'Description Content & Completeness (Sheet vs Shopify)',
      passed: descOk,
      severity: 'blocker',
      expected: `>= ${qaConfig.minDescriptionLength} chars & semantic match with Sheet`,
      actual: `${plainShopifyDesc.length} chars (${Math.round(descOverlap * 100)}% match)`,
      message: descOk
        ? `Description matches Master Sheet (${plainShopifyDesc.length} chars, ${Math.round(descOverlap * 100)}% overlap).`
        : !descLenOk
        ? `Description too short (${plainShopifyDesc.length} chars; minimum ${qaConfig.minDescriptionLength} chars required).`
        : `Description content mismatch (${Math.round(descOverlap * 100)}% overlap with Master Sheet).`,
      reasonCode: descOk ? undefined : 'CONTENT_DESCRIPTION_MISMATCH',
    });

    const expectedVendor = normalizeVipVendor(sheetRow.vendor, sheetRow.brandName).toLowerCase();
    const expectedType = normalizeStandardProductType(
      sheetRow.productType,
      sheetRow.vendor,
      '',
      sheetRow.title
    ).toLowerCase();
    const vendorMatch =
      expectedVendor === shopifyProduct.vendor.trim().toLowerCase() ||
      sheetRow.vendor.trim().toLowerCase() === shopifyProduct.vendor.trim().toLowerCase();
    const typeMatch =
      expectedType === shopifyProduct.productType.trim().toLowerCase() ||
      sheetRow.productType.trim().toLowerCase() === shopifyProduct.productType.trim().toLowerCase();
    const skuMatch =
      primaryVariant?.sku?.trim().toLowerCase() === sheetRow.sku.trim().toLowerCase();
    const metaOk = vendorMatch && typeMatch && skuMatch;

    checks.push({
      code: 'CONTENT_META_DIFF',
      category: 'content',
      name: 'SKU, Vendor & Product Type Match',
      passed: metaOk,
      severity: 'blocker',
      expected: `SKU=${sheetRow.sku}, Vendor=${sheetRow.vendor}, Type=${sheetRow.productType}`,
      actual: `SKU=${primaryVariant?.sku || ''}, Vendor=${shopifyProduct.vendor}, Type=${shopifyProduct.productType}`,
      message: metaOk
        ? 'SKU, Vendor, and Product Type match Master Sheet exactly.'
        : `Metadata mismatch: ${[
            !skuMatch ? `SKU (${sheetRow.sku} vs ${primaryVariant?.sku})` : '',
            !vendorMatch ? `Vendor (${sheetRow.vendor} vs ${shopifyProduct.vendor})` : '',
            !typeMatch ? `Type (${sheetRow.productType} vs ${shopifyProduct.productType})` : '',
          ]
            .filter(Boolean)
            .join(', ')}.`,
      reasonCode: metaOk ? undefined : 'CONTENT_METADATA_MISMATCH',
    });

    // --------------------------------------------------------------------------
    // 5. Generated Preview URL & Reachability Check
    // --------------------------------------------------------------------------
    const previewUrl = shopifyProduct.onlineStorePreviewUrl || '';
    const validUrlFormat =
      /^https?:\/\/.+\/products\/[a-z0-9-]+/i.test(previewUrl) ||
      /^https?:\/\/.+\/products_preview\?.*preview_key=/i.test(previewUrl);
    checks.push({
      code: 'URL_VALID_FORMAT',
      category: 'url',
      name: 'Preview Product URL Generated',
      passed: validUrlFormat,
      severity: 'blocker',
      expected: 'Valid Shopify /products/<handle> or /products_preview?preview_key=... URL',
      actual: previewUrl || 'Missing',
      message: validUrlFormat
        ? `Valid preview URL generated: ${previewUrl}`
        : `Invalid or missing Shopify preview URL: "${previewUrl}".`,
      reasonCode: validUrlFormat ? undefined : 'URL_GENERATION_FAILED',
    });

    if (validUrlFormat && qaConfig.checkStorefrontUrl && stateStore.getStoreConnection().mode === 'live') {
      let urlReachable = false;
      let statusDesc = '';
      try {
        let res = await fetch(previewUrl, { method: 'HEAD', redirect: 'follow' });
        if (res.status === 405 || res.status === 403) {
          res = await fetch(previewUrl, { method: 'GET', redirect: 'follow' });
        }
        urlReachable = res.status >= 200 && res.status < 400 && !res.url.endsWith('/404');
        statusDesc = `HTTP ${res.status}`;
      } catch (err) {
        statusDesc = err instanceof Error ? err.message : 'Network error';
      }
      checks.push({
        code: 'URL_HTTP_REACHABLE',
        category: 'url',
        name: 'Storefront Preview URL Reachability',
        passed: urlReachable,
        severity: 'blocker',
        expected: 'HTTP 200-399 response',
        actual: statusDesc,
        message: urlReachable
          ? `Preview URL responded cleanly (${statusDesc}).`
          : `Preview URL unreachable (${statusDesc}).`,
        reasonCode: urlReachable ? undefined : 'URL_UNREACHABLE',
      });
    }

    // --------------------------------------------------------------------------
    // 6. Read-Only Unicommerce Stock Visibility Gate (Optional, NEVER mutates)
    // --------------------------------------------------------------------------
    const readOnlyStock = primaryVariant?.inventoryQuantityReadOnly ?? 0;
    const stockPassed = !qaConfig.requirePositiveStockReadOnly || readOnlyStock > 0;
    checks.push({
      code: 'INV_READONLY_CHECK',
      category: 'inventory_readonly',
      name: 'Unicommerce Stock Visibility (Read-Only)',
      passed: stockPassed,
      severity: qaConfig.requirePositiveStockReadOnly ? 'blocker' : 'warning',
      expected: qaConfig.requirePositiveStockReadOnly ? 'Stock > 0 (read-only)' : 'Read-only info only',
      actual: `${readOnlyStock} units (Unicommerce read-only)`,
      message: stockPassed
        ? `Read-only stock visibility: ${readOnlyStock} units (managed by Unicommerce; never modified).`
        : `Zero stock (${readOnlyStock} units from Unicommerce read-only sync) while positive-stock gate is enabled.`,
      reasonCode: stockPassed ? undefined : 'ZERO_STOCK_READONLY_GATE',
    });

    // --------------------------------------------------------------------------
    // 7. Claude AI Semantic & Copy Quality Gate
    // --------------------------------------------------------------------------
    const aiAudit = await runClaudeQAAudit({
      sheetRow,
      shopifyProduct,
      deterministicChecks: checks,
    });

    checks.push({
      code: 'AI_QUALITY_GATE',
      category: 'ai_quality',
      name: 'Claude AI Content & Policy Audit',
      passed: aiAudit.aiPassed,
      severity: 'blocker',
      expected: 'No placeholder copy, policy issues, or semantic mismatches',
      actual: aiAudit.aiPassed ? 'Passed AI Audit' : aiAudit.aiFindings.join('; '),
      message: aiAudit.aiPassed
        ? 'Claude AI verified copy quality, completeness, and semantic alignment with Master Sheet.'
        : `AI Quality Gate flagged: ${aiAudit.aiFindings.join(' ')}`,
      reasonCode: aiAudit.aiPassed ? undefined : 'AI_QUALITY_GATE_FAILED',
    });

    const blockers = checks.filter((c) => !c.passed && c.severity === 'blocker');
    const warnings = checks.filter((c) => !c.passed && c.severity === 'warning');
    const passedCount = checks.filter((c) => c.passed).length;
    const score = Math.round((passedCount / Math.max(1, checks.length)) * 100);
    const passed = blockers.length === 0;

    const reasonCodes = Array.from(
      new Set(
        blockers
          .map((b) => b.reasonCode)
          .filter((code): code is QAFailureReasonCode => Boolean(code))
      )
    );

    const summaryReason = passed
      ? ''
      : blockers.map((b, idx) => `${idx + 1}) [${b.reasonCode || b.code}] ${b.message}`).join(' | ');

    return {
      id: uuid(),
      runId,
      brandId: sheetRow.brandId,
      brandName: sheetRow.brandName,
      sku: sheetRow.sku,
      rowNumber: sheetRow.rowNumber,
      title: shopifyProduct.title,
      shopifyProductId: shopifyProduct.id,
      previewUrl,
      passed,
      score,
      decision: passed ? 'GO live' : 'Not to take',
      checks,
      blockers,
      warnings,
      reasonCodes,
      summaryReason,
      aiAuditNotes: aiAudit.aiSummary,
      checkedAt: new Date().toISOString(),
    };
  }

  // Fallback QA report when Shopify draft upload itself threw an error
  const blockers = checks.filter((c) => !c.passed && c.severity === 'blocker');
  const warnings = checks.filter((c) => !c.passed && c.severity === 'warning');
  const reasonCodes = Array.from(
    new Set(
      blockers
        .map((b) => b.reasonCode)
        .filter((code): code is QAFailureReasonCode => Boolean(code))
    )
  );
  const summaryReason = blockers
    .map((b, idx) => `${idx + 1}) [${b.reasonCode || b.code}] ${b.message}`)
    .join(' | ');

  return {
    id: uuid(),
    runId,
    brandId: sheetRow.brandId,
    brandName: sheetRow.brandName,
    sku: sheetRow.sku,
    rowNumber: sheetRow.rowNumber,
    title: sheetRow.title,
    passed: false,
    score: 0,
    decision: 'Not to take',
    checks,
    blockers,
    warnings,
    reasonCodes,
    summaryReason,
    aiAuditNotes: `Go Live blocked before Shopify activation: ${summaryReason}`,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Automated Price-Only QA Audit for rows marked "Price Update".
 * Confirms positive selling price, MRP >= Selling Price, zero #N/A, and exact Sheet-vs-Shopify match.
 */
export function runAutomatedPriceUpdateQA(params: {
  runId: string;
  sheetRow: MasterSheetRow;
  shopifyProduct: ShopifyProductRecord | null;
  qaConfig: QAConfig;
  updateError?: string;
}): QAReport {
  const { runId, sheetRow, shopifyProduct, qaConfig, updateError } = params;
  const checks: QACheckItem[] = [];

  const sheetPrice = Number(sheetRow.price);
  const sheetCompareAt =
    sheetRow.compareAtPrice !== null && sheetRow.compareAtPrice !== undefined
      ? Number(sheetRow.compareAtPrice)
      : null;

  const validPrice = Number.isFinite(sheetPrice) && sheetPrice > 0 && !sheetRow.rawPriceInvalidNote;
  checks.push({
    code: 'PRICE_VALID_POSITIVE',
    category: 'pricing',
    name: 'Valid Selling Price (> 0, no #N/A)',
    passed: validPrice,
    severity: 'blocker',
    expected: 'Selling Price > 0',
    actual: sheetRow.rawPriceInvalidNote || String(sheetRow.price),
    message: validPrice
      ? `Revised selling price (${sheetPrice.toFixed(2)}) is valid.`
      : `Invalid revised price: ${sheetRow.rawPriceInvalidNote || sheetRow.price}.`,
    reasonCode: validPrice ? undefined : 'INVALID_PRICING',
  });

  if (sheetCompareAt !== null && sheetCompareAt > 0) {
    const cmpValid = sheetCompareAt >= sheetPrice;
    checks.push({
      code: 'PRICE_COMPARE_AT_SANITY',
      category: 'pricing',
      name: 'MRP (Compare-At) >= Selling Price',
      passed: cmpValid,
      severity: 'blocker',
      expected: `MRP >= ${sheetPrice.toFixed(2)}`,
      actual: `${sheetCompareAt.toFixed(2)}`,
      message: cmpValid
        ? `MRP (${sheetCompareAt.toFixed(2)}) >= Selling Price (${sheetPrice.toFixed(2)}).`
        : `Pricing error: MRP (${sheetCompareAt.toFixed(2)}) is lower than Selling Price (${sheetPrice.toFixed(2)}).`,
      reasonCode: cmpValid ? undefined : 'COMPARE_AT_PRICE_INVALID',
    });
  }

  if (updateError || !shopifyProduct) {
    checks.push({
      code: 'PRICE_SHOPIFY_SYNC',
      category: 'pricing',
      name: 'Shopify Variant Price Update',
      passed: false,
      severity: 'blocker',
      expected: 'Existing Shopify variant updated cleanly',
      actual: updateError || 'Variant not found',
      message: updateError || `SKU ${sheetRow.sku} not found on Shopify.`,
      reasonCode: 'SHOPIFY_UPLOAD_FAILED',
    });
  } else {
    const v =
      shopifyProduct.variants.find((x) => x.sku.toLowerCase() === sheetRow.sku.toLowerCase()) ||
      shopifyProduct.variants[0];
    const shopPrice = v ? Number(v.price) : NaN;
    const priceMatch = Number.isFinite(shopPrice) && Math.abs(shopPrice - sheetPrice) <= qaConfig.priceTolerance;

    checks.push({
      code: 'PRICE_SHEET_VS_SHOPIFY',
      category: 'pricing',
      name: 'Live Shopify Selling Price Match',
      passed: priceMatch,
      severity: 'blocker',
      expected: sheetPrice.toFixed(2),
      actual: Number.isFinite(shopPrice) ? shopPrice.toFixed(2) : 'Missing',
      message: priceMatch
        ? `Live Shopify price (${shopPrice.toFixed(2)}) matches revised Master Sheet price.`
        : `Price mismatch after update: Sheet=${sheetPrice.toFixed(2)} vs Shopify=${shopPrice.toFixed(2)}.`,
      reasonCode: priceMatch ? undefined : 'PRICE_MISMATCH',
    });

    if (sheetCompareAt !== null && sheetCompareAt > 0) {
      const shopCmp = v?.compareAtPrice ? Number(v.compareAtPrice) : NaN;
      const cmpMatch =
        Number.isFinite(shopCmp) && Math.abs(shopCmp - sheetCompareAt) <= qaConfig.priceTolerance;
      checks.push({
        code: 'COMPARE_PRICE_SHEET_VS_SHOPIFY',
        category: 'pricing',
        name: 'Live Shopify MRP (Compare-At) Match',
        passed: cmpMatch,
        severity: 'blocker',
        expected: sheetCompareAt.toFixed(2),
        actual: Number.isFinite(shopCmp) ? shopCmp.toFixed(2) : 'Not set',
        message: cmpMatch
          ? `Live Shopify MRP (${shopCmp.toFixed(2)}) matches Master Sheet.`
          : `MRP mismatch after update: Sheet=${sheetCompareAt.toFixed(2)} vs Shopify=${shopCmp}.`,
        reasonCode: cmpMatch ? undefined : 'PRICE_MISMATCH',
      });
    }
  }

  const blockers = checks.filter((c) => !c.passed && c.severity === 'blocker');
  const warnings = checks.filter((c) => !c.passed && c.severity === 'warning');
  const passed = blockers.length === 0;
  const score = Math.round((checks.filter((c) => c.passed).length / Math.max(1, checks.length)) * 100);
  const reasonCodes = Array.from(
    new Set(blockers.map((b) => b.reasonCode).filter((c): c is QAFailureReasonCode => Boolean(c)))
  );
  const summaryReason = passed
    ? ''
    : blockers.map((b, idx) => `${idx + 1}) [${b.reasonCode || b.code}] ${b.message}`).join(' | ');

  return {
    id: uuid(),
    runId,
    brandId: sheetRow.brandId,
    brandName: sheetRow.brandName,
    sku: sheetRow.sku,
    rowNumber: sheetRow.rowNumber,
    title: shopifyProduct?.title || sheetRow.title,
    shopifyProductId: shopifyProduct?.id,
    previewUrl: shopifyProduct?.onlineStorePreviewUrl,
    liveUrl: shopifyProduct?.onlineStoreUrl || shopifyProduct?.onlineStorePreviewUrl,
    passed,
    score,
    decision: passed ? 'GO live' : 'Not to take',
    checks,
    blockers,
    warnings,
    reasonCodes,
    summaryReason,
    aiAuditNotes: passed
      ? `Price-Only Update QA PASSED for ${sheetRow.sku}: Shopify live pricing matches Master Sheet (${sheetPrice.toFixed(2)}).`
      : `Price-Only Update QA BLOCKED for ${sheetRow.sku}: ${summaryReason}`,
    checkedAt: new Date().toISOString(),
  };
}

