export type UserRole = 'admin' | 'ops' | 'developer' | 'viewer';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AdminUserRecord extends AuthUser {
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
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

export type AutomationStatus =
  | 'Dont Upload'
  | 'Upload'
  | 'Image Upload'
  | 'Price Update'
  | 'Uploaded'
  | 'GO live'
  | 'Not to take';

export type SheetProvider = 'google-sheets' | 'microsoft-excel';

export interface BrandSheetConfig {
  id: string;
  name: string;
  code: string;
  provider?: SheetProvider;
  spreadsheetId: string;
  sheetTabName: string;
  defaultVendor: string;
  enabled: boolean;
  color: string;
  lastSyncedAt?: string;
  totalRows?: number;
  pendingUpload?: number;
  goLive?: number;
  blocked?: number;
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
  option1Name?: string;
  option1Value?: string;
  option2Name?: string;
  option2Value?: string;
  barcode?: string;
  imageSources: string[];
  automationStatus: AutomationStatus;
  reason: string;
  productUrl: string;
  productStatus: 'Draft' | 'Active' | '';
  shopifyProductId?: string;
  forbiddenInventoryColumnsDetected?: string[];
}

export interface ProcessedImageResult {
  index: number;
  sourceUrl: string;
  provider: string;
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
  publicPreviewUrl: string;
  shopifyCdnUrl?: string;
  status: 'processed' | 'failed';
  error?: string;
}

export interface QACheckItem {
  code: string;
  category: string;
  name: string;
  passed: boolean;
  severity: 'blocker' | 'warning';
  expected?: string;
  actual?: string;
  message: string;
  reasonCode?: string;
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
  score: number;
  decision: 'GO live' | 'Not to take';
  checks: QACheckItem[];
  blockers: QACheckItem[];
  warnings: QACheckItem[];
  reasonCodes: string[];
  summaryReason: string;
  aiAuditNotes: string;
  checkedAt: string;
}

export interface SKUExecutionResult {
  brandId: string;
  brandName: string;
  sku: string;
  rowNumber: number;
  title: string;
  initialStatus: AutomationStatus;
  finalStatus: AutomationStatus;
  productStatus: string;
  shopifyProductId?: string;
  productUrl?: string;
  images: ProcessedImageResult[];
  qaReport?: QAReport;
  reason?: string;
  durationMs: number;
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
    imagesProcessed: number;
    imagesFailed: number;
    pushedDrafts: number;
    qaPassedAndWentLive: number;
    qaRejectedNotToTake: number;
  };
  results: SKUExecutionResult[];
  logs: Array<{
    timestamp: string;
    sku?: string;
    stage: string;
    level: 'info' | 'success' | 'warn' | 'error';
    message: string;
  }>;
  slackNotifications: SlackNotificationRecord[];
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

const TOKEN_KEY = 'shopify_automation_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new ApiError(res.status, body?.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function downloadBlob(path: string, init: RequestInit = {}, fallbackName = 'export.xlsx') {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: `Download failed (${res.status})` }));
    throw new Error(body.error || 'Download failed');
  }
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] || fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
