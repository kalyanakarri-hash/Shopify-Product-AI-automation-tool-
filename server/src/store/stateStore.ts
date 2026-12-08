import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { env } from '../config/env.js';
import {
  AuditLogEntry,
  BrandSheetConfig,
  ExportHistoryEntry,
  ExportPreset,
  ImageConfig,
  MasterSheetRow,
  PipelineRunRecord,
  QAConfig,
  QAReport,
  ShopifyCollectionRecord,
  ShopifyProductRecord,
  SlackNotificationRecord,
  StoreConnectionSettings,
  StoredUser,
} from '../types/index.js';

interface RuntimeState {
  brands: BrandSheetConfig[];
  masterSheet: MasterSheetRow[];
  shopifyProducts: ShopifyProductRecord[];
  shopifyCollections: ShopifyCollectionRecord[];
  pipelineRuns: PipelineRunRecord[];
  qaReports: QAReport[];
  slackNotifications: SlackNotificationRecord[];
  imageConfig: ImageConfig;
  qaConfig: QAConfig;
  storeConnection: StoreConnectionSettings;
  exportPresets: ExportPreset[];
  exportHistory: ExportHistoryEntry[];
  autoPollEnabled: boolean;
  users: StoredUser[];
  auditLogs: AuditLogEntry[];
}

function createSeedUsers(): StoredUser[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'usr-admin',
      email: 'admin@storeops.local',
      name: 'Catalog Admin',
      role: 'admin',
      passwordHash: bcrypt.hashSync(process.env.ADMIN_INITIAL_PASSWORD || 'admin123', 10),
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-ops',
      email: 'ops@storeops.local',
      name: 'Project Manager (Ops)',
      role: 'ops',
      passwordHash: bcrypt.hashSync('ops123', 10),
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-dev',
      email: 'dev@storeops.local',
      name: 'Shopify Developer',
      role: 'developer',
      passwordHash: bcrypt.hashSync('dev123', 10),
      active: true,
      createdAt: now,
    },
    {
      id: 'usr-viewer',
      email: 'viewer@storeops.local',
      name: 'Export Viewer',
      role: 'viewer',
      passwordHash: bcrypt.hashSync('viewer123', 10),
      active: true,
      createdAt: now,
    },
  ];
}

const STATE_FILE = path.join(env.runtimeDir, 'state.json');

function ensureDirs() {
  fs.mkdirSync(env.runtimeDir, { recursive: true });
  fs.mkdirSync(env.processedImagesDir, { recursive: true });
}

export function createSeedBrands(): BrandSheetConfig[] {
  return [
    {
      id: 'brand-1',
      name: 'VIP',
      code: 'VIP',
      provider: 'microsoft-excel',
      spreadsheetId: env.googleSpreadsheetId || '',
      sheetTabName: 'VIP Master',
      defaultVendor: 'VIP',
      enabled: true,
      color: '#dc2626',
    },
    {
      id: 'brand-2',
      name: 'ALFA',
      code: 'ALFA',
      provider: 'microsoft-excel',
      spreadsheetId: env.googleSpreadsheetId || '',
      sheetTabName: 'ALFA Master',
      defaultVendor: 'ALFA',
      enabled: true,
      color: '#0ea5e9',
    },
    {
      id: 'brand-3',
      name: 'Skybags',
      code: 'SKY',
      provider: 'microsoft-excel',
      spreadsheetId: env.googleSpreadsheetId || '',
      sheetTabName: 'Skybags Master',
      defaultVendor: 'Skybags',
      enabled: true,
      color: '#2563eb',
    },
    {
      id: 'brand-4',
      name: 'Aristocrat',
      code: 'ARI',
      provider: 'microsoft-excel',
      spreadsheetId: env.googleSpreadsheetId || '',
      sheetTabName: 'Aristocrat Master',
      defaultVendor: 'Aristocrat',
      enabled: true,
      color: '#059669',
    },
    {
      id: 'brand-5',
      name: 'Caprese',
      code: 'CAP',
      provider: 'microsoft-excel',
      spreadsheetId: env.googleSpreadsheetId || '',
      sheetTabName: 'Caprese Master',
      defaultVendor: 'Caprese',
      enabled: true,
      color: '#e11d48',
    },
    {
      id: 'brand-6',
      name: 'Savoy Paris',
      code: 'SAV',
      provider: 'microsoft-excel',
      spreadsheetId: env.googleSpreadsheetId || '',
      sheetTabName: 'Savoy Paris Master',
      defaultVendor: 'Savoy Paris',
      enabled: true,
      color: '#7c3aed',
    },
  ];
}

export function createSeedMasterSheet(): MasterSheetRow[] {
  // Clean empty state by default — ready for real Test/Live Store & Brand Sheets!
  return [];
}

export function createSampleTestMasterSheet(): MasterSheetRow[] {
  return [
    // Brand 1 — VIP (Valid new Upload matching real VIP Vero Cabin)
    {
      brandId: 'brand-1',
      brandName: 'VIP',
      rowNumber: 2,
      sku: 'VEROS55CPA',
      title: 'VIP VERO STROLLY 55 360° CHAMPAGNE',
      nicknameForPlp: 'VIP Vero Cabin',
      rangeDescriptor: 'VERO',
      colour: 'CHAMPAGNE',
      hsnCode: '42021220',
      gstPercent: '18',
      description:
        'The VIP Vero brings fresh style and everyday travel ease together. Its scratch-resistant polycarbonate shell comes in soft pastel shades with flushed TSA lock, anti-theft zipper, and smooth 8 dual wheels.',
      vendor: 'VIP',
      productType: 'Hard Luggage',
      tags: ['Cabin Strolley 55 Cms', 'VERO', 'Hard Luggage', 'Cabin'],
      price: 3690,
      compareAtPrice: 5275,
      option1Name: 'Color',
      option1Value: 'CHAMPAGNE',
      option2Name: 'Size',
      option2Value: 'Cabin (55 cm)',
      barcode: '8909074001710',
      weight: 2.44,
      weightUnit: 'KILOGRAMS',
      keyFeatures: [
        'Scratch-resistant polycarbonate shell',
        'Smooth and silent 8 dual wheels',
        'Flushed TSA lock and anti-theft zipper',
      ],
      vipMetafields: {
        'custom.hsn': '42021220',
        'custom.outer_material': 'Polycarbonate',
        'custom.inner_material': 'Polyester',
        'custom.number_of_wheels': '8 Wheels',
        'custom.locking_mechanism': 'Flushed TSA',
        'custom.warranty_duration': '3-year International Warranty',
        'custom.nickname_for_plp': 'VIP Vero Cabin',
        'dimension.capacity_l': '48',
      },
      imageSources: [
        'demo://product/VEROS55CPA/front?bg=f5f0e6&accent=78350f&label=VIP+Vero+55+Champagne&w=1800&h=2200',
        'demo://product/VEROS55CPA/interior?bg=faf5eb&accent=92400e&label=Convipack+Interior&w=1600&h=1600',
      ],
      automationStatus: 'Upload',
      reason: '',
      productUrl: '',
      productStatus: '',
    },
    // Brand 1 — VIP (Failure example: LP=0 / #N/A)
    {
      brandId: 'brand-1',
      brandName: 'VIP',
      rowNumber: 3,
      sku: 'AERSTDATS',
      title: 'VIP AEROWAVE 8W SET 55+66 360° ATLANTIS',
      nicknameForPlp: 'VIP Aerowave Set of 2',
      colour: 'ATLANTIS',
      hsnCode: '42021220',
      description:
        'A good luggage set should make every kind of trip easier. Crafted from strong and durable polypropylene with smooth dual wheels and flushed combination lock.',
      vendor: 'VIP',
      productType: 'Hard Luggage',
      tags: ['Set of 2', 'AEROWAVE', 'Hard Luggage'],
      price: 0,
      compareAtPrice: 9170,
      rawPriceInvalidNote: 'Mktg LP - BFS is #N/A and LP is 0',
      option1Name: 'Color',
      option1Value: 'ATLANTIS',
      barcode: '8909074038709',
      imageSources: [],
      automationStatus: 'Upload',
      reason: '',
      productUrl: '',
      productStatus: '',
    },
    // Brand 2 — ALFA
    {
      brandId: 'brand-2',
      brandName: 'ALFA',
      rowNumber: 2,
      sku: 'FOTUFF55DPU',
      title: 'ALFA FORGE TUFF STROLLY 55 360° DARK PURPLE',
      nicknameForPlp: 'ALFA FORGE TUFF CABIN LUGGAGE DARK PURPLE',
      colour: 'DARK PURPLE',
      hsnCode: '42021220',
      description:
        'Alfa Forge Tuff is built with a durable no-break PP shell that handles the bumps and rush of travel. Features 360° 8 dual wheels, recessed 3-dial combination lock, and zippered convi-pack.',
      vendor: 'ALFA',
      productType: 'Hard Luggage',
      tags: ['Cabin', 'Hard Luggage', '3-Year-Warranty'],
      price: 1699,
      compareAtPrice: 5150,
      option1Name: 'Color',
      option1Value: 'DARK PURPLE',
      barcode: '8909074029911',
      weight: 2.8,
      weightUnit: 'KILOGRAMS',
      vipMetafields: {
        'custom.hsn': '42021220',
        'custom.outer_material': 'Polypropylene',
        'custom.number_of_wheels': '8 Wheels',
        'custom.warranty_duration': '3 Year International Warranty',
      },
      imageSources: [
        'demo://product/FOTUFF55DPU/front?bg=3b0764&accent=e9d5ff&label=ALFA+Forge+Tuff+55&w=1800&h=1800',
      ],
      automationStatus: 'Upload',
      reason: '',
      productUrl: '',
      productStatus: '',
    },
    // Brand 3 — Skybags
    {
      brandId: 'brand-3',
      brandName: 'Skybags',
      rowNumber: 2,
      sku: 'BPBDVS1GGN',
      title: 'SKYBAGS BUDDY V2 SCHOOL BACKPACK GIRAFFE GREEN',
      nicknameForPlp: 'Skybags Buddy V2 Backpack',
      colour: 'Green',
      hsnCode: '42021290',
      description:
        'Skybags Buddy V2 Giraffe Green makes every school day fun with breathable mesh back, chest strap, organized compartments for books and tiffin, and durable polyester build.',
      vendor: 'Skybags',
      productType: 'Backpack',
      tags: ['School Backpacks', 'Toddler', 'Backpack', 'Buddy V2'],
      price: 1260,
      compareAtPrice: 1500,
      option1Name: 'Color',
      option1Value: 'Green',
      barcode: '8909074018633',
      weight: 0.315,
      weightUnit: 'KILOGRAMS',
      imageSources: [
        'demo://product/BPBDVS1GGN/front?bg=dcfce7&accent=166534&label=Skybags+Buddy+V2&w=1600&h=1800',
      ],
      automationStatus: 'Upload',
      reason: '',
      productUrl: '',
      productStatus: '',
    },
    // Brand 4 — Aristocrat
    {
      brandId: 'brand-4',
      brandName: 'Aristocrat',
      rowNumber: 2,
      sku: 'ENVOYS75OCB',
      title: 'ARISTOCRAT ENVOY CHECK-IN TROLLEY OCEAN BLUE',
      nicknameForPlp: 'Aristocrat Envoy Large',
      colour: 'OCEAN BLUE',
      hsnCode: '42021220',
      description: 'TBD',
      vendor: 'Aristocrat',
      productType: 'Hard Luggage',
      tags: ['Check-in Trolley', 'Large', 'ENVOY'],
      price: 3540,
      compareAtPrice: 2999,
      option1Name: 'Color',
      option1Value: 'OCEAN BLUE',
      imageSources: [
        'demo://product/ENVOYS75OCB/lowres?bg=0c4a6e&accent=bae6fd&label=Low+Res+Preview&w=320&h=320',
      ],
      automationStatus: 'Upload',
      reason: '',
      productUrl: '',
      productStatus: '',
    },
    // Brand 5 — Caprese (Price Update Fast-Track)
    {
      brandId: 'brand-5',
      brandName: 'Caprese',
      rowNumber: 2,
      sku: 'SGAARMDBMN',
      title: 'Caprese Aarya Sling Medium — Blush & Maroon',
      nicknameForPlp: 'Caprese Aarya Sling',
      colour: 'Blush & Maroon',
      description:
        'Introducing the Caprese Aarya Sling Medium in Blush & Maroon crafted with structured faux leather, metallic branding, and adjustable sling strap.',
      vendor: 'Caprese',
      productType: 'FS',
      tags: ['Caprese', 'Aarya', 'Sling', 'Women'],
      price: 799.8,
      compareAtPrice: 3999,
      option1Name: 'Color',
      option1Value: 'Blush & Maroon',
      imageSources: [],
      automationStatus: 'Price Update',
      reason: '',
      productUrl: `${env.shopifyStorefrontUrl}/products/caprese-aarya-sling-medium`,
      productStatus: 'Active',
      shopifyProductId: 'gid://shopify/Product/9188041785415',
    },
    // Brand 6 — Savoy Paris
    {
      brandId: 'brand-6',
      brandName: 'Savoy Paris',
      rowNumber: 2,
      sku: 'SAVOY55BLK',
      title: 'SAVOY PARIS CABIN TROLLEY 55 CM JET BLACK',
      nicknameForPlp: 'Savoy Paris Cabin Black',
      colour: 'JET BLACK',
      hsnCode: '42021220',
      description:
        'Precision-engineered polycarbonate cabin luggage with brushed aluminum trolley, Hinomoto silent wheels, and recessed TSA lock.',
      vendor: 'Savoy Paris',
      productType: 'Hard Luggage',
      tags: ['Cabin', 'Savoy Paris', 'Hard Luggage'],
      price: 7490,
      compareAtPrice: 11990,
      option1Name: 'Color',
      option1Value: 'JET BLACK',
      imageSources: [
        'demo://product/SAVOY55BLK/front?bg=111827&accent=f8fafc&label=Savoy+Paris+55&w=1600&h=1600',
      ],
      automationStatus: 'Dont Upload',
      reason: '',
      productUrl: '',
      productStatus: '',
    },
  ];
}

export function createDefaultExportPresets(): ExportPreset[] {
  return [
    {
      id: 'preset-matrixify-full',
      name: 'Matrixify Standard Re-Import Format',
      entity: 'products',
      builtIn: true,
      columns: [
        'id',
        'handle',
        'command',
        'title',
        'bodyHtml',
        'vendor',
        'productType',
        'tags',
        'activeDraftStatus',
        'published',
        'variantSku',
        'option1Name',
        'option1Value',
        'price',
        'compareAtPrice',
        'barcode',
        'seoTitle',
        'seoDescription',
        'imageSrc',
        'imageAltText',
      ],
    },
    {
      id: 'preset-ops-stock-audit',
      name: 'Catalog Audit + Unicommerce Read-Only Stock',
      entity: 'products',
      builtIn: true,
      columns: [
        'variantSku',
        'title',
        'vendor',
        'productType',
        'price',
        'compareAtPrice',
        'discountPercent',
        'stockAvailable',
        'publishStatus',
        'activeDraftStatus',
        'missingMediaFlag',
        'productUrl',
      ],
    },
    {
      id: 'preset-seo-media-audit',
      name: 'SEO & Missing Media Compliance',
      entity: 'images',
      builtIn: true,
      columns: [
        'productSku',
        'title',
        'vendor',
        'handle',
        'imagePosition',
        'cdnImageUrl',
        'altText',
        'resolutionDimensions',
        'aspectRatio',
        'missingMediaFlag',
      ],
    },
    {
      id: 'preset-pricing-check',
      name: 'Variant Pricing & Discount Margin Audit',
      entity: 'variants',
      builtIn: true,
      columns: [
        'sku',
        'productTitle',
        'vendor',
        'variantTitle',
        'price',
        'compareAtPrice',
        'discountPercent',
        'pricingAlert',
        'stockAvailable',
        'activeDraftStatus',
      ],
    },
  ];
}

export function createSeedShopifyCatalog(): {
  products: ShopifyProductRecord[];
  collections: ShopifyCollectionRecord[];
} {
  // Clean empty state — real products & collections come live from your connected Shopify store!
  return { products: [], collections: [] };
}

export function createSampleShopifyCatalog(): {
  products: ShopifyProductRecord[];
  collections: ShopifyCollectionRecord[];
} {
  const now = new Date().toISOString();
  const products: ShopifyProductRecord[] = [
    {
      id: 'gid://shopify/Product/9188041785415',
      handle: 'caprese-aarya-sling-medium',
      title: 'Caprese Aarya Sling Medium — Blush & Maroon',
      descriptionHtml:
        '<p>Introducing the Caprese Aarya Sling Medium in Blush &amp; Maroon crafted with structured faux leather, metallic branding, and adjustable sling strap.</p>',
      vendor: 'Caprese',
      productType: 'FS',
      tags: ['2024', 'Aarya', 'Caprese', 'Sling', 'Women'],
      status: 'ACTIVE',
      publishedToOnlineStore: true,
      onlineStoreUrl: `${env.shopifyStorefrontUrl}/products/caprese-aarya-sling-medium`,
      onlineStorePreviewUrl: `${env.shopifyStorefrontUrl}/products/caprese-aarya-sling-medium`,
      seo: {
        title: 'Caprese Aarya Sling Medium | VIP Bags',
        description: 'Structured Caprese Aarya Sling Medium in Blush & Maroon.',
      },
      variants: [
        {
          id: 'gid://shopify/ProductVariant/91880417854151',
          sku: 'SGAARMDBMN',
          title: 'Blush & Maroon',
          option1Name: 'Color',
          option1Value: 'Blush & Maroon',
          price: '1199.00',
          compareAtPrice: '3999.00',
          barcode: '8909074055123',
          weight: 0.45,
          weightUnit: 'KILOGRAMS',
          inventoryQuantityReadOnly: 60,
        },
      ],
      images: [
        {
          id: 'gid://shopify/MediaImage/9201001',
          position: 1,
          url: 'https://cdn.shopify.com/s/files/1/demo/caprese-aarya-sling-01.webp',
          altText: 'Caprese Aarya Sling Medium Blush & Maroon front view',
          width: 1600,
          height: 1600,
          status: 'READY',
        },
      ],
      metafields: [
        { namespace: 'custom', key: 'hsn', type: 'single_line_text_field', value: '42022210' },
        { namespace: 'custom', key: 'outer_material', type: 'single_line_text_field', value: 'Faux Leather' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'gid://shopify/Product/9001002',
      handle: 'lumina-hyaluronic-barrier-gel-cream',
      title: 'Lumina Hyaluronic Barrier Gel Cream — 50ml',
      descriptionHtml:
        '<p>Multi-molecular hyaluronic acid and ceramide complex gel cream that locks in hydration for 72 hours without clogging pores.</p>',
      vendor: 'Lumina Skincare',
      productType: 'Moisturizers',
      tags: ['skincare', 'hydrating', 'cruelty-free'],
      status: 'ACTIVE',
      publishedToOnlineStore: true,
      onlineStoreUrl: `${env.shopifyStorefrontUrl}/products/lumina-hyaluronic-barrier-gel-cream`,
      onlineStorePreviewUrl: `${env.shopifyStorefrontUrl}/products/lumina-hyaluronic-barrier-gel-cream`,
      seo: {
        title: 'Lumina Hyaluronic Barrier Gel Cream — 50ml',
        description: '72-hour barrier-repair gel cream with ceramides and hyaluronic acid.',
      },
      variants: [
        {
          id: 'gid://shopify/ProductVariant/9101002',
          sku: 'LUM-GEL-50ML',
          title: '50ml',
          option1Name: 'Volume',
          option1Value: '50ml',
          price: '54.00',
          compareAtPrice: '68.00',
          barcode: '8901234500992',
          weight: 0.16,
          weightUnit: 'KILOGRAMS',
          inventoryQuantityReadOnly: 87,
        },
      ],
      images: [
        {
          id: 'gid://shopify/MediaImage/9201002',
          position: 1,
          url: 'https://cdn.shopify.com/s/files/1/demo/lum-gel-50ml-01.webp',
          altText: 'Lumina Hyaluronic Barrier Gel Cream 50ml frosted jar',
          width: 1600,
          height: 1600,
          status: 'READY',
        },
      ],
      metafields: [
        { namespace: 'skincare', key: 'skin_type', type: 'single_line_text_field', value: 'All Skin Types, Sensitive' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'gid://shopify/Product/9001003',
      handle: 'kyn-ceramic-espresso-cup-set',
      title: 'Kyn Ceramic Espresso Cup Set — 2 Pack',
      descriptionHtml:
        '<p>Minimalist kiln-fired stoneware espresso cups with matching saucers. 90ml capacity per cup.</p>',
      vendor: 'Kyn Home Studio',
      productType: 'Drinkware',
      tags: ['ceramics', 'coffee', 'espresso'],
      status: 'DRAFT',
      publishedToOnlineStore: false,
      onlineStoreUrl: null,
      onlineStorePreviewUrl: `${env.shopifyStorefrontUrl}/products/kyn-ceramic-espresso-cup-set?preview_key=draft-9001003`,
      seo: {
        title: 'Kyn Ceramic Espresso Cup Set — 2 Pack',
        description: 'Minimalist stoneware espresso cups with matching saucers.',
      },
      variants: [
        {
          id: 'gid://shopify/ProductVariant/9101003',
          sku: 'KYN-ESP-SET-02',
          title: 'Charcoal Matte',
          option1Name: 'Finish',
          option1Value: 'Charcoal Matte',
          price: '42.00',
          compareAtPrice: null,
          barcode: '8901234500993',
          weight: 0.55,
          weightUnit: 'KILOGRAMS',
          inventoryQuantityReadOnly: 0,
        },
      ],
      images: [],
      metafields: [
        { namespace: 'custom', key: 'dishwasher_safe', type: 'boolean', value: 'true' },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const collections: ShopifyCollectionRecord[] = [
    {
      id: 'gid://shopify/Collection/500101',
      title: 'Organic Essentials',
      handle: 'organic-essentials',
      collectionType: 'Smart',
      ruleConditions: 'tag EQUALS organic-cotton',
      productCount: 14,
      publishStatus: 'Published',
    },
    {
      id: 'gid://shopify/Collection/500102',
      title: 'Clinical Skincare',
      handle: 'clinical-skincare',
      collectionType: 'Smart',
      ruleConditions: 'vendor EQUALS Lumina Skincare',
      productCount: 9,
      publishStatus: 'Published',
    },
    {
      id: 'gid://shopify/Collection/500103',
      title: 'Artisan Home & Coffee',
      handle: 'artisan-home-coffee',
      collectionType: 'Manual',
      ruleConditions: 'Manual Curation',
      productCount: 12,
      publishStatus: 'Published',
    },
    {
      id: 'gid://shopify/Collection/500104',
      title: 'Upcoming Seasonal Drops',
      handle: 'upcoming-seasonal-drops',
      collectionType: 'Smart',
      ruleConditions: 'tag EQUALS seasonal-drop',
      productCount: 4,
      publishStatus: 'Unpublished',
    },
  ];

  return { products, collections };
}

class StateStore {
  private state: RuntimeState;

  constructor() {
    ensureDirs();
    this.state = this.load();
  }

  private defaultConnection(): StoreConnectionSettings {
    return {
      mode: env.automationMode,
      shopifyStoreDomain: env.shopifyStoreDomain,
      shopifyAdminAccessToken: env.shopifyAdminAccessToken,
      shopifyApiVersion: env.shopifyApiVersion,
      shopifyStorefrontUrl: env.shopifyStorefrontUrl,
      shopifyOnlineStorePublicationId: env.shopifyOnlineStorePublicationId,
      anthropicApiKey: env.anthropicApiKey,
      slackWebhookUrl: env.slackWebhookUrl,
      slackChannelName: env.slackChannelName,
      googleServiceAccountJson: env.googleServiceAccountJson,
      msGraphTenantId: env.msGraphTenantId,
      msGraphClientId: env.msGraphClientId,
      msGraphClientSecret: env.msGraphClientSecret,
    };
  }

  private defaultState(): RuntimeState {
    const { products, collections } = createSeedShopifyCatalog();
    return {
      brands: createSeedBrands(),
      masterSheet: createSeedMasterSheet(),
      shopifyProducts: products,
      shopifyCollections: collections,
      pipelineRuns: [],
      qaReports: [],
      slackNotifications: [],
      imageConfig: { ...env.imageConfig },
      qaConfig: { ...env.qaConfig },
      storeConnection: this.defaultConnection(),
      exportPresets: createDefaultExportPresets(),
      exportHistory: [],
      autoPollEnabled: env.autoPollEnabled,
      users: createSeedUsers(),
      auditLogs: [],
    };
  }

  private load(): RuntimeState {
    if (fs.existsSync(STATE_FILE)) {
      try {
        const raw = fs.readFileSync(STATE_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<RuntimeState>;
        const defaults = this.defaultState();
        const brands =
          Array.isArray(parsed.brands) && parsed.brands.length > 0 ? parsed.brands : defaults.brands;
        // Backfill brandId/brandName for any legacy rows
        const masterSheet = (parsed.masterSheet || defaults.masterSheet).map((r) => ({
          ...r,
          brandId: r.brandId || brands[0].id,
          brandName: r.brandName || brands[0].name,
        }));
        return {
          ...defaults,
          ...parsed,
          brands,
          masterSheet,
          imageConfig: { ...env.imageConfig, ...(parsed.imageConfig || {}) },
          qaConfig: { ...env.qaConfig, ...(parsed.qaConfig || {}) },
          storeConnection: {
            ...this.defaultConnection(),
            ...(parsed.storeConnection || {}),
          },
          exportPresets:
            Array.isArray(parsed.exportPresets) && parsed.exportPresets.length > 0
              ? parsed.exportPresets
              : defaults.exportPresets,
          exportHistory: Array.isArray(parsed.exportHistory) ? parsed.exportHistory : [],
          users:
            Array.isArray(parsed.users) && parsed.users.length > 0
              ? parsed.users
              : defaults.users,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        };
      } catch {
        // Fallback to clean seed state
      }
    }
    const seed = this.defaultState();
    this.persist(seed);
    return seed;
  }

  private persist(state: RuntimeState = this.state) {
    ensureDirs();
    const json =
      state.masterSheet.length > 200
        ? JSON.stringify(state)
        : JSON.stringify(state, null, 2);
    const tmpFile = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, json, 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
  }

  getState(): RuntimeState {
    return this.state;
  }

  clearAllData(): RuntimeState {
    const keepConnection = this.state.storeConnection;
    const keepUsers = this.state.users;
    const keepAuditLogs = this.state.auditLogs;
    const keepBrands = this.state.brands.map((b) =>
      b.id === 'brand-6' && b.name.toLowerCase().includes('carlton')
        ? { ...b, name: 'Savoy Paris', code: 'SAV', sheetTabName: 'Savoy Paris Master', defaultVendor: 'Savoy Paris' }
        : b
    );
    const hasLegacyNames = keepBrands.some((b) => b.name.includes('Aurelia'));
    this.state = {
      ...this.defaultState(),
      storeConnection: keepConnection,
      users: keepUsers,
      auditLogs: keepAuditLogs,
      brands: !hasLegacyNames && keepBrands.length >= 6 ? keepBrands : createSeedBrands(),
      masterSheet: [],
      shopifyProducts: [],
      shopifyCollections: [],
      pipelineRuns: [],
      qaReports: [],
      slackNotifications: [],
      exportHistory: [],
    };
    this.persist();
    return this.state;
  }

  loadSampleTestState(): RuntimeState {
    const keepConnection = this.state.storeConnection;
    const { products, collections } = createSampleShopifyCatalog();
    this.state = {
      ...this.defaultState(),
      storeConnection: keepConnection,
      brands: createSeedBrands(),
      masterSheet: createSampleTestMasterSheet(),
      shopifyProducts: products,
      shopifyCollections: collections,
    };
    this.persist();
    return this.state;
  }

  resetDemoState(): RuntimeState {
    return this.clearAllData();
  }

  deleteBrand(brandId: string) {
    if (this.state.brands.length <= 1) return;
    this.state.brands = this.state.brands.filter((b) => b.id !== brandId);
    this.state.masterSheet = this.state.masterSheet.filter((r) => r.brandId !== brandId);
    this.persist();
  }

  // ---- 5 Brands / Multi-Master-Sheet Management ----
  getBrands(): BrandSheetConfig[] {
    return this.state.brands;
  }

  getBrandById(brandId: string): BrandSheetConfig | undefined {
    return this.state.brands.find((b) => b.id === brandId);
  }

  upsertBrand(brand: BrandSheetConfig): BrandSheetConfig {
    const idx = this.state.brands.findIndex((b) => b.id === brand.id);
    if (idx >= 0) {
      this.state.brands[idx] = { ...this.state.brands[idx], ...brand };
      // Propagate brand name change to cached rows
      for (const row of this.state.masterSheet) {
        if (row.brandId === brand.id) {
          row.brandName = brand.name;
        }
      }
    } else {
      this.state.brands.push(brand);
    }
    this.persist();
    return brand;
  }

  setBrands(brands: BrandSheetConfig[]) {
    this.state.brands = brands;
    this.persist();
  }

  // ---- Master Sheet Rows (Multi-Brand) ----
  getMasterSheet(brandId?: string): MasterSheetRow[] {
    if (!brandId || brandId === 'ALL') return this.state.masterSheet;
    return this.state.masterSheet.filter((r) => r.brandId === brandId);
  }

  setMasterSheetForBrand(brandId: string, brandRows: MasterSheetRow[]) {
    const others = this.state.masterSheet.filter((r) => r.brandId !== brandId);
    this.state.masterSheet = [...others, ...brandRows];
    const b = this.state.brands.find((x) => x.id === brandId);
    if (b) b.lastSyncedAt = new Date().toISOString();
    this.persist();
  }

  setMasterSheet(rows: MasterSheetRow[]) {
    this.state.masterSheet = rows;
    this.persist();
  }

  upsertMasterRow(row: MasterSheetRow): MasterSheetRow {
    const brand =
      this.getBrandById(row.brandId) || this.state.brands[0];
    const targetBrandId = brand.id;
    const targetBrandName = brand.name;

    const idx = this.state.masterSheet.findIndex(
      (r) =>
        (r.brandId === targetBrandId && r.rowNumber === row.rowNumber && row.rowNumber > 0) ||
        r.sku.toLowerCase() === row.sku.toLowerCase()
    );

    const updated: MasterSheetRow = {
      ...row,
      brandId: targetBrandId,
      brandName: targetBrandName,
      lastUpdatedAt: new Date().toISOString(),
    };

    if (idx >= 0) {
      const existing = this.state.masterSheet[idx];
      updated.rowNumber = row.rowNumber > 0 ? row.rowNumber : existing.rowNumber;
      if (!updated.productUrl && existing.productUrl) updated.productUrl = existing.productUrl;
      if (!updated.shopifyProductId && existing.shopifyProductId) {
        updated.shopifyProductId = existing.shopifyProductId;
      }
      if (!updated.shopifyVariantId && existing.shopifyVariantId) {
        updated.shopifyVariantId = existing.shopifyVariantId;
      }
      // Conflict-Free Re-Import Guard:
      // If this SKU is ALREADY GO live on Shopify and the re-uploaded sheet didn't explicitly
      // request a new action ("Upload" or "Price Update"), preserve its GO live + Active status!
      const alreadyLive =
        existing.automationStatus === 'GO live' &&
        Boolean(existing.shopifyProductId || existing.productUrl);
      const explicitAction =
        row.automationStatus === 'Upload' ||
        row.automationStatus === 'Price Update' ||
        row.automationStatus === 'Not to take';
      if (alreadyLive && !explicitAction) {
        updated.automationStatus = 'GO live';
        updated.productStatus = 'Active';
        updated.reason = '';
      } else if (!updated.productStatus && existing.productStatus && updated.shopifyProductId) {
        updated.productStatus = existing.productStatus;
      }
      this.state.masterSheet[idx] = updated;
    } else {
      const brandRows = this.state.masterSheet.filter((r) => r.brandId === targetBrandId);
      const nextRowNum = brandRows.reduce((max, r) => Math.max(max, r.rowNumber), 1) + 1;
      updated.rowNumber = row.rowNumber || nextRowNum;
      this.state.masterSheet.push(updated);
    }
    this.persist();
    return updated;
  }

  upsertMasterRowsBulk(rows: MasterSheetRow[]): MasterSheetRow[] {
    if (rows.length === 0) return [];
    const skuIndex = new Map<string, number>();
    const maxRowByBrand = new Map<string, number>();

    this.state.masterSheet.forEach((r, i) => {
      skuIndex.set(r.sku.toLowerCase(), i);
      const prevMax = maxRowByBrand.get(r.brandId) || 1;
      if (r.rowNumber > prevMax) maxRowByBrand.set(r.brandId, r.rowNumber);
    });

    const out: MasterSheetRow[] = [];
    const now = new Date().toISOString();

    for (const row of rows) {
      const brand = this.getBrandById(row.brandId) || this.state.brands[0];
      const targetBrandId = brand.id;
      const targetBrandName = brand.name;
      const idx = skuIndex.get(row.sku.toLowerCase()) ?? -1;

      const updated: MasterSheetRow = {
        ...row,
        brandId: targetBrandId,
        brandName: targetBrandName,
        lastUpdatedAt: now,
      };

      if (idx >= 0) {
        const existing = this.state.masterSheet[idx];
        updated.rowNumber = row.rowNumber > 0 ? row.rowNumber : existing.rowNumber;
        if (!updated.productUrl && existing.productUrl) updated.productUrl = existing.productUrl;
        if (!updated.shopifyProductId && existing.shopifyProductId) {
          updated.shopifyProductId = existing.shopifyProductId;
        }
        if (!updated.shopifyVariantId && existing.shopifyVariantId) {
          updated.shopifyVariantId = existing.shopifyVariantId;
        }
        const alreadyLive =
          existing.automationStatus === 'GO live' &&
          Boolean(existing.shopifyProductId || existing.productUrl);
        const explicitAction =
          row.automationStatus === 'Upload' ||
          row.automationStatus === 'Price Update' ||
          row.automationStatus === 'Not to take';
        if (alreadyLive && !explicitAction) {
          updated.automationStatus = 'GO live';
          updated.productStatus = 'Active';
          updated.reason = '';
        } else if (!updated.productStatus && existing.productStatus && updated.shopifyProductId) {
          updated.productStatus = existing.productStatus;
        }
        this.state.masterSheet[idx] = updated;
      } else {
        const nextRowNum = (maxRowByBrand.get(targetBrandId) || 1) + 1;
        updated.rowNumber = row.rowNumber || nextRowNum;
        maxRowByBrand.set(targetBrandId, Math.max(nextRowNum, updated.rowNumber));
        const newIdx = this.state.masterSheet.length;
        this.state.masterSheet.push(updated);
        skuIndex.set(updated.sku.toLowerCase(), newIdx);
      }
      out.push(updated);
    }

    this.persist();
    return out;
  }

  updateMasterRowControlColumns(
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
  ) {
    const row = this.state.masterSheet.find(
      (r) => r.brandId === brandId && r.rowNumber === rowNumber
    );
    if (row) {
      Object.assign(row, patch, { lastUpdatedAt: new Date().toISOString() });
      this.persist();
    }
  }

  // ---- Live Store & Integration Settings ----
  getStoreConnection(): StoreConnectionSettings {
    return this.state.storeConnection;
  }

  updateStoreConnection(patch: Partial<StoreConnectionSettings>): StoreConnectionSettings {
    this.state.storeConnection = {
      ...this.state.storeConnection,
      ...patch,
    };
    this.persist();
    return this.state.storeConnection;
  }

  // ---- Shopify Simulated Catalog ----
  getShopifyProducts(): ShopifyProductRecord[] {
    return this.state.shopifyProducts;
  }

  upsertShopifyProduct(product: ShopifyProductRecord): ShopifyProductRecord {
    const idx = this.state.shopifyProducts.findIndex((p) => p.id === product.id);
    if (idx >= 0) {
      this.state.shopifyProducts[idx] = product;
    } else {
      this.state.shopifyProducts.unshift(product);
    }
    this.persist();
    return product;
  }

  getShopifyCollections(): ShopifyCollectionRecord[] {
    return this.state.shopifyCollections;
  }

  // ---- Pipeline Runs, QA, Slack ----
  addPipelineRun(run: PipelineRunRecord) {
    this.state.pipelineRuns.unshift(run);
    this.state.pipelineRuns = this.state.pipelineRuns.slice(0, 50);
    this.persist();
  }

  updatePipelineRun(run: PipelineRunRecord) {
    const idx = this.state.pipelineRuns.findIndex((r) => r.id === run.id);
    if (idx >= 0) {
      this.state.pipelineRuns[idx] = run;
    } else {
      this.state.pipelineRuns.unshift(run);
    }
    this.persist();
  }

  getPipelineRuns(): PipelineRunRecord[] {
    return this.state.pipelineRuns;
  }

  addQAReport(report: QAReport, persistNow = true) {
    const idx = this.state.qaReports.findIndex(
      (r) => r.sku === report.sku && r.runId === report.runId
    );
    if (idx >= 0) {
      this.state.qaReports[idx] = report;
    } else {
      this.state.qaReports.unshift(report);
    }
    this.state.qaReports = this.state.qaReports.slice(0, 300);
    if (persistNow) this.persist();
  }

  getQAReports(): QAReport[] {
    return this.state.qaReports;
  }

  addSlackNotification(notification: SlackNotificationRecord) {
    this.state.slackNotifications.unshift(notification);
    this.state.slackNotifications = this.state.slackNotifications.slice(0, 100);
    this.persist();
  }

  getSlackNotifications(): SlackNotificationRecord[] {
    return this.state.slackNotifications;
  }

  // ---- Export Presets & History ----
  getExportPresets(): ExportPreset[] {
    return this.state.exportPresets;
  }

  addExportPreset(preset: ExportPreset): ExportPreset {
    this.state.exportPresets.push(preset);
    this.persist();
    return preset;
  }

  deleteExportPreset(id: string) {
    this.state.exportPresets = this.state.exportPresets.filter((p) => p.id !== id || p.builtIn);
    this.persist();
  }

  getExportHistory(): ExportHistoryEntry[] {
    return this.state.exportHistory;
  }

  addExportHistory(entry: ExportHistoryEntry) {
    this.state.exportHistory.unshift(entry);
    this.state.exportHistory = this.state.exportHistory.slice(0, 50);
    this.persist();
  }

  // ---- Image & QA Config ----
  getImageConfig(): ImageConfig {
    return this.state.imageConfig;
  }

  updateImageConfig(patch: Partial<ImageConfig>): ImageConfig {
    this.state.imageConfig = { ...this.state.imageConfig, ...patch };
    this.persist();
    return this.state.imageConfig;
  }

  getQAConfig(): QAConfig {
    return this.state.qaConfig;
  }

  updateQAConfig(patch: Partial<QAConfig>): QAConfig {
    this.state.qaConfig = { ...this.state.qaConfig, ...patch };
    this.persist();
    return this.state.qaConfig;
  }

  setAutoPollEnabled(enabled: boolean) {
    this.state.autoPollEnabled = enabled;
    this.persist();
  }

  isAutoPollEnabled(): boolean {
    return this.state.autoPollEnabled;
  }

  // ---- Users & Audit Log ----
  getUsers(): StoredUser[] {
    return this.state.users;
  }

  getUserById(id: string): StoredUser | undefined {
    return this.state.users.find((u) => u.id === id);
  }

  getUserByEmail(email: string): StoredUser | undefined {
    const norm = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === norm);
  }

  upsertUser(user: StoredUser): StoredUser {
    const idx = this.state.users.findIndex((u) => u.id === user.id);
    if (idx >= 0) {
      this.state.users[idx] = user;
    } else {
      this.state.users.push(user);
    }
    this.persist();
    return user;
  }

  getAuditLogs(): AuditLogEntry[] {
    return this.state.auditLogs;
  }

  addAuditLog(
    entry: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
  ): AuditLogEntry {
    const record: AuditLogEntry = {
      ...entry,
      id: entry.id || `aud-${uuid().slice(0, 12)}`,
      timestamp: entry.timestamp || new Date().toISOString(),
    };
    this.state.auditLogs.unshift(record);
    this.state.auditLogs = this.state.auditLogs.slice(0, 1000);
    this.persist();
    return record;
  }
}

export const stateStore = new StateStore();
