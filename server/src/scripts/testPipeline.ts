import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stateStore } from '../store/stateStore.js';
import { runAutomationPipeline } from '../services/pipelineService.js';
import {
  buildExportFileBuffer,
  buildMasterMultiSheetWorkbook,
} from '../services/exportService.js';
import {
  buildUpgradedVipTemplateWorkbook,
  parseTableRowsToMasterRows,
} from '../services/sheetsService.js';

async function main() {
  console.log('🧪 Starting VIP Industries 6-Brand, Price Update & Matrixify-Pro E2E Verification...\n');

  stateStore.updateStoreConnection({ mode: 'simulation' });
  stateStore.loadSampleTestState();

  const brands = stateStore.getBrands();
  assert.equal(brands.length, 6, 'Should have all 6 VIP brands configured');
  assert.equal(brands[0].name, 'VIP');
  assert.equal(brands[1].name, 'ALFA');
  assert.equal(brands[2].name, 'Skybags');
  assert.equal(brands[3].name, 'Aristocrat');
  assert.equal(brands[4].name, 'Caprese');
  assert.equal(brands[5].name, 'Savoy Paris');

  // 1. Verify Universal VIP Sheet Parser maps real VIP/ALFA/Skybags columns natively
  const parsedSample = parseTableRowsToMasterRows({
    brand: brands[0],
    rawHeaders: [
      'Category',
      'Seller SKU',
      'Brand',
      'Product Name for PDP',
      'Nickname for PLP',
      'Colour',
      'MRP',
      'LP',
      'Mktg LP - BFS',
      'Product Description',
      'HSN Code',
      'Outer Material',
      'Automation Status',
    ],
    dataRows: [
      [
        'Luggage',
        'VEROS55LVB',
        'VIP',
        'VIP VERO STROLLY 55 360° LAVENDER BLUE',
        'VIP Vero Cabin',
        'LAVENDER BLUE',
        '5,275',
        '3500',
        '3690',
        'Scratch-resistant polycarbonate shell with smooth dual wheels.',
        '42021220',
        'Polycarbonate',
        'Price Update',
      ],
    ],
  });
  assert.equal(parsedSample.rows.length, 1);
  assert.equal(parsedSample.rows[0].sku, 'VEROS55LVB');
  assert.equal(parsedSample.rows[0].price, 3690, 'Prefers Mktg LP - BFS / Updated LP');
  assert.equal(parsedSample.rows[0].compareAtPrice, 5275, 'Parses comma-formatted MRP');
  assert.equal(parsedSample.rows[0].automationStatus, 'Price Update');
  assert.equal(parsedSample.rows[0].vipMetafields?.['custom.hsn'], '42021220');

  // 2. Verify Upgraded VIP Master Template (.xlsx) generation
  const templateBuf = await buildUpgradedVipTemplateWorkbook();
  assert.ok(templateBuf.length > 5000, 'VIP Master Template XLSX should generate cleanly');

  // 3. Run full 6-brand automation (includes Upload + Price Update fast-track + QA failures)
  const run = await runAutomationPipeline({ triggeredBy: 'VIP 6-Brand E2E Test' });
  console.log('All-6-VIP-Brands Summary:', JSON.stringify(run.summary, null, 2));

  assert.equal(run.status, 'completed');
  assert.equal(run.summary.scanned, 7, '7 seeded rows across 6 brands');
  assert.equal(run.summary.eligibleForUpload, 6, '5 Upload + 1 Price Update (Carlton Dont Upload skipped)');
  assert.equal(run.summary.priceUpdatesCompleted, 1, 'Caprese Price Update fast-track succeeded');
  assert.equal(run.summary.qaPassedAndWentLive, 4, '3 valid Uploads (VIP, ALFA, Skybags) + 1 Price Update (Caprese)');
  assert.equal(run.summary.qaRejectedNotToTake, 2, 'VIP AERSTDATS (LP=0/no img) + Aristocrat ENVOYS75OCB (TBD/low-res/MRP<LP)');

  // 4. Verify VIP Vero went live with sharp 1920x2400 WebP & VIP metafields
  const vipRes = run.results.find((r) => r.sku === 'VEROS55CPA');
  assert.ok(vipRes);
  assert.equal(vipRes.finalStatus, 'GO live');
  assert.equal(vipRes.productStatus, 'Active');
  assert.equal(vipRes.images[0].processedWidth, 1920);
  assert.ok(fs.existsSync(vipRes.images[0].localPath));

  // 5. Verify Caprese Price Update fast-track updated live Shopify price 1199 -> 799.80 without re-uploading images
  const capRes = run.results.find((r) => r.sku === 'SGAARMDBMN');
  assert.ok(capRes);
  assert.equal(capRes.finalStatus, 'GO live');
  assert.equal(capRes.images.length, 0, 'Price Update skips image re-processing');
  const updatedCap = stateStore
    .getShopifyProducts()
    .find((p) => p.variants.some((v) => v.sku === 'SGAARMDBMN'));
  assert.equal(updatedCap?.variants[0].price, '799.80', 'Shopify variant price updated accurately');

  // 6. Verify VIP AERSTDATS blocked with INVALID_PRICING + MISSING_OR_BROKEN_IMAGES
  const aeroRes = run.results.find((r) => r.sku === 'AERSTDATS');
  assert.ok(aeroRes?.qaReport?.reasonCodes.includes('INVALID_PRICING'));
  assert.ok(aeroRes?.qaReport?.reasonCodes.includes('MISSING_OR_BROKEN_IMAGES'));

  // 7. Verify Aristocrat blocked with COMPARE_AT_PRICE_INVALID + IMAGE_LOW_RESOLUTION + AI_QUALITY_GATE_FAILED
  const ariRes = run.results.find((r) => r.sku === 'ENVOYS75OCB');
  assert.ok(ariRes?.qaReport?.reasonCodes.includes('COMPARE_AT_PRICE_INVALID'));
  assert.ok(ariRes?.qaReport?.reasonCodes.includes('IMAGE_LOW_RESOLUTION'));
  assert.ok(ariRes?.qaReport?.reasonCodes.includes('AI_QUALITY_GATE_FAILED'));

  // 8. Verify Matrixify-Pro 6-sheet Master Workbook & filtered exports
  const masterWorkbook = await buildMasterMultiSheetWorkbook({ exportedBy: 'VIP E2E Test' });
  assert.ok(masterWorkbook.buffer.length > 5000);
  const prodCsv = await buildExportFileBuffer({ entity: 'products', format: 'csv' });
  assert.ok(prodCsv.buffer.toString('utf-8').includes('VEROS55CPA'));

  // Clear all test data back to 100% clean empty workspace
  stateStore.clearAllData();

  console.log('\n✅ ALL VIP 6-BRAND (INCL. SAVOY PARIS), PRICE UPDATE & EXPORT ASSERTIONS PASSED!');
}

main().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
