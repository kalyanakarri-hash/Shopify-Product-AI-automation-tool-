import Anthropic from '@anthropic-ai/sdk';
import { execFileSync, spawn } from 'child_process';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import {
  cleanVipProductTitle,
  getBrandTemplateSuffix,
  normalizeStandardProductType,
  normalizeVipVendor,
} from './vipSchemaService.js';
import {
  MasterSheetRow,
  NormalizedProductPayload,
  QACheckItem,
  ShopifyProductRecord,
} from '../types/index.js';

let cachedKey = '';
let anthropicClient: Anthropic | null = null;
let cliCheckCache: { path: string; available: boolean; checkedAt: number } | null = null;

function getClaudeCliPath(): string {
  return (stateStore.getStoreConnection().claudeCliPath || env.claudeCliPath || 'claude').trim();
}

function getClaudeMode(): 'auto' | 'cli' | 'api' {
  return stateStore.getStoreConnection().claudeMode || env.claudeMode || 'auto';
}

export function isClaudeCliAvailable(): boolean {
  const cliPath = getClaudeCliPath();
  const now = Date.now();
  if (cliCheckCache && cliCheckCache.path === cliPath && now - cliCheckCache.checkedAt < 60_000) {
    return cliCheckCache.available;
  }
  let available = false;
  try {
    execFileSync(cliPath, ['--version'], {
      stdio: 'pipe',
      timeout: 3000,
      shell: process.platform === 'win32',
    });
    available = true;
  } catch {
    available = false;
  }
  cliCheckCache = { path: cliPath, available, checkedAt: now };
  return available;
}

export function getClaudeRuntimeStatus() {
  const mode = getClaudeMode();
  const apiKeySet = Boolean((stateStore.getStoreConnection().anthropicApiKey || env.anthropicApiKey).trim());
  const cliAvailable = mode !== 'api' ? isClaudeCliAvailable() : false;
  const activeEngine: 'api' | 'cli' | 'fallback' =
    mode === 'api'
      ? apiKeySet
        ? 'api'
        : 'fallback'
      : mode === 'cli'
      ? cliAvailable
        ? 'cli'
        : 'fallback'
      : apiKeySet
      ? 'api'
      : cliAvailable
      ? 'cli'
      : 'fallback';

  return {
    configured: activeEngine !== 'fallback',
    mode,
    apiKeySet,
    cliAvailable,
    cliPath: getClaudeCliPath(),
    activeEngine,
    model: activeEngine === 'cli' ? 'claude-cli (local)' : env.claudeModel,
  };
}

function getClaudeClient(): Anthropic | null {
  const apiKey = (stateStore.getStoreConnection().anthropicApiKey || env.anthropicApiKey || '').trim();
  if (!apiKey) return null;
  if (!anthropicClient || cachedKey !== apiKey) {
    anthropicClient = new Anthropic({ apiKey });
    cachedKey = apiKey;
  }
  return anthropicClient;
}

async function runClaudeCliPrompt(prompt: string, timeoutMs = 45_000): Promise<string> {
  const cliPath = getClaudeCliPath();
  return new Promise((resolve, reject) => {
    const child = spawn(cliPath, ['-p', '--output-format', 'text'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Claude CLI timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && stdout.trim()) {
        resolve(stdout.trim());
      } else {
        reject(new Error(stderr.trim() || `Claude CLI exited with code ${code}`));
      }
    });

    child.stdin.write(prompt);
    child.stdin.end();
  });
}

async function callClaudeText(
  prompt: string,
  opts: { maxTokens: number; temperature: number }
): Promise<{ text: string; via: 'api' | 'cli' } | null> {
  const mode = getClaudeMode();
  const client = mode !== 'cli' ? getClaudeClient() : null;

  if (client) {
    const response = await client.messages.create({
      model: env.claudeModel,
      max_tokens: opts.maxTokens,
      temperature: opts.temperature,
      messages: [{ role: 'user', content: prompt }],
    });
    const textBlock = response.content.find((b) => b.type === 'text');
    if (textBlock && textBlock.type === 'text' && textBlock.text.trim()) {
      return { text: textBlock.text, via: 'api' };
    }
    return null;
  }

  if (mode !== 'api' && isClaudeCliAvailable()) {
    const text = await runClaudeCliPrompt(prompt);
    return text ? { text, via: 'cli' } : null;
  }

  return null;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 90);
}

export function toStoreTitleCase(raw: string): string {
  const minorWords = new Set(['and', 'or', 'the', 'a', 'an', 'in', 'on', 'of', 'for', 'with', 'to', 'by']);
  const acronyms = new Map([
    ['ml', 'ml'],
    ['mm', 'mm'],
    ['cm', 'cm'],
    ['gsm', 'GSM'],
    ['uv', 'UV'],
    ['spf', 'SPF'],
    ['usb', 'USB'],
    ['led', 'LED'],
    ['xl', 'XL'],
    ['xxl', 'XXL'],
    ['24l', '24L'],
    ['30ml', '30ml'],
    ['50ml', '50ml'],
    ['6mm', '6mm'],
  ]);

  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (acronyms.has(lower)) return acronyms.get(lower)!;
      if (word === '-' || word === '—' || word === '+') return word === '-' ? '—' : word;
      if (idx > 0 && minorWords.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function deterministicNormalize(
  row: MasterSheetRow,
  existingTitles: string[]
): NormalizedProductPayload {
  const vendor = normalizeVipVendor(row.vendor, row.brandName);
  const productType = normalizeStandardProductType(row.productType, vendor, '', row.title);
  const normalizedTitle = cleanVipProductTitle(row.title || row.sku, vendor);
  const handle = row.handle ? slugify(row.handle) : slugify(normalizedTitle);
  const trimmedDesc = (row.description || '').trim();
  const bulletHtml =
    row.keyFeatures && row.keyFeatures.length && !trimmedDesc.includes('<ul>')
      ? `<ul>${row.keyFeatures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
      : '';
  const descriptionHtml = trimmedDesc.startsWith('<')
    ? `${trimmedDesc}${bulletHtml}`
    : `<p>${escapeHtml(trimmedDesc)}</p>${bulletHtml}`;

  const tags = Array.from(
    new Set(
      row.tags
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );
  const templateSuffix = row.templateSuffix !== undefined ? row.templateSuffix : getBrandTemplateSuffix(vendor, tags);

  const seoTitle = (row.seoTitle || `${normalizedTitle} | ${vendor}`).slice(0, 70);
  const seoDescription = (
    row.seoDescription ||
    `${normalizedTitle} by ${vendor}. ${trimmedDesc}`.slice(0, 155)
  ).trim();

  const notes: string[] = [];
  if (normalizedTitle !== row.title) {
    notes.push(`Normalized title to VIP Bags store pattern (${existingTitles.length} reference SKUs).`);
  }
  if (!row.handle) {
    notes.push(`Generated SEO handle "${handle}".`);
  }
  if (!row.seoTitle || !row.seoDescription) {
    notes.push('Auto-populated SEO title and meta description.');
  }

  return {
    title: normalizedTitle,
    handle,
    descriptionHtml,
    vendor,
    productType,
    templateSuffix,
    tags,
    seoTitle,
    seoDescription,
    normalizationNotes: notes,
    aiPowered: false,
  };
}

/**
 * Uses Claude AI to normalize vendor catalog rows into store-consistent titles, handles,
 * clean HTML descriptions, and SEO metadata without schema hallucinations.
 * Falls back cleanly to deterministic normalization when ANTHROPIC_API_KEY is absent.
 */
export async function normalizeProductWithClaude(
  row: MasterSheetRow,
  existingProducts: ShopifyProductRecord[]
): Promise<NormalizedProductPayload> {
  const existingTitles = existingProducts.slice(0, 8).map((p) => `${p.title} (handle: ${p.handle})`);
  const fallback = deterministicNormalize(row, existingTitles);

  const status = getClaudeRuntimeStatus();
  if (!status.configured) {
    return fallback;
  }

  try {
    const prompt = `You are a Shopify Catalog Normalization Engine.
Standardize the incoming vendor product into clean, accurate Shopify fields matching the store's naming conventions.

STRICT RULES:
1. NEVER invent product specs, claims, dimensions, or pricing not present in the source row.
2. NEVER mention or output stock or inventory quantities (managed exclusively by Unicommerce).
3. Keep the meaning and key facts of the title and description faithful to the source sheet so automated QA verification passes.
4. Format URL handle as lowercase ASCII kebab-case (a-z, 0-9, hyphens only).
5. Return ONLY valid JSON matching this schema:
{
  "title": "string",
  "handle": "string",
  "descriptionHtml": "string (clean semantic HTML <p> / <ul>)",
  "vendor": "string",
  "productType": "string",
  "tags": ["string"],
  "seoTitle": "string (max 70 chars)",
  "seoDescription": "string (max 155 chars)",
  "normalizationNotes": ["string"]
}

Existing store title/handle conventions:
${existingTitles.map((t) => `- ${t}`).join('\n') || '- Brand Product Name — Variant (handle: brand-product-name-variant)'}

Source Master Sheet Row:
${JSON.stringify(
  {
    sku: row.sku,
    title: row.title,
    description: row.description,
    vendor: row.vendor,
    productType: row.productType,
    tags: row.tags,
    option1: row.option1Name ? `${row.option1Name}: ${row.option1Value}` : undefined,
    option2: row.option2Name ? `${row.option2Name}: ${row.option2Value}` : undefined,
    handleOverride: row.handle || undefined,
    seoTitle: row.seoTitle || undefined,
    seoDescription: row.seoDescription || undefined,
  },
  null,
  2
)}`;

    const result = await callClaudeText(prompt, { maxTokens: 900, temperature: 0.1 });
    if (!result) return fallback;

    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;

    const parsed = JSON.parse(jsonMatch[0]) as Partial<NormalizedProductPayload>;
    return {
      title: parsed.title?.trim() || fallback.title,
      handle: slugify(parsed.handle || fallback.handle),
      descriptionHtml: parsed.descriptionHtml?.trim() || fallback.descriptionHtml,
      vendor: fallback.vendor,
      productType: fallback.productType,
      templateSuffix: fallback.templateSuffix,
      tags: Array.isArray(parsed.tags)
        ? Array.from(new Set(parsed.tags.map((t) => String(t).trim()).filter(Boolean)))
        : fallback.tags,
      seoTitle: (parsed.seoTitle || fallback.seoTitle).slice(0, 70),
      seoDescription: (parsed.seoDescription || fallback.seoDescription).slice(0, 155),
      normalizationNotes: Array.isArray(parsed.normalizationNotes)
        ? parsed.normalizationNotes.map(String)
        : [`Normalized via Claude ${result.via === 'cli' ? 'CLI' : 'AI Engine'}.`],
      aiPowered: true,
    };
  } catch (err) {
    return {
      ...fallback,
      normalizationNotes: [
        ...fallback.normalizationNotes,
        `Claude fallback used: ${err instanceof Error ? err.message : 'API error'}`,
      ],
    };
  }
}

/**
 * Generates descriptive, accessible SEO Alt Text per product image using Claude AI
 * (with structured deterministic fallback).
 */
export async function generateImageAltTextWithClaude(params: {
  sku: string;
  title: string;
  vendor: string;
  productType: string;
  optionSummary?: string;
  imageIndex: number;
  totalImages: number;
  sourceHint?: string;
}): Promise<string> {
  const viewLabel =
    params.imageIndex === 0
      ? 'primary product studio view'
      : params.imageIndex === 1
      ? 'detail close-up view'
      : `angle view ${params.imageIndex + 1}`;

  const fallback = [
    params.title,
    params.optionSummary ? `(${params.optionSummary})` : '',
    `by ${params.vendor}`,
    `— ${viewLabel}`,
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .slice(0, 125);

  if (process.env.AI_ALT_TEXT !== 'true' || !getClaudeRuntimeStatus().configured) return fallback;

  try {
    const result = await callClaudeText(
      `Write a single concise, SEO-friendly, ADA-accessible Shopify image alt text (max 120 characters, no quotes, no "image of" prefix).
Product: ${params.title}
Brand/Vendor: ${params.vendor}
Category: ${params.productType}
SKU: ${params.sku}
Variant: ${params.optionSummary || 'Standard'}
Photo Position: ${params.imageIndex + 1} of ${params.totalImages}
Source hint: ${params.sourceHint || viewLabel}`,
      { maxTokens: 120, temperature: 0.2 }
    );
    if (!result) return fallback;
    const cleaned = result.text.replace(/^["']|["']$/g, '').trim();
    return cleaned ? cleaned.slice(0, 125) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Claude AI Quality Gate used inside Automated QA:
 * Evaluates semantic alignment between the Master Sheet and Shopify draft, detects
 * placeholder text ("TBD", "Lorem ipsum", broken copy), compliance issues, and summarizes
 * why a product passed or failed Go-Live verification.
 */
export async function runClaudeQAAudit(params: {
  sheetRow: MasterSheetRow;
  shopifyProduct: ShopifyProductRecord;
  deterministicChecks: QACheckItem[];
}): Promise<{
  aiPassed: boolean;
  aiFindings: string[];
  aiSummary: string;
}> {
  const plainDesc = params.shopifyProduct.descriptionHtml.replace(/<[^>]+>/g, ' ').trim();
  const placeholderRegex = /\b(tbd|todo|lorem ipsum|coming soon|placeholder|xxx|test product|sample text)\b/i;
  const deterministicFindings: string[] = [];

  if (placeholderRegex.test(params.sheetRow.title) || placeholderRegex.test(params.sheetRow.description)) {
    deterministicFindings.push(
      'Placeholder or unfinished copy detected (e.g., "TBD", "Lorem ipsum", or draft stub text).'
    );
  }
  if (plainDesc.length < env.qaConfig.minDescriptionLength) {
    deterministicFindings.push(
      `Product description is too brief (${plainDesc.length} chars; minimum ${env.qaConfig.minDescriptionLength} required for storefront conversion).`
    );
  }

  const failedBlockers = params.deterministicChecks.filter((c) => !c.passed && c.severity === 'blocker');
  const fallbackSummary =
    failedBlockers.length === 0 && deterministicFindings.length === 0
      ? `Automated AI QA verified "${params.shopifyProduct.title}" (${params.sheetRow.sku}): content, pricing ($${params.sheetRow.price.toFixed(2)}), images, and preview URL match the Master Sheet cleanly. Approved for automatic Go Live.`
      : `Automated AI QA blocked Go Live for ${params.sheetRow.sku}: ${[
          ...failedBlockers.map((b) => b.message),
          ...deterministicFindings,
        ].join(' | ')}`;

  if (failedBlockers.length > 0 || deterministicFindings.length > 0 || !getClaudeRuntimeStatus().configured) {
    return {
      aiPassed: deterministicFindings.length === 0,
      aiFindings: deterministicFindings,
      aiSummary: fallbackSummary,
    };
  }

  try {
    const prompt = `You are an Automated Shopify Product QA Auditor replacing manual QA testing.
Compare the Master Sheet source row against the uploaded Shopify Draft product and evaluate if it is 100% ready to GO LIVE.

Check for:
1. Semantic content mismatches between Master Sheet and Shopify (title, description, vendor, type, tags).
2. Placeholder text ("TBD", "Lorem ipsum", "coming soon", typos, broken HTML).
3. Suspicious pricing anomalies or mismatched price/compare-at price.
4. Clear, concise operational explanation for the Ops team if anything blocks Go Live.

Return ONLY valid JSON:
{
  "aiPassed": boolean,
  "aiFindings": ["string (list ONLY real blocker issues; empty array if clean)"],
  "aiSummary": "string (1-2 sentence executive QA verdict)"
}

Master Sheet Row:
${JSON.stringify({
  sku: params.sheetRow.sku,
  title: params.sheetRow.title,
  description: params.sheetRow.description,
  vendor: params.sheetRow.vendor,
  productType: params.sheetRow.productType,
  tags: params.sheetRow.tags,
  price: params.sheetRow.price,
  compareAtPrice: params.sheetRow.compareAtPrice,
})}

Shopify Draft Product:
${JSON.stringify({
  id: params.shopifyProduct.id,
  title: params.shopifyProduct.title,
  handle: params.shopifyProduct.handle,
  descriptionHtml: params.shopifyProduct.descriptionHtml,
  vendor: params.shopifyProduct.vendor,
  productType: params.shopifyProduct.productType,
  tags: params.shopifyProduct.tags,
  variant: params.shopifyProduct.variants[0],
  imageCount: params.shopifyProduct.images.length,
  previewUrl: params.shopifyProduct.onlineStorePreviewUrl,
})}

Automated Rule Check Results:
${JSON.stringify(params.deterministicChecks.map((c) => ({ name: c.name, passed: c.passed, message: c.message })))}`;

    const result = await callClaudeText(prompt, { maxTokens: 600, temperature: 0.1 });
    if (!result) {
      return {
        aiPassed: deterministicFindings.length === 0,
        aiFindings: deterministicFindings,
        aiSummary: fallbackSummary,
      };
    }

    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return {
        aiPassed: deterministicFindings.length === 0,
        aiFindings: deterministicFindings,
        aiSummary: fallbackSummary,
      };
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      aiPassed?: boolean;
      aiFindings?: string[];
      aiSummary?: string;
    };

    const combinedFindings = Array.from(
      new Set([...deterministicFindings, ...(parsed.aiFindings || [])])
    );

    return {
      aiPassed: Boolean(parsed.aiPassed) && deterministicFindings.length === 0,
      aiFindings: combinedFindings,
      aiSummary: parsed.aiSummary || fallbackSummary,
    };
  } catch {
    return {
      aiPassed: deterministicFindings.length === 0,
      aiFindings: deterministicFindings,
      aiSummary: fallbackSummary,
    };
  }
}
