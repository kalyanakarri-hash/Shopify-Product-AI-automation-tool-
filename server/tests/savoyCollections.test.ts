import assert from 'node:assert/strict';
import test from 'node:test';
import { matchCustomCollectionHandles } from '../src/services/vipSchemaService.js';
import { parseTableRowsToMasterRows } from '../src/services/sheetsService.js';

for (const [type, family, opposite] of [['HL', 'hard', 'soft'], ['SL', 'soft', 'hard']] as const) {
  for (const size of ['cabin', 'medium', 'large']) {
    test(`Savoy ${type} ${size} retains the shared size and rejects opposite handles`, () => {
      const handles = matchCustomCollectionHandles({
        vendor: 'Savoy Paris',
        productType: type,
        tags: [size.toUpperCase()],
        explicitHandles: [`${opposite}-luggage-${size}`, `savoy-${opposite}-luggage-bags`, `savoy-${family}-luggage-bags`],
      });
      assert.deepEqual(handles.sort(), [
        `${family}-luggage-${size}`, `savoy-${family}-luggage-bags`, `savoy-${size}`,
      ].sort());
    });
  }
}

test('Savoy sheet distinguishes luggage types when Category is generic', () => {
  const { rows } = parseTableRowsToMasterRows({
    brand: { id: 'savoy', defaultVendor: 'Savoy' } as Parameters<typeof parseTableRowsToMasterRows>[0]['brand'],
    rawHeaders: ['Seller SKU', 'Brand', 'Category', 'Monobrand Category', 'Monobrand Sub Category', 'Product Tag'],
    dataRows: [
      ['MONHBDCBGRN', 'Savoy Paris', 'Luggage', 'HARD LUGGAGE', 'Hybrid', 'MONTRE HYBRID 8W CABIN GREEN'],
      ['RIVOLW57BLK', 'Savoy Paris', 'Luggage', 'SOFT LUGGAGE', 'Cabin', 'RIVOLI CABIN BLACK'],
    ],
  });
  assert.deepEqual(rows.map(r => r.collectionHandles?.sort()), [
    ['hard-luggage-cabin', 'savoy-cabin'], ['savoy-cabin', 'soft-luggage-cabin'],
  ]);
});
