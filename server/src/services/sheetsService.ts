import fs from 'fs';
import ExcelJS from 'exceljs';
import { google } from 'googleapis';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import { listShopifyProducts } from './shopifyService.js';
import {
  buildProductHandleAndGroupKey,
  cleanVipProductTitle,
  getBrandTemplateSuffix,
  matchCustomCollectionHandles,
  normalizeStandardProductType,
  normalizeVipVendor,
  stripUnitsToDecimal,
} from './vipSchemaService.js';
import {
  AutomationStatus,
  BrandSheetConfig,
  MasterSheetRow,
  ProductStatus,
} from '../types/index.js';

const FORBIDDEN_INVENTORY_HEADERS = new Set([
  'stock',
  'stock level',
  'stock available',
  'inventory',
  'inventory quantity',
  'inventory_quantity',
  'total inventory qty',
  'qty',
  'quantity',
  'on hand',
  'available stock',
  'unicommerce stock',
]);

// ============================================================================
// Credential Helpers (Google Sheets + Microsoft Graph Excel Online)
// ============================================================================
function getGoogleCredentialsJson(): Record<string, unknown> | null {
  const conn = stateStore.getStoreConnection();
  const inlineJson = conn.googleServiceAccountJson || env.googleServiceAccountJson;
  if (inlineJson && inlineJson.trim()) {
    return JSON.parse(inlineJson);
  }
  if (env.googleServiceAccountKeyPath && fs.existsSync(env.googleServiceAccountKeyPath)) {
    return JSON.parse(fs.readFileSync(env.googleServiceAccountKeyPath, 'utf-8'));
  }
  return null;
}

/**
 * Google allows 60 sheet reads per minute per user. A burst (for example many fast Price Updates
 * while the screen refreshes) can hit that limit; wait for the minute to roll over and retry
 * instead of stopping the whole run.
 */
async function withSheetsQuotaRetry<T>(call: () => Promise<T>, label: string): Promise<T> {
  const waitsMs = [20_000, 40_000, 65_000];
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      const e = err as { code?: number; status?: number; message?: string };
      const isQuota =
        e?.code === 429 || e?.status === 429 || /quota exceeded|rate limit/i.test(String(e?.message ?? ''));
      if (!isQuota || attempt >= waitsMs.length) throw err;
      console.warn(`[Sheets] ${label}: Google read/write limit hit, retrying in ${waitsMs[attempt] / 1000}s`);
      await new Promise((r) => setTimeout(r, waitsMs[attempt]));
    }
  }
}

/** Header row per tab, so each status write-back does not re-read row 1 (columns rarely change). */
const headerCache = new Map<string, { headers: string[]; at: number }>();
const HEADER_TTL_MS = 10 * 60_000;

function getSheetsClient() {
  const credentials = getGoogleCredentialsJson();
  if (!credentials) {
    throw new Error(
      'Google Service Account credentials not configured. Paste JSON in Store & Sheet Setup.'
    );
  }
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

function encodeMicrosoftSharingUrl(shareUrl: string): string {
  const base64 = Buffer.from(shareUrl.trim(), 'utf-8').toString('base64');
  const base64Url = base64.replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  return `u!${base64Url}`;
}

async function getMicrosoftGraphToken(): Promise<string | null> {
  const conn = stateStore.getStoreConnection();
  const tenantId = (conn.msGraphTenantId || env.msGraphTenantId || '').trim();
  const clientId = (conn.msGraphClientId || env.msGraphClientId || '').trim();
  const clientSecret = (conn.msGraphClientSecret || env.msGraphClientSecret || '').trim();
  if (!tenantId || !clientId || !clientSecret) return null;

  const res = await fetch(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        scope: 'https://graph.microsoft.com/.default',
        grant_type: 'client_credentials',
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Microsoft Graph OAuth error (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { access_token?: string };
  return json.access_token || null;
}

function isMicrosoftLink(input: string): boolean {
  const lower = input.toLowerCase();
  return (
    lower.includes('sharepoint.com') ||
    lower.includes('onedrive.live.com') ||
    lower.includes('1drv.ms')
  );
}

function canSyncBrandLive(brand: BrandSheetConfig): boolean {
  const conn = stateStore.getStoreConnection();
  if (conn.mode !== 'live') return false;
  if (!brand.spreadsheetId?.trim()) return false;

  const useMs = brand.provider === 'microsoft-excel' || isMicrosoftLink(brand.spreadsheetId);
  if (useMs) {
    return Boolean(
      (conn.msGraphTenantId || env.msGraphTenantId) &&
        (conn.msGraphClientId || env.msGraphClientId) &&
        (conn.msGraphClientSecret || env.msGraphClientSecret)
    );
  }
  return Boolean(getGoogleCredentialsJson());
}

function normalizeStatus(raw: string | undefined): AutomationStatus {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'upload') return 'Upload';
  if (
    clean === 'image upload' ||
    clean === 'image_upload' ||
    clean === 'upload image' ||
    clean === 'upload images' ||
    clean === 'image only' ||
    clean === 'only image'
  ) {
    return 'Image Upload';
  }
  if (clean === 'price update' || clean === 'price_update' || clean === 'update price') {
    return 'Price Update';
  }
  if (clean === 'uploaded') return 'Uploaded';
  if (clean === 'go live' || clean === 'golive') return 'GO live';
  if (clean === 'not to take' || clean === 'rejected') return 'Not to take';
  return 'Dont Upload';
}

function normalizeProductStatus(raw: string | undefined): ProductStatus {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'draft') return 'Draft';
  if (clean === 'active') return 'Active';
  return '';
}

function columnIndexToLetter(colIndexZeroBased: number): string {
  let temp = colIndexZeroBased + 1;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

function parseNumericPrice(raw: string): { value: number | null; invalidToken?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { value: null };
  if (/^#(n\/a|ref!|value!|name\?|div\/0!)$/i.test(trimmed)) {
    return { value: null, invalidToken: trimmed };
  }
  const cleaned = trimmed.replace(/[,₹$\s]/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return { value: null, invalidToken: trimmed };
  return { value: n };
}

/**
 * Universal VIP Industries Master Sheet Parser:
 * Natively handles ALL real VIP, ALFA, Skybags, Aristocrat, Caprese (Matrixify), and Carlton columns
 * while enforcing the Unicommerce inventory boundary and mapping VIP specs into Shopify metafields.
 */
export function parseTableRowsToMasterRows(params: {
  brand: BrandSheetConfig;
  rawHeaders: string[];
  dataRows: string[][];
}): { rows: MasterSheetRow[]; forbiddenColumns: string[] } {
  const { brand, rawHeaders, dataRows } = params;
  const trimmedHeaders = rawHeaders.map((h) => String(h || '').trim());
  const lowerHeaders = trimmedHeaders.map((h) => h.toLowerCase());

  const forbiddenColumns = trimmedHeaders.filter((h) =>
    FORBIDDEN_INVENTORY_HEADERS.has(h.toLowerCase())
  );

  const getCol = (row: string[], candidates: string[]): string => {
    for (const c of candidates) {
      const idx = lowerHeaders.indexOf(c.toLowerCase());
      if (idx >= 0) {
        const val = String(row[idx] ?? '').trim();
        if (val) return val;
      }
    }
    return '';
  };

  const getColRaw = (row: string[], candidates: string[]): string => {
    for (const c of candidates) {
      const idx = lowerHeaders.indexOf(c.toLowerCase());
      if (idx >= 0) return String(row[idx] ?? '').trim();
    }
    return '';
  };

  const parsed: MasterSheetRow[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    const sku = getCol(r, ['seller sku', 'variant sku', 'sku', 'product sku', 'style code', 'material']);
    const rawTitle = getCol(r, [
      'product name for pdp',
      'short product name',
      'title',
      'product title',
      'nickname for plp',
      'name',
    ]);
    if (!sku && !rawTitle) continue;

    const vendor = normalizeVipVendor(getCol(r, ['vendor', 'brand']), brand.defaultVendor);
    const title = cleanVipProductTitle(rawTitle || sku, vendor);

    // Pick the richest description (handles ALFA where "Product Description" is short and "Description" has full copy)
    const descCandidate1 = getColRaw(r, ['body html', 'description']);
    const descCandidate2 = getColRaw(r, ['product description', 'body']);
    const description =
      descCandidate1.length >= descCandidate2.length ? descCandidate1 : descCandidate2;

    // Selling Price priority across VIP / ALFA / Skybags / Aristocrat / Caprese sheets:
    // Updated LP -> Mktg LP - BFS -> SP -> Variant Price -> LP -> Price -> Selling Price
    const rawSellingStr = getCol(r, [
      'updated lp',
      'mktg lp - bfs',
      'sp',
      'variant price',
      'lp',
      'price',
      'selling price',
    ]);
    const rawMrpStr = getCol(r, [
      'mrp',
      'variant compare at price',
      'compare at price',
      'compare_at_price',
      'compare price',
    ]);

    const parsedSell = parseNumericPrice(rawSellingStr);
    const parsedMrp = parseNumericPrice(rawMrpStr);

    const priceInvalidNotes: string[] = [];
    if (parsedSell.invalidToken) {
      priceInvalidNotes.push(`Selling Price/LP contains invalid value "${parsedSell.invalidToken}"`);
    }
    if (parsedMrp.invalidToken) {
      priceInvalidNotes.push(`MRP/Compare-At contains invalid value "${parsedMrp.invalidToken}"`);
    }

    const rawImages = getCol(r, [
      'image folder / drive link',
      'raw image links (drive / onedrive)',
      'raw image links',
      'image links (client)',
      'image urls',
      'image links',
      'image sources',
      'drive links',
      'drive link',
      'drive folder',
      'drive folder link',
      'image folder',
      'image src',
      'images',
      'image url',
    ]);
    const imageSources = rawImages
      ? rawImages
          .split(/[\n,|;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const categoryVal = getCol(r, ['category', 'monobrand category']);
    const subCategoryVal = getCol(r, ['sub category', 'monobrand sub category']);
    const collectionSheetVal = getCol(r, [
      'collection handles',
      'collections',
      'collections (travel story collection [new]',
    ]);

    // Combine Tags from Tags + Product Tag + Monobrand Category + Monobrand Sub Category + Range Descriptor + Smart Collections
    const tagCandidates = [
      ...getCol(r, ['tags', 'product tags'])
        .split(/[,;|]+/)
        .map((s) => s.trim()),
      getCol(r, ['product tag']),
      getCol(r, ['range descriptor', 'range', 'style name']),
      categoryVal,
      subCategoryVal,
      collectionSheetVal,
      getCol(r, ['smart collection (by use)']),
      getCol(r, ['smart collection (by theme)']),
    ].filter(Boolean);
    const tags = Array.from(new Set(tagCandidates));

    const keyFeatures = [1, 2, 3, 4, 5, 6, 7]
      .map((n) => getCol(r, [`key features ${n}`, `bullet point ${n}`]))
      .filter(Boolean);

    const colour = getCol(r, ['colour', 'color', 'brand colour', 'option1 value', 'option 1 value']);
    const sizeOrSubCat = getCol(r, ['size', 'option2 value', 'option 2 value', 'monobrand sub category']);
    const styleName = getCol(r, ['style name', 'range descriptor', 'range']);
    const hsnCode = getCol(r, ['hsn code', 'hsn']);
    const gstPercent = getCol(r, ['gst_high_tax_percent', 'gst']);
    const nicknameForPlp = getCol(r, ['nickname for plp', 'short product name']) || title;
    const rangeDescriptor = styleName;
    const rawWeightGm = parseNumericPrice(getCol(r, ['product weight (gm)', 'variant weight', 'weight'])).value;
    const weightKg = rawWeightGm && rawWeightGm > 50 ? Number((rawWeightGm / 1000).toFixed(3)) : rawWeightGm || undefined;

    const monobrandCategory = vendor === 'Savoy' ? getCol(r, ['monobrand category']) : '';
    const productType = normalizeStandardProductType(
      getCol(r, ['product type', 'type', 'division']),
      vendor,
      `${monobrandCategory} ${categoryVal} ${subCategoryVal}`,
      title
    );
    const templateSuffix = getCol(r, ['template suffix']) || getBrandTemplateSuffix(vendor, tags);
    const { handle, groupKey } = buildProductHandleAndGroupKey({
      explicitHandle: getCol(r, ['handle', 'url handle']),
      title,
      vendor,
      styleName,
      subCategory: subCategoryVal,
      colour,
      size: sizeOrSubCat,
      sku,
    });
    const collectionHandles = matchCustomCollectionHandles({
      vendor,
      productType,
      tags,
      explicitHandles: collectionSheetVal ? collectionSheetVal.split(/[,;|]+/).map((s) => s.trim()) : [],
      filterProductType: subCategoryVal || categoryVal,
    });

    // Auto-build VIP Shopify Metafields dictionary matching vipbags.com exact namespaces!
    const vipMetafields: Record<string, string> = {};
    const addMf = (key: string, val: string) => {
      if (val && val.toLowerCase() !== 'na' && val.toLowerCase() !== 'n/a') vipMetafields[key] = val;
    };
    addMf('custom.filter_product_type', subCategoryVal || categoryVal);
    addMf('custom.description_subtitle', getCol(r, ['description subtitle', 'subtitle', 'short product name']));
    addMf('custom.hsn', hsnCode);
    addMf('custom.nickname_for_plp', nicknameForPlp);
    addMf('custom.outer_material', getCol(r, ['outer material']));
    addMf('custom.inner_material', getCol(r, ['inner material']));
    addMf('custom.material_care', getCol(r, ['material care']));
    addMf('custom.closure_type', getCol(r, ['closure type']));
    addMf('custom.strap_type', getCol(r, ['strap type']));
    addMf('custom.expandable', getCol(r, ['expandable']));
    addMf('custom.laptop_sleeve', getCol(r, ['laptop sleeve']));
    addMf('custom.laptop_size', getCol(r, ['laptop size']));
    addMf('custom.tablet_sleeve', getCol(r, ['tablet sleeve']));
    addMf('custom.rain_cover', getCol(r, ['rain cover']));
    addMf('custom.water_proof', getCol(r, ['water proof']));
    addMf('custom.number_of_compartments', getCol(r, ['number of compartments', 'no.of compartments']));
    addMf('custom.number_of_zips', getCol(r, ['number of zips', 'no.of zips']));
    addMf('custom.number_of_pockets', getCol(r, ['number of pockets', 'no.of pockets']));
    addMf('custom.side_pockets', getCol(r, ['side pockets']));
    addMf('custom.number_of_external_pockets', getCol(r, ['number of external pockets', 'no.of external pockets']));
    addMf('custom.number_of_wheels', getCol(r, ['number of wheels', 'no.of wheels']));
    addMf('custom.locking_mechanism', getCol(r, ['locking mechanism']));
    addMf('custom.luggage_size', getCol(r, ['luggage size', 'size']));
    addMf('custom.warranty_title', getCol(r, ['warranty title']) || (getCol(r, ['warranty duration']) ? 'Warranty' : ''));
    addMf('custom.warranty_type', getCol(r, ['warranty type']));
    addMf('custom.warranty_duration', getCol(r, ['warranty duration']));
    addMf('custom.warranty_description', getCol(r, ['warranty description']));
    addMf('custom.country_of_origin', getCol(r, ['country of origin']));
    addMf('custom.pattern', getCol(r, ['pattern']));
    addMf('custom.terms_conditions', getCol(r, ['terms & conditions']));
    const hCm = stripUnitsToDecimal(getCol(r, ['product height (cm)']));
    const lCm = stripUnitsToDecimal(getCol(r, ['product length (cm)']));
    const wCm = stripUnitsToDecimal(getCol(r, ['product width (cm)']));
    const capL = stripUnitsToDecimal(getCol(r, ['capacity (ltr)', 'capacity']));
    if (hCm) addMf('dimension.height_cm', hCm);
    if (lCm) addMf('dimension.length_cm', lCm);
    if (wCm) addMf('dimension.width_cm', wCm);
    if (weightKg) addMf('dimension.weight_kg', String(weightKg));
    if (capL) addMf('dimension.capacity_l', capL);
    if (keyFeatures.length) {
      addMf('custom.feature_list_title', 'Key Features');
      addMf('custom.feature_list_titles', JSON.stringify(keyFeatures));
    }

    parsed.push({
      brandId: brand.id,
      brandName: brand.name,
      rowNumber: i + 2,
      sku,
      title,
      description,
      vendor,
      productType,
      templateSuffix,
      productGroupKey: groupKey,
      collectionHandles: collectionHandles.length ? collectionHandles : undefined,
      tags,
      price: parsedSell.value ?? 0,
      compareAtPrice: parsedMrp.value,
      handle,
      option1Name: colour ? getCol(r, ['option1 name', 'option 1 name']) || 'Color' : undefined,
      option1Value: colour || undefined,
      option2Name: undefined,
      option2Value: undefined,
      barcode: getCol(r, ['barcode', 'ean', 'upc']) || undefined,
      weight: weightKg,
      weightUnit: 'KILOGRAMS',
      seoTitle: getCol(r, ['seo title', 'metafield: title_tag [string]']) || undefined,
      seoDescription: getCol(r, ['seo description', 'metafield: description_tag [string]']) || undefined,
      imageSources,
      nicknameForPlp: nicknameForPlp || undefined,
      rangeDescriptor: rangeDescriptor || undefined,
      colour: colour || undefined,
      hsnCode: hsnCode || undefined,
      gstPercent: gstPercent || undefined,
      keyFeatures: keyFeatures.length ? keyFeatures : undefined,
      vipMetafields: Object.keys(vipMetafields).length ? vipMetafields : undefined,
      rawPriceInvalidNote: priceInvalidNotes.length ? priceInvalidNotes.join('; ') : undefined,
      automationStatus: normalizeStatus(getColRaw(r, ['automation status'])),
      reason: getColRaw(r, ['reason', 'reason of draft', 'rejection reason', 'qa reason']),
      productUrl: getColRaw(r, ['product url', 'preview url', 'url']),
      // Do NOT falsely mark un-uploaded SKUs as "Active" just because an old legacy CSV had "Draft/Active = Active".
      // Only carry Product Status if a real Product URL, Shopify Product ID, or GO live status is already present.
      productStatus: (() => {
        const autoSt = normalizeStatus(getColRaw(r, ['automation status']));
        const urlVal = getColRaw(r, ['product url', 'preview url', 'url']);
        const shopIdVal = getColRaw(r, ['shopify product id']);
        const explicitProdStatus = normalizeProductStatus(
          getColRaw(r, ['product status', 'shopify status'])
        );
        if (autoSt === 'GO live') return 'Active';
        if (urlVal || shopIdVal) {
          return explicitProdStatus || normalizeProductStatus(getColRaw(r, ['draft/active', 'status']));
        }
        return '';
      })(),
      shopifyProductId: getColRaw(r, ['shopify product id']) || undefined,
      forbiddenInventoryColumnsDetected: forbiddenColumns.length ? forbiddenColumns : undefined,
    });
  }

  return { rows: parsed, forbiddenColumns };
}

// ============================================================================
// Live Readers & Writers (Google Sheets + Microsoft Excel Online Graph API)
// ============================================================================
async function readSingleBrandGoogleSheet(brand: BrandSheetConfig): Promise<MasterSheetRow[]> {
  const sheets = getSheetsClient();
  const safeTab = brand.sheetTabName.includes(' ')
    ? `'${brand.sheetTabName.replace(/'/g, "''")}'`
    : brand.sheetTabName;
  const range = `${safeTab}!A1:CZ`; // open-ended: read every row (Caprese alone is 2,700+)

  const res = await withSheetsQuotaRetry(
    () => sheets.spreadsheets.values.get({ spreadsheetId: brand.spreadsheetId, range }),
    `read ${brand.sheetTabName}`
  );

  const allRows = (res.data.values || []) as string[][];
  if (allRows.length < 2) return [];

  const { rows } = parseTableRowsToMasterRows({
    brand,
    rawHeaders: allRows[0],
    dataRows: allRows.slice(1),
  });
  stateStore.setMasterSheetForBrand(brand.id, rows);
  return rows;
}

async function readSingleBrandMicrosoftExcel(brand: BrandSheetConfig): Promise<MasterSheetRow[]> {
  const token = await getMicrosoftGraphToken();
  if (!token) {
    throw new Error(
      'Microsoft Graph credentials (Tenant ID, Client ID, Client Secret) required to sync live Excel Online links.'
    );
  }
  const encodedShare = encodeMicrosoftSharingUrl(brand.spreadsheetId);
  const tabEncoded = encodeURIComponent(brand.sheetTabName);
  const url = `https://graph.microsoft.com/v1.0/shares/${encodedShare}/driveItem/workbook/worksheets('${tabEncoded}')/usedRange(valuesOnly=true)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Microsoft Excel Online read failed (HTTP ${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await res.json()) as { values?: unknown[][] };
  const allRows = (data.values || []).map((r) => r.map((c) => String(c ?? '')));
  if (allRows.length < 2) return [];

  const { rows } = parseTableRowsToMasterRows({
    brand,
    rawHeaders: allRows[0],
    dataRows: allRows.slice(1),
  });
  stateStore.setMasterSheetForBrand(brand.id, rows);
  return rows;
}

/** "2026-12-09 20:15" in India time (the sheet's time zone), written to "Last Updated" on every row update. */
function sheetUpdateTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}`;
}

async function writeBackMicrosoftExcelControlColumns(
  brand: BrandSheetConfig,
  rowNumber: number,
  patch: Partial<
    Pick<
      MasterSheetRow,
      | 'automationStatus'
      | 'reason'
      | 'productUrl'
      | 'productStatus'
      | 'shopifyProductId'
    >
  >
) {
  const token = await getMicrosoftGraphToken();
  if (!token) return;

  const encodedShare = encodeMicrosoftSharingUrl(brand.spreadsheetId);
  const tabEncoded = encodeURIComponent(brand.sheetTabName);
  const headerUrl = `https://graph.microsoft.com/v1.0/shares/${encodedShare}/driveItem/workbook/worksheets('${tabEncoded}')/range(address='A1:CZ1')`;
  const hRes = await fetch(headerUrl, { headers: { Authorization: `Bearer ${token}` } });
  if (!hRes.ok) return;
  const hJson = (await hRes.json()) as { values?: unknown[][] };
  const headers = (hJson.values?.[0] || []).map((h) => String(h || '').trim().toLowerCase());

  const writeCell = async (candidates: string[], value: string | undefined) => {
    if (value === undefined) return;
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx >= 0) {
        const colLetter = columnIndexToLetter(idx);
        const addr = `${colLetter}${rowNumber}`;
        const cellUrl = `https://graph.microsoft.com/v1.0/shares/${encodedShare}/driveItem/workbook/worksheets('${tabEncoded}')/range(address='${addr}')`;
        await fetch(cellUrl, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [[value]] }),
        });
        return;
      }
    }
  };

  await writeCell(['automation status'], patch.automationStatus);
  await writeCell(['reason', 'reason of draft', 'rejection reason'], patch.reason);
  await writeCell(['product url', 'preview url', 'url'], patch.productUrl);
  await writeCell(['product status', 'draft/active', 'shopify status'], patch.productStatus);
  await writeCell(['shopify product id'], patch.shopifyProductId);
  await writeCell(['last updated'], sheetUpdateTimestamp());
}

/**
 * Reads all enabled Brand Master Sheets (6 VIP Brands or any single brandId).
 * Auto-detects Microsoft Excel Online (SharePoint/OneDrive) OR Google Sheets per brand!
 */
export async function readMasterSheet(brandId?: string): Promise<MasterSheetRow[]> {
  const brands = stateStore.getBrands().filter((b) => {
    if (!b.enabled) return false;
    if (brandId && brandId !== 'ALL') return b.id === brandId;
    return true;
  });

  const combined: MasterSheetRow[] = [];

  for (const brand of brands) {
    if (canSyncBrandLive(brand)) {
      const useMs = brand.provider === 'microsoft-excel' || isMicrosoftLink(brand.spreadsheetId);
      const liveRows = useMs
        ? await readSingleBrandMicrosoftExcel(brand)
        : await readSingleBrandGoogleSheet(brand);
      combined.push(...liveRows);
    } else {
      combined.push(...stateStore.getMasterSheet(brand.id));
    }
  }

  return combined;
}

export async function updateMasterSheetControlColumns(
  brandId: string,
  rowNumber: number,
  patch: Partial<
    Pick<
      MasterSheetRow,
      | 'automationStatus'
      | 'reason'
      | 'productUrl'
      | 'productStatus'
      | 'shopifyProductId'
      | 'shopifyVariantId'
    >
  >
): Promise<void> {
  stateStore.updateMasterRowControlColumns(brandId, rowNumber, patch);

  const brand = stateStore.getBrandById(brandId);
  if (!brand || !canSyncBrandLive(brand)) {
    return;
  }

  const useMs = brand.provider === 'microsoft-excel' || isMicrosoftLink(brand.spreadsheetId);
  if (useMs) {
    await writeBackMicrosoftExcelControlColumns(brand, rowNumber, patch);
    return;
  }

  const sheets = getSheetsClient();
  const safeTab = brand.sheetTabName.includes(' ')
    ? `'${brand.sheetTabName.replace(/'/g, "''")}'`
    : brand.sheetTabName;

  const cacheKey = `${brand.spreadsheetId}|${brand.sheetTabName}`;
  const cached = headerCache.get(cacheKey);
  let headers: string[];
  if (cached && Date.now() - cached.at < HEADER_TTL_MS) {
    headers = cached.headers;
  } else {
    const headerRes = await withSheetsQuotaRetry(
      () => sheets.spreadsheets.values.get({ spreadsheetId: brand.spreadsheetId, range: `${safeTab}!1:1` }),
      `header ${brand.sheetTabName}`
    );
    headers = (headerRes.data.values?.[0] || []).map((h) => String(h || '').trim().toLowerCase());
    headerCache.set(cacheKey, { headers, at: Date.now() });
  }

  const updates: Array<{ range: string; values: string[][] }> = [];
  const pushUpdate = (headerNames: string[], value: string | undefined) => {
    if (value === undefined) return;
    for (const h of headerNames) {
      const idx = headers.indexOf(h);
      if (idx >= 0) {
        const colLetter = columnIndexToLetter(idx);
        updates.push({
          range: `${safeTab}!${colLetter}${rowNumber}`,
          values: [[value]],
        });
        return;
      }
    }
  };

  pushUpdate(['automation status'], patch.automationStatus);
  pushUpdate(['reason', 'reason of draft', 'rejection reason', 'qa reason'], patch.reason);
  pushUpdate(['product url', 'preview url', 'url'], patch.productUrl);
  pushUpdate(['product status', 'draft/active', 'shopify status'], patch.productStatus);
  pushUpdate(['shopify product id'], patch.shopifyProductId);
  if (updates.length > 0) pushUpdate(['last updated'], sheetUpdateTimestamp());

  if (updates.length > 0) {
    await withSheetsQuotaRetry(
      () =>
        sheets.spreadsheets.values.batchUpdate({
          spreadsheetId: brand.spreadsheetId,
          requestBody: {
            valueInputOption: 'USER_ENTERED',
            data: updates,
          },
        }),
      `write row ${rowNumber} ${brand.sheetTabName}`
    );
  }
}

export async function testBrandSheetConnection(params: {
  provider: 'google-sheets' | 'microsoft-excel';
  spreadsheetId: string;
  sheetTabName: string;
}): Promise<{
  ok: boolean;
  provider: string;
  spreadsheetTitle?: string;
  availableTabs?: string[];
  rowCount?: number;
  headers?: string[];
  forbiddenInventoryColumns?: string[];
  error?: string;
}> {
  const useMs = params.provider === 'microsoft-excel' || isMicrosoftLink(params.spreadsheetId);

  if (useMs) {
    try {
      const token = await getMicrosoftGraphToken();
      if (!token) {
        return {
          ok: false,
          provider: 'microsoft-excel',
          error:
            'Add Microsoft Graph Tenant ID, Client ID & Client Secret in Store & Sheet Setup to auto-sync live Microsoft Excel / SharePoint links.',
        };
      }
      const encoded = encodeMicrosoftSharingUrl(params.spreadsheetId);
      const sheetsRes = await fetch(
        `https://graph.microsoft.com/v1.0/shares/${encoded}/driveItem/workbook/worksheets`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!sheetsRes.ok) {
        return {
          ok: false,
          provider: 'microsoft-excel',
          error: `Microsoft Excel link failed (HTTP ${sheetsRes.status}). Verify SharePoint/OneDrive permissions.`,
        };
      }
      const sheetsJson = (await sheetsRes.json()) as { value?: Array<{ name: string }> };
      const availableTabs = (sheetsJson.value || []).map((s) => s.name);

      const tabEncoded = encodeURIComponent(params.sheetTabName);
      const rangeRes = await fetch(
        `https://graph.microsoft.com/v1.0/shares/${encoded}/driveItem/workbook/worksheets('${tabEncoded}')/usedRange(valuesOnly=true)`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!rangeRes.ok) {
        return {
          ok: false,
          provider: 'microsoft-excel',
          availableTabs,
          error: `Tab "${params.sheetTabName}" not found. Available tabs: ${availableTabs.join(', ')}`,
        };
      }
      const rangeJson = (await rangeRes.json()) as { values?: unknown[][] };
      const rows = rangeJson.values || [];
      const headers = (rows[0] || []).map((h) => String(h || '').trim());

      return {
        ok: true,
        provider: 'microsoft-excel',
        spreadsheetTitle: 'Microsoft Excel Online Workbook',
        availableTabs,
        rowCount: Math.max(0, rows.length - 1),
        headers,
        forbiddenInventoryColumns: detectForbiddenInventoryColumns(headers),
      };
    } catch (err) {
      return {
        ok: false,
        provider: 'microsoft-excel',
        error: err instanceof Error ? err.message : 'Microsoft Excel connection failed',
      };
    }
  }

  try {
    const sheets = getSheetsClient();
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: params.spreadsheetId,
      fields: 'properties.title,sheets.properties.title',
    });
    const availableTabs = (meta.data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean);

    const safeTab = params.sheetTabName.includes(' ')
      ? `'${params.sheetTabName.replace(/'/g, "''")}'`
      : params.sheetTabName;

    const vals = await sheets.spreadsheets.values.get({
      spreadsheetId: params.spreadsheetId,
      range: `${safeTab}!A1:CZ`,
    });
    const rows = vals.data.values || [];
    const headers = (rows[0] || []).map((h) => String(h || '').trim());

    return {
      ok: true,
      provider: 'google-sheets',
      spreadsheetTitle: meta.data.properties?.title || params.spreadsheetId,
      availableTabs,
      rowCount: Math.max(0, rows.length - 1),
      headers,
      forbiddenInventoryColumns: detectForbiddenInventoryColumns(headers),
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'google-sheets',
      error: err instanceof Error ? err.message : 'Google Sheets connection failed',
    };
  }
}

export function detectForbiddenInventoryColumns(headers: string[]): string[] {
  return headers.filter((h) => FORBIDDEN_INVENTORY_HEADERS.has(h.trim().toLowerCase()));
}

/**
 * Generates an upgraded VIP Brand Master Sheet Template (.xlsx) containing
 * the exact existing VIP/ALFA/Skybags/Aristocrat columns PLUS the 5 Automation Control Columns
 * (with color-coded header highlights & Excel dropdown validation for Automation Status).
 */
export async function buildUpgradedVipTemplateWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Shopify AI Catalog Automation Portal (VIP Industries)';

  const ws = wb.addWorksheet('Brand Master Sheet');

  const automationHeaders = [
    'Automation Status',
    'Raw Image Links (Drive / OneDrive)',
    'Reason',
    'Product URL',
    'Product Status',
    'Shopify Product ID',
  ];

  const existingVipHeaders = [
    'Category',
    'EAN',
    'Seller SKU',
    'Division',
    'Brand',
    'Style code',
    'Range Descriptor',
    'Product Tag',
    'Collections',
    'Product Name for PDP',
    'Nickname for PLP',
    'Colour',
    'Product ID Type',
    'MRP',
    'LP',
    'Consumer Discount',
    'Updated LP',
    'Product Description',
    'Monobrand Category',
    'Monobrand Sub Category',
    'HSN Code',
    'gst_high_tax_percent',
    'Packaging Height (cm)',
    'Packaging Length (cm)',
    'Packaging Width (cm)',
    'Packaging Weight (gm)',
    'Product Height (cm)',
    'Product Length (cm)',
    'Product Width (cm)',
    'Product Weight (gm)',
    'Capacity (Ltr)',
    'Dimensions Unit Of Measure',
    'Weight Unit of Measure',
    'Country of Origin',
    'Gender',
    'AgeGroup',
    'Year',
    'Outer Material',
    'Inner Material',
    'Material Care',
    'Closure Type',
    'Strap Type',
    'Style Name',
    'Expandable',
    'Laptop Sleeve',
    'Laptop Size',
    'Tablet Sleeve',
    'Rain Cover',
    'Water Proof',
    'Number of Compartments',
    'Number of Zips',
    'Number of Pockets',
    'Side Pockets',
    'Number of External Pockets',
    'Number of Wheels',
    'Locking Mechanism',
    'Warranty Type',
    'Warranty Duration',
    'Key Features 1',
    'Key Features 2',
    'Key Features 3',
    'Key Features 4',
    'Key Features 5',
    'Key Features 6',
    'Key Features 7',
    'Occasion',
    'Luggage Cover',
    'Pattern',
    'Terms & Conditions',
  ];

  const allHeaders = [...automationHeaders, ...existingVipHeaders];
  ws.columns = allHeaders.map((h) => ({ header: h, key: h, width: Math.max(18, h.length + 4) }));
  ws.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  allHeaders.forEach((_, idx) => {
    const cell = headerRow.getCell(idx + 1);
    const isControl = idx < automationHeaders.length;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isControl ? 'FF4F46E5' : 'FF0F172A' },
    };
    cell.alignment = { vertical: 'middle' };
  });

  // Add sample row demonstrating VIP format + Automation columns
  ws.addRow({
    'Automation Status': 'Dont Upload',
    'Raw Image Links (Drive / OneDrive)': 'https://1drv.ms/i/s!YOUR_ONEDRIVE_OR_GOOGLE_DRIVE_LINK',
    Reason: '',
    'Product URL': '',
    'Product Status': '',
    'Shopify Product ID': '',
    Category: 'Luggage',
    EAN: '8909074001710',
    'Seller SKU': 'VEROS55CPA',
    Brand: 'VIP',
    'Style code': 'VEROS55CPA',
    'Range Descriptor': 'VERO',
    'Product Tag': 'Cabin Strolley 55 Cms',
    'Product Name for PDP': 'VIP VERO STROLLY 55 360° CHAMPAGNE',
    'Nickname for PLP': 'VIP Vero Cabin',
    Colour: 'CHAMPAGNE',
    'Product ID Type': 'EAN',
    MRP: 5275,
    LP: 3500,
    'Consumer Discount': '34%',
    'Updated LP': 3690,
    'Product Description':
      'Scratch-resistant polycarbonate cabin luggage with flushed TSA lock, anti-theft zipper, and 8 silent dual wheels.',
    'Monobrand Category': 'Hard Luggage',
    'Monobrand Sub Category': 'Cabin',
    'HSN Code': '42021220',
    gst_high_tax_percent: 18,
    'Product Height (cm)': 55,
    'Product Length (cm)': 39,
    'Product Width (cm)': 23,
    'Product Weight (gm)': 2440,
    'Capacity (Ltr)': 48,
    'Country of Origin': 'India',
    'Outer Material': 'Polycarbonate',
    'Inner Material': 'Polyester',
    'Number of Wheels': '8 Wheels',
    'Locking Mechanism': 'Flushed TSA',
    'Warranty Type': 'International',
    'Warranty Duration': '3 Year International Warranty',
  });

  // Add Excel data validation dropdown on Automation Status column (rows 2..500)
  for (let r = 2; r <= 500; r++) {
    ws.getCell(`A${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Dont Upload,Upload,Image Upload,Price Update,Uploaded,GO live,Not to take"'],
    };
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/**
 * Reconciles Master Sheet rows with REAL live Shopify store products (matched by variant SKU).
 * Fixes stale "Uploaded" / "Pending" / false "Active" cells so every live product shows:
 *   Automation Status = "GO live", Product Status = "Active", live storefront Product URL, and Shopify Product ID.
 */
export async function syncMasterSheetWithShopifyLiveStatus(brandId?: string): Promise<{
  checkedRows: number;
  syncedLive: number;
  syncedDraft: number;
  clearedFalseActive: number;
}> {
  const liveProducts = await listShopifyProducts(20);
  const skuMap = new Map<
    string,
    {
      product: (typeof liveProducts)[number];
      variantId: string;
    }
  >();

  for (const prod of liveProducts) {
    for (const v of prod.variants) {
      const k = (v.sku || '').trim().toLowerCase();
      if (k) {
        skuMap.set(k, { product: prod, variantId: v.id });
      }
    }
  }

  const storefrontBase = (
    stateStore.getStoreConnection().shopifyStorefrontUrl || ''
  ).replace(/\/$/, '');

  const rows = stateStore.getMasterSheet(brandId);
  let syncedLive = 0;
  let syncedDraft = 0;
  let clearedFalseActive = 0;

  for (const row of rows) {
    const hit = skuMap.get(row.sku.trim().toLowerCase());
    if (hit) {
      const { product, variantId } = hit;
      if (product.status === 'ACTIVE') {
        const liveUrl =
          product.onlineStoreUrl ||
          (storefrontBase && product.handle
            ? `${storefrontBase}/products/${product.handle}`
            : product.onlineStorePreviewUrl);
        // Preserve "Price Update" or explicit "Upload" if user intentionally queued a live SKU for update
        const nextStatus: AutomationStatus =
          row.automationStatus === 'Price Update' || row.automationStatus === 'Upload'
            ? row.automationStatus
            : 'GO live';
        stateStore.updateMasterRowControlColumns(row.brandId, row.rowNumber, {
          automationStatus: nextStatus,
          productStatus: 'Active',
          productUrl: liveUrl,
          shopifyProductId: product.id,
          shopifyVariantId: variantId,
          reason: nextStatus === 'GO live' ? '' : row.reason,
        });
        syncedLive += 1;
      } else if (product.status === 'DRAFT') {
        const nextStatus: AutomationStatus =
          row.automationStatus === 'Not to take' ||
          row.automationStatus === 'Upload' ||
          row.automationStatus === 'Price Update'
            ? row.automationStatus
            : 'Uploaded';
        stateStore.updateMasterRowControlColumns(row.brandId, row.rowNumber, {
          automationStatus: nextStatus,
          productStatus: 'Draft',
          productUrl: product.onlineStorePreviewUrl || row.productUrl,
          shopifyProductId: product.id,
          shopifyVariantId: variantId,
        });
        syncedDraft += 1;
      }
    } else if (row.productStatus && !row.shopifyProductId) {
      // Clear stale legacy "Active" or "Draft" badges on products that have NEVER been uploaded to this store
      stateStore.updateMasterRowControlColumns(row.brandId, row.rowNumber, {
        productStatus: '',
        productUrl: '',
      });
      clearedFalseActive += 1;
    }
  }

  return {
    checkedRows: rows.length,
    syncedLive,
    syncedDraft,
    clearedFalseActive,
  };
}

/**
 * Exports the current Master Sheet (for 1 brand or all brands) with ALL updated Automation Statuses
 * ("GO live", "Not to take", "Dont Upload"), live Product URLs, Product Status, Reason, Shopify Product ID,
 * Image Links, and all VIP product/metafield columns — ready to edit and re-upload with ZERO conflicts!
 */
export async function buildUpdatedMasterSheetWorkbook(brandId?: string): Promise<{
  buffer: Buffer;
  filename: string;
  rowCount: number;
}> {
  const brand = brandId && brandId !== 'ALL' ? stateStore.getBrandById(brandId) : null;
  const rows = stateStore.getMasterSheet(brandId);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Shopify AI Bulk Automation — VIP Industries';
  wb.created = new Date();

  const sheetTitle = brand ? `${brand.name} Updated Sheet` : 'All Brands Updated Sheet';
  const ws = wb.addWorksheet(sheetTitle.slice(0, 31), {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }],
  });

  const controlHeaders = [
    'Automation Status',
    'Raw Image Links (Drive / OneDrive)',
    'Reason',
    'Product URL',
    'Product Status',
    'Shopify Product ID',
  ];

  const dataHeaders = [
    'Brand',
    'Seller SKU',
    'Product Name for PDP',
    'Nickname for PLP',
    'Range Descriptor',
    'Colour',
    'Monobrand Category',
    'Monobrand Sub Category',
    'MRP',
    'LP',
    'EAN',
    'HSN Code',
    'GST_High_Tax_Percent',
    'Product Weight (gm)',
    'Product Description',
    'Tags',
    'SEO Title',
    'SEO Description',
    'Key Features 1',
    'Key Features 2',
    'Key Features 3',
    'Key Features 4',
    'Key Features 5',
    'Key Features 6',
    'Key Features 7',
    'Outer Material',
    'Inner Material',
    'Material Care',
    'Closure Type',
    'Strap Type',
    'Expandable',
    'Laptop Sleeve',
    'Laptop Size',
    'Tablet Sleeve',
    'Rain Cover',
    'Water Proof',
    'Number of Compartments',
    'Number of Zips',
    'Number of Pockets',
    'Side Pockets',
    'Number of External Pockets',
    'Number of Wheels',
    'Locking Mechanism',
    'Warranty Type',
    'Warranty Duration',
    'Country of Origin',
    'Pattern',
    'Terms & Conditions',
    'Product Height (cm)',
    'Product Length (cm)',
    'Product Width (cm)',
    'Capacity (Ltr)',
  ];

  const allHeaders = [...controlHeaders, ...dataHeaders];
  ws.addRow(allHeaders);

  const headerRow = ws.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell, colNum) => {
    const isControl = colNum <= controlHeaders.length;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isControl ? 'FF4F46E5' : 'FF1E293B' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  });

  const statusFillMap: Record<string, { bg: string; fg: string }> = {
    'GO live': { bg: 'FFDCFCE7', fg: 'FF166534' },
    'Not to take': { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    Upload: { bg: 'FFE0E7FF', fg: 'FF3730A3' },
    'Price Update': { bg: 'FFF3E8FF', fg: 'FF6B21A8' },
    Uploaded: { bg: 'FFE0F2FE', fg: 'FF075985' },
    'Dont Upload': { bg: 'FFF1F5F9', fg: 'FF475569' },
  };

  for (const r of rows) {
    const mf = r.vipMetafields || {};
    const kf = r.keyFeatures || [];
    const weightGm = r.weight ? Math.round(r.weight * 1000) : '';

    const values = [
      r.automationStatus,
      (r.imageSources || []).join(', '),
      r.reason || '',
      r.productUrl || '',
      r.productStatus || '',
      r.shopifyProductId || '',
      r.vendor || r.brandName,
      r.sku,
      r.title,
      r.nicknameForPlp || '',
      r.rangeDescriptor || '',
      r.colour || r.option1Value || '',
      r.productType || '',
      r.option2Value || '',
      r.compareAtPrice ?? '',
      r.price ?? '',
      r.barcode || '',
      r.hsnCode || mf['custom.hsn'] || '',
      r.gstPercent || '',
      weightGm,
      r.description || '',
      (r.tags || []).join(', '),
      r.seoTitle || '',
      r.seoDescription || '',
      kf[0] || '',
      kf[1] || '',
      kf[2] || '',
      kf[3] || '',
      kf[4] || '',
      kf[5] || '',
      kf[6] || '',
      mf['custom.outer_material'] || '',
      mf['custom.inner_material'] || '',
      mf['custom.material_care'] || '',
      mf['custom.closure_type'] || '',
      mf['custom.strap_type'] || '',
      mf['custom.expandable'] || '',
      mf['custom.laptop_sleeve'] || '',
      mf['custom.laptop_size'] || '',
      mf['custom.tablet_sleeve'] || '',
      mf['custom.rain_cover'] || '',
      mf['custom.water_proof'] || '',
      mf['custom.number_of_compartments'] || '',
      mf['custom.number_of_zips'] || '',
      mf['custom.number_of_pockets'] || '',
      mf['custom.side_pockets'] || '',
      mf['custom.number_of_external_pockets'] || '',
      mf['custom.number_of_wheels'] || '',
      mf['custom.locking_mechanism'] || '',
      mf['custom.warranty_type'] || '',
      mf['custom.warranty_duration'] || '',
      mf['custom.country_of_origin'] || '',
      mf['custom.pattern'] || '',
      mf['custom.terms_conditions'] || '',
      mf['dimension.height_cm'] || '',
      mf['dimension.length_cm'] || '',
      mf['dimension.width_cm'] || '',
      mf['dimension.capacity_l'] || '',
    ];

    const excelRow = ws.addRow(values);
    const colors = statusFillMap[r.automationStatus] || statusFillMap['Dont Upload'];
    excelRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors.bg } };
    excelRow.getCell(1).font = { bold: true, color: { argb: colors.fg } };
    if (r.productStatus === 'Active') {
      excelRow.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      excelRow.getCell(5).font = { bold: true, color: { argb: 'FF166534' } };
    }
  }

  // Excel dropdown validation on Automation Status
  const maxValRow = Math.max(rows.length + 50, 200);
  for (let rowNum = 2; rowNum <= maxValRow; rowNum++) {
    ws.getCell(`A${rowNum}`).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Dont Upload,Upload,Image Upload,Price Update,Uploaded,GO live,Not to take"'],
    };
  }

  ws.getColumn(1).width = 18;
  ws.getColumn(2).width = 48;
  ws.getColumn(3).width = 36;
  ws.getColumn(4).width = 44;
  ws.getColumn(5).width = 15;
  ws.getColumn(6).width = 30;
  for (let c = controlHeaders.length + 1; c <= allHeaders.length; c++) {
    const h = allHeaders[c - 1] || '';
    ws.getColumn(c).width = Math.min(Math.max(h.length + 4, 15), 36);
  }

  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(rows.length + 1, 2), column: allHeaders.length },
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const safeName = (brand ? brand.name : 'All-6-Brands').replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
    filename: `${safeName}-Updated-MasterSheet-${stamp}.xlsx`,
    rowCount: rows.length,
  };
}
