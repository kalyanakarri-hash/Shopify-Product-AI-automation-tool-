import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { ImageConfig, QAConfig } from '../types/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

function parseBool(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined || val === '') return fallback;
  return val.toLowerCase() === 'true' || val === '1';
}

function parseNum(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const IS_VERCEL = Boolean(process.env.VERCEL);
const WRITABLE_BASE_DIR = IS_VERCEL
  ? path.join('/tmp', 'shopify-product-automation')
  : path.join(ROOT_DIR, 'data');

export const env = {
  rootDir: ROOT_DIR,
  dataDir: path.join(ROOT_DIR, 'data'),
  runtimeDir: path.join(WRITABLE_BASE_DIR, 'runtime'),
  processedImagesDir: path.join(WRITABLE_BASE_DIR, 'processed-images'),
  port: parseNum(process.env.PORT, 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'dev-shopify-automation-secret-change-me',
  automationMode: (process.env.AUTOMATION_MODE === 'live' ? 'live' : 'simulation') as
    | 'live'
    | 'simulation',
  autoPollEnabled: parseBool(process.env.AUTO_POLL_ENABLED, false),
  autoPollCron: process.env.AUTO_POLL_CRON || '*/5 * * * *',

  // Claude AI (supports Anthropic API key OR local Claude CLI)
  claudeMode: (['auto', 'cli', 'api'].includes(process.env.CLAUDE_MODE || '')
    ? process.env.CLAUDE_MODE
    : 'auto') as 'auto' | 'cli' | 'api',
  claudeCliPath: process.env.CLAUDE_CLI_PATH || 'claude',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514',

  // Shopify Admin API (Direct, read-only stock)
  shopifyStoreDomain: process.env.SHOPIFY_STORE_DOMAIN || 'demo-brand-store.myshopify.com',
  shopifyAdminAccessToken: process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || '',
  shopifyApiVersion: process.env.SHOPIFY_API_VERSION || '2025-01',
  shopifyStorefrontUrl: (
    process.env.SHOPIFY_STOREFRONT_URL || 'https://demo-brand-store.myshopify.com'
  ).replace(/\/$/, ''),
  shopifyOnlineStorePublicationId: process.env.SHOPIFY_ONLINE_STORE_PUBLICATION_ID || '',

  // Google Sheets & Drive
  googleSpreadsheetId: process.env.GOOGLE_SPREADSHEET_ID || '',
  googleSheetName: process.env.GOOGLE_SHEET_NAME || 'Master Sheet',
  googleServiceAccountKeyPath: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH || '',
  googleServiceAccountJson: process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '',

  // Microsoft Graph (OneDrive / SharePoint private files)
  msGraphTenantId: process.env.MS_GRAPH_TENANT_ID || '',
  msGraphClientId: process.env.MS_GRAPH_CLIENT_ID || '',
  msGraphClientSecret: process.env.MS_GRAPH_CLIENT_SECRET || '',

  // Slack
  slackWebhookUrl: process.env.SLACK_WEBHOOK_URL || '',
  slackChannelName: process.env.SLACK_CHANNEL_NAME || '#shopify-catalog-automation',

  // Image Processing Defaults
  imageConfig: {
    targetWidth: parseNum(process.env.IMAGE_TARGET_WIDTH, 1920),
    targetHeight: parseNum(process.env.IMAGE_TARGET_HEIGHT, 2400),
    outputFormat: (process.env.IMAGE_OUTPUT_FORMAT === 'jpeg' ? 'jpeg' : 'webp') as
      | 'webp'
      | 'jpeg',
    quality: parseNum(process.env.IMAGE_QUALITY, 86),
    fitMode: (process.env.IMAGE_FIT_MODE === 'cover' ? 'cover' : 'contain') as
      | 'contain'
      | 'cover',
    backgroundHex: process.env.IMAGE_BACKGROUND_HEX || '#FFFFFF',
    minSourceWidth: parseNum(process.env.IMAGE_MIN_SOURCE_WIDTH, 500),
    minSourceHeight: parseNum(process.env.IMAGE_MIN_SOURCE_HEIGHT, 500),
  } as ImageConfig,

  // Automated QA Defaults
  qaConfig: {
    priceTolerance: parseNum(process.env.QA_PRICE_TOLERANCE, 0.01),
    minImagesRequired: parseNum(process.env.QA_MIN_IMAGES_REQUIRED, 1),
    minDescriptionLength: parseNum(process.env.QA_MIN_DESCRIPTION_LENGTH, 30),
    checkStorefrontUrl: parseBool(process.env.QA_CHECK_STOREFRONT_URL, true),
    requirePositiveStockReadOnly: parseBool(
      process.env.QA_REQUIRE_POSITIVE_STOCK_READONLY,
      false
    ),
  } as QAConfig,
};

export function getIntegrationReadiness() {
  const hasClaude = Boolean(env.anthropicApiKey);
  const hasShopify = Boolean(env.shopifyStoreDomain && env.shopifyAdminAccessToken);
  const hasGoogle = Boolean(
    env.googleSpreadsheetId &&
      (env.googleServiceAccountKeyPath || env.googleServiceAccountJson)
  );
  const hasMicrosoftGraph = Boolean(
    env.msGraphTenantId && env.msGraphClientId && env.msGraphClientSecret
  );
  const hasSlack = Boolean(env.slackWebhookUrl);

  return {
    mode: env.automationMode,
    claude: {
      configured: hasClaude,
      model: env.claudeModel,
    },
    shopify: {
      configured: hasShopify,
      storeDomain: env.shopifyStoreDomain,
      apiVersion: env.shopifyApiVersion,
      inventoryWriteBlocked: true, // Hard-enforced Unicommerce boundary
    },
    googleSheetsAndDrive: {
      configured: hasGoogle,
      spreadsheetId: env.googleSpreadsheetId || '(simulation-local-sheet)',
      sheetName: env.googleSheetName,
    },
    microsoftOneDrive: {
      configured: hasMicrosoftGraph,
      publicLinksSupported: true,
    },
    slack: {
      configured: hasSlack,
      channel: env.slackChannelName,
    },
  };
}
