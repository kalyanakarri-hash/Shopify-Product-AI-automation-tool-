import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { google } from 'googleapis';

// Keep libvips memory and thread usage bounded on low-end devices.
sharp.cache(false);
sharp.concurrency(Math.max(1, Number(process.env.SHARP_CONCURRENCY) || 1));
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import {
  CloudStorageProvider,
  ImageConfig,
  MasterSheetRow,
  ProcessedImageResult,
} from '../types/index.js';
import { generateImageAltTextWithClaude, slugify } from './claudeService.js';

export function detectCloudProvider(url: string): CloudStorageProvider {
  if (url.startsWith('demo://')) return 'local-demo';
  const lower = url.toLowerCase();
  if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) {
    return 'google-drive';
  }
  if (
    lower.includes('1drv.ms') ||
    lower.includes('onedrive.live.com') ||
    lower.includes('sharepoint.com') ||
    lower.includes('my.sharepoint.com')
  ) {
    return 'microsoft-onedrive';
  }
  return 'direct-url';
}

export function extractGoogleDriveFileId(url: string): string | null {
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/,
    /\/d\/([a-zA-Z0-9_-]+)/,
  ];
  for (const regex of patterns) {
    const match = url.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function extractGoogleDriveFolderId(url: string): string | null {
  const match = url.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  return match?.[1] || null;
}

function getAuthenticatedDriveClient() {
  const uiGoogleJson = stateStore.getStoreConnection().googleServiceAccountJson?.trim();
  if (!uiGoogleJson && !env.googleServiceAccountKeyPath && !env.googleServiceAccountJson) {
    return null;
  }
  const credentials = uiGoogleJson
    ? JSON.parse(uiGoogleJson)
    : env.googleServiceAccountJson
    ? JSON.parse(env.googleServiceAccountJson)
    : JSON.parse(fs.readFileSync(env.googleServiceAccountKeyPath, 'utf-8'));

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
  });
  return google.drive({ version: 'v3', auth });
}

const driveFolderChildrenCache = new Map<
  string,
  { fetchedAt: number; folders: Map<string, string> }
>();

async function listPublicDriveFolderEntries(
  folderId: string
): Promise<Array<{ id: string; name: string }>> {
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(
      `Google Drive folder (${folderId}) returned HTTP ${res.status}. Share it as "Anyone with the link (Viewer)" or configure Google Service Account JSON in Settings.`
    );
  }
  const html = await res.text();
  const entries: Array<{ id: string; name: string }> = [];
  const regex =
    /id="entry-([a-zA-Z0-9_-]+)"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    entries.push({ id: match[1], name: match[2].trim() });
  }
  return entries;
}

/**
 * Given a Google Drive root folder URL (containing subfolders named by SKU) or a direct SKU folder URL,
 * lists all image files inside the matching SKU folder in natural filename order (0.webp, 1.webp, 2.webp...).
 */
export async function resolveDriveFolderSkuImages(folderUrl: string, sku: string): Promise<string[]> {
  const folderId = extractGoogleDriveFolderId(folderUrl);
  if (!folderId) return [folderUrl];

  const cleanSku = sku.trim().toLowerCase();
  const drive = getAuthenticatedDriveClient();

  if (!drive) {
    // Public folder fallback via embeddedfolderview (works when folder is shared "Anyone with the link")
    let cached = driveFolderChildrenCache.get(folderId);
    if (!cached || Date.now() - cached.fetchedAt > 5 * 60_000) {
      const topEntries = await listPublicDriveFolderEntries(folderId);
      const folders = new Map<string, string>();
      for (const e of topEntries) {
        folders.set(e.name.toLowerCase(), e.id);
      }
      cached = { fetchedAt: Date.now(), folders };
      driveFolderChildrenCache.set(folderId, cached);
    }

    const skuFolderId = cached.folders.get(cleanSku);
    const targetEntries = skuFolderId
      ? await listPublicDriveFolderEntries(skuFolderId)
      : await listPublicDriveFolderEntries(folderId);

    const skuFiles = targetEntries
      .filter((f) => /\.(webp|jpe?g|png|gif|avif)$/i.test(f.name))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
      );

    if (skuFiles.length === 0) {
      throw new Error(
        skuFolderId
          ? `SKU folder "${sku}" exists in Drive but contains 0 image files.`
          : `SKU folder "${sku}" (and direct image files) not found in public Google Drive folder (${folderId}).`
      );
    }
    return skuFiles.map((f) => `https://drive.google.com/file/d/${f.id}/view`);
  }

  // Authenticated Google Drive API (with 5-min root folder cache for fast batch runs)
  let cached = driveFolderChildrenCache.get(folderId);
  if (!cached || Date.now() - cached.fetchedAt > 5 * 60_000) {
    const folders = new Map<string, string>();
    let pageToken: string | undefined;
    do {
      const subRes = await drive.files.list({
        q: `'${folderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: 'nextPageToken, files(id, name)',
        pageSize: 1000,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      for (const f of subRes.data.files || []) {
        if (f.id && f.name) {
          folders.set(f.name.trim().toLowerCase(), f.id);
        }
      }
      pageToken = subRes.data.nextPageToken || undefined;
    } while (pageToken);

    cached = { fetchedAt: Date.now(), folders };
    driveFolderChildrenCache.set(folderId, cached);
  }

  const skuFolderId = cached.folders.get(cleanSku);
  const targetFolderId = skuFolderId || folderId;

  const filesRes = await drive.files.list({
    q: `'${targetFolderId}' in parents and mimeType contains 'image/' and trashed = false`,
    fields: 'files(id, name, mimeType)',
    pageSize: 100,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });

  const imageFiles = (filesRes.data.files || []).sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' })
  );

  if (imageFiles.length === 0) {
    throw new Error(
      skuFolderId
        ? `SKU folder "${sku}" exists in Drive but contains 0 image files.`
        : `No SKU folder named "${sku}" (and no direct images) found in Google Drive folder ${folderId}.`
    );
  }

  return imageFiles.map((f) => `https://drive.google.com/file/d/${f.id}/view`);
}

function encodeMicrosoftSharingUrl(shareUrl: string): string {
  const base64 = Buffer.from(shareUrl, 'utf-8').toString('base64');
  const base64Url = base64.replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  return `u!${base64Url}`;
}

async function getMicrosoftGraphToken(): Promise<string | null> {
  const conn = stateStore.getStoreConnection();
  const tenantId = (conn.msGraphTenantId || env.msGraphTenantId || '').trim();
  const clientId = (conn.msGraphClientId || env.msGraphClientId || '').trim();
  const clientSecret = (conn.msGraphClientSecret || env.msGraphClientSecret || '').trim();
  if (!tenantId || !clientId || !clientSecret) {
    return null;
  }
  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });
  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) {
    throw new Error(`Microsoft Graph token error (${res.status})`);
  }
  const data = (await res.json()) as { access_token?: string };
  return data.access_token || null;
}

async function downloadFromGoogleDrive(url: string): Promise<Buffer> {
  const fileId = extractGoogleDriveFileId(url);
  if (!fileId) {
    throw new Error(`Could not extract Google Drive file ID from URL: ${url}`);
  }

  // Prefer authenticated Google Drive API if service account is configured (supports private Drives)
  const uiGoogleJson = stateStore.getStoreConnection().googleServiceAccountJson?.trim();
  if (uiGoogleJson || env.googleServiceAccountKeyPath || env.googleServiceAccountJson) {
    try {
      const credentials = uiGoogleJson
        ? JSON.parse(uiGoogleJson)
        : env.googleServiceAccountJson
        ? JSON.parse(env.googleServiceAccountJson)
        : JSON.parse(fs.readFileSync(env.googleServiceAccountKeyPath, 'utf-8'));

      const auth = new google.auth.GoogleAuth({
        credentials,
        scopes: ['https://www.googleapis.com/auth/drive.readonly'],
      });
      const drive = google.drive({ version: 'v3', auth });
      const res = await drive.files.get(
        { fileId, alt: 'media', supportsAllDrives: true },
        { responseType: 'arraybuffer' }
      );
      return Buffer.from(res.data as ArrayBuffer);
    } catch (driveApiErr) {
      // Fall through to direct public download attempt if API access wasn't shared
      const fallbackUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
      const res = await fetch(fallbackUrl, { redirect: 'follow' });
      if (!res.ok) {
        throw new Error(
          `Google Drive download failed (API: ${
            driveApiErr instanceof Error ? driveApiErr.message : 'err'
          }; Public HTTP ${res.status})`
        );
      }
      return Buffer.from(await res.arrayBuffer());
    }
  }

  // Public Google Drive direct download
  const downloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
  const res = await fetch(downloadUrl, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Google Drive link unreachable (HTTP ${res.status}). Check sharing permissions.`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error(
      'Google Drive returned an HTML permission page instead of an image. Share file as "Anyone with link" or configure Service Account.'
    );
  }
  return Buffer.from(await res.arrayBuffer());
}

async function downloadFromMicrosoftOneDrive(url: string): Promise<Buffer> {
  const encodedShare = encodeMicrosoftSharingUrl(url);

  // 1. Authenticated Microsoft Graph (for private SharePoint / OneDrive for Business)
  const token = await getMicrosoftGraphToken();
  if (token) {
    const graphUrl = `https://graph.microsoft.com/v1.0/shares/${encodedShare}/driveItem/content`;
    const res = await fetch(graphUrl, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'follow',
    });
    if (res.ok) {
      return Buffer.from(await res.arrayBuffer());
    }
  }

  // 2. Public OneDrive share API direct content endpoint
  const publicApiUrl = `https://api.onedrive.com/v1.0/shares/${encodedShare}/root/content`;
  const res = await fetch(publicApiUrl, { redirect: 'follow' });
  if (res.ok) {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      return Buffer.from(await res.arrayBuffer());
    }
  }

  // 3. Direct download query fallback (works for many SharePoint / OneDrive links)
  const directFallback = url.includes('?') ? `${url}&download=1` : `${url}?download=1`;
  const fallbackRes = await fetch(directFallback, { redirect: 'follow' });
  if (!fallbackRes.ok) {
    throw new Error(
      `Microsoft OneDrive/SharePoint link failed (HTTP ${fallbackRes.status}). Check sharing permissions or configure MS_GRAPH credentials.`
    );
  }
  const fallbackCt = fallbackRes.headers.get('content-type') || '';
  if (fallbackCt.includes('text/html')) {
    throw new Error(
      'Microsoft OneDrive returned a sign-in HTML page. Enable public link sharing or configure MS_GRAPH_CLIENT_ID/SECRET.'
    );
  }
  return Buffer.from(await fallbackRes.arrayBuffer());
}

/**
 * Generates a realistic high-resolution studio product PNG buffer via sharp + SVG
 * for Simulation/Demo mode so that real sharp resizing, aspect-ratio standardization,
 * resolution gating, WebP/JPEG compression, and local preview rendering are genuinely exercised.
 */
async function generateDemoStudioImage(demoUrl: string): Promise<Buffer> {
  const parsed = new URL(demoUrl.replace('demo://', 'http://demo.local/'));
  const parts = parsed.pathname.split('/').filter(Boolean);
  const sku = parts[1] || 'SKU-DEMO';
  const shot = parts[2] || 'studio';
  const bg = `#${(parsed.searchParams.get('bg') || 'f4f4f5').replace('#', '')}`;
  const accent = `#${(parsed.searchParams.get('accent') || '18181b').replace('#', '')}`;
  const label = (parsed.searchParams.get('label') || sku).slice(0, 36);
  const w = Math.min(2400, Math.max(160, Number(parsed.searchParams.get('w')) || 1600));
  const h = Math.min(2400, Math.max(160, Number(parsed.searchParams.get('h')) || 1800));

  const svg = `
  <svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="spot" cx="50%" cy="42%" r="55%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.08"/>
      </radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="${bg}"/>
    <rect width="100%" height="100%" fill="url(#spot)"/>
    <rect x="${Math.round(w * 0.16)}" y="${Math.round(h * 0.16)}" width="${Math.round(w * 0.68)}" height="${Math.round(h * 0.56)}" rx="${Math.round(w * 0.04)}" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.45" stroke-width="${Math.max(2, Math.round(w * 0.004))}"/>
    <circle cx="${Math.round(w * 0.5)}" cy="${Math.round(h * 0.42)}" r="${Math.round(Math.min(w, h) * 0.16)}" fill="${accent}" fill-opacity="0.22"/>
    <text x="50%" y="${Math.round(h * 0.43)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${Math.max(16, Math.round(w * 0.045))}" fill="${accent}">${sku}</text>
    <text x="50%" y="${Math.round(h * 0.79)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="${Math.max(12, Math.round(w * 0.032))}" fill="${accent}">${label}</text>
    <text x="50%" y="${Math.round(h * 0.85)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${Math.max(10, Math.round(w * 0.02))}" fill="${accent}" fill-opacity="0.72">RAW SOURCE • ${w}x${h} • ${shot.toUpperCase()}</text>
  </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function downloadSourceImage(
  sourceUrl: string
): Promise<{ buffer: Buffer; provider: CloudStorageProvider }> {
  const provider = detectCloudProvider(sourceUrl);
  if (provider === 'local-demo') {
    return { buffer: await generateDemoStudioImage(sourceUrl), provider };
  }
  if (provider === 'google-drive') {
    return { buffer: await downloadFromGoogleDrive(sourceUrl), provider };
  }
  if (provider === 'microsoft-onedrive') {
    return { buffer: await downloadFromMicrosoftOneDrive(sourceUrl), provider };
  }

  const res = await fetch(sourceUrl, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Direct image URL returned HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    throw new Error(`URL returned HTML instead of an image (${contentType})`);
  }
  return { buffer: Buffer.from(await res.arrayBuffer()), provider };
}

function hexToRgba(hex: string) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full || 'FFFFFF', 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
    alpha: 1,
  };
}

/**
 * Automated Image Pipeline (Step 3 Upgrade):
 * 1. Fetches raw images from Google Drive, Microsoft OneDrive/SharePoint, or direct URLs.
 * 2. Validates image integrity and minimum resolution.
 * 3. Standardizes aspect ratio (default 4:5 1920x2400) & compresses to WebP or JPEG via sharp.
 * 4. Auto-generates SKU-based SEO filenames and Claude AI Alt Text.
 */
export async function processProductImages(params: {
  row: MasterSheetRow;
  normalizedTitle: string;
  normalizedHandle: string;
  config: ImageConfig;
  skipImageProcessing?: boolean;
}): Promise<ProcessedImageResult[]> {
  const { row, normalizedTitle, normalizedHandle, config, skipImageProcessing = false } = params;
  fs.mkdirSync(env.processedImagesDir, { recursive: true });

  const skuDir = path.join(env.processedImagesDir, slugify(row.sku || `row-${row.rowNumber}`));
  fs.mkdirSync(skuDir, { recursive: true });

  // Expand any Google Drive folder links into individual SKU folder image URLs
  const expandedSources: string[] = [];
  for (const rawUrl of row.imageSources) {
    const trimmed = rawUrl.trim();
    if (!trimmed) continue;
    if (extractGoogleDriveFolderId(trimmed)) {
      try {
        const resolved = await resolveDriveFolderSkuImages(trimmed, row.sku);
        expandedSources.push(...resolved);
      } catch (err) {
        return [
          {
            index: 1,
            sourceUrl: trimmed,
            provider: 'google-drive',
            seoFilename: `${slugify(row.sku)}-01.webp`,
            altText: '',
            originalWidth: 0,
            originalHeight: 0,
            originalBytes: 0,
            processedWidth: 0,
            processedHeight: 0,
            processedBytes: 0,
            compressionRatio: 0,
            format: config.outputFormat,
            localPath: path.join(skuDir, `${slugify(row.sku)}-01.webp`),
            publicPreviewUrl: '',
            status: 'failed',
            error: err instanceof Error ? err.message : 'Failed to resolve Drive SKU folder',
          },
        ];
      }
    } else {
      expandedSources.push(trimmed);
    }
  }

  const results: ProcessedImageResult[] = [];
  const optionSummary = [row.option1Value, row.option2Value].filter(Boolean).join(' / ');

  for (let i = 0; i < expandedSources.length; i++) {
    const sourceUrl = expandedSources[i];

    const provider = detectCloudProvider(sourceUrl);
    const positionStr = String(i + 1).padStart(2, '0');
    const ext = config.outputFormat === 'jpeg' ? 'jpg' : 'webp';
    const seoFilename = `${slugify(row.sku)}-${slugify(normalizedHandle).slice(0, 48)}-${positionStr}.${ext}`;
    const localPath = path.join(skuDir, seoFilename);
    const publicPreviewUrl = `/processed-images/${slugify(row.sku || `row-${row.rowNumber}`)}/${seoFilename}`;

    try {
      const { buffer: rawBuffer } = await downloadSourceImage(sourceUrl);
      const originalBytes = rawBuffer.length;

      // Inspect source image metadata using sharp
      const metadata = await sharp(rawBuffer).metadata();
      const origW = metadata.width || 0;
      const origH = metadata.height || 0;

      if (!origW || !origH) {
        throw new Error('Downloaded file is not a valid readable image.');
      }

      if (skipImageProcessing) {
        // Pre-processed mode: preserve exact original image bytes, dimensions & format
        const origFormat = (metadata.format === 'jpeg' ? 'jpeg' : 'webp') as 'webp' | 'jpeg';
        const origExt = metadata.format === 'jpeg' ? 'jpg' : metadata.format || 'webp';
        const asIsFilename = `${slugify(row.sku)}-${slugify(normalizedHandle).slice(0, 48)}-${positionStr}.${origExt}`;
        const asIsPath = path.join(skuDir, asIsFilename);
        const asIsPreview = `/processed-images/${slugify(row.sku || `row-${row.rowNumber}`)}/${asIsFilename}`;
        fs.writeFileSync(asIsPath, rawBuffer);

        const altText = await generateImageAltTextWithClaude({
          sku: row.sku,
          title: normalizedTitle,
          vendor: row.vendor,
          productType: row.productType,
          optionSummary,
          imageIndex: i,
          totalImages: expandedSources.length,
          sourceHint: sourceUrl.split('/').pop(),
        });

        results.push({
          index: i + 1,
          sourceUrl,
          provider,
          seoFilename: asIsFilename,
          altText,
          originalWidth: origW,
          originalHeight: origH,
          originalBytes,
          processedWidth: origW,
          processedHeight: origH,
          processedBytes: originalBytes,
          compressionRatio: 0,
          format: origFormat,
          localPath: asIsPath,
          publicPreviewUrl: asIsPreview,
          status: 'processed',
        });
        continue;
      }

      if (origW < config.minSourceWidth || origH < config.minSourceHeight) {
        results.push({
          index: i + 1,
          sourceUrl,
          provider,
          seoFilename,
          altText: '',
          originalWidth: origW,
          originalHeight: origH,
          originalBytes,
          processedWidth: 0,
          processedHeight: 0,
          processedBytes: 0,
          compressionRatio: 0,
          format: config.outputFormat,
          localPath,
          publicPreviewUrl,
          status: 'failed',
          error: `LOW_RESOLUTION: Source image is ${origW}x${origH}px, below minimum required ${config.minSourceWidth}x${config.minSourceHeight}px.`,
        });
        continue;
      }

      // Standardize aspect ratio, auto-rotate EXIF, resize to target dimensions, compress
      let pipeline = sharp(rawBuffer)
        .rotate()
        .resize({
          width: config.targetWidth,
          height: config.targetHeight,
          fit: config.fitMode,
          background: hexToRgba(config.backgroundHex),
          withoutEnlargement: false,
        });

      if (config.outputFormat === 'jpeg') {
        pipeline = pipeline.flatten({ background: config.backgroundHex }).jpeg({
          quality: config.quality,
          mozjpeg: true,
        });
      } else {
        pipeline = pipeline.webp({
          quality: config.quality,
          effort: 4,
        });
      }

      const { data: processedBuffer, info: processedMeta } = await pipeline.toBuffer({
        resolveWithObject: true,
      });
      fs.writeFileSync(localPath, processedBuffer);
      const processedBytes = processedBuffer.length;
      const compressionRatio =
        originalBytes > 0
          ? Number((((originalBytes - processedBytes) / originalBytes) * 100).toFixed(1))
          : 0;

      // Generate AI-powered SEO Alt Text
      const altText = await generateImageAltTextWithClaude({
        sku: row.sku,
        title: normalizedTitle,
        vendor: row.vendor,
        productType: row.productType,
        optionSummary,
        imageIndex: i,
        totalImages: expandedSources.length,
        sourceHint: sourceUrl.split('/').pop(),
      });

      results.push({
        index: i + 1,
        sourceUrl,
        provider,
        seoFilename,
        altText,
        originalWidth: origW,
        originalHeight: origH,
        originalBytes,
        processedWidth: processedMeta.width || config.targetWidth,
        processedHeight: processedMeta.height || config.targetHeight,
        processedBytes,
        compressionRatio,
        format: config.outputFormat,
        localPath,
        publicPreviewUrl,
        status: 'processed',
      });
    } catch (err) {
      results.push({
        index: i + 1,
        sourceUrl,
        provider,
        seoFilename,
        altText: '',
        originalWidth: 0,
        originalHeight: 0,
        originalBytes: 0,
        processedWidth: 0,
        processedHeight: 0,
        processedBytes: 0,
        compressionRatio: 0,
        format: config.outputFormat,
        localPath,
        publicPreviewUrl,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Unknown image processing error',
      });
    }
  }

  return results;
}
