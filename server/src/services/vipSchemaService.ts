import fs from 'fs';
import path from 'path';
import { MasterSheetRow } from '../types/index.js';

export type VipStandardProductType = 'HL' | 'SL' | 'BP' | 'DF' | 'FS';

export interface MetafieldDefEntry {
  owner: 'Products' | 'Variants' | 'Collections';
  handle: string;
  namespace: string;
  key: string;
  type: string;
}

export interface CustomCollectionRef {
  id: string;
  handle: string;
  title: string;
  templateSuffix: string;
}

const REFERENCE_DIR = path.resolve(process.cwd(), 'data/shopify-reference');

function parseSimpleCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

let cachedMetafieldDefs: Map<string, MetafieldDefEntry> | null = null;
let cachedCustomCollections: CustomCollectionRef[] | null = null;

export function getMetafieldDefinitionsMap(): Map<string, MetafieldDefEntry> {
  if (cachedMetafieldDefs) return cachedMetafieldDefs;
  const map = new Map<string, MetafieldDefEntry>();
  const csvPath = path.join(REFERENCE_DIR, 'Metafield_Definitions.csv');
  if (!fs.existsSync(csvPath)) {
    cachedMetafieldDefs = map;
    return map;
  }

  const lines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) {
    cachedMetafieldDefs = map;
    return map;
  }
  const headers = parseSimpleCsvLine(lines[0]).map((h) => h.trim());
  const ownerIdx = headers.indexOf('Owner');
  const handleIdx = headers.indexOf('Handle');
  const typeIdx = headers.indexOf('Type');
  const nsIdx = headers.indexOf('Namespace');
  const keyIdx = headers.indexOf('Key');

  for (let i = 1; i < lines.length; i++) {
    const cols = parseSimpleCsvLine(lines[i]);
    const owner = (cols[ownerIdx] || '').trim() as MetafieldDefEntry['owner'];
    const handle = (cols[handleIdx] || '').trim();
    const type = (cols[typeIdx] || '').trim();
    const namespace = (cols[nsIdx] || '').trim();
    const key = (cols[keyIdx] || '').trim();
    if (!owner || !handle || !type) continue;
    map.set(`${owner}:${handle.toLowerCase()}`, {
      owner,
      handle,
      namespace,
      key,
      type,
    });
  }
  cachedMetafieldDefs = map;
  return map;
}

export function getCustomCollectionsReference(): CustomCollectionRef[] {
  if (cachedCustomCollections) return cachedCustomCollections;
  const list: CustomCollectionRef[] = [];
  const csvPath = path.join(REFERENCE_DIR, 'Custom_Collections.csv');
  if (!fs.existsSync(csvPath)) {
    cachedCustomCollections = list;
    return list;
  }

  const lines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) {
    cachedCustomCollections = list;
    return list;
  }
  const headers = parseSimpleCsvLine(lines[0]).map((h) => h.trim());
  const idIdx = headers.indexOf('ID');
  const handleIdx = headers.indexOf('Handle');
  const titleIdx = headers.indexOf('Title');
  const suffixIdx = headers.indexOf('Template Suffix');

  for (let i = 1; i < lines.length; i++) {
    const cols = parseSimpleCsvLine(lines[i]);
    const handle = (cols[handleIdx] || '').trim();
    if (!handle) continue;
    list.push({
      id: (cols[idIdx] || '').trim(),
      handle,
      title: (cols[titleIdx] || '').trim(),
      templateSuffix: (cols[suffixIdx] || '').trim(),
    });
  }
  cachedCustomCollections = list;
  return list;
}

export function normalizeVipVendor(rawVendor: string, fallbackBrand?: string): string {
  const v = (rawVendor || fallbackBrand || '').trim().toLowerCase();
  if (v.includes('caprese')) return 'Caprese';
  if (v.includes('skybag')) return 'Skybags';
  if (v.includes('aristocrat')) return 'Aristocrat';
  if (v.includes('alfa')) return 'Alfa';
  if (v.includes('savoy')) return 'Savoy';
  if (v.includes('vip')) return 'VIP';
  return rawVendor?.trim() || fallbackBrand?.trim() || 'VIP';
}

export function getBrandTemplateSuffix(vendor: string, tags: string[] = []): string {
  const v = normalizeVipVendor(vendor).toLowerCase();
  const isBf = tags.some((t) => t.toLowerCase() === 'black-friday');
  if (v === 'vip') return isBf ? 'vip-black-friday' : '';
  if (v === 'savoy') return 'savoy-paris';
  if (v === 'caprese') return isBf ? 'caprese-black-friday' : 'caprese';
  if (v === 'skybags') return isBf ? 'skybags-black-friday' : 'skybags';
  if (v === 'aristocrat') return isBf ? 'aristocrat-black-friday' : 'aristocrat';
  if (v === 'alfa') return isBf ? 'alfa-black-friday' : 'alfa';
  return '';
}

export function getBrandHandlePrefix(vendor: string): string {
  const v = normalizeVipVendor(vendor).toLowerCase();
  if (v === 'savoy') return 'savoy-paris';
  return v;
}

export function normalizeStandardProductType(
  rawType: string,
  vendor: string,
  categoryHint?: string,
  titleHint?: string
): VipStandardProductType {
  const direct = (rawType || '').trim().toUpperCase();
  if (direct === 'HL' || direct === 'SL' || direct === 'BP' || direct === 'DF' || direct === 'FS') {
    return direct;
  }
  const combined = `${rawType} ${categoryHint || ''} ${titleHint || ''}`.toLowerCase();
  if (combined.includes('duffle') || combined.includes('duffel')) return 'DF';
  if (combined.includes('backpack') || combined.includes('rucksack') || combined.includes('laptop bag')) {
    return 'BP';
  }
  if (
    combined.includes('soft luggage') ||
    combined.includes('soft trolley') ||
    combined.includes('softside') ||
    combined.includes('strolley')
  ) {
    return 'SL';
  }
  if (
    combined.includes('hard luggage') ||
    combined.includes('hard trolley') ||
    combined.includes('hardside') ||
    combined.includes('polycarbonate') ||
    combined.includes('polypropylene') ||
    combined.includes('trolley')
  ) {
    return 'HL';
  }
  if (
    normalizeVipVendor(vendor) === 'Caprese' ||
    combined.includes('handbag') ||
    combined.includes('tote') ||
    combined.includes('sling') ||
    combined.includes('satchel') ||
    combined.includes('wallet') ||
    combined.includes('clutch') ||
    combined.includes('baguette') ||
    combined.includes('hobo') ||
    combined.includes('crossbody') ||
    combined.includes('fashion')
  ) {
    return 'FS';
  }
  return 'HL';
}

export function slugifyHandle(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

/**
 * Cleans client listing titles (removes Amazon/Myntra pipe-delimited SEO stuffing,
 * normalizes casing) for VIP Bags PDP & Handle standards.
 */
export function cleanVipProductTitle(rawTitle: string, vendor: string): string {
  let clean = (rawTitle || '').trim();
  // Strip everything after "|" or " - Perfect for..." marketing clutter
  if (clean.includes('|')) {
    clean = clean.split('|')[0].trim();
  }
  clean = clean.replace(/\s+/g, ' ').trim();
  // Convert ALL CAPS short product names to Title Case while keeping acronyms
  if (clean && clean === clean.toUpperCase() && clean.length > 4) {
    clean = clean
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  const canonicalVendor = normalizeVipVendor(vendor);
  if (clean && !clean.toLowerCase().startsWith(canonicalVendor.toLowerCase())) {
    clean = `${canonicalVendor} ${clean}`;
  }
  return clean;
}

/**
 * Strips colour/size suffixes to compute a shared productGroupKey / handle
 * when multiple colour/size SKUs belong to one Shopify product.
 */
export function buildProductHandleAndGroupKey(params: {
  explicitHandle?: string;
  title: string;
  vendor: string;
  styleName?: string;
  subCategory?: string;
  colour?: string;
  size?: string;
  sku: string;
}): { handle: string; groupKey: string } {
  const prefix = getBrandHandlePrefix(params.vendor);
  if (params.explicitHandle?.trim()) {
    const h = slugifyHandle(params.explicitHandle);
    return { handle: h, groupKey: h };
  }

  let baseTitle = cleanVipProductTitle(params.title, params.vendor);
  if (params.colour?.trim()) {
    const colEsc = params.colour.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    baseTitle = baseTitle.replace(new RegExp(`\\b${colEsc}\\b`, 'gi'), '').replace(/\s+/g, ' ').trim();
  }
  let slug = slugifyHandle(baseTitle || params.styleName || params.sku);
  if (!slug.startsWith(prefix)) {
    slug = `${prefix}-${slug}`;
  }
  return { handle: slug, groupKey: slug };
}

export function stripUnitsToDecimal(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = String(raw)
    .replace(/,/g, '')
    .replace(/\b(cm|cms|mm|kg|kgs|gm|gms|g|l|ltr|ltrs|litres|liters)\b/gi, '')
    .trim();
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const n = Number(match[0]);
  if (!Number.isFinite(n)) return null;
  return String(Number(n.toFixed(3)));
}

export function resolveMetafieldType(
  owner: 'Products' | 'Variants',
  namespace: string,
  key: string,
  value: string
): string {
  const defs = getMetafieldDefinitionsMap();
  const found = defs.get(`${owner}:${namespace.toLowerCase()}.${key.toLowerCase()}`);
  if (found) return found.type;

  if (namespace === 'dimension') return 'number_decimal';
  if (key === 'gallery') return 'list.file_reference';
  if (key === 'non_returnable' || value === 'true' || value === 'false') return 'boolean';
  if (
    key === 'material_care' ||
    key === 'warranty_description' ||
    key === 'delivery_description' ||
    key === 'return_description' ||
    key === 'support_text' ||
    key === 'featured_description'
  ) {
    return 'multi_line_text_field';
  }
  if (
    key === 'type' ||
    key === 'spec_title' ||
    key === 'spec_description' ||
    key === 'feature_list_titles' ||
    key === 'features_list_descs'
  ) {
    return 'list.single_line_text_field';
  }
  return 'single_line_text_field';
}

export function formatMetafieldValueForType(type: string, rawValue: string): string | null {
  const val = String(rawValue ?? '').trim();
  if (!val || val.toLowerCase() === 'na' || val.toLowerCase() === 'n/a') return null;

  if (type === 'number_decimal') {
    return stripUnitsToDecimal(val);
  }
  if (type === 'number_integer') {
    const n = parseInt(val.replace(/[^\d-]/g, ''), 10);
    return Number.isFinite(n) ? String(n) : null;
  }
  if (type === 'boolean') {
    const low = val.toLowerCase();
    if (low === 'yes' || low === 'true' || low === '1') return 'true';
    if (low === 'no' || low === 'false' || low === '0') return 'false';
    return null;
  }
  if (type === 'list.single_line_text_field') {
    if (val.startsWith('[')) return val;
    const arr = val
      .split(/[\n|;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return arr.length ? JSON.stringify(arr) : null;
  }
  return val;
}

const PRODUCT_METAFIELD_KEYS = new Set([
  'custom.filter_product_type',
  'custom.type',
  'custom.pattern',
  'custom.brand_type',
  'custom.description',
  'custom.description_subtitle',
  'custom.subtitle',
  'custom.material_care',
  'custom.support_text',
  'custom.warranty_title',
  'custom.warranty_description',
  'custom.warranty_type',
  'custom.warranty_duration',
  'custom.delivery_title',
  'custom.delivery_description',
  'custom.return_title',
  'custom.return_description',
  'custom.feature_list_title',
  'custom.feature_list_titles',
  'custom.features_list_descs',
  'custom.spec_title',
  'custom.spec_description',
  'custom.featured_title',
  'custom.featured_description',
  'custom.custom_label_0',
  'product.featured_description',
]);

const VARIANT_METAFIELD_KEYS = new Set([
  'custom.inner_material',
  'custom.outer_material',
  'custom.number_of_compartments',
  'custom.nickname_for_plp',
  'custom.number_of_zips',
  'custom.closure_type',
  'custom.strap_type',
  'custom.number_of_pockets',
  'custom.number_of_external_pockets',
  'custom.side_pockets',
  'custom.locking_mechanism',
  'custom.number_of_wheels',
  'custom.luggage_size',
  'custom.expandable',
  'custom.laptop_sleeve',
  'custom.rain_cover',
  'custom.laptop_size',
  'custom.tablet_sleeve',
  'custom.non_returnable',
  'dimension.height_cm',
  'dimension.length_cm',
  'dimension.width_cm',
  'dimension.weight_kg',
  'dimension.capacity_l',
]);

export function splitRowMetafields(row: MasterSheetRow): {
  productMetafields: Array<{ namespace: string; key: string; type: string; value: string }>;
  variantMetafields: Array<{ namespace: string; key: string; type: string; value: string }>;
} {
  const combined: Record<string, string> = {
    ...(row.vipMetafields || {}),
    ...(row.productMetafields || {}),
    ...(row.variantMetafields || {}),
  };

  if (row.nicknameForPlp && !combined['custom.nickname_for_plp']) {
    combined['custom.nickname_for_plp'] = row.nicknameForPlp;
  }
  if (row.weight && row.weight > 0 && !combined['dimension.weight_kg']) {
    combined['dimension.weight_kg'] = String(row.weight);
  }
  if (row.keyFeatures?.length && !combined['custom.feature_list_titles']) {
    combined['custom.feature_list_titles'] = JSON.stringify(row.keyFeatures.slice(0, 7));
  }

  const productMetafields: Array<{ namespace: string; key: string; type: string; value: string }> = [];
  const variantMetafields: Array<{ namespace: string; key: string; type: string; value: string }> = [];

  for (const [fullKey, rawVal] of Object.entries(combined)) {
    const dotIdx = fullKey.indexOf('.');
    if (dotIdx <= 0) continue;
    const namespace = fullKey.slice(0, dotIdx).trim();
    const key = fullKey.slice(dotIdx + 1).trim();
    const normalizedFull = `${namespace.toLowerCase()}.${key.toLowerCase()}`;

    if (VARIANT_METAFIELD_KEYS.has(normalizedFull) || namespace.toLowerCase() === 'dimension') {
      const type = resolveMetafieldType('Variants', namespace, key, rawVal);
      const formatted = formatMetafieldValueForType(type, rawVal);
      if (formatted !== null) {
        variantMetafields.push({ namespace, key, type, value: formatted });
      }
    } else if (PRODUCT_METAFIELD_KEYS.has(normalizedFull) || row.productMetafields?.[fullKey]) {
      const type = resolveMetafieldType('Products', namespace, key, rawVal);
      const formatted = formatMetafieldValueForType(type, rawVal);
      if (formatted !== null) {
        productMetafields.push({ namespace, key, type, value: formatted });
      }
    }
  }

  return { productMetafields, variantMetafields };
}

/**
 * Matches a product's brand, category/sub-category, and sheet collection hints
 * against Custom_Collections.csv handles.
 */
export function matchCustomCollectionHandles(params: {
  vendor: string;
  productType: VipStandardProductType;
  tags: string[];
  explicitHandles?: string[];
  filterProductType?: string;
}): string[] {
  const refs = getCustomCollectionsReference();
  const refByHandle = new Map(refs.map((r) => [r.handle.toLowerCase(), r.handle]));
  const matched = new Set<string>();

  for (const h of params.explicitHandles || []) {
    const clean = slugifyHandle(h);
    if (refByHandle.has(clean)) matched.add(refByHandle.get(clean)!);
  }

  const prefix = getBrandHandlePrefix(params.vendor);
  const template = getBrandTemplateSuffix(params.vendor);
  const haystack = [params.filterProductType || '', ...params.tags].join(' ').toLowerCase();

  for (const col of refs) {
    if (col.templateSuffix && col.templateSuffix !== template) {
      continue;
    }
    const h = col.handle.toLowerCase();
    if (!h.startsWith(prefix) && col.templateSuffix !== template) {
      continue;
    }
    if (
      (haystack.includes('handbag') && h.includes('handbag')) ||
      (haystack.includes('tote') && h.includes('tote')) ||
      (haystack.includes('sling') && h.includes('sling')) ||
      (haystack.includes('crossbody') && h.includes('crossbody')) ||
      (haystack.includes('satchel') && h.includes('satchel')) ||
      (haystack.includes('wallet') && h.includes('wallet')) ||
      (haystack.includes('clutch') && h.includes('clutch')) ||
      (haystack.includes('hobo') && h.includes('hobo')) ||
      (haystack.includes('duffle') && h.includes('duffle')) ||
      (haystack.includes('backpack') && h.includes('backpack')) ||
      (haystack.includes('cabin') && h.includes('cabin')) ||
      (haystack.includes('medium') && h.includes('medium')) ||
      (haystack.includes('large') && h.includes('large'))
    ) {
      matched.add(col.handle);
    }
  }

  // Savoy shares one template across both luggage types. Check explicit and
  // inferred handles before applying the limit, keeping shared size collections.
  return Array.from(matched).filter((handle) => {
    if (template !== 'savoy-paris') return true;
    if (/^(savoy-)?hard-luggage-/.test(handle)) return params.productType === 'HL';
    if (/^(savoy-)?soft-luggage-/.test(handle)) return params.productType === 'SL';
    return true;
  }).slice(0, 8);
}
