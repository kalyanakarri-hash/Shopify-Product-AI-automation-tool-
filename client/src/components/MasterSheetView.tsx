import React, { useState } from 'react';
import {
  Plus,
  Upload as UploadIcon,
  Edit3,
  Play,
  ExternalLink,
  AlertTriangle,
  X,
  Image as ImageIcon,
  FileSpreadsheet,
  Layers,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  apiFetch,
  AutomationStatus,
  BrandSheetConfig,
  downloadBlob,
  MasterSheetRow,
  PipelineRunRecord,
} from '../lib/api';
import LivePipelineProgress, { ImportProgressState } from './LivePipelineProgress';

const STATUS_BADGE: Record<AutomationStatus, string> = {
  'Dont Upload': 'bg-slate-100 text-slate-700 border-slate-200',
  Upload: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'Image Upload': 'bg-amber-100 text-amber-800 border-amber-200',
  'Price Update': 'bg-violet-100 text-violet-800 border-violet-200',
  Uploaded: 'bg-sky-100 text-sky-800 border-sky-200',
  'GO live': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Not to take': 'bg-rose-100 text-rose-800 border-rose-200',
};

interface Props {
  rows: MasterSheetRow[];
  brands: BrandSheetConfig[];
  activeRun: PipelineRunRecord | null;
  running: boolean;
  canEdit: boolean;
  onRefresh: () => void;
  onAttachRun: (run: PipelineRunRecord | null | undefined) => void;
  onRunSingleSku: (sku: string) => void;
  onRunBrand: (brandId: string) => void;
  onInspectSkuQA: (sku: string) => void;
  onOpenSettings: () => void;
  onDismissActiveRun: () => void;
}

const EMPTY_ROW: Partial<MasterSheetRow> = {
  brandId: 'brand-1',
  sku: '',
  title: '',
  description: '',
  vendor: '',
  productType: '',
  tags: [],
  price: 0,
  compareAtPrice: null,
  imageSources: [],
  automationStatus: 'Upload',
};

export default function MasterSheetView({
  rows,
  brands,
  activeRun,
  running,
  canEdit,
  onRefresh,
  onAttachRun,
  onRunSingleSku,
  onRunBrand,
  onInspectSkuQA,
  onOpenSettings,
  onDismissActiveRun,
}: Props) {
  const [selectedBrandId, setSelectedBrandId] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [editingRow, setEditingRow] = useState<Partial<MasterSheetRow> | null>(null);
  const [imageText, setImageText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [driveUrlInput, setDriveUrlInput] = useState('');
  const [driveBrandId, setDriveBrandId] = useState(brands[0]?.id || 'brand-1');
  const [driveListingFile, setDriveListingFile] = useState<File | null>(null);
  const [generatingDriveSheet, setGeneratingDriveSheet] = useState(false);

  async function handleGenerateFromDrive(e: React.FormEvent) {
    e.preventDefault();
    if (!driveUrlInput.trim()) return;
    setGeneratingDriveSheet(true);
    try {
      const form = new FormData();
      form.append('driveFolderUrl', driveUrlInput.trim());
      form.append('brandId', driveBrandId);
      if (driveListingFile) {
        form.append('file', driveListingFile);
      }
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token') || '';
      const res = await fetch('/api/sheet/generate-from-drive', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: form,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const totalSkus = res.headers.get('X-Drive-Total-Skus') || '?';
      const matchedSkus = res.headers.get('X-Drive-Matched-Skus') || '?';
      const disposition = res.headers.get('Content-Disposition') || '';
      const fnameMatch = disposition.match(/filename="([^"]+)"/);
      const filename = fnameMatch?.[1] || 'Drive-MasterSheet.xlsx';

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setImportBanner(
        `Generated Master Sheet "${filename}" from Drive (${totalSkus} SKU folders found, ${matchedSkus} matched with client data). Review & import it to start automation!`
      );
      setDriveModalOpen(false);
      setDriveListingFile(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to generate sheet from Drive');
    } finally {
      setGeneratingDriveSheet(false);
    }
  }

  async function handleSyncLiveShopify() {
    setSyncingLive(true);
    try {
      const res = await apiFetch<{
        checkedRows: number;
        syncedLive: number;
        syncedDraft: number;
        clearedFalseActive: number;
      }>('/api/sheet/sync-shopify', {
        method: 'POST',
        body: JSON.stringify({
          brandId: selectedBrandId !== 'ALL' ? selectedBrandId : undefined,
        }),
      });
      setImportBanner(
        `Synced with live Shopify: ${res.syncedLive} product(s) confirmed GO live (Active + Live URL), ${res.syncedDraft} Draft(s), ${res.clearedFalseActive} stale un-uploaded status cleared.`
      );
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Live Shopify sync failed');
    } finally {
      setSyncingLive(false);
    }
  }

  function handleDownloadUpdatedSheet() {
    const query =
      selectedBrandId && selectedBrandId !== 'ALL'
        ? `?brandId=${encodeURIComponent(selectedBrandId)}`
        : '';
    const brandName = activeBrandObj ? activeBrandObj.name.replace(/\s+/g, '_') : 'All_6_Brands';
    downloadBlob(
      `/api/sheet/export-updated${query}`,
      {},
      `${brandName}-Updated-MasterSheet.xlsx`
    );
  }

  const brandRows =
    selectedBrandId === 'ALL' ? rows : rows.filter((r) => r.brandId === selectedBrandId);
  const filtered =
    filterStatus === 'ALL'
      ? brandRows
      : brandRows.filter((r) => r.automationStatus === filterStatus);

  const activeBrandObj = brands.find((b) => b.id === selectedBrandId) || null;

  function openEditor(row?: MasterSheetRow) {
    if (row) {
      setEditingRow({ ...row });
      setImageText(row.imageSources.join('\n'));
      setTagsText(row.tags.join(', '));
    } else {
      const defaultBrand = activeBrandObj || brands[0];
      setEditingRow({
        ...EMPTY_ROW,
        brandId: defaultBrand?.id || 'brand-1',
        vendor: defaultBrand?.defaultVendor || '',
      });
      setImageText('');
      setTagsText('');
    }
  }

  async function saveRow(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ autoStartedRun?: PipelineRunRecord | null }>('/api/sheet/row', {
        method: 'POST',
        body: JSON.stringify({
          ...editingRow,
          tags: tagsText
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          imageSources: imageText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setEditingRow(null);
      if (res.autoStartedRun) {
        onAttachRun(res.autoStartedRun);
      }
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(
    brandId: string,
    rowNumber: number,
    newStatus: AutomationStatus
  ) {
    try {
      const res = await apiFetch<{ autoStartedRun?: PipelineRunRecord | null }>(
        `/api/sheet/row/${brandId}/${rowNumber}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ automationStatus: newStatus }),
        }
      );
      if (res.autoStartedRun) {
        setImportProgress(null);
        onAttachRun(res.autoStartedRun);
      }
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Status update failed');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetBrandId = selectedBrandId !== 'ALL' ? selectedBrandId : brands[0]?.id || 'brand-1';
    const form = new FormData();
    form.append('file', file);
    form.append('brandId', targetBrandId);
    setImportBanner(null);
    setImportProgress({
      active: true,
      fileName: file.name,
      stage: 'uploading',
      percent: 30,
      message: 'Uploading spreadsheet & checking Unicommerce inventory boundary...',
    });
    try {
      setImportProgress({
        active: true,
        fileName: file.name,
        stage: 'parsing',
        percent: 68,
        message: 'Parsing VIP columns, pricing, image links & metafields...',
      });
      const res = await apiFetch<{
        brandName: string;
        importedCount: number;
        uploadQueuedCount?: number;
        imageUploadQueuedCount?: number;
        priceUpdateQueuedCount?: number;
        goLiveCount?: number;
        forbiddenInventoryColumnsDetected: string[];
        autoStartedRun?: PipelineRunRecord | null;
      }>('/api/sheet/import', { method: 'POST', body: form });
      const warning = res.forbiddenInventoryColumnsDetected.length
        ? ` ⚠️ Unicommerce Guard detected & ignored forbidden stock column(s): ${res.forbiddenInventoryColumnsDetected.join(', ')}.`
        : '';
      const uploadCount = res.uploadQueuedCount ?? 0;
      const imageUploadCount = res.imageUploadQueuedCount ?? 0;
      const priceCount = res.priceUpdateQueuedCount ?? 0;
      const goLiveCount = res.goLiveCount ?? 0;

      if (res.autoStartedRun) {
        // Seamlessly transition straight from Import -> Live 5-Step Automation Progress Bar!
        setImportProgress(null);
        setImportBanner(
          `Imported ${res.importedCount} row(s) into "${res.brandName}" (${uploadCount} Upload, ${imageUploadCount} Image Upload, ${priceCount} Price Update, ${goLiveCount} already GO live) — Automation started automatically!${warning}`
        );
        onAttachRun(res.autoStartedRun);
      } else {
        const msg = `Imported ${res.importedCount} row(s) into "${res.brandName}" (${goLiveCount} already GO live, rest "Dont Upload" — change any row status to "Upload" or "Price Update" to auto-run immediately).${warning}`;
        setImportProgress({
          active: false,
          fileName: file.name,
          stage: 'done',
          percent: 100,
          message: msg,
        });
      }
      onRefresh();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Spreadsheet import failed';
      setImportProgress({
        active: false,
        fileName: file.name,
        stage: 'error',
        percent: 100,
        message: errMsg,
      });
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">
              {brands.length} Brands — Master Sheets Control Hub
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
              {brands.length} Brand Sheets
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Each brand has its own Master Sheet (supports{' '}
            <strong>{brands.length} separate Google Spreadsheets</strong> or{' '}
            <strong>{brands.length} tabs inside 1 Spreadsheet</strong>) enforcing the 4 Control
            Columns & zero inventory writes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleDownloadUpdatedSheet}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
            title="Download Excel with updated GO live / Not to take statuses, Live URLs, and Shopify IDs so future re-uploads never conflict"
          >
            <Download className="w-3.5 h-3.5" />
            Download Updated Sheet (.xlsx)
          </button>
          {canEdit && (
            <button
              onClick={handleSyncLiveShopify}
              disabled={syncingLive}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
              title="Fetch real live status & URLs directly from your connected Shopify store"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
              {syncingLive ? 'Syncing...' : 'Sync Live Status'}
            </button>
          )}
          <button
            onClick={() =>
              downloadBlob(
                '/api/sheet/template/download',
                {},
                'VIP-Brands-Master-Sheet-Automation-Template.xlsx'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Blank Template
          </button>
          <button
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            Link {brands.length} Cloud Sheets
          </button>
          {canEdit && (
            <>
              <button
                onClick={() => {
                  setDriveBrandId(selectedBrandId !== 'ALL' ? selectedBrandId : brands[0]?.id || 'brand-1');
                  setDriveModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                title="Generate a ready-to-upload Master Sheet from a Google Drive SKU image folder link"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Generate Sheet from Drive
              </button>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <UploadIcon className="w-3.5 h-3.5" />
                Import CSV/XLSX
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                onClick={() => openEditor()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            </>
          )}
        </div>
      </div>

      {/* 5 Brand Master Sheet Tabs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        <button
          onClick={() => setSelectedBrandId('ALL')}
          className={`text-left p-3 rounded-xl border transition cursor-pointer ${
            selectedBrandId === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-bold">All {brands.length} Brands</div>
          <div className={`text-[11px] mt-1 ${selectedBrandId === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>
            {rows.length} SKUs • {rows.filter((r) => r.automationStatus === 'Upload').length} pending
          </div>
        </button>

        {brands.map((b) => {
          const bRows = rows.filter((r) => r.brandId === b.id);
          const pending = bRows.filter((r) => r.automationStatus === 'Upload').length;
          const active = selectedBrandId === b.id;
          return (
            <button
              key={b.id}
              onClick={() => setSelectedBrandId(b.id)}
              className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold truncate">{b.name}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {b.code}
                </span>
              </div>
              <div className={`text-[11px] mt-1 truncate ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                {bRows.length} SKUs • {pending} Upload
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Brand Banner */}
      {activeBrandObj && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-indigo-950">
            <FileSpreadsheet className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              Viewing Master Sheet: <strong>{activeBrandObj.name}</strong> • Tab:{' '}
              <code className="px-1.5 py-0.5 bg-white rounded border border-indigo-200">
                {activeBrandObj.sheetTabName}
              </code>{' '}
              • Spreadsheet:{' '}
              <code className="px-1.5 py-0.5 bg-white rounded border border-indigo-200">
                {activeBrandObj.spreadsheetId || 'Sandbox Local Sheet'}
              </code>
            </span>
          </div>
          {canEdit && (
            <button
              onClick={() => onRunBrand(activeBrandObj.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Run Automation for {activeBrandObj.code} Only
            </button>
          )}
        </div>
      )}

      {importBanner && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
          <span>{importBanner}</span>
          <button
            onClick={() => setImportBanner(null)}
            className="text-amber-700 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Compact Run Bar when SKUs are queued (NO fake progress bar until actually running!) */}
      {!running &&
        activeRun?.status !== 'running' &&
        canEdit &&
        brandRows.some(
          (r) =>
            r.automationStatus === 'Upload' ||
            r.automationStatus === 'Image Upload' ||
            r.automationStatus === 'Price Update'
        ) && (
          <div className="bg-white border border-indigo-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs shadow-sm">
            <div className="text-slate-700">
              <strong>
                {
                  brandRows.filter(
                    (r) =>
                      r.automationStatus === 'Upload' ||
                      r.automationStatus === 'Image Upload' ||
                      r.automationStatus === 'Price Update'
                  ).length
                }{' '}
                SKU(s)
              </strong>{' '}
              ready in <strong>{activeBrandObj ? activeBrandObj.name : `All ${brands.length} Brands`}</strong>.
            </div>
            <button
              onClick={() => onRunBrand(selectedBrandId)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Run Automation Now (
              {
                brandRows.filter(
                  (r) =>
                    r.automationStatus === 'Upload' ||
                    r.automationStatus === 'Image Upload' ||
                    r.automationStatus === 'Price Update'
                ).length
              }{' '}
              SKUs)
            </button>
          </div>
        )}

      {/* Real Live Progress Bar — ONLY appears during Import, active Run, or right after completion */}
      <LivePipelineProgress
        activeRun={activeRun}
        running={running}
        importProgress={importProgress}
        onInspectQA={onInspectSkuQA}
        onDownloadUpdatedSheet={handleDownloadUpdatedSheet}
        onDismissCompleted={onDismissActiveRun}
        onDismissImport={() => setImportProgress(null)}
      />

      {/* Status Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        {['ALL', 'Upload', 'Image Upload', 'Price Update', 'GO live', 'Not to take', 'Uploaded', 'Dont Upload'].map(
          (st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              filterStatus === st
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            {st} (
            {st === 'ALL'
              ? brandRows.length
              : brandRows.filter((r) => r.automationStatus === st).length}
            )
          </button>
        ))}
      </div>

      {/* Sheet Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <th className="py-3 px-4">Brand & SKU</th>
              <th className="py-3 px-4">Product & Vendor</th>
              <th className="py-3 px-4">Pricing</th>
              <th className="py-3 px-4">Drive / OneDrive Images</th>
              <th className="py-3 px-4 bg-indigo-50/50">1. Automation Status</th>
              <th className="py-3 px-4 bg-indigo-50/50">2. Reason (Why Not Live)</th>
              <th className="py-3 px-4 bg-indigo-50/50">3. Product URL</th>
              <th className="py-3 px-4 bg-indigo-50/50">4. Product Status</th>
              {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((row) => (
              <tr key={`${row.brandId}-${row.rowNumber}-${row.sku}`} className="hover:bg-slate-50/70 align-top">
                <td className="py-3.5 px-4 whitespace-nowrap">
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white mb-1">
                    {row.brandName}
                  </span>
                  <div className="font-mono font-bold text-slate-900">{row.sku}</div>
                  <div className="text-[11px] text-slate-400">Row #{row.rowNumber}</div>
                </td>
                <td className="py-3.5 px-4 max-w-[230px]">
                  <div className="font-semibold text-slate-900">{row.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {row.vendor} • {row.productType}
                  </div>
                  <div className="text-[11px] text-slate-400 line-clamp-2 mt-1">
                    {row.description || '(Empty description)'}
                  </div>
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap">
                  <div className="font-bold text-slate-900">
                    ₹{Number(row.price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  {row.compareAtPrice ? (
                    <div
                      className={`text-[11px] ${
                        row.compareAtPrice < row.price
                          ? 'text-rose-600 font-bold'
                          : 'text-slate-400 line-through'
                      }`}
                    >
                      MRP: ₹{Number(row.compareAtPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  ) : null}
                </td>
                <td className="py-3.5 px-4">
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 font-medium">
                    <ImageIcon className="w-3 h-3" />
                    {row.imageSources.length} link{row.imageSources.length === 1 ? '' : 's'}
                  </div>
                </td>
                <td className="py-3.5 px-4 bg-indigo-50/20 whitespace-nowrap">
                  {canEdit ? (
                    <select
                      value={row.automationStatus}
                      onChange={(e) =>
                        handleStatusChange(
                          row.brandId,
                          row.rowNumber,
                          e.target.value as AutomationStatus
                        )
                      }
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer ${STATUS_BADGE[row.automationStatus]}`}
                    >
                      <option value="Dont Upload">Dont Upload</option>
                      <option value="Upload">Upload</option>
                      <option value="Image Upload">Image Upload</option>
                      <option value="Price Update">Price Update</option>
                      <option value="Uploaded">Uploaded</option>
                      <option value="GO live">GO live</option>
                      <option value="Not to take">Not to take</option>
                    </select>
                  ) : (
                    <span
                      className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full border ${STATUS_BADGE[row.automationStatus]}`}
                    >
                      {row.automationStatus}
                    </span>
                  )}
                </td>
                <td className="py-3.5 px-4 bg-indigo-50/20 max-w-[260px]">
                  {row.reason ? (
                    <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 leading-relaxed">
                      <div className="flex items-center gap-1 font-bold mb-0.5">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        Blocked:
                      </div>
                      {row.reason}
                      <button
                        onClick={() => onInspectSkuQA(row.sku)}
                        className="block mt-1 text-indigo-700 font-semibold underline cursor-pointer"
                      >
                        View QA Details
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="py-3.5 px-4 bg-indigo-50/20 max-w-[210px]">
                  {row.productUrl ? (
                    <a
                      href={row.productUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-indigo-600 hover:underline font-mono text-[11px] truncate"
                      title={row.productUrl}
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{row.productUrl}</span>
                    </a>
                  ) : (
                    <span className="text-slate-400">Not generated yet</span>
                  )}
                </td>
                <td className="py-3.5 px-4 bg-indigo-50/20 whitespace-nowrap">
                  {row.productStatus ? (
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        row.productStatus === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {row.productStatus}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500">
                      Not Uploaded
                    </span>
                  )}
                </td>
                {canEdit && (
                  <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      onClick={() => openEditor(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      Fix / Edit
                    </button>
                    <button
                      onClick={() => onRunSingleSku(row.sku)}
                      title="Run Image Processing, Shopify Upload & Automated QA for this SKU"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      Run
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add / Fix Row Modal */}
      {editingRow && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingRow.rowNumber ? `Edit / Fix SKU: ${editingRow.sku}` : 'Add Master Sheet Product'}
              </h3>
              <button
                onClick={() => setEditingRow(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveRow} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Brand Master Sheet *
                  </label>
                  <select
                    value={editingRow.brandId || brands[0]?.id}
                    onChange={(e) => {
                      const b = brands.find((x) => x.id === e.target.value);
                      setEditingRow({
                        ...editingRow,
                        brandId: e.target.value,
                        vendor: editingRow.vendor || b?.defaultVendor || '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SKU *</label>
                  <input
                    required
                    value={editingRow.sku || ''}
                    onChange={(e) => setEditingRow({ ...editingRow, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Automation Status
                  </label>
                  <select
                    value={editingRow.automationStatus || 'Upload'}
                    onChange={(e) =>
                      setEditingRow({
                        ...editingRow,
                        automationStatus: e.target.value as AutomationStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="Dont Upload">Dont Upload</option>
                    <option value="Upload">Upload (Full Product + Images + QA)</option>
                    <option value="Image Upload">Image Upload (Images Only — No Content Change)</option>
                    <option value="Price Update">Price Update (MRP / LP Only — Fast Track)</option>
                    <option value="Not to take">Not to take</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Product Title *</label>
                <input
                  required
                  value={editingRow.title || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description *</label>
                <textarea
                  rows={3}
                  required
                  value={editingRow.description || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor / Brand *</label>
                  <input
                    required
                    value={editingRow.vendor || ''}
                    onChange={(e) => setEditingRow({ ...editingRow, vendor: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Product Type *</label>
                  <input
                    required
                    value={editingRow.productType || ''}
                    onChange={(e) => setEditingRow({ ...editingRow, productType: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selling Price ($) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={editingRow.price ?? 0}
                    onChange={(e) =>
                      setEditingRow({ ...editingRow, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Compare-At Price ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingRow.compareAtPrice ?? ''}
                    onChange={(e) =>
                      setEditingRow({
                        ...editingRow,
                        compareAtPrice: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tags (comma-sep)</label>
                  <input
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Image Links (Google Drive, Microsoft OneDrive/SharePoint, or Direct URLs — one per line)
                </label>
                <textarea
                  rows={3}
                  placeholder="https://drive.google.com/file/d/YOUR_FILE_ID/view&#10;https://1drv.ms/i/s!YOUR_ONEDRIVE_LINK"
                  value={imageText}
                  onChange={(e) => setImageText(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-[11px]"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                Stock / Inventory fields are intentionally omitted — Unicommerce manages all stock
                levels exclusively.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save to Brand Master Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {driveModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Generate Master Sheet from Google Drive
              </h2>
              <button
                type="button"
                onClick={() => setDriveModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleGenerateFromDrive} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Brand</label>
                <select
                  value={driveBrandId}
                  onChange={(e) => setDriveBrandId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Google Drive Processed Images Folder URL
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://drive.google.com/drive/folders/..."
                  value={driveUrlInput}
                  onChange={(e) => setDriveUrlInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Client Listing Excel/CSV (optional — uses current brand sheet if omitted)
                </label>
                <input
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => setDriveListingFile(e.target.files?.[0] || null)}
                  className="w-full text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDriveModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingDriveSheet}
                  className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {generatingDriveSheet ? 'Generating...' : 'Generate & Download .xlsx'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
