import ExcelJS from 'exceljs';
import { v4 as uuid } from 'uuid';
import { stateStore } from '../store/stateStore.js';
import { ShopifyCollectionRecord, ShopifyProductRecord } from '../types/index.js';
import { listShopifyCollections, listShopifyProducts } from './shopifyService.js';

export type ExportEntity = 'products' | 'variants' | 'collections' | 'images' | 'metafields';

export interface ColumnDef {
  key: string;
  label: string;
  enriched?: boolean;
  matrixifyCore?: boolean;
}

export interface ExportFilterParams {
  search?: string;
  vendor?: string;
  status?: string; // ALL | Active | Draft | Archived
  publishStatus?: string; // ALL | Published | Unpublished
  stockFilter?: string; // ALL | IN_STOCK | OUT_OF_STOCK
  mediaFilter?: string; // ALL | MISSING_MEDIA | MISSING_ALT | HEALTHY
  minPrice?: number | null;
  maxPrice?: number | null;
}

export const EXPORT_COLUMNS: Record<ExportEntity, ColumnDef[]> = {
  products: [
    { key: 'id', label: 'ID', matrixifyCore: true },
    { key: 'handle', label: 'Handle', matrixifyCore: true },
    { key: 'command', label: 'Command', matrixifyCore: true },
    { key: 'title', label: 'Title', matrixifyCore: true },
    { key: 'bodyHtml', label: 'Body HTML', matrixifyCore: true },
    { key: 'vendor', label: 'Vendor', matrixifyCore: true },
    { key: 'productType', label: 'Type', matrixifyCore: true },
    { key: 'tags', label: 'Tags', matrixifyCore: true },
    { key: 'activeDraftStatus', label: 'Status (Active/Draft)', enriched: true, matrixifyCore: true },
    { key: 'published', label: 'Published', matrixifyCore: true },
    { key: 'publishStatus', label: 'Publish Status', enriched: true },
    { key: 'variantId', label: 'Variant ID', matrixifyCore: true },
    { key: 'variantSku', label: 'Variant SKU', matrixifyCore: true },
    { key: 'option1Name', label: 'Option1 Name', matrixifyCore: true },
    { key: 'option1Value', label: 'Option1 Value', matrixifyCore: true },
    { key: 'option2Name', label: 'Option2 Name', matrixifyCore: true },
    { key: 'option2Value', label: 'Option2 Value', matrixifyCore: true },
    { key: 'price', label: 'Variant Price', matrixifyCore: true },
    { key: 'compareAtPrice', label: 'Variant Compare At Price', matrixifyCore: true },
    { key: 'discountPercent', label: 'Discount %', enriched: true },
    { key: 'stockAvailable', label: 'Stock Available (Read-Only)', enriched: true },
    { key: 'barcode', label: 'Variant Barcode', matrixifyCore: true },
    { key: 'weight', label: 'Variant Weight', matrixifyCore: true },
    { key: 'weightUnit', label: 'Variant Weight Unit', matrixifyCore: true },
    { key: 'seoTitle', label: 'SEO Title', matrixifyCore: true },
    { key: 'seoDescription', label: 'SEO Description', matrixifyCore: true },
    { key: 'imageSrc', label: 'Image Src', enriched: true, matrixifyCore: true },
    { key: 'imagePosition', label: 'Image Position', matrixifyCore: true },
    { key: 'imageAltText', label: 'Image Alt Text', matrixifyCore: true },
    { key: 'imageCount', label: 'Image Count', enriched: true },
    { key: 'missingMediaFlag', label: 'Media Health Flag', enriched: true },
    { key: 'metafieldsJson', label: 'Metafields (JSON)', enriched: true },
    { key: 'productUrl', label: 'Product URL', enriched: true },
    { key: 'updatedAt', label: 'Updated At' },
  ],
  variants: [
    { key: 'variantId', label: 'Variant ID' },
    { key: 'sku', label: 'SKU' },
    { key: 'productTitle', label: 'Product Title' },
    { key: 'handle', label: 'Handle' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'variantTitle', label: 'Variant Title' },
    { key: 'price', label: 'Selling Price' },
    { key: 'compareAtPrice', label: 'Compare At Price' },
    { key: 'discountPercent', label: 'Discount %', enriched: true },
    { key: 'pricingAlert', label: 'Pricing Audit Flag', enriched: true },
    { key: 'barcode', label: 'Barcode' },
    { key: 'weight', label: 'Weight' },
    { key: 'stockAvailable', label: 'Stock Available (Read-Only)', enriched: true },
    { key: 'activeDraftStatus', label: 'Active / Draft Status', enriched: true },
  ],
  collections: [
    { key: 'collectionId', label: 'Collection ID' },
    { key: 'title', label: 'Title' },
    { key: 'handle', label: 'Handle' },
    { key: 'collectionType', label: 'Collection Type (Smart/Manual)' },
    { key: 'ruleConditions', label: 'Rule Conditions' },
    { key: 'productCount', label: 'Product Count', enriched: true },
    { key: 'publishStatus', label: 'Publish Status', enriched: true },
  ],
  images: [
    { key: 'productSku', label: 'Product SKU' },
    { key: 'title', label: 'Product Title' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'handle', label: 'Handle' },
    { key: 'imagePosition', label: 'Image Position' },
    { key: 'cdnImageUrl', label: 'CDN Image URL', enriched: true },
    { key: 'altText', label: 'Alt Text' },
    { key: 'resolutionDimensions', label: 'Resolution / Dimensions', enriched: true },
    { key: 'aspectRatio', label: 'Aspect Ratio', enriched: true },
    { key: 'missingMediaFlag', label: 'Missing / SEO Media Flag', enriched: true },
  ],
  metafields: [
    { key: 'productId', label: 'Product ID' },
    { key: 'sku', label: 'Primary SKU' },
    { key: 'handle', label: 'Handle' },
    { key: 'title', label: 'Product Title' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'namespace', label: 'Metafield Namespace' },
    { key: 'key', label: 'Metafield Key' },
    { key: 'type', label: 'Value Type' },
    { key: 'value', label: 'Value' },
  ],
};

function calcDiscountPct(priceStr: string, compareStr: string | null): string {
  const p = Number(priceStr);
  const c = compareStr ? Number(compareStr) : 0;
  if (!Number.isFinite(p) || !Number.isFinite(c) || c <= 0 || c <= p) return '0%';
  return `${Math.round(((c - p) / c) * 100)}%`;
}

function calcAspectRatio(w: number, h: number): string {
  if (!w || !h) return 'Unknown';
  const ratio = w / h;
  if (Math.abs(ratio - 1) < 0.04) return '1:1 (Square)';
  if (Math.abs(ratio - 0.8) < 0.05) return '4:5 (Portrait)';
  if (Math.abs(ratio - 1.333) < 0.05) return '4:3 (Landscape)';
  if (Math.abs(ratio - 1.777) < 0.06) return '16:9 (Wide)';
  return `${ratio.toFixed(2)}:1`;
}

function mapProductsToExportRows(products: ShopifyProductRecord[]) {
  const rows: Record<string, unknown>[] = [];
  for (const p of products) {
    const primaryImg = p.images[0];
    const hasImages = p.images.length > 0;
    const missingAlt = hasImages && p.images.some((i) => !i.altText?.trim());
    const mediaFlag = !hasImages
      ? 'MISSING_MEDIA'
      : missingAlt
      ? 'MISSING_ALT_TEXT'
      : 'OK';

    const variants = p.variants.length
      ? p.variants
      : [
          {
            id: '',
            sku: '',
            title: 'Default Title',
            price: '0.00',
            compareAtPrice: null,
            barcode: '',
            option1Name: '',
            option1Value: '',
            option2Name: '',
            option2Value: '',
            weight: 0,
            weightUnit: 'KILOGRAMS',
            inventoryQuantityReadOnly: 0,
          },
        ];

    for (const v of variants) {
      rows.push({
        id: p.id,
        handle: p.handle,
        command: 'MERGE',
        title: p.title,
        bodyHtml: p.descriptionHtml,
        vendor: p.vendor,
        productType: p.productType,
        tags: p.tags.join(', '),
        activeDraftStatus:
          p.status === 'ACTIVE' ? 'Active' : p.status === 'DRAFT' ? 'Draft' : 'Archived',
        published: p.publishedToOnlineStore ? 'TRUE' : 'FALSE',
        publishStatus: p.publishedToOnlineStore ? 'Published (Online Store)' : 'Unpublished',
        variantId: v.id,
        variantSku: v.sku,
        option1Name: v.option1Name || '',
        option1Value: v.option1Value || '',
        option2Name: v.option2Name || '',
        option2Value: v.option2Value || '',
        price: v.price,
        compareAtPrice: v.compareAtPrice || '',
        discountPercent: calcDiscountPct(v.price, v.compareAtPrice),
        stockAvailable: v.inventoryQuantityReadOnly,
        barcode: v.barcode || '',
        weight: v.weight ?? '',
        weightUnit: v.weightUnit || '',
        seoTitle: p.seo.title,
        seoDescription: p.seo.description,
        imageSrc: primaryImg?.url || '',
        imagePosition: primaryImg?.position || '',
        imageAltText: primaryImg?.altText || '',
        imageCount: p.images.length,
        missingMediaFlag: mediaFlag,
        metafieldsJson: p.metafields?.length ? JSON.stringify(p.metafields) : '',
        productUrl: p.onlineStoreUrl || p.onlineStorePreviewUrl,
        updatedAt: p.updatedAt,
      });
    }
  }
  return rows;
}

function mapVariantsToExportRows(products: ShopifyProductRecord[]) {
  const rows: Record<string, unknown>[] = [];
  for (const p of products) {
    for (const v of p.variants) {
      const priceNum = Number(v.price);
      const cmpNum = v.compareAtPrice ? Number(v.compareAtPrice) : null;
      let pricingAlert = 'OK';
      if (!Number.isFinite(priceNum) || priceNum <= 0) pricingAlert = 'INVALID_ZERO_PRICE';
      else if (cmpNum !== null && cmpNum < priceNum) pricingAlert = 'COMPARE_AT_BELOW_PRICE';

      rows.push({
        variantId: v.id,
        sku: v.sku,
        productTitle: p.title,
        handle: p.handle,
        vendor: p.vendor,
        variantTitle: v.title,
        price: v.price,
        compareAtPrice: v.compareAtPrice || '',
        discountPercent: calcDiscountPct(v.price, v.compareAtPrice),
        pricingAlert,
        barcode: v.barcode || '',
        weight: v.weight ? `${v.weight} ${v.weightUnit || ''}`.trim() : '',
        stockAvailable: v.inventoryQuantityReadOnly,
        activeDraftStatus:
          p.status === 'ACTIVE' ? 'Active' : p.status === 'DRAFT' ? 'Draft' : 'Archived',
      });
    }
  }
  return rows;
}

function mapCollectionsToExportRows(collections: ShopifyCollectionRecord[]) {
  return collections.map((c) => ({
    collectionId: c.id,
    title: c.title,
    handle: c.handle,
    collectionType: c.collectionType,
    ruleConditions: c.ruleConditions,
    productCount: c.productCount,
    publishStatus: c.publishStatus,
  }));
}

function mapImagesToExportRows(products: ShopifyProductRecord[]) {
  const rows: Record<string, unknown>[] = [];
  for (const p of products) {
    const sku = p.variants[0]?.sku || '';
    if (!p.images || p.images.length === 0) {
      rows.push({
        productSku: sku,
        title: p.title,
        vendor: p.vendor,
        handle: p.handle,
        imagePosition: 0,
        cdnImageUrl: '',
        altText: '',
        resolutionDimensions: 'N/A',
        aspectRatio: 'N/A',
        missingMediaFlag: 'MISSING_MEDIA',
      });
      continue;
    }

    for (const img of p.images) {
      const lowRes = img.width > 0 && img.height > 0 && (img.width < 600 || img.height < 600);
      const missingAlt = !img.altText?.trim();
      const flag = lowRes
        ? 'LOW_RESOLUTION'
        : missingAlt
        ? 'MISSING_ALT_TEXT'
        : 'OK';

      rows.push({
        productSku: sku,
        title: p.title,
        vendor: p.vendor,
        handle: p.handle,
        imagePosition: img.position,
        cdnImageUrl: img.url,
        altText: img.altText || '(Missing Alt Text)',
        resolutionDimensions: img.width && img.height ? `${img.width}x${img.height}` : 'Unknown',
        aspectRatio: calcAspectRatio(img.width, img.height),
        missingMediaFlag: flag,
      });
    }
  }
  return rows;
}

function mapMetafieldsToExportRows(products: ShopifyProductRecord[]) {
  const rows: Record<string, unknown>[] = [];
  for (const p of products) {
    const sku = p.variants[0]?.sku || '';
    for (const mf of p.metafields || []) {
      rows.push({
        productId: p.id,
        sku,
        handle: p.handle,
        title: p.title,
        vendor: p.vendor,
        namespace: `Product: ${mf.namespace}`,
        key: mf.key,
        type: mf.type,
        value: mf.value,
      });
    }
    for (const v of p.variants || []) {
      for (const mf of v.metafields || []) {
        rows.push({
          productId: p.id,
          sku: v.sku,
          handle: p.handle,
          title: `${p.title} (${v.title})`,
          vendor: p.vendor,
          namespace: `Variant: ${mf.namespace}`,
          key: mf.key,
          type: mf.type,
          value: mf.value,
        });
      }
    }
  }
  return rows;
}

function applyFilters(
  entity: ExportEntity,
  rows: Record<string, unknown>[],
  filters?: ExportFilterParams
): Record<string, unknown>[] {
  if (!filters) return rows;

  const q = (filters.search || '').trim().toLowerCase();
  return rows.filter((row) => {
    if (q) {
      const match = Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q));
      if (!match) return false;
    }
    if (filters.vendor && filters.vendor !== 'ALL') {
      const target = filters.vendor.trim().toLowerCase();
      if (entity === 'collections') {
        const text = `${row.title || ''} ${row.handle || ''} ${row.ruleConditions || ''}`.toLowerCase();
        if (!text.includes(target)) return false;
      } else {
        const rowVendor = String(row.vendor || '').trim().toLowerCase();
        if (rowVendor !== target && !rowVendor.includes(target) && !target.includes(rowVendor)) {
          return false;
        }
      }
    }
    if (filters.status && filters.status !== 'ALL' && 'activeDraftStatus' in row) {
      if (String(row.activeDraftStatus || '').toLowerCase() !== filters.status.toLowerCase()) {
        return false;
      }
    }
    if (filters.publishStatus && filters.publishStatus !== 'ALL' && 'publishStatus' in row) {
      const pubVal = String(row.publishStatus || '').toLowerCase();
      if (filters.publishStatus === 'Published' && !pubVal.startsWith('published')) return false;
      if (filters.publishStatus === 'Unpublished' && pubVal.startsWith('published')) return false;
    }
    if (filters.stockFilter && filters.stockFilter !== 'ALL' && 'stockAvailable' in row) {
      const stock = Number(row.stockAvailable ?? 0);
      if (filters.stockFilter === 'IN_STOCK' && stock <= 0) return false;
      if (filters.stockFilter === 'OUT_OF_STOCK' && stock > 0) return false;
    }
    if (filters.mediaFilter && filters.mediaFilter !== 'ALL' && 'missingMediaFlag' in row) {
      const flag = String(row.missingMediaFlag || '');
      if (filters.mediaFilter === 'MISSING_MEDIA' && flag !== 'MISSING_MEDIA') return false;
      if (filters.mediaFilter === 'MISSING_ALT' && flag !== 'MISSING_ALT_TEXT') return false;
      if (filters.mediaFilter === 'HEALTHY' && flag !== 'OK') return false;
    }
    if (entity === 'products' || entity === 'variants') {
      const priceNum = Number(row.price);
      if (filters.minPrice !== null && filters.minPrice !== undefined && Number.isFinite(priceNum)) {
        if (priceNum < filters.minPrice) return false;
      }
      if (filters.maxPrice !== null && filters.maxPrice !== undefined && Number.isFinite(priceNum)) {
        if (priceNum > filters.maxPrice) return false;
      }
    }
    return true;
  });
}

export async function getExportPreviewData(
  entity: ExportEntity,
  filters?: ExportFilterParams
) {
  const [products, collections] = await Promise.all([
    listShopifyProducts(),
    entity === 'collections' ? listShopifyCollections() : Promise.resolve([]),
  ]);

  const defaultBrands = ['VIP', 'Skybags', 'Caprese', 'Aristocrat', 'Alfa', 'Savoy'];
  const vendors = Array.from(
    new Set([...defaultBrands, ...products.map((p) => p.vendor).filter(Boolean)])
  ).sort((a, b) => a.localeCompare(b));

  let rawRows: Record<string, unknown>[] = [];
  if (entity === 'products') rawRows = mapProductsToExportRows(products);
  else if (entity === 'variants') rawRows = mapVariantsToExportRows(products);
  else if (entity === 'collections') rawRows = mapCollectionsToExportRows(collections);
  else if (entity === 'images') rawRows = mapImagesToExportRows(products);
  else rawRows = mapMetafieldsToExportRows(products);

  const filtered = applyFilters(entity, rawRows, filters);

  // Live Catalog Health Metrics (beats Matrixify with instant diagnostics!)
  const health = {
    totalProducts: products.length,
    activeProducts: products.filter((p) => p.status === 'ACTIVE').length,
    draftProducts: products.filter((p) => p.status === 'DRAFT').length,
    outOfStockReadOnly: products.filter((p) =>
      p.variants.every((v) => v.inventoryQuantityReadOnly <= 0)
    ).length,
    missingMediaProducts: products.filter((p) => p.images.length === 0).length,
    missingAltImages: products.reduce(
      (sum, p) => sum + p.images.filter((i) => !i.altText?.trim()).length,
      0
    ),
  };

  return {
    entity,
    columns: EXPORT_COLUMNS[entity],
    rows: filtered,
    totalUnfilteredCount: rawRows.length,
    vendors,
    health,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function styleWorksheet(sheet: ExcelJS.Worksheet, cols: ColumnDef[], rows: Record<string, unknown>[]) {
  sheet.columns = cols.map((c) => ({
    header: c.label,
    key: c.key,
    width: Math.min(48, Math.max(16, c.label.length + 5)),
  }));

  // Freeze top header row & enable Excel AutoFilter (just like Matrixify Pro!)
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: Math.max(1, cols.length) },
  };

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  headerRow.alignment = { vertical: 'middle' };

  for (const row of rows) {
    const added = sheet.addRow(row);
    // Highlight health/audit alerts in Excel directly
    cols.forEach((col, idx) => {
      const val = String(row[col.key] ?? '');
      const cell = added.getCell(idx + 1);
      if (
        (col.key === 'missingMediaFlag' || col.key === 'pricingAlert') &&
        val &&
        val !== 'OK'
      ) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        cell.font = { bold: true, color: { argb: 'FF991B1B' } };
      } else if (col.key === 'activeDraftStatus' && val === 'Active') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
        cell.font = { bold: true, color: { argb: 'FF065F46' } };
      } else if (col.key === 'activeDraftStatus' && val === 'Draft') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        cell.font = { bold: true, color: { argb: 'FF92400E' } };
      }
    });
  }
}

export async function buildExportFileBuffer(params: {
  entity: ExportEntity;
  format: 'csv' | 'xlsx' | 'json';
  selectedColumns?: string[];
  filters?: ExportFilterParams;
  search?: string;
  exportedBy?: string;
}): Promise<{ buffer: Buffer; mimeType: string; filename: string; rowCount: number }> {
  const { entity, format, selectedColumns, search, exportedBy } = params;
  const mergedFilters: ExportFilterParams = {
    ...(params.filters || {}),
    search: params.filters?.search ?? search,
  };

  const preview = await getExportPreviewData(entity, mergedFilters);

  // Preserve exact custom column order chosen by user
  const colMap = new Map(preview.columns.map((c) => [c.key, c]));
  const orderedCols =
    selectedColumns && selectedColumns.length > 0
      ? selectedColumns.map((k) => colMap.get(k)).filter((c): c is ColumnDef => Boolean(c))
      : preview.columns;

  const colsToUse = orderedCols.length > 0 ? orderedCols : preview.columns;
  const dateStamp = new Date().toISOString().slice(0, 10);

  let buffer: Buffer;
  let mimeType: string;
  let filename: string;

  if (format === 'json') {
    const projected = preview.rows.map((row) => {
      const obj: Record<string, unknown> = {};
      for (const c of colsToUse) obj[c.key] = row[c.key];
      return obj;
    });
    buffer = Buffer.from(JSON.stringify(projected, null, 2), 'utf-8');
    mimeType = 'application/json; charset=utf-8';
    filename = `shopify-${entity}-export-${dateStamp}.json`;
  } else if (format === 'csv') {
    const headerLine = colsToUse.map((c) => escapeCsvCell(c.label)).join(',');
    const dataLines = preview.rows.map((row) =>
      colsToUse.map((c) => escapeCsvCell(row[c.key])).join(',')
    );
    buffer = Buffer.from('\uFEFF' + [headerLine, ...dataLines].join('\r\n'), 'utf-8');
    mimeType = 'text/csv; charset=utf-8';
    filename = `shopify-${entity}-export-${dateStamp}.csv`;
  } else {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Shopify AI Catalog Automation & Export Portal';
    workbook.created = new Date();
    const sheet = workbook.addWorksheet(
      entity.charAt(0).toUpperCase() + entity.slice(1) + ' Export'
    );
    styleWorksheet(sheet, colsToUse, preview.rows);
    buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    filename = `shopify-${entity}-export-${dateStamp}.xlsx`;
  }

  stateStore.addExportHistory({
    id: uuid(),
    entity,
    format,
    filename,
    rowCount: preview.rows.length,
    columnCount: colsToUse.length,
    exportedBy: exportedBy || 'Portal User',
    exportedAt: new Date().toISOString(),
  });

  return { buffer, mimeType, filename, rowCount: preview.rows.length };
}

/**
 * All-in-One Multi-Sheet Master Workbook (.xlsx) — Superior to Matrixify!
 * Combines Executive Catalog Health + Products + Variants & Pricing + Collections + Images SEO + Metafields
 * into a single formatted, auto-filtered, color-highlighted Excel workbook.
 */
export async function buildMasterMultiSheetWorkbook(params?: {
  filters?: ExportFilterParams;
  exportedBy?: string;
}): Promise<{ buffer: Buffer; mimeType: string; filename: string; totalRows: number }> {
  const [products, collections] = await Promise.all([
    listShopifyProducts(),
    listShopifyCollections(),
  ]);

  const prodRows = applyFilters('products', mapProductsToExportRows(products), params?.filters);
  const varRows = applyFilters('variants', mapVariantsToExportRows(products), params?.filters);
  const colRows = applyFilters('collections', mapCollectionsToExportRows(collections), params?.filters);
  const imgRows = applyFilters('images', mapImagesToExportRows(products), params?.filters);
  const mfRows = applyFilters('metafields', mapMetafieldsToExportRows(products), params?.filters);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Shopify AI Catalog Automation & Export Portal (Matrixify Pro Engine)';
  workbook.created = new Date();

  // Sheet 1: Executive Catalog Health Summary
  const summary = workbook.addWorksheet('Executive Health');
  summary.columns = [
    { header: 'Metric', key: 'metric', width: 38 },
    { header: 'Count / Value', key: 'value', width: 22 },
    { header: 'Operational Notes', key: 'notes', width: 52 },
  ];
  summary.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summary.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };

  const activeCount = products.filter((p) => p.status === 'ACTIVE').length;
  const draftCount = products.filter((p) => p.status === 'DRAFT').length;
  const oosCount = products.filter((p) =>
    p.variants.every((v) => v.inventoryQuantityReadOnly <= 0)
  ).length;
  const missingMedia = products.filter((p) => p.images.length === 0).length;
  const pricingIssues = varRows.filter((v) => v.pricingAlert !== 'OK').length;

  summary.addRows([
    { metric: 'Export Generated At', value: new Date().toISOString(), notes: 'Direct Shopify Admin GraphQL API (Live / Unlimited Pagination)' },
    { metric: 'Total Products Exported', value: products.length, notes: `${activeCount} Active, ${draftCount} Draft` },
    { metric: 'Total Variants Exported', value: varRows.length, notes: 'Includes SKU, options, barcode, weight, discount %' },
    { metric: 'Out-of-Stock Products (Read-Only)', value: oosCount, notes: 'Synced read-only from Unicommerce / Shopify' },
    { metric: 'Products Missing Images', value: missingMedia, notes: 'See "Images & SEO" tab filtered by MISSING_MEDIA' },
    { metric: 'Pricing Anomalies Detected', value: pricingIssues, notes: 'Compare-at < price or $0 price (see "Variants & Pricing")' },
    { metric: 'Total Collections', value: colRows.length, notes: 'Smart & Manual rules included' },
    { metric: 'Total Metafields', value: mfRows.length, notes: 'All custom namespaces & keys included' },
  ]);

  // Sheets 2-6
  styleWorksheet(workbook.addWorksheet('Products (Matrixify)'), EXPORT_COLUMNS.products, prodRows);
  styleWorksheet(workbook.addWorksheet('Variants & Pricing'), EXPORT_COLUMNS.variants, varRows);
  styleWorksheet(workbook.addWorksheet('Collections'), EXPORT_COLUMNS.collections, colRows);
  styleWorksheet(workbook.addWorksheet('Images & SEO'), EXPORT_COLUMNS.images, imgRows);
  styleWorksheet(workbook.addWorksheet('Metafields'), EXPORT_COLUMNS.metafields, mfRows);

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const filename = `shopify-master-catalog-workbook-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const totalRows = prodRows.length + varRows.length + colRows.length + imgRows.length + mfRows.length;

  stateStore.addExportHistory({
    id: uuid(),
    entity: 'ALL-IN-ONE WORKBOOK (6 Sheets)',
    format: 'xlsx',
    filename,
    rowCount: totalRows,
    columnCount: 6,
    exportedBy: params?.exportedBy || 'Portal User',
    exportedAt: new Date().toISOString(),
  });

  return {
    buffer,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename,
    totalRows,
  };
}
