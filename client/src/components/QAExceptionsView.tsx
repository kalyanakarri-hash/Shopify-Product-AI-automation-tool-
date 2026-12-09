import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  RefreshCw,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { apiFetch, downloadBlob, MasterSheetRow, QAReport } from '../lib/api';

interface Props {
  reports: QAReport[];
  sheetRows: MasterSheetRow[];
  initialSelectedSku?: string | null;
  canEdit: boolean;
  onRefresh: () => void;
  onRunSingleSku: (sku: string) => void;
}

export default function QAExceptionsView({
  reports,
  sheetRows,
  initialSelectedSku,
  canEdit,
  onRefresh,
  onRunSingleSku,
}: Props) {
  // Deduplicate to latest report per SKU
  const latestBySku = useMemo(() => {
    const map = new Map<string, QAReport>();
    for (const r of reports) {
      if (!map.has(r.sku)) map.set(r.sku, r);
    }
    return Array.from(map.values());
  }, [reports]);

  const [selectedSku, setSelectedSku] = useState<string>(
    initialSelectedSku || latestBySku[0]?.sku || ''
  );
  const [filterMode, setFilterMode] = useState<'ALL' | 'FAILED' | 'PASSED'>('ALL');

  const activeReport =
    latestBySku.find((r) => r.sku === selectedSku) || latestBySku[0] || null;

  const filteredList = latestBySku.filter((r) => {
    if (filterMode === 'FAILED') return !r.passed;
    if (filterMode === 'PASSED') return r.passed;
    return true;
  });

  const blockedRows = sheetRows.filter((r) => r.automationStatus === 'Not to take');

  // A product already in Shopify must be re-checked with "Image Upload": "Upload" always
  // creates a new Shopify product, so it would duplicate it.
  function existsInShopify(report: QAReport): boolean {
    const row = sheetRows.find((r) => r.brandId === report.brandId && r.rowNumber === report.rowNumber);
    return Boolean(report.shopifyProductId || row?.shopifyProductId);
  }

  async function resetAndRerun(report: QAReport) {
    const { brandId, rowNumber, sku } = report;
    const exists = existsInShopify(report);
    const automationStatus = exists ? 'Image Upload' : 'Upload';
    const message = exists
      ? `Re-check ${sku}?\n\n` +
        `This product already exists in Shopify, so the tool will use "Image Upload" (not "Upload"). ` +
        `"Upload" always creates a new product and would make a duplicate.\n\n` +
        `What will happen:\n` +
        `• Images already on Shopify are not uploaded again.\n` +
        `• If the product is still a Draft: price/MRP and title are set from the Master Sheet, and an empty description is filled.\n` +
        `• QA runs again; if every check passes, the product goes LIVE.`
      : `Upload ${sku} as a NEW Shopify product?\n\n` +
        `"Upload" always creates a new product in Shopify. If this product already exists in Shopify ` +
        `(for example, created by hand), this will make a DUPLICATE.\n\n` +
        `QA runs straight away; if every check passes, the product goes LIVE.`;
    if (!window.confirm(message)) return;
    try {
      await apiFetch(`/api/sheet/row/${brandId}/${rowNumber}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ automationStatus, reason: '' }),
      });
      onRefresh();
      onRunSingleSku(sku);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to reset status');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Automated AI QA Inspector & Unpublished Exception Report
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Zero manual QA: inspects every product automatically after Preview URL generation —
            comparing all Shopify content, pricing, processed media & compliance rules against the
            Master Sheet, and listing exact reasons why blocked SKUs did not go live.
          </p>
        </div>
        <button
          onClick={() =>
            downloadBlob('/api/qa/exceptions/download', {}, 'unpublished-sku-exceptions.xlsx')
          }
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm cursor-pointer shrink-0"
        >
          <Download className="w-4 h-4" />
          Download Exception Report (.xlsx) ({blockedRows.length})
        </button>
      </div>

      {latestBySku.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-dashed border-slate-300 text-center">
          <ShieldCheck className="w-10 h-10 text-indigo-500 mx-auto mb-3" />
          <div className="text-sm font-bold text-slate-900">No Automated QA Reports Yet</div>
          <p className="text-xs text-slate-500 mt-1">
            Run the AI Automation Pipeline from the Command Center to generate full Sheet-vs-Shopify
            QA audit reports.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left SKU Selector */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="p-3.5 border-b border-slate-200 flex items-center gap-1.5">
              {(['ALL', 'FAILED', 'PASSED'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setFilterMode(mode)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    filterMode === mode
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {mode === 'ALL'
                    ? `All (${latestBySku.length})`
                    : mode === 'FAILED'
                    ? `Blocked (${latestBySku.filter((r) => !r.passed).length})`
                    : `Live (${latestBySku.filter((r) => r.passed).length})`}
                </button>
              ))}
            </div>
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {filteredList.map((rep) => {
                const selected = activeReport?.sku === rep.sku;
                return (
                  <button
                    key={rep.id}
                    onClick={() => setSelectedSku(rep.sku)}
                    className={`w-full text-left p-4 transition cursor-pointer ${
                      selected ? 'bg-indigo-50/70 border-l-4 border-indigo-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">{rep.sku}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          rep.passed
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {rep.passed ? 'GO live' : 'Not to take'} • {rep.score}%
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 truncate mt-1">{rep.title}</div>
                    {!rep.passed && rep.reasonCodes.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {rep.reasonCodes.map((code) => (
                          <span
                            key={code}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-100 text-rose-800"
                          >
                            {code}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Detailed Check Matrix */}
          {activeReport && (
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {activeReport.sku}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        activeReport.passed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {activeReport.passed ? 'PASSED — AUTO PUBLISHED LIVE' : 'BLOCKED — NOT TO TAKE'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-700 mt-1">
                    {activeReport.title}
                  </div>
                  {(activeReport.liveUrl || activeReport.previewUrl) && (
                    <div className="flex items-center gap-1.5 text-xs text-indigo-600 font-mono mt-1">
                      <ExternalLink className="w-3.5 h-3.5" />
                      {activeReport.liveUrl || activeReport.previewUrl}
                    </div>
                  )}
                </div>

                {!activeReport.passed && canEdit && (
                  <button
                    onClick={() => resetAndRerun(activeReport)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {existsInShopify(activeReport)
                      ? 'Re-Check Existing Product & Re-Run QA'
                      : 'Reset to Upload & Re-Run QA'}
                  </button>
                )}
              </div>

              {/* AI Executive Verdict */}
              <div
                className={`mx-5 mt-5 p-4 rounded-xl border text-xs ${
                  activeReport.passed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="font-bold mb-1">
                  {activeReport.passed
                    ? 'Automated AI QA Executive Verdict (Approved for Go Live):'
                    : 'Why This Product Did Not Go Live (Logged to Master Sheet):'}
                </div>
                <p className="leading-relaxed">
                  {activeReport.passed ? activeReport.aiAuditNotes : activeReport.summaryReason}
                </p>
              </div>

              {/* Granular Check-by-Check Table */}
              <div className="p-5 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Category & Check</th>
                      <th className="py-2 pr-3">Master Sheet (Expected)</th>
                      <th className="py-2 pr-3">Shopify (Actual)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeReport.checks.map((chk) => (
                      <tr key={chk.code} className="align-top">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {chk.passed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-4 h-4" /> PASS
                            </span>
                          ) : chk.severity === 'blocker' ? (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                              <XCircle className="w-4 h-4" /> BLOCKER
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                              <AlertTriangle className="w-4 h-4" /> WARN
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900">{chk.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{chk.message}</div>
                          {chk.reasonCode && (
                            <span className="inline-block mt-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                              {chk.reasonCode}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 max-w-[180px] break-words">
                          {chk.expected || '—'}
                        </td>
                        <td className="py-3 pr-3 text-slate-800 font-medium max-w-[180px] break-words">
                          {chk.actual || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
