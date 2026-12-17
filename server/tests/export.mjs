import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import jwt from 'jsonwebtoken';
import ExcelJS from 'exceljs';
import { env } from '../../dist/server/config/env.js';

const dir = mkdtempSync(path.join(tmpdir(), 'export-test-'));
Object.assign(env, {
  runtimeDir: dir, processedImagesDir: dir, automationMode: 'simulation',
  jwtSecret: 'local-test', shopifyAdminAccessToken: '', anthropicApiKey: '',
  googleServiceAccountJson: '', slackWebhookUrl: '', msGraphClientSecret: '',
});
let server;
try {
  const { stateStore } = await import('../../dist/server/store/stateStore.js');
  const { default: router } = await import('../../dist/server/routes/api.js');
  assert.equal(stateStore.getStoreConnection().mode, 'simulation');
  const products = Array.from({ length: 124 }, (_, i) => ({
    id: String(i), title: 'Item' + i, vendor: i === 1 ? 'Other' : 'VIP',
    images: [], tags: [], seo: {}, variants: [{ sku: 'SKU' + i, price: '99' }],
    metafields: [{ namespace: 'custom', key: 'test', value: 'value' }],
  }));
  stateStore.getShopifyProducts = () => products;
  const expected = products.filter(p => p.vendor === 'VIP').map(p => p.variants[0].sku);
  const token = jwt.sign({ id: stateStore.getUsers()[0].id }, env.jwtSecret);
  server = express().use(express.json()).use(router).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/export/';
  async function request(url, body, status = 200) {
    const res = await fetch(base + url, {
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    });
    assert.equal(res.status, status, url);
    return res;
  }
  const get = async url => (await request(url)).json();
  const saved = await request('presets', {
    name: 'SKU test', entity: 'products', columns: ['variantSku', 'title'],
  });
  const { preset } = await saved.json();
  const { presets } = await get('presets');
  assert(presets.some(p => p.id === preset.id));
  for (const p of presets) {
    await request(p.entity + '/download', { columns: p.columns, format: 'json' });
  }
  console.log(presets.length, 'built-in and saved templates accepted');
  const preview = 'products/preview?vendor=VIP';
  const pages = [];
  for (const page of [1, 2, 3]) {
    const data = await get(preview + '&pageSize=50&page=' + page);
    assert.equal(data.filteredCount, 123);
    assert.equal(data.totalUnfilteredCount, 124);
    assert.equal(data.rows.length, page === 3 ? 23 : 50);
    pages.push(...data.rows.map(row => row.variantSku));
  }
  assert.deepEqual(pages, expected);
  assert.equal((await get(preview)).rows.length, 123);
  assert.equal((await get(preview + '&page=99&pageSize=25')).page, 5);
  assert.equal((await get(preview + '&search=nothing&page=3')).page, 1);
  await request(preview + '&pageSize=999', undefined, 400);
  for (const entity of ['products', 'variants', 'collections', 'images', 'metafields']) {
    const data = await get(entity + '/preview?pageSize=25');
    assert.equal(data.rows.length, Math.min(25, data.filteredCount));
  }
  const columns = ['variantSku', 'title'];
  const filters = { vendor: 'VIP' };
  for (const format of ['csv', 'json', 'xlsx']) {
    const res = await request('products/download', { columns, filters, format });
    let records;
    if (format === 'json') {
      const json = await res.json();
      assert.deepEqual(Object.keys(json[0]), columns);
      records = json.map(row => Object.values(row));
    } else {
      if (format === 'csv') {
        records = (await res.text()).split('\r\n').map(line => line.split(','));
      } else {
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(Buffer.from(await res.arrayBuffer()));
        records = book.worksheets[0].getSheetValues().slice(1).map(row => row.slice(1));
      }
      assert.deepEqual(records.shift(), ['Variant SKU', 'Title']);
    }
    assert.deepEqual(records, expected.map(sku => [sku, sku.replace('SKU', 'Item')]));
    const [entry] = (await get('history')).history;
    assert.equal(entry.rowCount, 123);
    assert.equal(entry.columnCount, 2);
    assert.equal(entry.format, format);
    console.log(format, records.length, 'ordered records and history OK');
  }
  for (const invalid of [[], ['sku'], ['title', 'bad']]) {
    await request('products/download', { columns: invalid }, 400);
  }
  const backup = await request('workbook/download', { filters });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(await backup.arrayBuffer()));
  assert.equal(book.worksheets.length, 6);
  for (const index of [1, 2, 4, 5]) assert.equal(book.worksheets[index].rowCount, 124);
  stateStore.getShopifyProducts = () => Array.from({ length: 10000 }, (_, i) => ({
    ...products[0], variants: [{ sku: 'SKU' + i, price: '99' }],
  }));
  const large = await get('products/preview?pageSize=50&page=200');
  assert.equal(large.filteredCount, 10000);
  assert.equal(large.rows.length, 50);
  assert.equal(large.rows.at(-1).variantSku, 'SKU9999');
  const full = await request('products/download', { columns: ['variantSku'], format: 'json' });
  const records = await full.json();
  assert.equal(records.length, 10000);
  assert(records.every((row, i) => row.variantSku === 'SKU' + i));
  console.log('10,000 ordered rows, page 200 and complete JSON OK');
  console.log('All preview entities, page boundaries, invalid fields and six-sheet backup OK');
} finally {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
}
