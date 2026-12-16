import { Button } from '@ui-sdk/react/button';
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
  DialogClose,
} from '@ui-sdk/react/dialog';
import { FileInput, FileInputTrigger } from '@ui-sdk/react/file-input';
import { Menu, MenuTrigger, MenuContent, MenuItem } from '@ui-sdk/react/menu';
import React, { useCallback, useMemo, useState } from 'react';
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
  ChevronDown,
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

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const statuses = [
  'ALL',
  'Upload',
  'Image Upload',
  'Price Update',
  'GO live',
  'Not to take',
  'Uploaded',
  'Dont Upload',
] as const;

interface CellProps extends Pick<Props, 'canEdit' | 'onRunSingleSku' | 'onInspectSkuQA'> {
  row: MasterSheetRow;
  openEditor: (row: MasterSheetRow) => void;
  handleStatusChange: (brand: string, row: number, status: AutomationStatus) => void;
}

const SheetCells = React.memo(function SheetCells({
  row,
  canEdit,
  openEditor,
  handleStatusChange,
  onRunSingleSku,
  onInspectSkuQA,
}: CellProps) {
  return (
    <>
      <td className="px-2 py-2 whitespace-nowrap">
        <span className="text-xs text-slate-600">{row.brandName}</span>
        <div className="font-mono font-bold text-slate-900 whitespace-normal break-all">
          {row.sku}
        </div>
        <div className="text-xs text-slate-400">Row #{row.rowNumber}</div>
      </td>
      <td className="px-2 py-2 max-w-[230px]">
        <div className="font-semibold text-slate-900">{row.title}</div>
        <div className="text-xs text-slate-500 mt-0.5">
          {row.vendor} • {row.productType}
        </div>
        <div className="text-xs muted line-clamp-2">{row.description || '(Empty description)'}</div>
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        <div className="font-bold text-slate-900">₹{inr.format(Number(row.price))}</div>
        {row.compareAtPrice ? (
          <div
            className={`text-xs ${
              row.compareAtPrice < row.price
                ? 'text-rose-600 font-bold'
                : 'text-slate-400 line-through'
            }`}
          >
            MRP: ₹{inr.format(Number(row.compareAtPrice))}
          </div>
        ) : null}
      </td>
      <td className="px-2 py-2">
        <div className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 font-medium">
          <ImageIcon className="w-3 h-3" />
          {row.imageSources.length} link{row.imageSources.length === 1 ? '' : 's'}
        </div>
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        {canEdit ? (
          <select
            aria-label={`Automation status for ${row.sku}`}
            value={row.automationStatus}
            onChange={(e) =>
              handleStatusChange(row.brandId, row.rowNumber, e.target.value as AutomationStatus)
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
      <td className="px-2 py-2 max-w-[260px]">
        {row.reason ? (
          <div className="text-xs text-rose-700 leading-snug">
            <div className="flex items-center gap-1 font-bold mb-0.5">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Blocked:
            </div>
            {row.reason}
            <button
              aria-label={`View QA Details for ${row.sku}`}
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
      <td className="px-2 py-2 max-w-[210px]">
        {row.productUrl ? (
          <a
            href={row.productUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-indigo-600 hover:underline font-mono text-xs truncate"
            title={row.productUrl}
          >
            <ExternalLink className="w-3 h-3 shrink-0" />
            <span className="truncate">{row.productUrl}</span>
          </a>
        ) : (
          <span className="text-slate-500" title="Not generated yet">
            —
          </span>
        )}
      </td>
      <td className="px-2 py-2 whitespace-nowrap">
        {row.productStatus ? (
          <span
            className={`px-2 py-0.5 rounded text-xs font-bold ${
              row.productStatus === 'Active'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {row.productStatus}
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-500">
            Not Uploaded
          </span>
        )}
      </td>
      {canEdit && (
        <td className="px-2 py-2 text-right whitespace-nowrap space-x-1.5">
          <button
            aria-label={`Fix / Edit ${row.sku}`}
            onClick={() => openEditor(row)}
            className="inline-flex items-center gap-1 px-1.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
          >
            <Edit3 className="w-3 h-3" />
            Fix / Edit
          </button>
          <button
            aria-label={`Run ${row.sku}`}
            data-agent-confirm="Run automation for this SKU"
            onClick={() => onRunSingleSku(row.sku)}
            title="Run Image Processing, Shopify Upload & Automated QA for this SKU"
            className="inline-flex items-center gap-1 px-1.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            Run
          </button>
        </td>
      )}
    </>
  );
});

const SheetRows = React.memo(function SheetRows({
  brandRows,
  filterStatus,
  canEdit,
  openEditor,
  handleStatusChange,
  onRunSingleSku,
  onInspectSkuQA,
}: Omit<CellProps, 'row'> & { brandRows: MasterSheetRow[]; filterStatus: string }) {
  return (
    <tbody className="divide-y divide-slate-100">
      {brandRows.map((row) => (
        <tr
          key={`${row.brandId}-${row.rowNumber}-${row.sku}`}
          hidden={filterStatus !== 'ALL' && row.automationStatus !== filterStatus}
        >
          <SheetCells
            {...{ row, canEdit, openEditor, handleStatusChange, onRunSingleSku, onInspectSkuQA }}
          />
        </tr>
      ))}
    </tbody>
  );
});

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
        `Generated Master Sheet "${filename}" from Drive (${totalSkus} SKU folders found, ${matchedSkus} matched with client data). Review & import it to start automation!`,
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
        `Synced with live Shopify: ${res.syncedLive} product(s) confirmed GO live (Active + Live URL), ${res.syncedDraft} Draft(s), ${res.clearedFalseActive} stale un-uploaded status cleared.`,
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
    downloadBlob(`/api/sheet/export-updated${query}`, {}, `${brandName}-Updated-MasterSheet.xlsx`);
  }

  const { brandRows, totals, counts } = useMemo(() => {
    const brandRows: MasterSheetRow[] = [];
    const totals = new Map<string, { rows: number; upload: number }>();
    const counts = new Map<string, number>();
    for (const row of rows) {
      const total = totals.get(row.brandId) ?? { rows: 0, upload: 0 };
      total.rows++;
      if (row.automationStatus === 'Upload') total.upload++;
      totals.set(row.brandId, total);
      if (selectedBrandId === 'ALL' || row.brandId === selectedBrandId) {
        brandRows.push(row);
        counts.set(row.automationStatus, (counts.get(row.automationStatus) ?? 0) + 1);
      }
    }
    return { brandRows, totals, counts };
  }, [rows, selectedBrandId]);
  const readyCount =
    (counts.get('Upload') ?? 0) +
    (counts.get('Image Upload') ?? 0) +
    (counts.get('Price Update') ?? 0);
  const table = React.useRef<HTMLDivElement>(null);

  const activeBrandObj = brands.find((b) => b.id === selectedBrandId) || null;

  const openEditor = useCallback(
    (row?: MasterSheetRow) => {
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
    },
    [activeBrandObj, brands],
  );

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

  const handleStatusChange = useCallback(
    async (brandId: string, rowNumber: number, newStatus: AutomationStatus) => {
      try {
        const res = await apiFetch<{ autoStartedRun?: PipelineRunRecord | null }>(
          `/api/sheet/row/${brandId}/${rowNumber}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({ automationStatus: newStatus }),
          },
        );
        if (res.autoStartedRun) {
          setImportProgress(null);
          onAttachRun(res.autoStartedRun);
        }
        onRefresh();
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Status update failed');
      }
    },
    [onAttachRun, onRefresh],
  );

  async function handleFileUpload(file?: File) {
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
          `Imported ${res.importedCount} row(s) into "${res.brandName}" (${uploadCount} Upload, ${imageUploadCount} Image Upload, ${priceCount} Price Update, ${goLiveCount} already GO live) — Automation started automatically!${warning}`,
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
    }
  }

  return (
    <div className="view sheet-view">
      <div className="page-head">
        <h1>Brand Sheets</h1>
        <div className="actions">
          <Menu
            onAction={(value) => {
              if (value === 'updated') void handleDownloadUpdatedSheet();
              if (value === 'template')
                void downloadBlob(
                  '/api/sheet/template/download',
                  {},
                  'VIP-Brands-Master-Sheet-Automation-Template.xlsx',
                );
              if (value === 'link') onOpenSettings();
              if (value === 'drive' && canEdit) {
                setDriveBrandId(
                  selectedBrandId !== 'ALL' ? selectedBrandId : brands[0]?.id || 'brand-1',
                );
                setDriveModalOpen(true);
              }
            }}
          >
            <MenuTrigger className="action">
              Sheet tools <ChevronDown size={14} />
            </MenuTrigger>
            <MenuContent>
              <MenuItem value="updated">
                <Download size={15} /> Download Updated Sheet (.xlsx)
              </MenuItem>
              <MenuItem value="template">Blank Template</MenuItem>
              <MenuItem value="link">Link {brands.length} Cloud Sheets</MenuItem>
              {canEdit && <MenuItem value="drive">Generate Sheet from Drive</MenuItem>}
            </MenuContent>
          </Menu>
          {canEdit && (
            <>
              <Button className="action" onClick={handleSyncLiveShopify} disabled={syncingLive}>
                <RefreshCw className={syncingLive ? 'animate-spin' : ''} size={14} />
                {syncingLive ? 'Syncing…' : 'Sync Live Status'}
              </Button>
              <FileInput
                accept=".csv,.xlsx"
                value={[]}
                onValueChange={(files) => void handleFileUpload(files[0])}
              >
                <FileInputTrigger
                  className="action"
                  data-agent-confirm="Import brand sheet and eligible automation jobs"
                >
                  <UploadIcon size={14} /> Import CSV/XLSX
                </FileInputTrigger>
              </FileInput>
              <Button className="action primary" onClick={() => openEditor()}>
                <Plus size={16} /> Add Product
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="actions">
        <select
          className="action"
          aria-label="Brand sheet"
          value={selectedBrandId}
          onChange={(event) => {
            setSelectedBrandId(event.target.value);
            table.current?.scrollTo(0, 0);
          }}
        >
          <option value="ALL">
            All {brands.length} brands · {rows.length} SKUs
          </option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code}) · {totals.get(b.id)?.rows ?? 0} SKUs ·{' '}
              {totals.get(b.id)?.upload ?? 0} Upload
            </option>
          ))}
        </select>
        <span className="muted text-[13px]">{counts.get('Upload') ?? 0} Upload</span>
        {!running && activeRun?.status !== 'running' && canEdit && readyCount > 0 && (
          <Button
            className="action primary ml-auto"
            data-agent-confirm="Run queued automation for the selected scope"
            onClick={() => onRunBrand(selectedBrandId)}
          >
            <Play size={15} /> Run automation · {readyCount} ready
          </Button>
        )}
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
            aria-label="Dismiss import notice"
            onClick={() => setImportBanner(null)}
            className="text-amber-700 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <LivePipelineProgress
        activeRun={activeRun}
        running={running}
        importProgress={importProgress}
        onInspectQA={onInspectSkuQA}
        onDownloadUpdatedSheet={handleDownloadUpdatedSheet}
        onDismissCompleted={onDismissActiveRun}
        onDismissImport={() => setImportProgress(null)}
      />

      <div className="status-filters" role="group" aria-label="Automation status">
        {statuses.map((st) => (
          <button
            key={st}
            aria-pressed={filterStatus === st}
            onClick={() => {
              setFilterStatus(st);
              table.current?.scrollTo(0, 0);
            }}
          >
            {st === 'ALL' ? 'All' : st} ({st === 'ALL' ? brandRows.length : (counts.get(st) ?? 0)})
          </button>
        ))}
      </div>
      <div
        className="sheet-grid"
        ref={table}
        tabIndex={0}
        role="region"
        aria-label="Brand sheet rows"
      >
        <table className={canEdit ? 'editable' : undefined} aria-label="Brand sheet products">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <th className="py-3 px-4">Brand & SKU</th>
              <th className="py-3 px-4">Product & vendor</th>
              <th className="py-3 px-4">Pricing</th>
              <th className="py-3 px-4">Images</th>
              <th className="py-3 px-4 bg-indigo-50/50">Automation</th>
              <th className="py-3 px-4 bg-indigo-50/50">Reason</th>
              <th className="py-3 px-4 bg-indigo-50/50">URL</th>
              <th className="py-3 px-4 bg-indigo-50/50">Product status</th>
              {canEdit && <th className="py-3 px-4 text-right">Actions</th>}
            </tr>
          </thead>
          <SheetRows
            {...{
              brandRows,
              filterStatus,
              canEdit,
              openEditor,
              handleStatusChange,
              onRunSingleSku,
              onInspectSkuQA,
            }}
          />
        </table>
      </div>

      {/* Add / Fix Row Modal */}
      {editingRow && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditingRow(null);
          }}
        >
          <DialogBackdrop />
          <DialogContent className="sheet-dialog">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <DialogTitle className="text-base font-bold">
                {editingRow.rowNumber
                  ? `Edit / Fix SKU: ${editingRow.sku}`
                  : 'Add Master Sheet Product'}
              </DialogTitle>
              <DialogClose aria-label="Close">
                <X size={18} />
              </DialogClose>
            </div>
            <form onSubmit={saveRow} className="p-5 space-y-4 text-[13px]">
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="product-1" className="block font-semibold text-slate-700 mb-1">
                    Brand Master Sheet *
                  </label>
                  <select
                    id="product-1"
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
                  <label htmlFor="product-2" className="block font-semibold text-slate-700 mb-1">
                    SKU *
                  </label>
                  <input
                    id="product-2"
                    required
                    value={editingRow.sku || ''}
                    onChange={(e) => setEditingRow({ ...editingRow, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="product-3" className="block font-semibold text-slate-700 mb-1">
                    Automation Status
                  </label>
                  <select
                    id="product-3"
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
                    <option value="Image Upload">
                      Image Upload (Images Only — No Content Change)
                    </option>
                    <option value="Price Update">Price Update (MRP / LP Only — Fast Track)</option>
                    <option value="Not to take">Not to take</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="product-4" className="block font-semibold text-slate-700 mb-1">
                  Product Title *
                </label>
                <input
                  id="product-4"
                  required
                  value={editingRow.title || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="product-5" className="block font-semibold text-slate-700 mb-1">
                  Description *
                </label>
                <textarea
                  id="product-5"
                  rows={3}
                  required
                  value={editingRow.description || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="product-6" className="block font-semibold text-slate-700 mb-1">
                    Vendor / Brand *
                  </label>
                  <input
                    id="product-6"
                    required
                    value={editingRow.vendor || ''}
                    onChange={(e) => setEditingRow({ ...editingRow, vendor: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="product-7" className="block font-semibold text-slate-700 mb-1">
                    Product Type *
                  </label>
                  <input
                    id="product-7"
                    required
                    value={editingRow.productType || ''}
                    onChange={(e) => setEditingRow({ ...editingRow, productType: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="product-8" className="block font-semibold text-slate-700 mb-1">
                    Selling Price ($) *
                  </label>
                  <input
                    id="product-8"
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
                  <label htmlFor="product-9" className="block font-semibold text-slate-700 mb-1">
                    Compare-At Price ($)
                  </label>
                  <input
                    id="product-9"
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
                  <label htmlFor="product-10" className="block font-semibold text-slate-700 mb-1">
                    Tags (comma-sep)
                  </label>
                  <input
                    id="product-10"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="product-11" className="block font-semibold text-slate-700 mb-1">
                  Image Links (Google Drive, Microsoft OneDrive/SharePoint, or Direct URLs — one per
                  line)
                </label>
                <textarea
                  id="product-11"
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

              <div className="flex flex-wrap justify-end gap-2 pt-2">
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
          </DialogContent>
        </Dialog>
      )}

      {driveModalOpen && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setDriveModalOpen(false);
          }}
        >
          <DialogBackdrop />
          <DialogContent className="sheet-dialog drive-dialog">
            <div className="flex items-center justify-between mb-4">
              <DialogTitle className="text-base font-bold">
                Generate Master Sheet from Google Drive
              </DialogTitle>
              <DialogClose aria-label="Close">
                <X size={18} />
              </DialogClose>
            </div>
            <form onSubmit={handleGenerateFromDrive} className="space-y-4 text-xs">
              <div>
                <label htmlFor="product-12" className="block font-semibold text-slate-700 mb-1">
                  Brand
                </label>
                <select
                  id="product-12"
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
                <label htmlFor="product-13" className="block font-semibold text-slate-700 mb-1">
                  Google Drive Processed Images Folder URL
                </label>
                <input
                  id="product-13"
                  type="url"
                  required
                  placeholder="https://drive.google.com/drive/folders/..."
                  value={driveUrlInput}
                  onChange={(e) => setDriveUrlInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="product-14" className="block font-semibold text-slate-700 mb-1">
                  Client Listing Excel/CSV (optional — uses current brand sheet if omitted)
                </label>
                <input
                  id="product-14"
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => setDriveListingFile(e.target.files?.[0] || null)}
                  className="w-full text-xs"
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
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
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
