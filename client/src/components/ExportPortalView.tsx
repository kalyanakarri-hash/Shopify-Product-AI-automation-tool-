import React, { useEffect, useState } from 'react';
import {
  Download,
  Package,
  Layers,
  Image as ImageIcon,
  Search,
  CheckSquare,
  Square,
  ShieldCheck,
  RefreshCw,
  Tag,
  Code2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  RotateCcw,
  Store,
  Clock,
} from 'lucide-react';
import { apiFetch, downloadBlob, ExportHistoryEntry, ExportPreset } from '../lib/api';
import SkuStatusChecker from './SkuStatusChecker';

type ExportEntity = 'products' | 'variants' | 'collections' | 'images' | 'metafields';

interface ColumnDef {
  key: string;
  label: string;
  enriched?: boolean;
  matrixifyCore?: boolean;
}

interface PreviewResponse {
  entity: ExportEntity;
  columns: ColumnDef[];
  rows: Record<string, unknown>[];
  totalUnfilteredCount: number;
  vendors: string[];
  health: {
    totalProducts: number;
    activeProducts: number;
    draftProducts: number;
    outOfStockReadOnly: number;
    missingMediaProducts: number;
    missingAltImages: number;
  };
}

const SIMPLE_DEFAULT_COLUMNS: Record<ExportEntity, string[]> = {
  products: [
    'variantSku',
    'title',
    'vendor',
    'productType',
    'price',
    'compareAtPrice',
    'discountPercent',
    'stockAvailable',
    'activeDraftStatus',
    'publishStatus',
    'missingMediaFlag',
    'productUrl',
  ],
  variants: [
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
  collections: [
    'title',
    'handle',
    'collectionType',
    'ruleConditions',
    'productCount',
    'publishStatus',
  ],
  images: [
    'productSku',
    'title',
    'vendor',
    'imagePosition',
    'resolutionDimensions',
    'altText',
    'missingMediaFlag',
    'cdnImageUrl',
  ],
  metafields: ['sku', 'title', 'vendor', 'namespace', 'key', 'value'],
};

const ENTITY_CARDS: Array<{
  id: ExportEntity;
  title: string;
  subtitle: string;
  icon: React.ComponentType<any>;
}> = [
  {
    id: 'products',
    title: 'Products',
    subtitle: 'SKUs, titles, prices, status & read-only stock',
    icon: Package,
  },
  {
    id: 'variants',
    title: 'Pricing & Discounts',
    subtitle: 'MRP vs Selling Price, discount % & errors',
    icon: Tag,
  },
  {
    id: 'collections',
    title: 'Collections',
    subtitle: 'Smart & Manual collections & counts',
    icon: Layers,
  },
  {
    id: 'images',
    title: 'Product Images',
    subtitle: 'Missing photos, dimensions & alt text',
    icon: ImageIcon,
  },
  {
    id: 'metafields',
    title: 'Specs & Metafields',
    subtitle: 'HSN code, dimensions, material & warranty',
    icon: Code2,
  },
];

export default function ExportPortalView() {
  const [entity, setEntity] = useState<ExportEntity>('products');
  const [data, setData] = useState<PreviewResponse | null>(null);
  const [selectedCols, setSelectedCols] = useState<string[]>(SIMPLE_DEFAULT_COLUMNS.products);
  const [activeTemplateLabel, setActiveTemplateLabel] = useState<string>('Simple View');
  const [showColumnPicker, setShowColumnPicker] = useState(false);

  const [presets, setPresets] = useState<ExportPreset[]>([]);
  const [history, setHistory] = useState<ExportHistoryEntry[]>([]);

  // Simple Filters
  const [search, setSearch] = useState('');
  const [vendor, setVendor] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [mediaFilter, setMediaFilter] = useState('ALL');

  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState('');

  const buildFilterQuery = () => {
    const q = new URLSearchParams();
    if (search) q.set('search', search);
    if (vendor !== 'ALL') q.set('vendor', vendor);
    if (statusFilter !== 'ALL') q.set('status', statusFilter);
    if (stockFilter !== 'ALL') q.set('stockFilter', stockFilter);
    if (mediaFilter !== 'ALL') q.set('mediaFilter', mediaFilter);
    return q.toString();
  };

  async function loadMeta() {
    try {
      const [pRes, hRes] = await Promise.all([
        apiFetch<{ presets: ExportPreset[] }>('/api/export/presets'),
        apiFetch<{ history: ExportHistoryEntry[] }>('/api/export/history'),
      ]);
      setPresets(pRes.presets);
      setHistory(hRes.history);
    } catch {
      // ignore
    }
  }

  async function loadEntity(target: ExportEntity, resetCols = false) {
    setLoading(true);
    try {
      const qs = buildFilterQuery();
      const res = await apiFetch<PreviewResponse>(
        `/api/export/${target}/preview${qs ? `?${qs}` : ''}`
      );
      setData(res);
      if (resetCols) {
        const availableKeys = new Set(res.columns.map((c) => c.key));
        const simple = SIMPLE_DEFAULT_COLUMNS[target].filter((k) => availableKeys.has(k));
        setSelectedCols(simple.length ? simple : res.columns.map((c) => c.key));
        setActiveTemplateLabel('Simple View');
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to load live Shopify data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    loadEntity(entity, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEntity(entity, false);
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, vendor, statusFilter, stockFilter, mediaFilter]);

  function resetFilters() {
    setSearch('');
    setVendor('ALL');
    setStatusFilter('ALL');
    setStockFilter('ALL');
    setMediaFilter('ALL');
  }

  function toggleCol(key: string) {
    setActiveTemplateLabel('Custom');
    setSelectedCols((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function applySimpleTemplate() {
    if (!data) return;
    const available = new Set(data.columns.map((c) => c.key));
    setSelectedCols(SIMPLE_DEFAULT_COLUMNS[entity].filter((k) => available.has(k)));
    setActiveTemplateLabel('Simple View');
  }

  function applyAllColumns() {
    if (!data) return;
    setSelectedCols(data.columns.map((c) => c.key));
    setActiveTemplateLabel('All Columns');
  }

  function applyPreset(preset: ExportPreset) {
    setSelectedCols(preset.columns);
    setActiveTemplateLabel(preset.name);
  }

  async function saveCustomPreset() {
    if (!newPresetName.trim() || selectedCols.length === 0) return;
    try {
      const res = await apiFetch<{ presets: ExportPreset[] }>('/api/export/presets', {
        method: 'POST',
        body: JSON.stringify({
          name: newPresetName.trim(),
          entity,
          columns: selectedCols,
        }),
      });
      setPresets(res.presets);
      setActiveTemplateLabel(newPresetName.trim());
      setNewPresetName('');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save preset');
    }
  }

  const currentFilters = {
    search,
    vendor,
    status: statusFilter,
    stockFilter,
    mediaFilter,
  };

  async function handleDownload(format: 'csv' | 'xlsx' | 'json') {
    setDownloading(format);
    try {
      await downloadBlob(
        `/api/export/${entity}/download`,
        {
          method: 'POST',
          body: JSON.stringify({
            format,
            columns: selectedCols,
            filters: currentFilters,
          }),
        },
        `shopify-${entity}-export.${format}`
      );
      loadMeta();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setDownloading(null);
    }
  }

  async function handleDownloadFullBackup() {
    setDownloading('workbook');
    try {
      await downloadBlob(
        '/api/export/workbook/download',
        {
          method: 'POST',
          body: JSON.stringify({ filters: currentFilters }),
        },
        'shopify-full-store-export.xlsx'
      );
      loadMeta();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setDownloading(null);
    }
  }

  const colMap = new Map((data?.columns || []).map((c) => [c.key, c]));
  const visibleCols = selectedCols
    .map((k) => colMap.get(k))
    .filter((c): c is ColumnDef => Boolean(c));

  const entityPresets = presets.filter((p) => p.entity === entity);
  const hasActiveFilters =
    Boolean(search) ||
    vendor !== 'ALL' ||
    statusFilter !== 'ALL' ||
    stockFilter !== 'ALL' ||
    mediaFilter !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Page Title + One-Click Full Store Backup */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Shopify Data Export Portal</h1>
          <p className="text-sm text-slate-500 mt-1">
            Export live data directly from Shopify in 3 simple steps — no Matrixify subscription
            needed. Stock counts are strictly <strong>read-only</strong> (Unicommerce).
          </p>
        </div>

        <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-200 rounded-xl p-3">
          <div className="text-xs text-indigo-950">
            <div className="font-bold">Need everything in 1 Excel file?</div>
            <div className="text-[11px] text-indigo-700">
              Downloads Summary + Products + Pricing + Collections + Images + Specs together
            </div>
          </div>
          <button
            onClick={handleDownloadFullBackup}
            disabled={downloading !== null}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {downloading === 'workbook' ? 'Building...' : 'Full Store Excel (.xlsx)'}
          </button>
        </div>
      </div>

      <SkuStatusChecker />

      {/* STEP 1: Choose What to Export */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
              1
            </span>
            <h2 className="text-sm font-bold text-slate-900">Choose what you want to export</h2>
          </div>

          {data?.health && (
            <div className="hidden md:flex items-center gap-3 text-xs text-slate-600">
              <span>
                Total: <strong className="text-slate-900">{data.health.totalProducts}</strong>
              </span>
              <span>•</span>
              <span className="text-emerald-700">
                Active: <strong>{data.health.activeProducts}</strong>
              </span>
              <span>•</span>
              <span className="text-amber-700">
                Draft: <strong>{data.health.draftProducts}</strong>
              </span>
              <span>•</span>
              <span className="text-rose-700">
                Missing Photos: <strong>{data.health.missingMediaProducts}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {ENTITY_CARDS.map((card) => {
            const Icon = card.icon;
            const active = entity === card.id;
            return (
              <button
                key={card.id}
                onClick={() => setEntity(card.id)}
                className={`text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`p-2 rounded-lg ${
                      active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-sm text-slate-900">{card.title}</span>
                </div>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">{card.subtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 2: Filter What to Include */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
              2
            </span>
            <h2 className="text-sm font-bold text-slate-900">Filter your data (optional)</h2>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
            )}
            <button
              onClick={() => loadEntity(entity, false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Search SKU / Title</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                placeholder="Type SKU, name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Brand / Vendor</label>
            <select
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Brands</option>
              {(data?.vendors?.length
                ? data.vendors
                : ['Alfa', 'Aristocrat', 'Caprese', 'Savoy', 'Skybags', 'VIP']
              ).map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Shopify Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All (Active & Draft)</option>
              <option value="Active">Active (Live) Only</option>
              <option value="Draft">Draft Only</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Stock (Read-Only)</label>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Stock Levels</option>
              <option value="IN_STOCK">In Stock Only (&gt; 0)</option>
              <option value="OUT_OF_STOCK">Out of Stock Only (0)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Photo / Media Status</label>
            <select
              value={mediaFilter}
              onChange={(e) => setMediaFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Products</option>
              <option value="MISSING_MEDIA">Missing Photos Only</option>
              <option value="MISSING_ALT">Missing Alt Text Only</option>
              <option value="HEALTHY">Complete Photos Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* STEP 3: Pick Columns & Download */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                3
              </span>
              <h2 className="text-sm font-bold text-slate-900">
                Select column layout & download ({data?.rows.length ?? 0} rows ready)
              </h2>
            </div>

            {/* Easy Quick Templates */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={applySimpleTemplate}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  activeTemplateLabel === 'Simple View'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Simple View (Recommended)
              </button>
              {entityPresets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    activeTemplateLabel === p.name
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {p.name}
                </button>
              ))}
              <button
                onClick={applyAllColumns}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  activeTemplateLabel === 'All Columns'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                All Columns ({data?.columns.length ?? 0})
              </button>

              <button
                onClick={() => setShowColumnPicker(!showColumnPicker)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Customize Columns ({selectedCols.length})
                {showColumnPicker ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Clear Download Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              disabled={selectedCols.length === 0 || downloading !== null}
              onClick={() => handleDownload('xlsx')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloading === 'xlsx' ? 'Downloading...' : 'Download Excel (.xlsx)'}
            </button>
            <button
              disabled={selectedCols.length === 0 || downloading !== null}
              onClick={() => handleDownload('csv')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloading === 'csv' ? '...' : 'Download CSV'}
            </button>
            <button
              disabled={selectedCols.length === 0 || downloading !== null}
              onClick={() => handleDownload('json')}
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              JSON
            </button>
          </div>
        </div>

        {/* Collapsible Custom Column Checkboxes */}
        {showColumnPicker && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-bold text-slate-800">
                  Tick the exact columns you want in your file:
                </span>
                <button
                  onClick={applyAllColumns}
                  className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  onClick={() => setSelectedCols([])}
                  className="text-slate-500 font-semibold hover:underline cursor-pointer"
                >
                  Unselect All
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  placeholder="Save selection as template..."
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs w-48"
                />
                <button
                  onClick={saveCustomPreset}
                  disabled={!newPresetName.trim()}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {data?.columns.map((col) => {
                const checked = selectedCols.includes(col.key);
                return (
                  <button
                    key={col.key}
                    onClick={() => toggleCol(col.key)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left text-xs transition cursor-pointer ${
                      checked
                        ? 'bg-white border-indigo-400 text-slate-900 font-semibold shadow-sm'
                        : 'bg-slate-100/70 border-slate-200 text-slate-500 hover:bg-white'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{col.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Data Preview Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[420px]">
          {(data?.rows || []).length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2">
              <Store className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                {loading
                  ? 'Fetching live catalog from Shopify...'
                  : 'No Shopify records to preview yet'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Connect your Test or Live Shopify Store in <strong>Store & Sheet Setup</strong> (left
                menu) to pull your real Products, Pricing, Collections, Images, and Metafields here.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-900 text-white font-semibold">
                  {visibleCols.map((col) => (
                    <th key={col.key} className="py-3 px-3.5 whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.rows || []).map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/80">
                    {visibleCols.map((col) => {
                      const val = String(row[col.key] ?? '');
                      const isAlert =
                        (col.key === 'missingMediaFlag' || col.key === 'pricingAlert') &&
                        val &&
                        val !== 'OK';
                      const isActive = col.key === 'activeDraftStatus' && val === 'Active';
                      const isDraft = col.key === 'activeDraftStatus' && val === 'Draft';
                      return (
                        <td
                          key={col.key}
                          className="py-2.5 px-3.5 max-w-[240px] truncate"
                          title={val}
                        >
                          {isAlert ? (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[11px]">
                              {val}
                            </span>
                          ) : isActive ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                              Active
                            </span>
                          ) : isDraft ? (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                              Draft
                            </span>
                          ) : (
                            val || <span className="text-slate-300">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="text-xs text-slate-500 flex flex-wrap justify-between gap-2">
          <span>
            Previewing <strong>{data?.rows.length ?? 0}</strong> of{' '}
            <strong>{data?.totalUnfilteredCount ?? 0}</strong> total records
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            Stock column is strictly Read-Only (managed by Unicommerce)
          </span>
        </div>
      </div>

      {/* Recent Downloads */}
      {history.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 mb-3">
            <Clock className="w-4 h-4 text-indigo-600" />
            Recent Downloads
          </div>
          <div className="grid md:grid-cols-3 gap-2.5 text-xs">
            {history.slice(0, 6).map((h) => (
              <div
                key={h.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-slate-800 truncate">{h.filename}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {h.rowCount} rows • {new Date(h.exportedAt).toLocaleTimeString()}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold uppercase text-[10px] shrink-0">
                  {h.format}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
