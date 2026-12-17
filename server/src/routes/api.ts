import { PAGE_SIZES, validColumns } from '../exportColumns.js';
import { Router } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getClaudeRuntimeStatus } from '../services/claudeService.js';
import { stateStore } from '../store/stateStore.js';
import {
  AuthedRequest,
  authenticateCredentials,
  changeUserPassword,
  checkLoginRateLimit,
  clearFailedLogins,
  createUserAccount,
  getClientIp,
  recordFailedLogin,
  requireAuth,
  requireRoles,
  sanitizeUser,
  updateUserAccount,
} from '../services/authService.js';
import {
  buildExportFileBuffer,
  buildMasterMultiSheetWorkbook,
  ExportEntity,
  ExportFilterParams,
  getExportPreviewData,
} from '../services/exportService.js';
import {
  getPipelineRunningState,
  runAutomationPipeline,
  startAutomationPipelineAsync,
} from '../services/pipelineService.js';
import {
  buildUpdatedMasterSheetWorkbook,
  buildUpgradedVipTemplateWorkbook,
  parseTableRowsToMasterRows,
  readMasterSheet,
  syncMasterSheetWithShopifyLiveStatus,
  testBrandSheetConnection,
  updateMasterSheetControlColumns,
} from '../services/sheetsService.js';
import {
  generateMasterSheetFromDrive,
  parseListingWorkbookBuffer,
} from '../services/driveSheetGeneratorService.js';
import { lookupSkuStatuses, testShopifyStoreConnection } from '../services/shopifyService.js';
import { AuditAction, AutomationStatus, BrandSheetConfig, MasterSheetRow, UserRole } from '../types/index.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

function logAudit(
  req: AuthedRequest,
  entry: {
    action: AuditAction;
    status?: 'success' | 'failed';
    brandId?: string;
    brandName?: string;
    filename?: string;
    rowCount?: number;
    summary: string;
    details?: Record<string, unknown>;
  }
) {
  stateStore.addAuditLog({
    action: entry.action,
    status: entry.status || 'success',
    userId: req.user?.id || 'anonymous',
    userName: req.user?.name || 'Anonymous',
    userEmail: req.user?.email || 'unknown',
    userRole: req.user?.role || 'anonymous',
    ipAddress: getClientIp(req),
    brandId: entry.brandId,
    brandName: entry.brandName,
    filename: entry.filename,
    rowCount: entry.rowCount,
    summary: entry.summary,
    details: entry.details,
  });
}

function getDynamicIntegrations() {
  const conn = stateStore.getStoreConnection();
  const brands = stateStore.getBrands();
  const connectedBrands = brands.filter((b) => b.enabled && Boolean(b.spreadsheetId?.trim())).length;
  const hasGoogleCreds = Boolean(
    conn.googleServiceAccountJson?.trim() ||
      env.googleServiceAccountJson ||
      env.googleServiceAccountKeyPath
  );

  return {
    mode: conn.mode,
    claude: getClaudeRuntimeStatus(),
    shopify: {
      configured: Boolean(conn.shopifyStoreDomain?.trim() && conn.shopifyAdminAccessToken?.trim()),
      storeDomain: conn.shopifyStoreDomain || env.shopifyStoreDomain,
      apiVersion: conn.shopifyApiVersion || env.shopifyApiVersion,
      inventoryWriteBlocked: true,
    },
    googleSheetsAndDrive: {
      configured: hasGoogleCreds && connectedBrands > 0,
      connectedBrands,
      totalBrands: brands.length,
      sheetName: `${brands.length} Brand Master Sheets`,
    },
    microsoftOneDrive: {
      configured: Boolean(env.msGraphTenantId && env.msGraphClientId && env.msGraphClientSecret),
      publicLinksSupported: true,
    },
    slack: {
      configured: Boolean((conn.slackWebhookUrl || env.slackWebhookUrl).trim()),
      channel: conn.slackChannelName || env.slackChannelName,
    },
  };
}

// ----------------------------------------------------------------------------
// Auth Endpoints (Rate-Limited & Audited)
// ----------------------------------------------------------------------------
router.post('/auth/login', (req: AuthedRequest, res) => {
  const ip = getClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${limit.retryAfterSec || 60}s.`,
    });
    return;
  }

  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const result = authenticateCredentials(parsed.data.email, parsed.data.password);
  if ('error' in result) {
    recordFailedLogin(ip);
    stateStore.addAuditLog({
      action: 'AUTH_LOGIN_FAILED',
      status: 'failed',
      userId: 'anonymous',
      userName: parsed.data.email,
      userEmail: parsed.data.email.toLowerCase(),
      userRole: 'anonymous',
      ipAddress: ip,
      summary: `Failed login attempt for ${parsed.data.email}: ${result.error}`,
    });
    res.status(401).json({ error: result.error });
    return;
  }

  clearFailedLogins(ip);
  stateStore.addAuditLog({
    action: 'AUTH_LOGIN',
    status: 'success',
    userId: result.user.id,
    userName: result.user.name,
    userEmail: result.user.email,
    userRole: result.user.role,
    ipAddress: ip,
    summary: `${result.user.name} (${result.user.role}) signed in.`,
  });
  res.json(result);
});

router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

router.post('/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password payload.' });
    return;
  }
  try {
    changeUserPassword(req.user!.id, parsed.data.currentPassword, parsed.data.newPassword);
    logAudit(req, {
      action: 'PASSWORD_CHANGED',
      summary: `${req.user!.name} changed their account password.`,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Password update failed.' });
  }
});

// ----------------------------------------------------------------------------
// Admin User Management & Security Overview (Admin Only)
// ----------------------------------------------------------------------------
router.get('/admin/users', requireAuth, requireRoles('admin'), (_req, res) => {
  const users = stateStore.getUsers().map(sanitizeUser);
  const usingDefaultJwtSecret =
    !process.env.JWT_SECRET || env.jwtSecret === 'dev-shopify-automation-secret-change-me';
  res.json({
    users,
    security: {
      usingDefaultJwtSecret,
      mode: stateStore.getStoreConnection().mode,
      tokenExpiry: '12h',
      rateLimitWindowMinutes: 15,
      rateLimitMaxAttempts: 10,
    },
  });
});

router.post('/admin/users', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
  const schema = z.object({
    email: z.string().email(),
    name: z.string().min(2),
    role: z.enum(['admin', 'ops', 'developer', 'viewer']),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user details.' });
    return;
  }
  try {
    const created = createUserAccount(parsed.data);
    logAudit(req, {
      action: 'USER_CREATED',
      summary: `Created user ${created.name} (${created.email}) with role ${created.role}.`,
      details: { targetUserId: created.id, targetEmail: created.email, role: created.role },
    });
    res.json({ user: sanitizeUser(created), users: stateStore.getUsers().map(sanitizeUser) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create user.' });
  }
});

router.patch('/admin/users/:userId', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
  const userId = String(req.params.userId);
  const schema = z.object({
    name: z.string().min(2).optional(),
    role: z.enum(['admin', 'ops', 'developer', 'viewer']).optional(),
    active: z.boolean().optional(),
    newPassword: z.string().min(8, 'Password must be at least 8 characters.').optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    return;
  }
  if (userId === req.user!.id && parsed.data.active === false) {
    res.status(400).json({ error: 'You cannot disable your own admin account.' });
    return;
  }
  if (userId === req.user!.id && parsed.data.role && parsed.data.role !== 'admin') {
    res.status(400).json({ error: 'You cannot demote your own admin role.' });
    return;
  }
  try {
    const updated = updateUserAccount(userId, parsed.data as {
      name?: string;
      role?: UserRole;
      active?: boolean;
      newPassword?: string;
    });
    logAudit(req, {
      action: 'USER_UPDATED',
      summary: `Updated user ${updated.email} (${updated.role}, ${updated.active ? 'active' : 'disabled'})${parsed.data.newPassword ? ' + password reset' : ''}.`,
      details: {
        targetUserId: updated.id,
        targetEmail: updated.email,
        role: updated.role,
        active: updated.active,
        passwordReset: Boolean(parsed.data.newPassword),
      },
    });
    res.json({ user: sanitizeUser(updated), users: stateStore.getUsers().map(sanitizeUser) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user.' });
  }
});

// ----------------------------------------------------------------------------
// Audit Log Query & Excel Export
// ----------------------------------------------------------------------------
function filterAuditLogs(query: Record<string, unknown>) {
  let logs = stateStore.getAuditLogs();
  const action = typeof query.action === 'string' ? query.action : '';
  const brandId = typeof query.brandId === 'string' ? query.brandId : '';
  const userId = typeof query.userId === 'string' ? query.userId : '';
  const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
  const category = typeof query.category === 'string' ? query.category : '';

  if (category === 'uploads') {
    logs = logs.filter((l) =>
      ['SHEET_IMPORT', 'SHEET_GENERATE_DRIVE', 'SHEET_ROW_UPSERT', 'SHEET_STATUS_CHANGE'].includes(
        l.action
      )
    );
  } else if (category === 'pipeline') {
    logs = logs.filter((l) => ['PIPELINE_RUN', 'SHOPIFY_SYNC'].includes(l.action));
  } else if (category === 'exports') {
    logs = logs.filter((l) => l.action === 'EXPORT_DOWNLOAD');
  } else if (category === 'auth') {
    logs = logs.filter((l) =>
      ['AUTH_LOGIN', 'AUTH_LOGIN_FAILED', 'PASSWORD_CHANGED', 'USER_CREATED', 'USER_UPDATED'].includes(
        l.action
      )
    );
  } else if (category === 'admin') {
    logs = logs.filter((l) =>
      ['SETTINGS_UPDATED', 'BRAND_UPDATED', 'USER_CREATED', 'USER_UPDATED'].includes(l.action)
    );
  }

  if (action && action !== 'ALL') logs = logs.filter((l) => l.action === action);
  if (brandId && brandId !== 'ALL') logs = logs.filter((l) => l.brandId === brandId);
  if (userId && userId !== 'ALL') logs = logs.filter((l) => l.userId === userId);
  if (search) {
    logs = logs.filter(
      (l) =>
        l.userName.toLowerCase().includes(search) ||
        l.userEmail.toLowerCase().includes(search) ||
        l.summary.toLowerCase().includes(search) ||
        (l.filename || '').toLowerCase().includes(search) ||
        (l.brandName || '').toLowerCase().includes(search) ||
        JSON.stringify(l.details || {}).toLowerCase().includes(search)
    );
  }
  return logs;
}

router.get('/audit-logs', requireAuth, requireRoles('admin', 'ops', 'developer'), (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 250, 1000);
  const filtered = filterAuditLogs(req.query as Record<string, unknown>);
  res.json({
    total: filtered.length,
    logs: filtered.slice(0, limit),
  });
});

router.get('/audit-logs/export', requireAuth, requireRoles('admin', 'ops', 'developer'), async (req, res) => {
  const filtered = filterAuditLogs(req.query as Record<string, unknown>);
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('Audit Log');
  ws.columns = [
    { header: 'Timestamp (UTC)', key: 'timestamp', width: 24 },
    { header: 'Action', key: 'action', width: 22 },
    { header: 'Status', key: 'status', width: 10 },
    { header: 'User Name', key: 'userName', width: 24 },
    { header: 'User Email', key: 'userEmail', width: 28 },
    { header: 'Role', key: 'userRole', width: 12 },
    { header: 'IP Address', key: 'ipAddress', width: 18 },
    { header: 'Brand', key: 'brandName', width: 18 },
    { header: 'Uploaded File', key: 'filename', width: 38 },
    { header: 'Rows', key: 'rowCount', width: 10 },
    { header: 'Summary', key: 'summary', width: 64 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  for (const log of filtered) {
    ws.addRow({
      timestamp: log.timestamp,
      action: log.action,
      status: log.status,
      userName: log.userName,
      userEmail: log.userEmail,
      userRole: log.userRole,
      ipAddress: log.ipAddress || '',
      brandName: log.brandName || '',
      filename: log.filename || '',
      rowCount: log.rowCount ?? '',
      summary: log.summary,
    });
  }

  const buf = Buffer.from(await workbook.xlsx.writeBuffer());
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="shopify-automation-audit-log-${new Date().toISOString().slice(0, 10)}.xlsx"`
  );
  res.send(buf);
});

// ----------------------------------------------------------------------------
// System Status, Store Connection & Live Testers
// ----------------------------------------------------------------------------
router.get('/system/status', requireAuth, async (_req, res) => {
  const sheet = await readMasterSheet();
  const runs = stateStore.getPipelineRuns();
  const reports = stateStore.getQAReports();
  const brands = stateStore.getBrands();

  const statusCounts = {
    dontUpload: sheet.filter((r) => r.automationStatus === 'Dont Upload').length,
    upload: sheet.filter((r) => r.automationStatus === 'Upload').length,
    priceUpdate: sheet.filter((r) => r.automationStatus === 'Price Update').length,
    uploaded: sheet.filter((r) => r.automationStatus === 'Uploaded').length,
    goLive: sheet.filter((r) => r.automationStatus === 'GO live').length,
    notToTake: sheet.filter((r) => r.automationStatus === 'Not to take').length,
  };

  const brandBreakdown = brands.map((b) => {
    const bRows = sheet.filter((r) => r.brandId === b.id);
    return {
      ...b,
      totalRows: bRows.length,
      pendingUpload: bRows.filter(
        (r) => r.automationStatus === 'Upload' || r.automationStatus === 'Price Update'
      ).length,
      goLive: bRows.filter((r) => r.automationStatus === 'GO live').length,
      blocked: bRows.filter((r) => r.automationStatus === 'Not to take').length,
    };
  });

  res.json({
    integrations: getDynamicIntegrations(),
    brands: brandBreakdown,
    pipelineRunning: getPipelineRunningState(),
    autoPollEnabled: stateStore.isAutoPollEnabled(),
    autoPollCron: env.autoPollCron,
    imageConfig: stateStore.getImageConfig(),
    qaConfig: stateStore.getQAConfig(),
    stats: {
      totalSheetRows: sheet.length,
      statusCounts,
      totalRuns: runs.length,
      latestRun: runs[0] || null,
      totalQAReports: reports.length,
      activeExceptions: sheet.filter((r) => r.automationStatus === 'Not to take').length,
    },
  });
});

router.get('/system/connection', requireAuth, requireRoles('admin', 'developer'), (_req, res) => {
  const c = stateStore.getStoreConnection();
  res.json({
    mode: c.mode,
    shopifyStoreDomain: c.shopifyStoreDomain,
    shopifyAdminAccessTokenSet: Boolean(c.shopifyAdminAccessToken),
    shopifyAdminAccessTokenPreview: c.shopifyAdminAccessToken
      ? `${c.shopifyAdminAccessToken.slice(0, 10)}••••••`
      : '',
    shopifyApiVersion: c.shopifyApiVersion,
    shopifyStorefrontUrl: c.shopifyStorefrontUrl,
    shopifyOnlineStorePublicationId: c.shopifyOnlineStorePublicationId || '',
    claudeMode: c.claudeMode || env.claudeMode,
    claudeCliPath: c.claudeCliPath || env.claudeCliPath,
    claudeStatus: getClaudeRuntimeStatus(),
    anthropicApiKeySet: Boolean(c.anthropicApiKey),
    slackWebhookUrlSet: Boolean(c.slackWebhookUrl),
    slackChannelName: c.slackChannelName,
    googleServiceAccountSet: Boolean(c.googleServiceAccountJson || env.googleServiceAccountKeyPath),
    msGraphTenantId: c.msGraphTenantId || '',
    msGraphClientId: c.msGraphClientId || '',
    msGraphClientSecretSet: Boolean(c.msGraphClientSecret),
  });
});

router.patch('/system/connection', requireAuth, requireRoles('admin', 'developer'), (req, res) => {
  const b = req.body || {};
  const patch: Record<string, unknown> = {};

  if (b.mode === 'live' || b.mode === 'simulation') patch.mode = b.mode;
  if (typeof b.shopifyStoreDomain === 'string') {
    patch.shopifyStoreDomain = b.shopifyStoreDomain
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
  }
  if (b.clearShopifyToken === true) {
    patch.shopifyAdminAccessToken = '';
  } else if (typeof b.shopifyAdminAccessToken === 'string' && b.shopifyAdminAccessToken.trim()) {
    patch.shopifyAdminAccessToken = b.shopifyAdminAccessToken.trim();
  }
  if (typeof b.shopifyApiVersion === 'string' && b.shopifyApiVersion.trim()) {
    patch.shopifyApiVersion = b.shopifyApiVersion.trim();
  }
  if (typeof b.shopifyStorefrontUrl === 'string') {
    patch.shopifyStorefrontUrl = b.shopifyStorefrontUrl.trim();
  }
  if (typeof b.shopifyOnlineStorePublicationId === 'string') {
    patch.shopifyOnlineStorePublicationId = b.shopifyOnlineStorePublicationId.trim();
  }
  if (b.claudeMode === 'auto' || b.claudeMode === 'cli' || b.claudeMode === 'api') {
    patch.claudeMode = b.claudeMode;
  }
  if (typeof b.claudeCliPath === 'string' && b.claudeCliPath.trim()) {
    patch.claudeCliPath = b.claudeCliPath.trim();
  }
  if (typeof b.anthropicApiKey === 'string' && b.anthropicApiKey.trim()) {
    patch.anthropicApiKey = b.anthropicApiKey.trim();
  }
  if (typeof b.slackWebhookUrl === 'string' && b.slackWebhookUrl.trim()) {
    patch.slackWebhookUrl = b.slackWebhookUrl.trim();
  }
  if (typeof b.slackChannelName === 'string' && b.slackChannelName.trim()) {
    patch.slackChannelName = b.slackChannelName.trim();
  }
  if (typeof b.msGraphTenantId === 'string') patch.msGraphTenantId = b.msGraphTenantId.trim();
  if (typeof b.msGraphClientId === 'string') patch.msGraphClientId = b.msGraphClientId.trim();
  if (typeof b.msGraphClientSecret === 'string' && b.msGraphClientSecret.trim()) {
    patch.msGraphClientSecret = b.msGraphClientSecret.trim();
  }
  if (typeof b.googleServiceAccountJson === 'string' && b.googleServiceAccountJson.trim()) {
    try {
      JSON.parse(b.googleServiceAccountJson);
    } catch {
      res.status(400).json({ error: 'Google Service Account JSON is not valid JSON.' });
      return;
    }
    patch.googleServiceAccountJson = b.googleServiceAccountJson.trim();
  }

  stateStore.updateStoreConnection(patch);
  logAudit(req as AuthedRequest, {
    action: 'SETTINGS_UPDATED',
    summary: `Updated store connection settings (${Object.keys(patch).join(', ') || 'no changes'}).`,
    details: { changedKeys: Object.keys(patch) },
  });
  res.json({ ok: true, integrations: getDynamicIntegrations() });
});

router.post('/system/test-shopify', requireAuth, requireRoles('admin', 'developer'), async (req, res) => {
  const { domain, token, apiVersion } = req.body || {};
  const result = await testShopifyStoreConnection(
    domain && token ? { domain, token, apiVersion } : undefined
  );
  res.json(result);
});

// Bulk "is it live?" check: paste a list of SKUs, get Shopify status for each (read-only).
router.post('/shopify/sku-status', requireAuth, async (req, res) => {
  const raw = req.body?.skus;
  const skus: string[] = Array.isArray(raw)
    ? raw.map(String)
    : String(raw || '').split(/[\s,;]+/);
  const cleaned = skus.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    res.status(400).json({ error: 'Paste at least one SKU.' });
    return;
  }
  if (cleaned.length > 2000) {
    res.status(400).json({ error: 'Please check at most 2000 SKUs at a time.' });
    return;
  }
  try {
    const results = await lookupSkuStatuses(cleaned);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'SKU status check failed' });
  }
});

router.patch('/system/config', requireAuth, requireRoles('admin', 'developer'), (req, res) => {
  const { imageConfig, qaConfig, autoPollEnabled } = req.body || {};
  if (imageConfig && typeof imageConfig === 'object') {
    stateStore.updateImageConfig(imageConfig);
  }
  if (qaConfig && typeof qaConfig === 'object') {
    stateStore.updateQAConfig(qaConfig);
  }
  if (typeof autoPollEnabled === 'boolean') {
    stateStore.setAutoPollEnabled(autoPollEnabled);
  }
  logAudit(req as AuthedRequest, {
    action: 'SETTINGS_UPDATED',
    summary: 'Updated image/QA/auto-poll system configuration.',
    details: {
      imageConfigUpdated: Boolean(imageConfig),
      qaConfigUpdated: Boolean(qaConfig),
      autoPollEnabled,
    },
  });
  res.json({
    imageConfig: stateStore.getImageConfig(),
    qaConfig: stateStore.getQAConfig(),
    autoPollEnabled: stateStore.isAutoPollEnabled(),
  });
});

router.post('/system/reset-demo', requireAuth, requireRoles('admin', 'developer'), (req, res) => {
  const state = stateStore.resetDemoState();
  logAudit(req as AuthedRequest, {
    action: 'SETTINGS_UPDATED',
    summary: 'Cleared runtime catalog & pipeline state (reset-demo).',
  });
  res.json({
    ok: true,
    masterSheetCount: state.masterSheet.length,
    shopifyProductsCount: state.shopifyProducts.length,
  });
});

// ----------------------------------------------------------------------------
// 5 Brands / Multi-Master-Sheet Configuration
// ----------------------------------------------------------------------------
router.get('/brands', requireAuth, (_req, res) => {
  const sheet = stateStore.getMasterSheet();
  const brands = stateStore.getBrands().map((b) => {
    const rows = sheet.filter((r) => r.brandId === b.id);
    return {
      ...b,
      totalRows: rows.length,
      pendingUpload: rows.filter((r) => r.automationStatus === 'Upload').length,
      goLive: rows.filter((r) => r.automationStatus === 'GO live').length,
      blocked: rows.filter((r) => r.automationStatus === 'Not to take').length,
    };
  });
  res.json({ brands });
});

router.put('/brands/:brandId', requireAuth, requireRoles('admin', 'ops', 'developer'), (req, res) => {
  const brandId = String(req.params.brandId);
  const existing = stateStore.getBrandById(brandId);
  if (!existing) {
    res.status(404).json({ error: 'Brand not found.' });
    return;
  }
  const body = req.body as Partial<BrandSheetConfig>;
  const updated = stateStore.upsertBrand({
    ...existing,
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    code: body.code !== undefined ? String(body.code).trim().toUpperCase() : existing.code,
    provider:
      body.provider === 'microsoft-excel' || body.provider === 'google-sheets'
        ? body.provider
        : existing.provider || 'microsoft-excel',
    spreadsheetId:
      body.spreadsheetId !== undefined ? String(body.spreadsheetId).trim() : existing.spreadsheetId,
    sheetTabName:
      body.sheetTabName !== undefined ? String(body.sheetTabName).trim() : existing.sheetTabName,
    defaultVendor:
      body.defaultVendor !== undefined ? String(body.defaultVendor).trim() : existing.defaultVendor,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
    color: body.color || existing.color,
  });
  res.json({ brand: updated, brands: stateStore.getBrands() });
});

router.post('/brands', requireAuth, requireRoles('admin', 'developer'), (req, res) => {
  const body = req.body as Partial<BrandSheetConfig>;
  if (!body.name) {
    res.status(400).json({ error: 'Brand name is required.' });
    return;
  }
  const brand: BrandSheetConfig = {
    id: `brand-${Date.now()}`,
    name: String(body.name).trim(),
    code: String(body.code || body.name.slice(0, 3)).trim().toUpperCase(),
    provider: body.provider === 'google-sheets' ? 'google-sheets' : 'microsoft-excel',
    spreadsheetId: String(body.spreadsheetId || '').trim(),
    sheetTabName: String(body.sheetTabName || body.name).trim(),
    defaultVendor: String(body.defaultVendor || body.name).trim(),
    enabled: body.enabled !== false,
    color: body.color || '#6366f1',
  };
  stateStore.upsertBrand(brand);
  logAudit(req as AuthedRequest, {
    action: 'BRAND_UPDATED',
    brandId: brand.id,
    brandName: brand.name,
    summary: `Added brand master sheet "${brand.name}" (${brand.code}).`,
  });
  res.json({ brand, brands: stateStore.getBrands() });
});

router.delete('/brands/:brandId', requireAuth, requireRoles('admin', 'developer'), (req, res) => {
  const brandId = String(req.params.brandId);
  if (stateStore.getBrands().length <= 1) {
    res.status(400).json({ error: 'At least one Brand Master Sheet is required.' });
    return;
  }
  const target = stateStore.getBrandById(brandId);
  stateStore.deleteBrand(brandId);
  logAudit(req as AuthedRequest, {
    action: 'BRAND_UPDATED',
    brandId,
    brandName: target?.name,
    summary: `Deleted brand master sheet "${target?.name || brandId}".`,
  });
  res.json({ ok: true, brands: stateStore.getBrands() });
});

router.post('/brands/:brandId/test', requireAuth, requireRoles('admin', 'developer'), async (req, res) => {
  const brandId = String(req.params.brandId);
  const brand = stateStore.getBrandById(brandId);
  if (!brand) {
    res.status(404).json({ error: 'Brand not found.' });
    return;
  }
  const provider =
    req.body?.provider === 'google-sheets' || req.body?.provider === 'microsoft-excel'
      ? req.body.provider
      : brand.provider || 'microsoft-excel';
  const spreadsheetId = String(req.body?.spreadsheetId || brand.spreadsheetId || '').trim();
  const sheetTabName = String(req.body?.sheetTabName || brand.sheetTabName || '').trim();
  if (!spreadsheetId || !sheetTabName) {
    res.json({ ok: false, error: 'Sheet Link / Spreadsheet ID and Tab Name are required to test.' });
    return;
  }
  const result = await testBrandSheetConnection({ provider, spreadsheetId, sheetTabName });
  res.json(result);
});

// ----------------------------------------------------------------------------
// Unified Master Sheet Operations (Multi-Brand)
// ----------------------------------------------------------------------------
router.get('/sheet', requireAuth, async (req, res) => {
  try {
    const brandId = typeof req.query.brandId === 'string' ? req.query.brandId : undefined;
    const rows = await readMasterSheet(brandId);
    res.json({ rows, brands: stateStore.getBrands() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read Master Sheet' });
  }
});

router.post('/sheet/row', requireAuth, requireRoles('admin', 'ops', 'developer'), (req: AuthedRequest, res) => {
  const body = req.body as Partial<MasterSheetRow>;
  if (!body.sku || !body.title) {
    res.status(400).json({ error: 'SKU and Title are required.' });
    return;
  }

  const brand =
    (body.brandId ? stateStore.getBrandById(body.brandId) : undefined) ||
    stateStore.getBrands()[0];

  const imageSources = Array.isArray(body.imageSources)
    ? body.imageSources.map((s) => String(s).trim()).filter(Boolean)
    : typeof body.imageSources === 'string'
    ? String(body.imageSources)
        .split(/[\n,|;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof body.tags === 'string'
    ? String(body.tags)
        .split(/[,;|]+/)
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const saved = stateStore.upsertMasterRow({
    brandId: brand.id,
    brandName: brand.name,
    rowNumber: Number(body.rowNumber) || 0,
    sku: String(body.sku).trim(),
    title: String(body.title).trim(),
    description: String(body.description || '').trim(),
    vendor: String(body.vendor || brand.defaultVendor).trim(),
    productType: String(body.productType || '').trim(),
    tags,
    price: Number(body.price) || 0,
    compareAtPrice:
      body.compareAtPrice !== undefined &&
      body.compareAtPrice !== null &&
      String(body.compareAtPrice) !== ''
        ? Number(body.compareAtPrice)
        : null,
    handle: body.handle ? String(body.handle).trim() : undefined,
    option1Name: body.option1Name ? String(body.option1Name).trim() : undefined,
    option1Value: body.option1Value ? String(body.option1Value).trim() : undefined,
    option2Name: body.option2Name ? String(body.option2Name).trim() : undefined,
    option2Value: body.option2Value ? String(body.option2Value).trim() : undefined,
    barcode: body.barcode ? String(body.barcode).trim() : undefined,
    imageSources,
    automationStatus: (body.automationStatus as AutomationStatus) || 'Dont Upload',
    reason: String(body.reason || ''),
    productUrl: String(body.productUrl || ''),
    productStatus: body.productStatus || '',
    shopifyProductId: body.shopifyProductId,
  });

  let autoStartedRun = null;
  if (saved.automationStatus === 'Upload' || saved.automationStatus === 'Price Update') {
    try {
      autoStartedRun = startAutomationPipelineAsync({
        triggeredBy: `Auto-Triggered on Save (${req.user?.name || 'User'})`,
        brandId: saved.brandId,
        onlySkus: [saved.sku],
      });
    } catch {
      // If another run is already executing, keep saved row queued
    }
  }

  logAudit(req, {
    action: 'SHEET_ROW_UPSERT',
    brandId: saved.brandId,
    brandName: saved.brandName,
    rowCount: 1,
    summary: `Saved SKU ${saved.sku} (${saved.title}) in ${saved.brandName} with status "${saved.automationStatus}".`,
    details: { sku: saved.sku, automationStatus: saved.automationStatus },
  });

  res.json({ row: saved, autoStartedRun });
});

router.patch(
  '/sheet/row/:brandId/:rowNumber/status',
  requireAuth,
  requireRoles('admin', 'ops', 'developer'),
  async (req: AuthedRequest, res) => {
    const brandId = String(req.params.brandId);
    const rowNumber = Number(req.params.rowNumber);
    const { automationStatus, reason } = req.body as {
      automationStatus?: AutomationStatus;
      reason?: string;
    };

    if (!automationStatus) {
      res.status(400).json({ error: 'automationStatus is required.' });
      return;
    }

    await updateMasterSheetControlColumns(brandId, rowNumber, {
      automationStatus,
      reason:
        automationStatus === 'Upload' ||
        automationStatus === 'Image Upload' ||
        automationStatus === 'Price Update'
          ? ''
          : reason,
    });

    const rows = stateStore.getMasterSheet();
    const updatedRow = rows.find((r) => r.brandId === brandId && r.rowNumber === rowNumber);

    let autoStartedRun = null;
    if (
      updatedRow &&
      (automationStatus === 'Upload' || automationStatus === 'Price Update')
    ) {
      try {
        autoStartedRun = startAutomationPipelineAsync({
          triggeredBy: `Auto-Triggered on Status -> ${automationStatus} (${req.user?.name || 'User'})`,
          brandId,
          onlySkus: [updatedRow.sku],
        });
      } catch {
        // Another run is already active
      }
    }

    logAudit(req, {
      action: 'SHEET_STATUS_CHANGE',
      brandId,
      brandName: updatedRow?.brandName,
      rowCount: 1,
      summary: `Changed SKU ${updatedRow?.sku || `row #${rowNumber}`} status to "${automationStatus}".`,
      details: { sku: updatedRow?.sku, rowNumber, automationStatus, reason },
    });

    res.json({
      row: updatedRow,
      rows,
      autoStartedRun,
    });
  }
);

router.get('/sheet/template/download', requireAuth, async (_req, res) => {
  try {
    const buf = await buildUpgradedVipTemplateWorkbook();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="VIP-Brands-Master-Sheet-Automation-Template.xlsx"'
    );
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Template export failed' });
  }
});

// Download Updated Master Sheet (.xlsx) with GO live / Not to take / Product URL / Product Status / Shopify ID
// so user can safely change new rows to "Upload" or "Price Update" and re-import with ZERO conflicts!
router.get('/sheet/export-updated', requireAuth, async (req, res) => {
  try {
    const brandId = typeof req.query.brandId === 'string' ? req.query.brandId : undefined;
    const { buffer, filename } = await buildUpdatedMasterSheetWorkbook(brandId);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Updated sheet export failed',
    });
  }
});

// Generate a ready-to-upload Master Sheet (.xlsx) directly from a Google Drive SKU folder link + optional client listing file
router.post(
  '/sheet/generate-from-drive',
  requireAuth,
  requireRoles('admin', 'ops', 'developer'),
  upload.single('file'),
  async (req: AuthedRequest, res) => {
    const driveFolderUrl = String(req.body?.driveFolderUrl || '').trim();
    if (!driveFolderUrl) {
      res.status(400).json({ error: 'driveFolderUrl is required.' });
      return;
    }
    const brandId = String(req.body?.brandId || stateStore.getBrands()[0].id);
    const brand = stateStore.getBrandById(brandId) || stateStore.getBrands()[0];

    try {
      const listingRows = req.file
        ? await parseListingWorkbookBuffer(req.file.buffer, brand)
        : stateStore.getMasterSheet(brand.id);

      const generated = await generateMasterSheetFromDrive({
        driveFolderUrl,
        brand,
        listingRows,
      });

      logAudit(req, {
        action: 'SHEET_GENERATE_DRIVE',
        brandId: brand.id,
        brandName: brand.name,
        filename: generated.filename,
        rowCount: generated.matchedCount,
        summary: `Generated Master Sheet "${generated.filename}" from Drive folder (${generated.matchedCount}/${generated.totalDriveSkus} SKUs matched).`,
        details: {
          driveFolderUrl,
          totalDriveSkus: generated.totalDriveSkus,
          matchedCount: generated.matchedCount,
          sourceFile: req.file?.originalname,
        },
      });

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${generated.filename}"`);
      res.setHeader('X-Drive-Total-Skus', String(generated.totalDriveSkus));
      res.setHeader('X-Drive-Matched-Skus', String(generated.matchedCount));
      res.send(generated.buffer);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to generate sheet from Drive folder.',
      });
    }
  }
);

// Reconcile Master Sheet statuses & live URLs directly from the connected Shopify store
router.post(
  '/sheet/sync-shopify',
  requireAuth,
  requireRoles('admin', 'ops', 'developer'),
  async (req, res) => {
    try {
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const result = await syncMasterSheetWithShopifyLiveStatus(brandId);
      logAudit(req as AuthedRequest, {
        action: 'SHOPIFY_SYNC',
        brandId,
        summary: 'Reconciled Master Sheet statuses and URLs with live Shopify store.',
        details: result as unknown as Record<string, unknown>,
      });
      res.json({
        ...result,
        rows: stateStore.getMasterSheet(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Shopify status sync failed',
      });
    }
  }
);

function decodeCsvBuffer(buf: Buffer): string {
  const utf8 = buf.toString('utf-8');
  if (utf8.includes('\uFFFD')) {
    return new TextDecoder('windows-1252').decode(buf);
  }
  return utf8;
}

function parseCsvToTable(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((c) => c !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== '')) {
      rows.push(row);
    }
  }
  return rows;
}

router.post(
  '/sheet/import',
  requireAuth,
  requireRoles('admin', 'ops', 'developer'),
  upload.single('file'),
  async (req: AuthedRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Upload a CSV or XLSX file.' });
      return;
    }

    const brandId = String(req.body?.brandId || stateStore.getBrands()[0].id);
    const brand = stateStore.getBrandById(brandId) || stateStore.getBrands()[0];

    try {
      const workbook = new ExcelJS.Workbook();
      const lowerName = req.file.originalname.toLowerCase();
      let rawHeaders: string[] = [];
      let dataRows: string[][] = [];

      if (lowerName.endsWith('.csv')) {
        const table = parseCsvToTable(decodeCsvBuffer(req.file.buffer));
        if (table.length < 2) {
          res.status(400).json({ error: 'Uploaded CSV is empty.' });
          return;
        }
        rawHeaders = table[0];
        dataRows = table.slice(1);
      } else {
        await workbook.xlsx.load(req.file.buffer as unknown as ArrayBuffer);
        const ws = workbook.worksheets[0];
        if (!ws || ws.rowCount < 2) {
          res.status(400).json({ error: 'Uploaded spreadsheet is empty.' });
          return;
        }
        const extractCellString = (cell: ExcelJS.Cell): string => {
          const val = cell.value;
          if (val === null || val === undefined) return '';
          if (typeof val === 'object') {
            if ('result' in val && val.result !== undefined && val.result !== null) {
              return String(val.result).trim();
            }
            if ('hyperlink' in val && 'text' in val) {
              return String(val.text || val.hyperlink || '').trim();
            }
            if ('richText' in val && Array.isArray(val.richText)) {
              return val.richText.map((r) => r.text || '').join('').trim();
            }
          }
          return String(cell.text || val).trim();
        };

        let headerRowNum = 1;
        for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
          const candidate: string[] = [];
          ws.getRow(r).eachCell({ includeEmpty: true }, (cell, colNumber) => {
            candidate[colNumber - 1] = extractCellString(cell);
          });
          const lower = candidate.map((h) => h.toLowerCase());
          if (
            lower.some(
              (h) => h === 'sku' || h === 'seller sku' || h === 'material' || h === 'product title'
            )
          ) {
            headerRowNum = r;
            rawHeaders = candidate;
            break;
          }
        }
        if (rawHeaders.length === 0) {
          ws.getRow(1).eachCell({ includeEmpty: true }, (cell, colNumber) => {
            rawHeaders[colNumber - 1] = extractCellString(cell);
          });
        }
        ws.eachRow((row, rowNumber) => {
          if (rowNumber <= headerRowNum) return;
          const arr: string[] = [];
          for (let col = 1; col <= rawHeaders.length; col++) {
            const cell = row.getCell(col);
            arr.push(extractCellString(cell));
          }
          if (arr.some(Boolean)) {
            dataRows.push(arr);
          }
        });
      }

      const { rows: parsedRows, forbiddenColumns } = parseTableRowsToMasterRows({
        brand,
        rawHeaders,
        dataRows,
      });

      stateStore.upsertMasterRowsBulk(
        parsedRows.map((item) => ({
          ...item,
          rowNumber: 0,
        }))
      );

      // In live mode, reconcile with Shopify so already-live SKUs keep real GO live status & live URLs (zero conflict)
      if (stateStore.getStoreConnection().mode === 'live') {
        try {
          await syncMasterSheetWithShopifyLiveStatus(brand.id);
        } catch {
          // Non-fatal if Shopify is temporarily unreachable
        }
      }

      const brandRowsAfterSync = stateStore.getMasterSheet(brand.id);
      const uploadQueuedCount = brandRowsAfterSync.filter(
        (r) => r.automationStatus === 'Upload'
      ).length;
      const imageUploadQueuedCount = brandRowsAfterSync.filter(
        (r) => r.automationStatus === 'Image Upload'
      ).length;
      const priceUpdateQueuedCount = brandRowsAfterSync.filter(
        (r) => r.automationStatus === 'Price Update'
      ).length;
      const goLiveCount = brandRowsAfterSync.filter(
        (r) => r.automationStatus === 'GO live'
      ).length;

      // TRUE AUTOMATION: If imported sheet contains ANY "Upload", "Image Upload", or "Price Update" rows,
      // immediately launch the full pipeline!
      let autoStartedRun = null;
      if (uploadQueuedCount > 0 || imageUploadQueuedCount > 0 || priceUpdateQueuedCount > 0) {
        try {
          autoStartedRun = startAutomationPipelineAsync({
            triggeredBy: `Auto-Triggered on Sheet Import (${req.user?.name || 'User'})`,
            brandId: brand.id,
          });
        } catch {
          // If a run is already executing, return current active run if any
          autoStartedRun =
            stateStore.getPipelineRuns().find((r) => r.status === 'running') || null;
        }
      }

      logAudit(req, {
        action: 'SHEET_IMPORT',
        status: 'success',
        brandId: brand.id,
        brandName: brand.name,
        filename: req.file.originalname,
        rowCount: parsedRows.length,
        summary: `${req.user?.name || 'User'} uploaded "${req.file.originalname}" to ${brand.name}: ${parsedRows.length} rows (${uploadQueuedCount} Upload, ${priceUpdateQueuedCount} Price Update, ${goLiveCount} GO live).`,
        details: {
          fileSizeBytes: req.file.size,
          uploadQueuedCount,
          priceUpdateQueuedCount,
          goLiveCount,
          forbiddenColumns,
          sampleSkus: parsedRows.slice(0, 10).map((r) => r.sku),
          autoTriggeredRunId: autoStartedRun?.id,
        },
      });

      res.json({
        brandName: brand.name,
        importedCount: parsedRows.length,
        uploadQueuedCount,
        imageUploadQueuedCount,
        priceUpdateQueuedCount,
        goLiveCount,
        forbiddenInventoryColumnsDetected: forbiddenColumns,
        rows: stateStore.getMasterSheet(),
        autoStartedRun,
      });
    } catch (err) {
      logAudit(req, {
        action: 'SHEET_IMPORT',
        status: 'failed',
        brandId: brand.id,
        brandName: brand.name,
        filename: req.file.originalname,
        summary: `Failed sheet upload "${req.file.originalname}" to ${brand.name}: ${
          err instanceof Error ? err.message : 'Invalid file'
        }`,
        details: { fileSizeBytes: req.file.size },
      });
      res.status(400).json({
        error: `Failed to parse spreadsheet: ${err instanceof Error ? err.message : 'Invalid file'}`,
      });
    }
  }
);

// ----------------------------------------------------------------------------
// AI Automation Pipeline Execution & Monitoring (All 5 Brands or Single Brand)
// ----------------------------------------------------------------------------
router.post(
  '/pipeline/run',
  requireAuth,
  requireRoles('admin', 'ops', 'developer'),
  async (req: AuthedRequest, res) => {
    try {
      const onlySkus = Array.isArray(req.body?.skus) ? req.body.skus.map(String) : undefined;
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const runAsync = Boolean(req.body?.async);
      const skipImageProcessing = Boolean(req.body?.skipImageProcessing);
      const triggerMeta = {
        triggeredBy: `${req.user?.name || 'User'} (${req.user?.role || 'ops'})`,
        onlySkus,
        brandId,
        skipImageProcessing,
      };
      if (runAsync) {
        const run = startAutomationPipelineAsync(triggerMeta);
        logAudit(req, {
          action: 'PIPELINE_RUN',
          brandId,
          summary: `Started async automation pipeline (${run.id})${brandId ? ` for brand ${brandId}` : ''}.`,
          details: { runId: run.id, onlySkus, skipImageProcessing },
        });
        res.status(202).json({ run });
        return;
      }
      const run = await runAutomationPipeline(triggerMeta);
      logAudit(req, {
        action: 'PIPELINE_RUN',
        brandId,
        summary: `Executed automation pipeline (${run.id}) — ${run.summary.qaPassedAndWentLive} GO live, ${run.summary.qaRejectedNotToTake} blocked.`,
        details: { runId: run.id, onlySkus, skipImageProcessing, summary: run.summary },
      });
      res.json({ run });
    } catch (err) {
      res.status(409).json({
        error: err instanceof Error ? err.message : 'Pipeline execution failed',
      });
    }
  }
);

router.get('/pipeline/runs', requireAuth, (_req, res) => {
  res.json({ runs: stateStore.getPipelineRuns() });
});

router.get('/pipeline/runs/:runId', requireAuth, (req, res) => {
  const runId = String(req.params.runId);
  const run = stateStore.getPipelineRuns().find((r) => r.id === runId);
  if (!run) {
    res.status(404).json({ error: 'Pipeline run not found.' });
    return;
  }
  res.json({ run });
});

router.get('/qa/reports', requireAuth, (_req, res) => {
  res.json({ reports: stateStore.getQAReports() });
});

router.get('/qa/exceptions/download', requireAuth, async (_req, res) => {
  const sheet = await readMasterSheet();
  const blocked = sheet.filter((r) => r.automationStatus === 'Not to take');
  const reports = stateStore.getQAReports();

  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet('Unpublished SKU Exceptions');
  ws.columns = [
    { header: 'Brand Master Sheet', key: 'brandName', width: 26 },
    { header: 'Row #', key: 'rowNumber', width: 10 },
    { header: 'SKU', key: 'sku', width: 22 },
    { header: 'Title', key: 'title', width: 38 },
    { header: 'Automation Status', key: 'automationStatus', width: 18 },
    { header: 'Product Status', key: 'productStatus', width: 16 },
    { header: 'Failure Reason Codes', key: 'reasonCodes', width: 34 },
    { header: 'Why Not Go Live (Detailed Reason)', key: 'reason', width: 70 },
    { header: 'Preview URL', key: 'productUrl', width: 45 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };

  for (const row of blocked) {
    const latestReport = reports.find((rep) => rep.sku === row.sku);
    ws.addRow({
      brandName: row.brandName,
      rowNumber: row.rowNumber,
      sku: row.sku,
      title: row.title,
      automationStatus: row.automationStatus,
      productStatus: row.productStatus || 'Draft',
      reasonCodes: latestReport?.reasonCodes.join(', ') || '',
      reason: row.reason || latestReport?.summaryReason || 'Rejected by Automated QA',
      productUrl: row.productUrl,
    });
  }

  const buf = Buffer.from(await workbook.xlsx.writeBuffer());
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="shopify-unpublished-exceptions-${new Date().toISOString().slice(0, 10)}.xlsx"`
  );
  res.send(buf);
});

router.get('/slack/notifications', requireAuth, (_req, res) => {
  res.json({ notifications: stateStore.getSlackNotifications() });
});

// ----------------------------------------------------------------------------
// Matrixify-Pro Self-Hosted Export Portal Endpoints
// ----------------------------------------------------------------------------
function parseEntity(raw: string): ExportEntity | null {
  if (
    raw === 'products' ||
    raw === 'variants' ||
    raw === 'collections' ||
    raw === 'images' ||
    raw === 'metafields'
  ) {
    return raw;
  }
  return null;
}

router.get('/export/presets', requireAuth, (_req, res) => {
  res.json({ presets: stateStore.getExportPresets() });
});

router.post('/export/presets', requireAuth, (req, res) => {
  const { name, entity, columns } = req.body || {};
  const parsedEntity = parseEntity(String(entity || ''));
  if (!name || !parsedEntity || !Array.isArray(columns) || columns.length === 0) {
    res.status(400).json({ error: 'Preset name, valid entity, and at least 1 column are required.' });
    return;
  }
  const preset = stateStore.addExportPreset({
    id: `preset-${uuid().slice(0, 8)}`,
    name: String(name).trim(),
    entity: parsedEntity,
    columns: columns.map(String),
    builtIn: false,
  });
  res.json({ preset, presets: stateStore.getExportPresets() });
});

router.delete('/export/presets/:id', requireAuth, (req, res) => {
  stateStore.deleteExportPreset(String(req.params.id));
  res.json({ presets: stateStore.getExportPresets() });
});

router.get('/export/history', requireAuth, (_req, res) => {
  res.json({ history: stateStore.getExportHistory() });
});

router.post('/export/workbook/download', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const filters = (req.body?.filters || {}) as ExportFilterParams;
    const file = await buildMasterMultiSheetWorkbook({
      filters,
      exportedBy: req.user?.name || 'Portal User',
    });
    logAudit(req, {
      action: 'EXPORT_DOWNLOAD',
      filename: file.filename,
      summary: `Downloaded Master Multi-Sheet Workbook "${file.filename}".`,
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Workbook export failed' });
  }
});

router.get('/export/:entity/preview', requireAuth, async (req, res) => {
  const entity = parseEntity(String(req.params.entity));
  if (!entity) {
    res.status(400).json({ error: 'Entity must be products, variants, collections, images, or metafields.' });
    return;
  }
  try {
    const filters: ExportFilterParams = {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      vendor: typeof req.query.vendor === 'string' ? req.query.vendor : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      publishStatus: typeof req.query.publishStatus === 'string' ? req.query.publishStatus : undefined,
      stockFilter: typeof req.query.stockFilter === 'string' ? req.query.stockFilter : undefined,
      mediaFilter: typeof req.query.mediaFilter === 'string' ? req.query.mediaFilter : undefined,
    };
    const pageSize = Number(req.query.pageSize ?? 50);
    const requested = Number(req.query.page ?? 1);
    if (!PAGE_SIZES.includes(pageSize) || !Number.isSafeInteger(requested) || requested < 1) {
      res.status(400).json({ error: 'Invalid preview page or page size.' });
      return;
    }
    const data = await getExportPreviewData(entity, filters);
    if (req.query.pageSize === undefined && req.query.page === undefined) {
      res.json(data);
      return;
    }
    const filteredCount = data.rows.length;
    const page = Math.min(requested, Math.max(1, Math.ceil(filteredCount / pageSize)));
    const start = (page - 1) * pageSize;
    res.json({ ...data, filteredCount, page, pageSize, rows: data.rows.slice(start, start + pageSize) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Export preview failed' });
  }
});

router.post('/export/:entity/download', requireAuth, async (req: AuthedRequest, res) => {
  const entity = parseEntity(String(req.params.entity));
  if (!entity) {
    res.status(400).json({ error: 'Entity must be products, variants, collections, images, or metafields.' });
    return;
  }
  try {
    const rawFormat = String(req.body?.format || 'xlsx');
    const format: 'csv' | 'xlsx' | 'json' =
      rawFormat === 'csv' ? 'csv' : rawFormat === 'json' ? 'json' : 'xlsx';
    const selectedColumns = req.body?.columns;
    if (selectedColumns !== undefined && !validColumns(entity, selectedColumns)) {
      res.status(400).json({ error: 'Select valid columns for this export type.' });
      return;
    }
    const filters = (req.body?.filters || {}) as ExportFilterParams;
    const search = typeof req.body?.search === 'string' ? req.body.search : undefined;

    const file = await buildExportFileBuffer({
      entity,
      format,
      selectedColumns,
      filters,
      search,
      exportedBy: req.user?.name || 'Portal User',
    });
    logAudit(req, {
      action: 'EXPORT_DOWNLOAD',
      filename: file.filename,
      summary: `Exported ${entity} as ${format.toUpperCase()} ("${file.filename}").`,
      details: { entity, format },
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Export generation failed' });
  }
});

export default router;
