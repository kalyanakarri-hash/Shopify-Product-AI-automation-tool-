import fs from 'fs';
import ExcelJS from 'exceljs';
import { google } from 'googleapis';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import { BrandSheetConfig, MasterSheetRow } from '../types/index.js';
import { extractGoogleDriveFolderId } from './imageService.js';
import { parseTableRowsToMasterRows } from './sheetsService.js';

export interface DriveSkuFolderEntry {
  sku: string;
  folderId: string;
  folderUrl: string;
}

function getDriveClient() {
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

export async function listDriveSkuFolders(driveFolderUrl: string): Promise<DriveSkuFolderEntry[]> {
  const folderId = extractGoogleDriveFolderId(driveFolderUrl) || driveFolderUrl.trim();
  if (!folderId) {
    throw new Error('Invalid Google Drive folder URL or ID.');
  }

  const drive = getDriveClient();
  if (drive) {
    const entries: DriveSkuFolderEntry[] = [];
    let pageToken: string | undefined;
    do {
      const res = await drive.files.list({
        q: `'${folderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: 'nextPageToken, files(id, name)',
        pageSize: 1000,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      for (const f of res.data.files || []) {
        if (f.id && f.name) {
          entries.push({
            sku: f.name.trim(),
            folderId: f.id,
            folderUrl: `https://drive.google.com/drive/folders/${f.id}`,
          });
        }
      }
      pageToken = res.data.nextPageToken || undefined;
    } while (pageToken);
    return entries.sort((a, b) => a.sku.localeCompare(b.sku));
  }

  // Public embeddedfolderview fallback
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(
      `Google Drive folder (${folderId}) returned HTTP ${res.status}. Share it as "Anyone with the link (Viewer)" or configure Google Service Account JSON.`
    );
  }
  const html = await res.text();
  const entries: DriveSkuFolderEntry[] = [];
  const regex =
    /id="entry-([a-zA-Z0-9_-]+)"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const sku = match[2].trim();
    if (sku) {
      entries.push({
        sku,
        folderId: match[1],
        folderUrl: `https://drive.google.com/drive/folders/${match[1]}`,
      });
    }
  }
  return entries.sort((a, b) => a.sku.localeCompare(b.sku));
}

function extractExcelCellString(cell: ExcelJS.Cell): string {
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
}

export async function parseListingWorkbookBuffer(
  buffer: Buffer,
  brand: BrandSheetConfig
): Promise<MasterSheetRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws || ws.rowCount < 2) return [];

  let headerRowNum = 1;
  let rawHeaders: string[] = [];
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const candidate: string[] = [];
    ws.getRow(r).eachCell({ includeEmpty: true }, (cell, colNumber) => {
      candidate[colNumber - 1] = extractExcelCellString(cell);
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
      rawHeaders[colNumber - 1] = extractExcelCellString(cell);
    });
  }

  const dataRows: string[][] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRowNum) return;
    const arr: string[] = [];
    for (let col = 1; col <= rawHeaders.length; col++) {
      arr.push(extractExcelCellString(row.getCell(col)));
    }
    if (arr.some(Boolean)) dataRows.push(arr);
  });

  return parseTableRowsToMasterRows({ brand, rawHeaders, dataRows }).rows;
}

export async function generateMasterSheetFromDrive(params: {
  driveFolderUrl: string;
  brand: BrandSheetConfig;
  listingRows?: MasterSheetRow[];
  skuFoldersOverride?: DriveSkuFolderEntry[];
}): Promise<{
  buffer: Buffer;
  filename: string;
  totalDriveSkus: number;
  matchedCount: number;
  unmatchedCount: number;
}> {
  const folders = params.skuFoldersOverride || (await listDriveSkuFolders(params.driveFolderUrl));
  const listingBySku = new Map<string, MasterSheetRow>();
  for (const r of params.listingRows || []) {
    if (r.sku) listingBySku.set(r.sku.trim().toLowerCase(), r);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'VIP Bags Shopify Automation';
  const ws = wb.addWorksheet(`${params.brand.name} Master Sheet`, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headers = [
    'Automation Status',
    'Product URL',
    'Product Status',
    'Reason',
    'Handle',
    'Template Suffix',
    'Vendor',
    'Seller SKU',
    'Title',
    'Nickname for PLP',
    'Type',
    'Option1 Name',
    'Option1 Value',
    'Option2 Name',
    'Option2 Value',
    'MRP',
    'Selling Price',
    'Barcode',
    'Product Weight (gm)',
    'Description',
    'Tags',
    'Collection Handles',
    'Image Folder / Drive Link',
    'Filter Product Type',
    'Subtitle',
    'Outer Material',
    'Inner Material',
    'Material Care',
    'Closure Type',
    'Strap Type',
    'Number of Compartments',
    'Number of Zips',
    'Number of Pockets',
    'Side Pockets',
    'Number of External Pockets',
    'Product Height (cm)',
    'Product Length (cm)',
    'Product Width (cm)',
    'Capacity (Ltr)',
    'Warranty Type',
    'Warranty Duration',
    'Pattern',
    'Key Features 1',
    'Key Features 2',
    'Key Features 3',
    'Key Features 4',
    'Key Features 5',
  ];

  ws.addRow(headers);
  const headerRow = ws.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell, colNum) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: colNum <= 4 ? 'FF4F46E5' : 'FF1E293B' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  });

  let matchedCount = 0;
  let unmatchedCount = 0;
  let uploadReadyCount = 0;

  const folderBySku = new Map<string, DriveSkuFolderEntry>();
  for (const f of folders) {
    folderBySku.set(f.sku.trim().toLowerCase(), f);
  }

  const seenSkus = new Set<string>();
  const rowsToWrite: Array<{
    autoStatus: string;
    reason: string;
    row?: MasterSheetRow;
    folder?: DriveSkuFolderEntry;
  }> = [];

  if (params.listingRows && params.listingRows.length > 0) {
    for (const row of params.listingRows) {
      const skuKey = row.sku.trim().toLowerCase();
      seenSkus.add(skuKey);
      const folder = folderBySku.get(skuKey);
      const hasValidPrice = Number(row.price) > 0 && !row.rawPriceInvalidNote;

      if (folder) matchedCount++;
      else unmatchedCount++;

      let autoStatus = 'Upload';
      let reason = '';
      if (!folder) {
        autoStatus = 'Dont Upload';
        reason = 'No processed image folder found in Google Drive';
      } else if (!hasValidPrice) {
        autoStatus = 'Dont Upload';
        reason = row.rawPriceInvalidNote || 'Missing valid Selling Price in client sheet';
      } else {
        uploadReadyCount++;
      }

      rowsToWrite.push({ autoStatus, reason, row, folder });
    }
  }

  // Also include any Drive folders not present in the listing sheet
  for (const folder of folders) {
    const skuKey = folder.sku.trim().toLowerCase();
    if (seenSkus.has(skuKey)) continue;
    unmatchedCount++;
    rowsToWrite.push({
      autoStatus: 'Dont Upload',
      reason: 'SKU folder found in Drive, but no matching product row in client listing sheet',
      folder,
    });
  }

  for (const item of rowsToWrite) {
    const matched = item.row;
    const folder = item.folder;
    if (matched) {
      const mf = matched.vipMetafields || {};
      const kf = matched.keyFeatures || [];
      ws.addRow([
        item.autoStatus,
        '',
        '',
        item.reason,
        matched.handle || '',
        matched.templateSuffix || '',
        matched.vendor || params.brand.defaultVendor,
        matched.sku,
        matched.title,
        matched.nicknameForPlp || matched.title,
        matched.productType || 'FS',
        matched.option1Name || (matched.colour ? 'Color' : ''),
        matched.option1Value || matched.colour || '',
        '',
        '',
        matched.compareAtPrice ?? '',
        matched.price || '',
        matched.barcode || '',
        matched.weight ? Math.round(matched.weight * 1000) : '',
        matched.description || '',
        (matched.tags || []).join(', '),
        (matched.collectionHandles || []).join(', '),
        folder?.folderUrl || '',
        mf['custom.filter_product_type'] || '',
        mf['custom.description_subtitle'] || '',
        mf['custom.outer_material'] || '',
        mf['custom.inner_material'] || '',
        mf['custom.material_care'] || '',
        mf['custom.closure_type'] || '',
        mf['custom.strap_type'] || '',
        mf['custom.number_of_compartments'] || '',
        mf['custom.number_of_zips'] || '',
        mf['custom.number_of_pockets'] || '',
        mf['custom.side_pockets'] || '',
        mf['custom.number_of_external_pockets'] || '',
        mf['dimension.height_cm'] || '',
        mf['dimension.length_cm'] || '',
        mf['dimension.width_cm'] || '',
        mf['dimension.capacity_l'] || '',
        mf['custom.warranty_type'] || '',
        mf['custom.warranty_duration'] || '',
        mf['custom.pattern'] || '',
        kf[0] || '',
        kf[1] || '',
        kf[2] || '',
        kf[3] || '',
        kf[4] || '',
      ]);
    } else if (folder) {
      ws.addRow([
        item.autoStatus,
        '',
        '',
        item.reason,
        '',
        '',
        params.brand.defaultVendor,
        folder.sku,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        folder.folderUrl,
      ]);
    }
  }

  for (let r = 2; r <= rowsToWrite.length + 20; r++) {
    ws.getCell(`A${r}`).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Dont Upload,Upload,Price Update,Uploaded,GO live,Not to take"'],
    };
    ws.getCell(`C${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Draft,Active"'],
    };
  }

  ws.columns.forEach((col, i) => {
    col.width = i < 4 ? 22 : 24;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const safeBrand = params.brand.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  return {
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
    filename: `${safeBrand}-Drive-MasterSheet-${stamp}.xlsx`,
    totalDriveSkus: folders.length,
    matchedCount,
    unmatchedCount,
  };
}
