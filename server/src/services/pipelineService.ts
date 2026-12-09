import { v4 as uuid } from 'uuid';
import fs from 'fs';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import {
  MasterSheetRow,
  PipelineProgress,
  PipelineProgressStepId,
  PipelineRunRecord,
  PipelineStepLog,
  ProcessedImageResult,
  QAReport,
  ShopifyProductRecord,
  SKUExecutionResult,
} from '../types/index.js';
import { normalizeProductWithClaude } from './claudeService.js';
import { processProductImages } from './imageService.js';
import { runAutomatedPriceUpdateQA, runAutomatedQA } from './qaService.js';
import { readMasterSheet, updateMasterSheetControlColumns } from './sheetsService.js';
import {
  activateAndPublishShopifyProduct,
  createOrUpdateShopifyProductGroupDraft,
  getExistingSkuImageCount,
  getShopifyProductById,
  listShopifyProducts,
  syncDraftProductFromSheet,
  updateShopifyVariantPricingOnly,
  uploadImagesOnlyToExistingShopifyProduct,
} from './shopifyService.js';
import {
  sendExceptionReportSlackNotification,
  sendGoLiveSlackNotification,
} from './slackService.js';

let isPipelineRunning = false;

export function getPipelineRunningState() {
  return isPipelineRunning;
}

/**
 * Executes the complete upgraded End-to-End AI Catalog Automation Pipeline:
 *  Step 1-3: Scans Master Sheet for rows marked "Upload" + enforces Unicommerce boundary
 *  Step 3+:  Automated Image Processing (Google Drive / OneDrive download -> sharp 1920x2400 WebP/JPEG -> SEO filename + AI Alt Text)
 *  Step 4:   Claude AI Normalization & Shopify Draft Push with processed images -> Sheet: "Uploaded" / "Draft"
 *  Step 5:   Preview Product URL Generation -> Written to Sheet "Product URL"
 *  Step 6-8: Automated AI QA Engine (ZERO Manual QA!) -> Compares ALL content, pricing, images, URL vs Sheet
 *            - PASS -> Sheet: "GO live", Shopify: "Active" + Online Store Publish, Live URL, Slack Go-Live Alert
 *            - FAIL -> Sheet: "Not to take", Draft kept, Itemized "Reason" populated explaining why it didn't go live
 *  Step 9:   Automated Exception Report -> Sent to Slack & persisted for Ops fix-and-retry loop
 */
function createInitialProgress(): PipelineProgress {
  return {
    percent: 4,
    currentStep: 'sheet_read',
    currentStepLabel: 'Step 1/5: Reading Master Sheet & checking Unicommerce boundary...',
    currentSkuIndex: 0,
    totalSkus: 0,
    stepStates: {
      sheet_read: 'active',
      image_automation: 'pending',
      shopify_push: 'pending',
      automated_qa: 'pending',
      go_live: 'pending',
    },
  };
}

function buildStepStatesForActive(
  activeStep: PipelineProgressStepId
): PipelineProgress['stepStates'] {
  const order: PipelineProgressStepId[] = [
    'sheet_read',
    'image_automation',
    'shopify_push',
    'automated_qa',
    'go_live',
  ];
  const idx = order.indexOf(activeStep);
  const states = {} as PipelineProgress['stepStates'];
  for (let i = 0; i < order.length; i++) {
    states[order[i]] = i < idx ? 'done' : i === idx ? 'active' : 'pending';
  }
  return states;
}

export function startAutomationPipelineAsync(options?: {
  triggeredBy?: string;
  onlySkus?: string[];
  brandId?: string;
  skipImageProcessing?: boolean;
}): PipelineRunRecord {
  if (isPipelineRunning) {
    const activeRun = stateStore.getPipelineRuns().find((r) => r.status === 'running');
    if (activeRun) return activeRun;
    throw new Error('An automation pipeline run is already in progress. Please wait for it to finish.');
  }

  const runId = uuid();
  const activeMode = stateStore.getStoreConnection().mode;
  const run: PipelineRunRecord = {
    id: runId,
    mode: activeMode,
    triggeredBy: options?.triggeredBy || 'Manual Trigger',
    startedAt: new Date().toISOString(),
    status: 'running',
    progress: createInitialProgress(),
    summary: {
      scanned: 0,
      eligibleForUpload: 0,
      priceUpdatesCompleted: 0,
      imagesProcessed: 0,
      imagesFailed: 0,
      pushedDrafts: 0,
      qaPassedAndWentLive: 0,
      qaRejectedNotToTake: 0,
    },
    results: [],
    logs: [],
    slackNotifications: [],
  };

  isPipelineRunning = true;
  stateStore.addPipelineRun(run);

  // Run asynchronously in the background so UI gets real-time step-by-step progress!
  setImmediate(() => {
    void executePipelineRun(run, options).catch((err) => {
      console.error('Background pipeline execution error:', err);
    });
  });

  return run;
}

export async function runAutomationPipeline(options?: {
  triggeredBy?: string;
  onlySkus?: string[];
  brandId?: string;
  skipImageProcessing?: boolean;
  cleanupImages?: boolean;
}): Promise<PipelineRunRecord> {
  if (isPipelineRunning) {
    throw new Error('An automation pipeline run is already in progress. Please wait for it to finish.');
  }

  isPipelineRunning = true;
  const runId = uuid();
  const activeMode = stateStore.getStoreConnection().mode;

  const run: PipelineRunRecord = {
    id: runId,
    mode: activeMode,
    triggeredBy: options?.triggeredBy || 'Manual Trigger',
    startedAt: new Date().toISOString(),
    status: 'running',
    progress: createInitialProgress(),
    summary: {
      scanned: 0,
      eligibleForUpload: 0,
      priceUpdatesCompleted: 0,
      imagesProcessed: 0,
      imagesFailed: 0,
      pushedDrafts: 0,
      qaPassedAndWentLive: 0,
      qaRejectedNotToTake: 0,
    },
    results: [],
    logs: [],
    slackNotifications: [],
  };

  stateStore.addPipelineRun(run);
  return executePipelineRun(run, options);
}

async function executePipelineRun(
  run: PipelineRunRecord,
  options?: {
    triggeredBy?: string;
    onlySkus?: string[];
    brandId?: string;
    skipImageProcessing?: boolean;
    cleanupImages?: boolean;
  }
): Promise<PipelineRunRecord> {
  const runId = run.id;
  const logs = run.logs;
  const activeMode = run.mode;

  const log = (
    stage: PipelineStepLog['stage'],
    level: PipelineStepLog['level'],
    message: string,
    sku?: string,
    details?: Record<string, unknown>
  ) => {
    logs.push({
      timestamp: new Date().toISOString(),
      sku,
      stage,
      level,
      message,
      details,
    });
  };

  const updateProgress = (
    step: PipelineProgressStepId,
    label: string,
    skuIdx: number,
    totalSkus: number,
    subStepFraction: number, // 0..1 within current SKU
    row?: MasterSheetRow
  ) => {
    const basePct = 10;
    const workPct =
      totalSkus > 0
        ? Math.round(basePct + ((skuIdx + subStepFraction) / totalSkus) * 85)
        : 10;
    run.progress = {
      percent: Math.min(96, Math.max(5, workPct)),
      currentStep: step,
      currentStepLabel: label,
      currentSku: row?.sku,
      currentSkuTitle: row?.title,
      currentSkuIndex: totalSkus > 0 ? Math.min(totalSkus, skuIdx + 1) : 0,
      totalSkus,
      stepStates: buildStepStatesForActive(step),
    };
  };

  try {
    const scopeLabel =
      options?.brandId && options.brandId !== 'ALL'
        ? stateStore.getBrandById(options.brandId)?.name || options.brandId
        : `All ${stateStore.getBrands().filter((b) => b.enabled).length} Brand Master Sheets`;
    log('scan', 'info', `Scanning ${scopeLabel} (Mode: ${activeMode.toUpperCase()})...`);
    const allRows = await readMasterSheet(options?.brandId);
    run.summary.scanned = allRows.length;

    const onlySkuSet = options?.onlySkus?.length
      ? new Set(options.onlySkus.map((s) => s.toLowerCase()))
      : null;

    const eligibleRows: MasterSheetRow[] = allRows.filter((r) => {
      if (onlySkuSet) {
        return onlySkuSet.has(r.sku.toLowerCase());
      }
      return (
        r.automationStatus === 'Upload' ||
        r.automationStatus === 'Image Upload' ||
        r.automationStatus === 'Price Update'
      );
    });

    run.summary.eligibleForUpload = eligibleRows.length;
    log(
      'scan',
      'info',
      `Found ${eligibleRows.length} SKU(s) queued (${eligibleRows.filter((r) => r.automationStatus === 'Upload').length} Upload, ${eligibleRows.filter((r) => r.automationStatus === 'Image Upload').length} Image Upload, ${eligibleRows.filter((r) => r.automationStatus === 'Price Update').length} Price Update) out of ${allRows.length} total rows.`
    );

    updateProgress(
      'sheet_read',
      `Step 1/5: Queued ${eligibleRows.length} SKU(s) — loading Shopify catalog index...`,
      0,
      eligibleRows.length,
      0.02
    );

    const existingCatalog = await listShopifyProducts();
    const upsertCatalogProduct = (product: ShopifyProductRecord | null) => {
      if (!product) return;
      const idx = existingCatalog.findIndex((p) => p.id === product.id);
      if (idx >= 0) {
        existingCatalog[idx] = product;
      } else {
        existingCatalog.unshift(product);
      }
    };
    const imageConfig = stateStore.getImageConfig();
    const qaConfig = stateStore.getQAConfig();

    const liveSuccessResults: SKUExecutionResult[] = [];
    const rejectedReports: QAReport[] = [];

    updateProgress(
      'sheet_read',
      `Step 1/5: Queued ${eligibleRows.length} SKU(s) for automation (${scopeLabel})`,
      0,
      eligibleRows.length,
      0.05
    );

    const priceRows = eligibleRows.filter((r) => r.automationStatus === 'Price Update');
    const imageOnlyRows = eligibleRows.filter((r) => r.automationStatus === 'Image Upload');
    const uploadRows = eligibleRows.filter(
      (r) => r.automationStatus !== 'Price Update' && r.automationStatus !== 'Image Upload'
    );

    // Group Upload rows by productGroupKey / handle so multi-variant products are created together!
    const uploadGroupsMap = new Map<string, MasterSheetRow[]>();
    for (const r of uploadRows) {
      const key = `${r.brandId}::${(r.productGroupKey || r.handle || r.sku).toLowerCase()}`;
      const list = uploadGroupsMap.get(key) || [];
      list.push(r);
      uploadGroupsMap.set(key, list);
    }
    const uploadGroups = Array.from(uploadGroupsMap.values());
    let processedCounter = 0;

    // ------------------------------------------------------------------------
    // FAST-TRACK BRANCH: "Price Update" (Updates ONLY Price & MRP on Shopify)
    // ------------------------------------------------------------------------
    for (let pIdx = 0; pIdx < priceRows.length; pIdx++) {
      const row = priceRows[pIdx];
      const skuIdx = processedCounter++;
      const skuStart = Date.now();

      updateProgress(
        'shopify_push',
        `Price Update Fast-Track (${skuIdx + 1}/${eligibleRows.length}): Updating MRP & LP for ${row.sku}`,
        skuIdx,
        eligibleRows.length,
        0.4,
        row
      );
      log(
        'shopify_draft_push',
        'info',
        `[Price Update Fast-Track] Updating ONLY Selling Price (${row.price}) & MRP (${row.compareAtPrice ?? 'none'}) for existing SKU ${row.sku} (skipping images & inventory)...`,
        row.sku
      );

      let updatedProduct: ShopifyProductRecord | null = null;
      let priceErr: string | undefined;
      let oldPrice = '';

      const validBeforePush =
        Number.isFinite(Number(row.price)) &&
        Number(row.price) > 0 &&
        !row.rawPriceInvalidNote &&
        (!row.compareAtPrice || Number(row.compareAtPrice) >= Number(row.price));

      if (validBeforePush) {
        try {
          const res = await updateShopifyVariantPricingOnly(row);
          updatedProduct = res.product;
          oldPrice = res.oldPrice;
        } catch (err) {
          priceErr = err instanceof Error ? err.message : 'Price update failed';
        }
      }

      const priceQa = runAutomatedPriceUpdateQA({
        runId,
        sheetRow: row,
        shopifyProduct: updatedProduct,
        qaConfig,
        updateError: priceErr,
      });

      let finalStatus: SKUExecutionResult['finalStatus'] = 'Not to take';
      const finalProductStatus: SKUExecutionResult['productStatus'] =
        updatedProduct?.status === 'ACTIVE' ? 'Active' : updatedProduct ? 'Draft' : row.productStatus;
      const finalUrl =
        updatedProduct?.onlineStoreUrl || updatedProduct?.onlineStorePreviewUrl || row.productUrl;

      if (priceQa.passed && updatedProduct && updatedProduct.status !== 'ACTIVE') {
        // Price Update never activates a product. A Draft keeps its row note (e.g. "Kept in Draft
        // (client request)") and is not marked GO live, so nobody reads it as live.
        finalStatus = 'Not to take';
        run.summary.priceUpdatesCompleted += 1;
        const draftNote = `Price updated to ${Number(row.price).toFixed(2)} (MRP ${row.compareAtPrice ?? '—'}); product is still Draft, not activated.`;
        await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
          automationStatus: 'Not to take',
          productStatus: 'Draft',
          reason: [row.reason?.trim(), draftNote].filter(Boolean).join(' | '),
          shopifyProductId: updatedProduct.id,
        });
        log('go_live', 'success', `[Price Update] ${row.sku} (Draft) ${draftNote}`, row.sku);
      } else if (priceQa.passed && updatedProduct) {
        finalStatus = 'GO live';
        run.summary.priceUpdatesCompleted += 1;
        run.summary.qaPassedAndWentLive += 1;

        await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
          automationStatus: 'GO live',
          productStatus: finalProductStatus || 'Active',
          productUrl: finalUrl,
          reason: '',
          shopifyProductId: updatedProduct.id,
        });

        log(
          'go_live',
          'success',
          `[Price Update QA PASSED] ${row.sku} price updated ${oldPrice || '?'} → ${Number(row.price).toFixed(2)} (MRP: ${row.compareAtPrice ?? '—'}). Verified live!`,
          row.sku
        );
      } else {
        await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
          automationStatus: 'Not to take',
          reason: priceQa.summaryReason,
        });
        run.summary.qaRejectedNotToTake += 1;
        rejectedReports.push(priceQa);
        log(
          'rejection_log',
          'warn',
          `[Price Update QA BLOCKED] ${row.sku} → Not to take. Reason: ${priceQa.summaryReason}`,
          row.sku
        );
      }

      stateStore.addQAReport(priceQa, false);
      const execResult: SKUExecutionResult = {
        brandId: row.brandId,
        brandName: row.brandName,
        sku: row.sku,
        rowNumber: row.rowNumber,
        title: updatedProduct?.title || row.title,
        initialStatus: row.automationStatus,
        finalStatus,
        productStatus: finalProductStatus,
        shopifyProductId: updatedProduct?.id,
        productUrl: finalUrl,
        images: [],
        qaReport: priceQa,
        reason: priceQa.summaryReason,
        durationMs: Date.now() - skuStart,
      };
      run.results.push(execResult);
      if (finalStatus === 'GO live') liveSuccessResults.push(execResult);
      stateStore.updatePipelineRun(run);
    }

    // ------------------------------------------------------------------------
    // FAST-TRACK BRANCH: "Image Upload" (Uploads ONLY Images + custom.gallery, NO content overwrite)
    // ------------------------------------------------------------------------
    for (let iIdx = 0; iIdx < imageOnlyRows.length; iIdx++) {
      const row = imageOnlyRows[iIdx];
      const skuIdx = processedCounter++;
      const skuStart = Date.now();
      const skipProcessing = Boolean(options?.skipImageProcessing);

      updateProgress(
        'image_automation',
        `Image Upload (${skuIdx + 1}/${eligibleRows.length}): Fetching Drive images for ${row.sku}`,
        skuIdx,
        eligibleRows.length,
        0.25,
        row
      );
      log(
        'image_automation',
        'info',
        `[Image Upload Only] Uploading ONLY Drive images for existing SKU ${row.sku} (skipping content/title/metafield overwrite)...`,
        row.sku
      );

      // Re-running "Image Upload" must not attach the same Drive images twice: if the SKU
      // already has its images on Shopify, skip the download and only sync/re-check/activate.
      let existingImageCount = 0;
      try {
        existingImageCount = await getExistingSkuImageCount(row);
      } catch (err) {
        log(
          'image_automation',
          'warn',
          `Could not check existing Shopify images for ${row.sku} (${err instanceof Error ? err.message : 'unknown error'}); uploading Drive images.`,
          row.sku
        );
      }
      const imagesAlreadyAttached = existingImageCount > 0;
      if (imagesAlreadyAttached) {
        log(
          'image_automation',
          'info',
          `${row.sku} already has ${existingImageCount} image(s) on Shopify — skipping image re-upload; re-checking draft data & QA only.`,
          row.sku
        );
      }

      let processedImages: ProcessedImageResult[] = [];
      if (row.imageSources.length > 0 && !imagesAlreadyAttached) {
        processedImages = await processProductImages({
          row,
          normalizedTitle: row.title,
          normalizedHandle: row.handle || row.sku.toLowerCase(),
          config: imageConfig,
          skipImageProcessing: skipProcessing,
        });
        run.summary.imagesProcessed += processedImages.filter((i) => i.status === 'processed').length;
        run.summary.imagesFailed += processedImages.filter((i) => i.status === 'failed').length;
      }

      updateProgress(
        'shopify_push',
        `Image Upload (${skuIdx + 1}/${eligibleRows.length}): Attaching images to Shopify product for ${row.sku}`,
        skuIdx,
        eligibleRows.length,
        0.55,
        row
      );

      let updatedProduct: ShopifyProductRecord | null = null;
      let imgUploadErr: string | undefined;
      try {
        updatedProduct = await uploadImagesOnlyToExistingShopifyProduct({
          row,
          processedImages,
        });
      } catch (err) {
        imgUploadErr = err instanceof Error ? err.message : 'Image upload failed';
        log('shopify_draft_push', 'error', `Image-only upload failed: ${imgUploadErr}`, row.sku);
      }

      // Draft products take price (and an empty description) from the Master Sheet.
      if (updatedProduct && !imgUploadErr) {
        try {
          const syncNotes = await syncDraftProductFromSheet(row, updatedProduct);
          for (const note of syncNotes) log('shopify_draft_push', 'info', `${row.sku}: ${note}`, row.sku);
          if (syncNotes.length > 0) {
            updatedProduct = (await getShopifyProductById(updatedProduct.id)) || updatedProduct;
          }
        } catch (err) {
          imgUploadErr = err instanceof Error ? err.message : 'Draft sync from Master Sheet failed';
          log('shopify_draft_push', 'error', `Draft sync failed: ${imgUploadErr}`, row.sku);
        }
      }

      upsertCatalogProduct(updatedProduct);
      const qaReport = await runAutomatedQA({
        runId,
        sheetRow: row,
        shopifyProduct: updatedProduct,
        processedImages,
        allCatalogProducts: existingCatalog,
        qaConfig,
        uploadError: imgUploadErr,
        imagesAlreadyAttached,
      });

      let finalStatus: SKUExecutionResult['finalStatus'] = 'Not to take';
      let finalProductStatus: SKUExecutionResult['productStatus'] =
        updatedProduct?.status === 'ACTIVE' ? 'Active' : updatedProduct ? 'Draft' : row.productStatus;
      let finalUrl =
        updatedProduct?.onlineStoreUrl || updatedProduct?.onlineStorePreviewUrl || row.productUrl;

      if (qaReport.passed && updatedProduct) {
        try {
          const liveProduct = await activateAndPublishShopifyProduct(updatedProduct.id);
          finalStatus = 'GO live';
          finalProductStatus = 'Active';
          finalUrl =
            liveProduct.onlineStoreUrl || liveProduct.onlineStorePreviewUrl || finalUrl;
          qaReport.liveUrl = finalUrl;
          run.summary.qaPassedAndWentLive += 1;

          await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
            automationStatus: 'GO live',
            productStatus: 'Active',
            productUrl: finalUrl,
            reason: '',
            shopifyProductId: liveProduct.id,
          });
          log(
            'go_live',
            'success',
            `[Image Upload QA PASSED] ${row.sku} images attached & published LIVE: ${finalUrl}`,
            row.sku
          );
        } catch (pubErr) {
          const pubMsg = pubErr instanceof Error ? pubErr.message : 'Publish failed';
          qaReport.passed = false;
          qaReport.decision = 'Not to take';
          qaReport.summaryReason = `1) [SHOPIFY_PUBLISH_FAILED] Images uploaded, but publish failed: ${pubMsg}`;
          await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
            automationStatus: 'Not to take',
            productStatus: 'Draft',
            productUrl: finalUrl,
            reason: qaReport.summaryReason,
          });
          run.summary.qaRejectedNotToTake += 1;
          rejectedReports.push(qaReport);
        }
      } else {
        await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
          automationStatus: 'Not to take',
          productStatus: updatedProduct ? 'Draft' : row.productStatus,
          productUrl: finalUrl,
          reason: qaReport.summaryReason,
        });
        run.summary.qaRejectedNotToTake += 1;
        rejectedReports.push(qaReport);
        log(
          'rejection_log',
          'warn',
          `[Image Upload QA BLOCKED] ${row.sku} → Not to take. Reason: ${qaReport.summaryReason}`,
          row.sku
        );
      }

      stateStore.addQAReport(qaReport, false);
      if (options?.cleanupImages || process.env.CLEANUP_PROCESSED_IMAGES === 'true') {
        for (const img of processedImages) {
          if (img.localPath) fs.rmSync(img.localPath, { force: true });
        }
      }
      const execResult: SKUExecutionResult = {
        brandId: row.brandId,
        brandName: row.brandName,
        sku: row.sku,
        rowNumber: row.rowNumber,
        title: updatedProduct?.title || row.title,
        initialStatus: row.automationStatus,
        finalStatus,
        productStatus: finalProductStatus,
        shopifyProductId: updatedProduct?.id,
        productUrl: finalUrl,
        images: processedImages,
        qaReport,
        reason: finalStatus === 'GO live' ? '' : qaReport.summaryReason,
        durationMs: Date.now() - skuStart,
      };
      run.results.push(execResult);
      if (finalStatus === 'GO live') liveSuccessResults.push(execResult);
      stateStore.updatePipelineRun(run);
    }

    // ------------------------------------------------------------------------
    // FULL PRODUCT GROUP UPLOAD BRANCH (Multi-Variant + Metafields + Drive Images)
    // ------------------------------------------------------------------------
    for (const groupRows of uploadGroups) {
      const primaryRow = groupRows[0];
      const groupStart = Date.now();
      const groupBaseIdx = processedCounter;
      processedCounter += groupRows.length;

      log(
        'boundary_check',
        'info',
        `Starting upload automation for [${primaryRow.brandName}] ${primaryRow.title} (${groupRows.length} variant SKU(s): ${groupRows.map((r) => r.sku).join(', ')}) — verifying Unicommerce read-only inventory boundary.`,
        primaryRow.sku
      );

      // Step 3A: AI Normalization for the Product Group
      updateProgress(
        'image_automation',
        `Step 2/5 (${groupBaseIdx + 1}/${eligibleRows.length}): Normalizing product & processing Drive images for ${primaryRow.sku}`,
        groupBaseIdx,
        eligibleRows.length,
        0.18,
        primaryRow
      );
      const normalized = await normalizeProductWithClaude(primaryRow, existingCatalog);
      log(
        'ai_normalize',
        'info',
        `Normalized title="${normalized.title}", handle="${normalized.handle}", type="${normalized.productType}", templateSuffix="${normalized.templateSuffix || 'default'}" (${normalized.aiPowered ? 'Claude AI' : 'Standardizer'}).`,
        primaryRow.sku
      );

      // Step 3B: Automated Image Processing from Google Drive / Source for each variant SKU
      const skipProcessing = Boolean(options?.skipImageProcessing);
      const processedImagesBySku = new Map<string, ProcessedImageResult[]>();

      for (const row of groupRows) {
        if (row.imageSources.length > 0) {
          log(
            'image_automation',
            'info',
            skipProcessing
              ? `Fetching pre-processed images as-is from Drive/source for ${row.sku}...`
              : `Downloading & processing ${row.imageSources.length} image(s) for ${row.sku} (${imageConfig.targetWidth}x${imageConfig.targetHeight} ${imageConfig.outputFormat.toUpperCase()})...`,
            row.sku
          );
          const imgs = await processProductImages({
            row,
            normalizedTitle: normalized.title,
            normalizedHandle: normalized.handle,
            config: imageConfig,
            skipImageProcessing: skipProcessing,
          });
          processedImagesBySku.set(row.sku, imgs);

          const okCount = imgs.filter((i) => i.status === 'processed').length;
          const failCount = imgs.filter((i) => i.status === 'failed').length;
          run.summary.imagesProcessed += okCount;
          run.summary.imagesFailed += failCount;

          log(
            'image_automation',
            failCount > 0 ? 'warn' : 'success',
            `Image pipeline finished for ${row.sku}: ${okCount} ready, ${failCount} failed.`,
            row.sku
          );
        } else {
          processedImagesBySku.set(row.sku, []);
          log(
            'image_automation',
            'warn',
            `No image links found in Master Sheet for ${row.sku}. Will be flagged during Automated QA.`,
            row.sku
          );
        }
      }

      // Step 4: Push Draft Product + Variants + Metafields FIRST, then Images + custom.gallery + Collections
      updateProgress(
        'shopify_push',
        `Step 3/5 (${groupBaseIdx + 1}/${eligibleRows.length}): Uploading Draft data, variants, metafields & Drive images to Shopify for ${normalized.handle}`,
        groupBaseIdx,
        eligibleRows.length,
        0.48,
        primaryRow
      );
      let shopifyDraft: ShopifyProductRecord | null = null;
      let uploadError: string | undefined;

      try {
        shopifyDraft = await createOrUpdateShopifyProductGroupDraft({
          groupRows,
          normalized,
          processedImagesBySku,
        });
        run.summary.pushedDrafts += 1;

        for (const row of groupRows) {
          const matchedVariant = shopifyDraft.variants.find(
            (v) => v.sku.toLowerCase() === row.sku.toLowerCase()
          );
          await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
            automationStatus: 'Uploaded',
            productStatus: 'Draft',
            productUrl: shopifyDraft.onlineStorePreviewUrl,
            shopifyProductId: shopifyDraft.id,
            shopifyVariantId: matchedVariant?.id || shopifyDraft.variants[0]?.id,
          });
        }

        log(
          'shopify_draft_push',
          'success',
          `Pushed Draft product (${shopifyDraft.id}) with ${shopifyDraft.variants.length} variant(s) and ${shopifyDraft.images.length} image(s). Sheet updated to Uploaded (Draft).`,
          primaryRow.sku
        );
        log(
          'url_gen',
          'success',
          `Generated preview Product URL: ${shopifyDraft.onlineStorePreviewUrl}`,
          primaryRow.sku
        );
      } catch (err) {
        uploadError = err instanceof Error ? err.message : 'Shopify draft push failed';
        log('shopify_draft_push', 'error', `Draft push error: ${uploadError}`, primaryRow.sku);
      }

      // Refetch product from Shopify to guarantee QA inspects actual persisted Shopify state
      const fetchedForQA = shopifyDraft
        ? (await getShopifyProductById(shopifyDraft.id)) || shopifyDraft
        : null;

      // Step 6-8: Automated AI QA — Compare ALL Content, Variants, Metafields, Pricing, Images, URL vs Sheet
      updateProgress(
        'automated_qa',
        `Step 4/5 (${groupBaseIdx + 1}/${eligibleRows.length}): Running Automated AI QA for ${normalized.handle}`,
        groupBaseIdx,
        eligibleRows.length,
        0.74,
        primaryRow
      );

      upsertCatalogProduct(fetchedForQA);
      const groupQaReports: QAReport[] = [];
      for (const row of groupRows) {
        const qaReport = await runAutomatedQA({
          runId,
          sheetRow: row,
          shopifyProduct: fetchedForQA,
          processedImages: processedImagesBySku.get(row.sku) || [],
          allCatalogProducts: existingCatalog,
          qaConfig,
          uploadError,
        });
        groupQaReports.push(qaReport);
      }

      const allPassed = groupQaReports.every((r) => r.passed) && Boolean(shopifyDraft);
      let finalGroupStatus: SKUExecutionResult['finalStatus'] = 'Not to take';
      let finalProductStatus: SKUExecutionResult['productStatus'] = shopifyDraft ? 'Draft' : '';
      let finalUrl = shopifyDraft?.onlineStorePreviewUrl || '';

      if (allPassed && shopifyDraft) {
        updateProgress(
          'go_live',
          `Step 5/5 (${groupBaseIdx + 1}/${eligibleRows.length}): QA PASSED! Publishing ${normalized.handle} GO LIVE...`,
          groupBaseIdx,
          eligibleRows.length,
          0.9,
          primaryRow
        );
        try {
          const liveProduct = await activateAndPublishShopifyProduct(shopifyDraft.id);
          const storefrontBase = (
            stateStore.getStoreConnection().shopifyStorefrontUrl || ''
          ).replace(/\/$/, '');
          finalGroupStatus = 'GO live';
          finalProductStatus = 'Active';
          finalUrl =
            liveProduct.onlineStoreUrl ||
            (storefrontBase && liveProduct.handle
              ? `${storefrontBase}/products/${liveProduct.handle}`
              : liveProduct.onlineStorePreviewUrl);

          for (let i = 0; i < groupRows.length; i++) {
            const row = groupRows[i];
            const qaReport = groupQaReports[i];
            qaReport.liveUrl = finalUrl;
            await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
              automationStatus: 'GO live',
              productStatus: 'Active',
              productUrl: finalUrl,
              reason: '',
              shopifyProductId: liveProduct.id,
            });
            run.summary.qaPassedAndWentLive += 1;
          }

          log(
            'go_live',
            'success',
            `Automated QA PASSED! Activated & published LIVE (${groupRows.length} variant(s)): ${finalUrl}`,
            primaryRow.sku
          );
        } catch (pubErr) {
          const pubMsg = pubErr instanceof Error ? pubErr.message : 'Publish failed';
          for (let i = 0; i < groupRows.length; i++) {
            const row = groupRows[i];
            const qaReport = groupQaReports[i];
            qaReport.passed = false;
            qaReport.decision = 'Not to take';
            qaReport.reasonCodes.push('SHOPIFY_PUBLISH_FAILED');
            qaReport.summaryReason = `1) [SHOPIFY_PUBLISH_FAILED] QA passed, but Online Store publish failed: ${pubMsg}`;
            await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
              automationStatus: 'Not to take',
              productStatus: 'Draft',
              reason: qaReport.summaryReason,
            });
            run.summary.qaRejectedNotToTake += 1;
            rejectedReports.push(qaReport);
          }
          log('rejection_log', 'error', `Go-Live publish error: ${pubMsg}`, primaryRow.sku);
        }
      } else {
        for (let i = 0; i < groupRows.length; i++) {
          const row = groupRows[i];
          const qaReport = groupQaReports[i];
          const reason =
            qaReport.summaryReason ||
            groupQaReports.find((r) => r.summaryReason)?.summaryReason ||
            'Blocked by Automated QA';
          await updateMasterSheetControlColumns(row.brandId, row.rowNumber, {
            automationStatus: 'Not to take',
            productStatus: shopifyDraft ? 'Draft' : '',
            productUrl: finalUrl,
            reason,
          });
          run.summary.qaRejectedNotToTake += 1;
          rejectedReports.push(qaReport);
        }
        log(
          'rejection_log',
          'warn',
          `Automated QA BLOCKED Go Live for ${normalized.handle} -> Marked "Not to take" (Draft).`,
          primaryRow.sku
        );
      }

      for (let i = 0; i < groupRows.length; i++) {
        const row = groupRows[i];
        const qaReport = groupQaReports[i];
        stateStore.addQAReport(qaReport, false);
        if (options?.cleanupImages || process.env.CLEANUP_PROCESSED_IMAGES === 'true') {
          for (const img of processedImagesBySku.get(row.sku) || []) {
            if (img.localPath) fs.rmSync(img.localPath, { force: true });
          }
        }
        const execResult: SKUExecutionResult = {
          brandId: row.brandId,
          brandName: row.brandName,
          sku: row.sku,
          rowNumber: row.rowNumber,
          title: normalized.title,
          initialStatus: row.automationStatus,
          finalStatus: finalGroupStatus,
          productStatus: finalProductStatus,
          shopifyProductId: shopifyDraft?.id,
          productUrl: finalUrl,
          normalized,
          images: processedImagesBySku.get(row.sku) || [],
          qaReport,
          reason: finalGroupStatus === 'GO live' ? '' : qaReport.summaryReason,
          durationMs: Date.now() - groupStart,
        };
        run.results.push(execResult);
        if (finalGroupStatus === 'GO live') liveSuccessResults.push(execResult);
      }
      stateStore.updatePipelineRun(run);
    }

    // Step 8B & 9: Automated Slack Go-Live Alert & Unpublished SKU Exception Report
    if (liveSuccessResults.length > 0) {
      const goLiveNotif = await sendGoLiveSlackNotification(liveSuccessResults);
      if (goLiveNotif) {
        run.slackNotifications.push(goLiveNotif);
        log(
          'slack_notify',
          'success',
          `Sent Go-Live Slack alert to ${goLiveNotif.channel} for ${liveSuccessResults.length} published SKU(s) (${goLiveNotif.mode}).`
        );
      }
    }

    if (rejectedReports.length > 0) {
      const excNotif = await sendExceptionReportSlackNotification(rejectedReports);
      if (excNotif) {
        run.slackNotifications.push(excNotif);
        log(
          'exception_report',
          'warn',
          `Generated & dispatched Unpublished SKU Exception Report to ${excNotif.channel} for ${rejectedReports.length} blocked SKU(s) (${excNotif.mode}).`
        );
      }
    }

    run.status = 'completed';
    run.completedAt = new Date().toISOString();
    run.progress = {
      percent: 100,
      currentStep: 'complete',
      currentStepLabel:
        eligibleRows.length === 0
          ? 'No rows were queued as "Upload" or "Price Update".'
          : `Completed! ${run.summary.qaPassedAndWentLive} GO live, ${run.summary.qaRejectedNotToTake} blocked (Not to take).`,
      currentSkuIndex: eligibleRows.length,
      totalSkus: eligibleRows.length,
      stepStates: {
        sheet_read: 'done',
        image_automation: 'done',
        shopify_push: 'done',
        automated_qa: 'done',
        go_live: 'done',
      },
    };
    stateStore.updatePipelineRun(run);
    return run;
  } catch (err) {
    run.status = 'failed';
    run.completedAt = new Date().toISOString();
    if (run.progress) {
      run.progress.currentStepLabel = `Error: ${err instanceof Error ? err.message : 'Unknown error'}`;
      if (run.progress.currentStep !== 'complete') {
        run.progress.stepStates[run.progress.currentStep] = 'error';
      }
    }
    log(
      'scan',
      'error',
      `Pipeline aborted with fatal error: ${err instanceof Error ? err.message : 'Unknown error'}`
    );
    stateStore.updatePipelineRun(run);
    throw err;
  } finally {
    isPipelineRunning = false;
  }
}
