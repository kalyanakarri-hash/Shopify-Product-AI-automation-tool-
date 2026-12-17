// Run against dist/client. Every route is fulfilled locally or rejected.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { gzipSync } = require('node:zlib');
const brands = ['VIP', 'ALFA', 'Skybags', 'Aristocrat', 'Caprese', 'Savoy Paris'].map(
  (name, i) => ({
    id: 'b' + i,
    name,
    code: name,
    enabled: true,
    sheetTabName: name,
    defaultVendor: name,
    spreadsheetId: 'example',
    color: '#4f46e5',
    pendingUpload: 4,
    provider: 'google-sheets',
  }),
);
const rows = Array.from({ length: 600 }, (_, i) => ({
  rowNumber: i + 2,
  brandId: brands[i % 6].id,
  brandName: brands[i % 6].name,
  sku: 'TEST-' + String(i).padStart(4, '0'),
  title: 'Cabin Trolley 55 cm Blue',
  description: 'Hard luggage with four wheels',
  vendor: brands[i % 6].name,
  productType: 'HL',
  tags: [],
  price: 2899,
  compareAtPrice: 3500,
  imageSources: ['https://fixture.test/item.jpg'],
  automationStatus: [
    'Not to take',
    'Upload',
    'Image Upload',
    'Price Update',
    'Dont Upload',
    'Uploaded',
    'GO live',
  ][i % 7],
  reason: i % 7 === 0 ? 'Missing product image' : '',
  productUrl: '',
  productStatus: 'Draft',
}));
const check = {
  code: 'IMAGE',
  category: 'Images',
  name: 'Product image count',
  passed: false,
  severity: 'blocker',
  message: 'Missing product image',
};
const reports = rows.slice(0, 24).map((r, i) => ({
  ...r,
  id: 'r' + i,
  runId: 'run',
  checkedAt: '2026-12-15T07:00:00Z',
  passed: false,
  decision: 'Not to take',
  score: 65,
  checks: [check],
  blockers: [check],
  warnings: [],
  reasonCodes: ['IMAGE'],
  summaryReason: check.message,
  aiAuditNotes: 'Example QA result',
}));
const preview = {
  entity: 'products',
  columns: ['variantSku', 'title', 'vendor', 'productType', 'price', 'compareAtPrice'].map(
    (key) => ({ key, label: key }),
  ),
  rows: rows.map((r) => ({ ...r, variantSku: r.sku })),
  totalUnfilteredCount: rows.length,
  vendors: brands.map((b) => b.name),
  health: {
    totalProducts: 600,
    activeProducts: 0,
    draftProducts: 600,
    outOfStockReadOnly: 0,
    missingMediaProducts: 3,
    missingAltImages: 1,
  },
};
const api = {
  '/api/auth/me': {
    user: { name: 'Test Operator', email: 'demo@example.com', role: 'admin', id: 'test' },
  },
  '/api/system/status': {
    brands,
    stats: {
      statusCounts: { upload: 86, priceUpdate: 86, notToTake: 86, dontUpload: 86, goLive: 85 },
    },
    integrations: { mode: 'simulation', slack: { channel: 'test' }, shopify: {}, claude: {} },
    imageConfig: {
      targetWidth: 1920,
      targetHeight: 2400,
      outputFormat: 'webp',
      quality: 85,
      fitMode: 'contain',
      backgroundHex: '#ffffff',
      minSourceWidth: 800,
      minSourceHeight: 1000,
    },
    qaConfig: {
      priceTolerance: 0,
      minImagesRequired: 3,
      minDescriptionLength: 10,
      checkStorefrontUrl: true,
      requirePositiveStockReadOnly: false,
    },
  },
  '/api/sheet': { brands, rows },
  '/api/pipeline/runs': { runs: [] },
  '/api/slack/notifications': { notifications: [] },
  '/api/qa/reports': { reports },
  '/api/export/presets': { presets: [] },
  '/api/export/history': { history: [] },
  '/api/export/products/preview': preview,
  '/api/system/connection': { mode: 'simulation' },
  '/api/audit-logs': { total: 0, logs: [] },
};

const run = {
  id: 'mock',
  mode: 'simulation',
  triggeredBy: 'fixture',
  status: 'running',
  startedAt: new Date().toISOString(),
  results: [],
  logs: [],
  slackNotifications: [],
  summary: {
    scanned: 0,
    eligibleForUpload: 0,
    imagesProcessed: 0,
    imagesFailed: 0,
    pushedDrafts: 0,
    qaPassedAndWentLive: 0,
    qaRejectedNotToTake: 0,
  },
};
api['/api/auth/login'] = { user: api['/api/auth/me'].user, token: 'synthetic' };
api['/api/admin/users'] = { users: [{ ...api['/api/auth/me'].user, active: true }] };
api['/api/pipeline/run'] = { run };
api['/api/sheet/import'] = {
  brandName: 'VIP',
  importedCount: 1,
  forbiddenInventoryColumnsDetected: [],
};
api['/api/sheet/generate-from-drive'] = {};
api['/api/export/variants/preview'] = {
  ...preview,
  entity: 'variants',
  columns: [{ key: 'sku', label: 'SKU' }],
};
api['/api/shopify/sku-status'] = { results: [{ sku: 'TEST-0000', found: false }] };
reports[1].shopifyProductId = 'existing';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function verify() {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(15000);
    let releasePreview;
    const previewReady = new Promise(resolve => { releasePreview = resolve; });
    let releaseReports;
    const reportsReady = new Promise((resolve) => {
      releaseReports = resolve;
    });
    const errors = [],
      requests = [],
      writes = [],
      assets = new Set();
    let concurrent = 0,
      peak = 0,
      polls = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => {
      errors.push(d.message());
      return d.dismiss();
    });
    await page.route('**/*', async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        p = url.pathname;
      if (url.hostname !== 'fixture.test') return route.abort();
      if (p === '/' || /^\/assets\/[\w-]+\.(css|js)$/.test(p)) {
        const file = path.resolve('dist/client' + (p === '/' ? '/index.html' : p));
        if (p.endsWith('.js')) assets.add(file);
        return route.fulfill({ path: file });
      }
      if (!p.startsWith('/api/')) return route.abort();
      requests.push(p + url.search);
      if (req.method() !== 'GET')
        writes.push({
          p,
          body: req.headers()['content-type']?.includes('json')
            ? req.postDataJSON()
            : req.postData(),
        });
      if (p === '/api/pipeline/runs/mock') {
        peak = Math.max(peak, ++concurrent);
        await pause(850);
        concurrent--;
        return route.fulfill({
          json: { run: { ...run, status: ++polls === 1 ? 'running' : 'completed' } },
        });
      }
      if (p.endsWith('/download'))
        return route.fulfill({
          body: 'fixture',
          headers: { 'content-disposition': 'attachment; filename="test.xlsx"' },
        });
      if (p === '/api/qa/reports') await reportsReady;
      if (p.startsWith('/api/sheet/row/') || p === '/api/sheet/row')
        return route.fulfill({ json: {} });
      if (!api[p]) {
        errors.push('Unknown route ' + p);
        return route.abort();
      }
      if (p.endsWith('/preview')) {
        await previewReady;
        const page = Number(url.searchParams.get('page'));
        const pageSize = Number(url.searchParams.get('pageSize'));
        const data = api[p];
        return route.fulfill({ json: {
          ...data, page, pageSize, filteredCount: data.rows.length,
          rows: data.rows.slice((page - 1) * pageSize, page * pageSize),
        } });
      }
      return route.fulfill({ json: api[p] });
    });
    const btn = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
    const nav = async (name, heading) => {
      await page.locator('aside nav').getByText(name).click();
      await page.locator('main h1').filter({ hasText: heading }).waitFor();
    };
    const size = () =>
      [...assets].reduce((n, file) => n + gzipSync(fs.readFileSync(file)).length, 0);
    await page.goto('https://fixture.test/');
    await page.getByLabel('Work email').fill('demo@example.com');
    await page.getByLabel('Password', { exact: true }).fill('synthetic');
    console.log('Login JS gzip bytes', size());
    assert(size() <= 88800, 'Login exceeded its compressed JS budget');
    await btn('Sign in').click();
    await page.locator('main h1').waitFor();
    console.log('Desktop dashboard JS gzip bytes', size());
    assert(size() <= 104420, 'Dashboard exceeded its compressed JS budget');
    assert.equal(await page.getByLabel('Brand scope').inputValue(), 'ALL');
    assert.equal(await page.getByLabel('Brand scope').locator('option').count(), 7);
    releaseReports();
    await page.getByLabel('Brand scope').selectOption('b1');
    await page.getByText('Process images', { exact: true }).click();
    await btn(/Run pipeline/).click();
    await page.getByRole('progressbar').waitFor();
    assert.deepEqual(writes.at(-1).body, {
      brandId: 'b1',
      skipImageProcessing: false,
      async: true,
    });
    await nav('Admin & Audit Log', 'Admin');
    await page
      .getByText(/Automation complete/)
      .first()
      .waitFor();
    assert.equal(peak, 1);
    assert.equal(polls, 2);
    assert.equal(requests.filter((r) => r.includes('audit-logs')).length, 1);
    const auditSearch = page.waitForResponse((response) => response.url().includes('search=test'));
    await page.getByLabel('Search audit log').pressSequentially('test', { delay: 50 });
    await auditSearch;
    assert.equal(requests.filter((r) => r.includes('search=')).length, 1);
    await page.getByRole('tab', { name: /Users/ }).click();
    assert(await page.getByLabel('Role for Test Operator').isDisabled());
    await page.getByRole('tab', { name: 'My Password' }).click();
    await page.getByLabel('Current Password').waitFor();
    console.log('Run and audit checks passed');
    await nav('Brand Sheets', 'Brand Sheets');
    await btn('Dismiss').click();
    await page.locator('.sheet-grid tbody tr').first().waitFor();
    await page.locator('.sheet-grid tbody tr').last().scrollIntoViewIfNeeded();
    await page
      .locator('.sheet-grid tbody tr')
      .last()
      .getByRole('button', { name: /Run TEST/ })
      .focus();
    assert.equal(
      await page.evaluate(() => document.activeElement.getAttribute('aria-label')),
      'Run TEST-0599',
    );
    await page.locator('.sheet-grid').evaluate((el) => el.scrollTo(0, 0));
    const timings = await page.evaluate(async () => {
      const times = [];
      for (let i = 0; i < 11; i++) {
        for (const text of ['Upload (', 'All (']) {
          const button = [...document.querySelectorAll('.status-filters button')].find((b) =>
            b.innerText.startsWith(text),
          );
          await new Promise((r) => requestAnimationFrame(r));
          const start = performance.now();
          button.click();
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const count = document.querySelectorAll('.sheet-grid tbody tr:not([hidden])').length;
          if (count !== (text === 'Upload (' ? 86 : 600))
            throw new Error('Wrong row count ' + count);
          if (i && text === 'All (') times.push(Math.round(performance.now() - start));
        }
      }
      return times;
    });
    console.log(
      'Upload to All ms',
      timings,
      'median',
      timings
        .toSorted((a, b) => a - b)
        .slice(4, 6)
        .reduce((a, b) => a + b) / 2,
    );
    assert(await page.getByRole('table', { name: 'Brand sheet products' }).isVisible());
    await btn('Add Product').click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await btn('Fix / Edit TEST-0000').click();
    await page.getByRole('dialog').getByText('Cancel').click();
    await btn('Sheet tools').click();
    await page.getByRole('menuitem', { name: /Generate Sheet/ }).click();
    await page
      .getByLabel('Google Drive Processed Images Folder URL')
      .fill('https://fixture.test/folder');
    const drive = page.waitForEvent('download');
    await btn(/Generate & Download/).click();
    assert.equal((await drive).suggestedFilename(), 'Drive-MasterSheet.xlsx');
    assert.match(writes.at(-1).body, /fixture.test\/folder/);
    const file = page.waitForEvent('filechooser');
    await btn('Import CSV/XLSX').click();
    await (
      await file
    ).setFiles({
      name: 'sample.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('SKU,Title\nTEST-1,Fixture'),
    });
    await page
      .getByText(/Imported 1 row/)
      .first()
      .waitFor();
    assert.match(writes.at(-1).body, /sample.csv/);
    assert.match(writes.at(-1).body, /b0/);
    await page.getByLabel('Brand sheet', { exact: true }).selectOption('b0');
    assert.equal(await page.locator('.sheet-grid tbody tr').count(), 100);
    await page.getByLabel('Brand sheet', { exact: true }).selectOption('ALL');
    await page.getByLabel('Automation status for TEST-0000').selectOption('Dont Upload');
    await pause(180);
    assert.deepEqual(writes.at(-1), {
      p: '/api/sheet/row/b0/2/status',
      body: { automationStatus: 'Dont Upload' },
    });
    await btn('View QA Details for TEST-0000').click();
    await btn(/Reset to Upload/).click();
    const count = writes.length;
    await btn('Cancel').click();
    assert.equal(writes.length, count);
    await page.locator('button').filter({ hasText: 'TEST-0001' }).first().click();
    await btn(/Re-Check Existing/).click();
    await btn('Confirm and run QA').click();
    await pause(200);
    assert.deepEqual(writes[count], {
      p: '/api/sheet/row/b1/3/status',
      body: { automationStatus: 'Image Upload', reason: '' },
    });
    assert.deepEqual(writes[count + 1].body, { skus: ['TEST-0001'], async: true });
    console.log('Sheets and QA checks passed');
    await nav('Exporter', 'Exporter');
    await btn(/Customize Columns/).click();
    await btn('Unselect All').click();
    assert(await btn('Download Excel (.xlsx)').isDisabled());
    for (const label of ['Variant SKU', 'Title', 'Vendor']) {
      await page.getByRole('checkbox', { name: label, exact: true }).click();
    }
    assert(await btn('Refresh Live Data').isDisabled());
    releasePreview();
    const table = page.getByRole('table', { name: 'Export preview' });
    await table.getByText('TEST-0000', { exact: true }).waitFor();
    assert.equal(await table.locator('tbody tr').count(), 50);
    assert.equal(await table.locator('th').count(), 3);
    assert.equal(requests.filter((r) => r.includes('/preview')).length, 1);
    await btn('Next').click();
    await table.getByText('TEST-0050', { exact: true }).waitFor();
    await page.getByLabel('Rows per page').selectOption('100');
    await table.getByText('TEST-0000', { exact: true }).waitFor();
    assert.equal(await table.locator('tbody tr').count(), 100);
    await btn('Next').click();
    await table.getByText('TEST-0100', { exact: true }).waitFor();
    const refreshed = page.waitForResponse(r => r.url().includes('/products/preview'));
    await btn('Refresh Live Data').click();
    await refreshed;
    await page.locator('button:enabled').filter({ hasText: 'Refresh Live Data' }).waitFor();
    assert.equal(await table.locator('th').count(), 3);
    const download = page.waitForEvent('download');
    await btn('Download Excel (.xlsx)').click();
    assert.equal((await download).suggestedFilename(), 'test.xlsx');
    assert.deepEqual(
      writes.at(-1).body.columns,
      ['variantSku', 'title', 'vendor'],
    );
    await page.getByLabel('Search SKU / Title').fill('TEST');
    await page.getByText('Pricing & Discounts', { exact: true }).click();
    await page.getByRole('columnheader', { name: 'SKU', exact: true }).waitFor();
    await pause(340);
    assert.equal(requests.filter((r) => r.includes('products/preview')).length, 5);
    await page.getByLabel('SKUs to check').fill('TEST-0000');
    await btn('Check 1 SKU').click();
    await page
      .getByText(/Not in Shopify/)
      .first()
      .waitFor();
    await nav('Store & Sheet Setup', 'Setup');
    await btn(/Remove VIP brand sheet/).click();
    await btn('Cancel').click();
    await btn(/Save & Activate Connection/).click();
    await page.getByText(/credentials saved/).waitFor();
    assert.equal(writes.at(-1).p, '/api/system/connection');
    for (const secret of [
      'shopifyAdminAccessToken',
      'anthropicApiKey',
      'slackWebhookUrl',
      'googleServiceAccountJson',
      'msGraphClientSecret',
    ]) {
      assert(!(secret in writes.at(-1).body));
    }
    console.log('Exporter and settings checks passed');
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await btn('Open navigation').click();
    await page.getByRole('dialog').getByText('Automation Center').click();
    await page.locator('main h1').filter({ hasText: 'Automation Center' }).waitFor();
    await page.setViewportSize({ width: 1366, height: 768 });
    for (const role of ['ops', 'developer', 'viewer']) {
      api['/api/auth/me'].user.role = role;
      await page.reload();
      await page.locator('main h1').waitFor();
      assert.equal(await page.locator('aside nav button').count(), role === 'viewer' ? 5 : 6);
      assert.equal(await btn(/Run pipeline/).count(), role === 'viewer' ? 0 : 1);
      const before = requests.filter((r) => r === '/api/system/connection').length;
      await nav('Store & Sheet Setup', 'Setup');
      await pause(200);
      assert.equal(
        requests.filter((r) => r === '/api/system/connection').length - before,
        role === 'developer' ? 1 : 0,
      );
    }
    assert.deepEqual(errors, []);
    console.log('Responsive and permission checks passed');
    const failedPath = /\/api\/(system\/status|sheet)$/;
    await page.route(failedPath, route => route.fulfill({
      status: route.request().url().endsWith('/sheet') ? 429 : 504,
      json: { error: 'private-response-marker' },
    }));
    await page.reload();
    await page.getByText('2 connection issues detected').waitFor();
    await page.getByText('Automation Center is unavailable.').waitFor();
    assert.equal(await btn(/Retry/).count(), 0);
    const details = btn('Details');
    const panel = page.getByRole('dialog', { name: /Connection issues/ });
    await details.hover();
    await panel.waitFor();
    await page.mouse.move(1, 1);
    await panel.waitFor({ state: 'hidden' });
    await details.hover();
    await panel.waitFor();
    await details.click();
    await page.mouse.move(1, 1);
    await pause(400);
    assert(await panel.isVisible(), 'Click should pin the hover preview');
    await panel.getByText('Technical details').click();
    const diagnostics = await panel.locator('pre').innerText();
    assert.match(diagnostics, /GET \/api\/sheet .*HTTP 429/);
    assert.match(diagnostics, /GET \/api\/system\/status .*HTTP 504/);
    assert(!diagnostics.includes('private-response-marker'));
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async text => { window.copied = text; } },
      });
    });
    await btn('Copy diagnostics').click();
    assert.equal(await page.evaluate(() => window.copied), diagnostics);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 390, height: 844 });
    await details.focus();
    await page.keyboard.press('Enter');
    await panel.waitFor();
    const bounds = await panel.boundingBox();
    assert(bounds.x >= 0 && bounds.x + bounds.width <= 390);
    await btn('Close details').click();
    await page.unroute(failedPath);
    await page.reload();
    await page.locator('main h1').waitFor();
    assert.equal(await details.count(), 0);
    assert.deepEqual(errors, []);
    console.log('Connection issue checks passed');
  } finally {
    await browser.close();
  }
}
verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
