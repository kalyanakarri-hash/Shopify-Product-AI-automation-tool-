export type AutomationStatus =
  | 'Dont Upload'
  | 'Upload'
  | 'Image Upload'
  | 'Price Update'
  | 'Uploaded'
  | 'GO live'
  | 'Not to take';

export type ProductStatus = 'Draft' | 'Active' | '';

export type UserRole = 'admin' | 'ops' | 'developer' | 'viewer';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export type SheetProvider = 'google-sheets' | 'microsoft-excel';

export interface BrandSheetConfig {
  id: string;
  name: string;
  code: string;
  provider: SheetProvider;
  spreadsheetId: string; // Google Spreadsheet ID OR Microsoft OneDrive/SharePoint sharing URL
  sheetTabName: string;
  defaultVendor: string;
  enabled: boolean;
  color: string;
  lastSyncedAt?: string;
}

export interface StoreConnectionSettings {
  mode: 'simulation' | 'live';
  shopifyStoreDomain: string;
  shopifyAdminAccessToken: string;
  shopifyApiVersion: string;
  shopifyStorefrontUrl: string;
  shopifyOnlineStorePublicationId?: string;
  claudeMode?: 'auto' | 'cli' | 'api';
  claudeCliPath?: string;
  anthropicApiKey: string;
  slackWebhookUrl: string;
  slackChannelName: string;
  googleServiceAccountJson: string;
  msGraphTenantId?: string;
  msGraphClientId?: string;
  msGraphClientSecret?: string;
}

export interface ExportPreset {
  id: string;
  name: string;
  entity: 'products' | 'variants' | 'collections' | 'images' | 'metafields';
  columns: string[];
  builtIn?: boolean;
}

export interface ExportHistoryEntry {
  id: string;
  entity: string;
  format: 'csv' | 'xlsx' | 'json';
  filename: string;
  rowCount: number;
  columnCount: number;
  exportedBy: string;
  exportedAt: string;
}

export interface MasterSheetRow {
  brandId: string;
  brandName: string;
  rowNumber: number;
  sku: string;
  title: string;
  description: string;
  vendor: string;
  productType: string;
  tags: string[];
  price: number;
  compareAtPrice?: number | null;
  handle?: string;
  productGroupKey?: string; // Groups multiple variant rows into one Shopify Product
  templateSuffix?: string; // Brand template suffix: caprese, skybags, aristocrat, "", alfa, savoy-paris
  collectionHandles?: string[]; // Custom Collection handles to link via collectionAddProducts
  option1Name?: string;
  option1Value?: string;
  option2Name?: string;
  option2Value?: string;
  barcode?: string;
  weight?: number;
  weightUnit?: 'KILOGRAMS' | 'GRAMS' | 'POUNDS' | 'OUNCES';
  seoTitle?: string;
  seoDescription?: string;
  imageSources: string[]; // Google Drive, Microsoft OneDrive/SharePoint, or direct image URLs
  // VIP Industries Rich Spec & Metafield Attributes (auto-mapped from VIP/ALFA/Skybags/Aristocrat/Caprese sheets)
  nicknameForPlp?: string;
  rangeDescriptor?: string;
  colour?: string;
  hsnCode?: string;
  gstPercent?: string;
  keyFeatures?: string[];
  vipMetafields?: Record<string, string>;
  productMetafields?: Record<string, string>;
  variantMetafields?: Record<string, string>;
  rawPriceInvalidNote?: string;
  // 4 Mandatory Control Columns (Section 3 of Blueprint)
  automationStatus: AutomationStatus;
  reason: string;
  productUrl: string;
  productStatus: ProductStatus;
  // Runtime metadata (not written as inventory to Shopify)
  shopifyProductId?: string;
  shopifyVariantId?: string;
  lastUpdatedAt?: string;
  forbiddenInventoryColumnsDetected?: string[];
}

export type CloudStorageProvider =
  | 'google-drive'
  | 'microsoft-onedrive'
  | 'direct-url'
  | 'local-demo';

export interface ProcessedImageResult {
  index: number;
  sourceUrl: string;
  provider: CloudStorageProvider;
  seoFilename: string;
  altText: string;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  processedWidth: number;
  processedHeight: number;
  processedBytes: number;
  compressionRatio: number;
  format: 'webp' | 'jpeg';
  localPath: string;
  publicPreviewUrl: string;
  shopifyMediaId?: string;
  shopifyCdnUrl?: string;
  mediaStatus?: 'READY' | 'PROCESSING' | 'FAILED';
  status: 'processed' | 'failed';
  error?: string;
}

export type QAFailureReasonCode =
  | 'MISSING_REQUIRED_FIELDS'
  | 'FORBIDDEN_INVENTORY_COLUMN'
  | 'IMAGE_DOWNLOAD_FAILED'
  | 'IMAGE_LOW_RESOLUTION'
  | 'IMAGE_PROCESSING_FAILED'
  | 'MISSING_OR_BROKEN_IMAGES'
  | 'CONTENT_TITLE_MISMATCH'
  | 'CONTENT_DESCRIPTION_MISMATCH'
  | 'CONTENT_METADATA_MISMATCH'
  | 'PRICE_MISMATCH'
  | 'INVALID_PRICING'
  | 'COMPARE_AT_PRICE_INVALID'
  | 'URL_GENERATION_FAILED'
  | 'URL_UNREACHABLE'
  | 'DUPLICATE_SKU_OR_HANDLE'
  | 'AI_QUALITY_GATE_FAILED'
  | 'SHOPIFY_UPLOAD_FAILED'
  | 'SHOPIFY_PUBLISH_FAILED'
  | 'ZERO_STOCK_READONLY_GATE';

export interface QACheckItem {
  code: string;
  category:
    | 'content'
    | 'pricing'
    | 'images'
    | 'url'
    | 'compliance'
    | 'ai_quality'
    | 'inventory_readonly';
  name: string;
  passed: boolean;
  severity: 'blocker' | 'warning';
  expected?: string;
  actual?: string;
  message: string;
  reasonCode?: QAFailureReasonCode;
}

export interface QAReport {
  id: string;
  runId: string;
  brandId: string;
  brandName: string;
  sku: string;
  rowNumber: number;
  title: string;
  shopifyProductId?: string;
  previewUrl?: string;
  liveUrl?: string;
  passed: boolean;
  score: number; // 0-100
  decision: 'GO live' | 'Not to take';
  checks: QACheckItem[];
  blockers: QACheckItem[];
  warnings: QACheckItem[];
  reasonCodes: QAFailureReasonCode[];
  summaryReason: string; // Written directly to Master Sheet "Reason" column
  aiAuditNotes: string;
  checkedAt: string;
}

export interface NormalizedProductPayload {
  title: string;
  handle: string;
  descriptionHtml: string;
  vendor: string;
  productType: string;
  templateSuffix: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  normalizationNotes: string[];
  aiPowered: boolean;
}

export interface ShopifyProductRecord {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  vendor: string;
  productType: string;
  templateSuffix?: string;
  tags: string[];
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  publishedToOnlineStore: boolean;
  onlineStoreUrl: string | null;
  onlineStorePreviewUrl: string;
  seo: {
    title: string;
    description: string;
  };
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    price: string;
    compareAtPrice: string | null;
    barcode?: string | null;
    option1Name?: string;
    option1Value?: string;
    option2Name?: string;
    option2Value?: string;
    option3Name?: string;
    option3Value?: string;
    weight?: number;
    weightUnit?: string;
    metafields?: Array<{
      namespace: string;
      key: string;
      type: string;
      value: string;
    }>;
    // STRICTLY READ-ONLY (managed by Unicommerce, never mutated by automation)
    inventoryQuantityReadOnly: number;
  }>;
  images: Array<{
    id: string;
    position: number;
    url: string;
    altText: string;
    width: number;
    height: number;
    status: 'READY' | 'PROCESSING' | 'FAILED';
  }>;
  metafields?: Array<{
    namespace: string;
    key: string;
    type: string;
    value: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ShopifyCollectionRecord {
  id: string;
  title: string;
  handle: string;
  collectionType: 'Smart' | 'Manual';
  ruleConditions: string;
  productCount: number;
  publishStatus: 'Published' | 'Unpublished';
}

export interface PipelineStepLog {
  timestamp: string;
  sku?: string;
  stage:
    | 'scan'
    | 'boundary_check'
    | 'image_automation'
    | 'ai_normalize'
    | 'shopify_draft_push'
    | 'url_gen'
    | 'automated_qa'
    | 'go_live'
    | 'rejection_log'
    | 'slack_notify'
    | 'exception_report';
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
  details?: Record<string, unknown>;
}

export interface SKUExecutionResult {
  brandId: string;
  brandName: string;
  sku: string;
  rowNumber: number;
  title: string;
  initialStatus: AutomationStatus;
  finalStatus: AutomationStatus;
  productStatus: ProductStatus;
  shopifyProductId?: string;
  productUrl?: string;
  normalized?: NormalizedProductPayload;
  images: ProcessedImageResult[];
  qaReport?: QAReport;
  reason?: string;
  durationMs: number;
}

export type PipelineProgressStepId =
  | 'sheet_read'
  | 'image_automation'
  | 'shopify_push'
  | 'automated_qa'
  | 'go_live';

export type PipelineStepState = 'pending' | 'active' | 'done' | 'error';

export interface PipelineProgress {
  percent: number;
  currentStep: PipelineProgressStepId | 'complete';
  currentStepLabel: string;
  currentSku?: string;
  currentSkuTitle?: string;
  currentSkuIndex: number;
  totalSkus: number;
  stepStates: Record<PipelineProgressStepId, PipelineStepState>;
}

export interface PipelineRunRecord {
  id: string;
  mode: 'simulation' | 'live';
  triggeredBy: string;
  startedAt: string;
  completedAt?: string;
  status: 'running' | 'completed' | 'failed';
  progress?: PipelineProgress;
  summary: {
    scanned: number;
    eligibleForUpload: number;
    priceUpdatesCompleted: number;
    imagesProcessed: number;
    imagesFailed: number;
    pushedDrafts: number;
    qaPassedAndWentLive: number;
    qaRejectedNotToTake: number;
  };
  results: SKUExecutionResult[];
  logs: PipelineStepLog[];
  slackNotifications: SlackNotificationRecord[];
}

export interface SlackNotificationRecord {
  id: string;
  type: 'go_live' | 'exception_report' | 'pipeline_summary';
  channel: string;
  sentAt: string;
  delivered: boolean;
  mode: 'live' | 'simulated';
  title: string;
  body: string;
  skus: string[];
}

export interface ImageConfig {
  targetWidth: number;
  targetHeight: number;
  outputFormat: 'webp' | 'jpeg';
  quality: number;
  fitMode: 'contain' | 'cover';
  backgroundHex: string;
  minSourceWidth: number;
  minSourceHeight: number;
}

export interface QAConfig {
  priceTolerance: number;
  minImagesRequired: number;
  minDescriptionLength: number;
  checkStorefrontUrl: boolean;
  requirePositiveStockReadOnly: boolean;
}

export interface ExportProductRow {
  sku: string;
  title: string;
  handle: string;
  vendor: string;
  productType: string;
  tags: string;
  price: string;
  compareAtPrice: string;
  stockAvailable: number; // Strictly Read-Only from Shopify / Unicommerce sync
  publishStatus: string;
  activeDraftStatus: string;
  productUrl: string;
}

export interface ExportCollectionRow {
  collectionId: string;
  title: string;
  handle: string;
  collectionType: string;
  ruleConditions: string;
  productCount: number;
  publishStatus: string;
}

export interface ExportImageRow {
  productSku: string;
  handle: string;
  imagePosition: number;
  cdnImageUrl: string;
  altText: string;
  resolutionDimensions: string;
  missingMediaFlag: string;
}

export interface StoredUser extends AuthUser {
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export type AuditAction =
  | 'SHEET_IMPORT'
  | 'SHEET_ROW_UPSERT'
  | 'SHEET_STATUS_CHANGE'
  | 'SHEET_GENERATE_DRIVE'
  | 'SHOPIFY_SYNC'
  | 'PIPELINE_RUN'
  | 'EXPORT_DOWNLOAD'
  | 'AUTH_LOGIN'
  | 'AUTH_LOGIN_FAILED'
  | 'PASSWORD_CHANGED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'SETTINGS_UPDATED'
  | 'BRAND_UPDATED';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditAction;
  status: 'success' | 'failed';
  userId: string;
  userName: string;
  userEmail: string;
  userRole: UserRole | 'anonymous';
  ipAddress?: string;
  brandId?: string;
  brandName?: string;
  filename?: string;
  rowCount?: number;
  summary: string;
  details?: Record<string, unknown>;
}
