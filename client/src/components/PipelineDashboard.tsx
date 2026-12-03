import React, { useState } from 'react';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Image as ImageIcon,
  ShieldAlert,
  Sparkles,
  ExternalLink,
  Bell,
  Clock,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { BrandSheetConfig, PipelineRunRecord, SlackNotificationRecord } from '../lib/api';
import LivePipelineProgress from './LivePipelineProgress';

interface SystemStatus {
  integrations: {
    mode: 'simulation' | 'live';
    claude: { configured: boolean; model: string };
    shopify: { configured: boolean; storeDomain: string; inventoryWriteBlocked: boolean };
    googleSheetsAndDrive: { configured: boolean; sheetName: string };
    microsoftOneDrive: { configured: boolean; publicLinksSupported: boolean };
    slack: { configured: boolean; channel: string };
  };
  pipelineRunning: boolean;
  autoPollEnabled: boolean;
  autoPollCron: string;
  stats: {
    totalSheetRows: number;
    statusCounts: {
      dontUpload: number;
      upload: number;
      priceUpdate?: number;
      uploaded: number;
      goLive: number;
      notToTake: number;
    };
    totalRuns: number;
    latestRun: PipelineRunRecord | null;
    activeExceptions: number;
  };
}

interface Props {
  status: SystemStatus | null;
  brands: BrandSheetConfig[];
  runs: PipelineRunRecord[];
  activeRun: PipelineRunRecord | null;
  notifications: SlackNotificationRecord[];
  running: boolean;
  canRun: boolean;
  onRunPipeline: (brandId?: string, skipImageProcessing?: boolean) => void;
  onToggleAutoPoll: (enabled: boolean) => void;
  onResetDemo: () => void;
  onInspectSkuQA: (sku: string) => void;
  onDismissActiveRun: () => void;
}

const PIPELINE_STAGES = [
  { num: '1', title: 'Master Sheet Scan', desc: 'Detects rows marked Upload & checks Unicommerce guard' },
  { num: '2', title: 'Auto Image Processing', desc: 'Google/MS Drive → 1600×1600 WebP/JPEG + SEO Alt Text' },
  { num: '3', title: 'Claude Draft Push', desc: 'Formats titles/handles & uploads Draft + processed media' },
  { num: '4', title: 'Preview URL Gen', desc: 'Writes Shopify preview Product URL back to Master Sheet' },
  { num: '5', title: 'Automated AI QA', desc: 'Zero manual QA: diffs all content, pricing, images & URL' },
  { num: '6', title: 'Auto Go-Live / Report', desc: 'GO live + Active + Slack OR Not to take + itemized Reason' },
];

export default function PipelineDashboard({
  status,
  brands,
  runs,
  activeRun,
  notifications,
  running,
  canRun,
  onRunPipeline,
  onToggleAutoPoll,
  onResetDemo,
  onInspectSkuQA,
  onDismissActiveRun,
}: Props) {
  const [selectedBrandScope, setSelectedBrandScope] = useState<string>('ALL');
  const [skipImageProcessing, setSkipImageProcessing] = useState<boolean>(true);
  const latestRun = activeRun || runs[0] || status?.stats.latestRun || null;
  const counts = status?.stats.statusCounts;

  return (
    <div className="space-y-6">
      <LivePipelineProgress
        activeRun={activeRun}
        running={running}
        onInspectQA={onInspectSkuQA}
        onDismissCompleted={onDismissActiveRun}
      />
      {/* Header & Primary Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900">AI Catalog Automation Command Center</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                status?.integrations.mode === 'live'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {status?.integrations.mode === 'live' ? 'LIVE PRODUCTION' : 'SIMULATION SANDBOX'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
              Unicommerce Stock Lock: Read-Only
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Automated image processing → Shopify upload → URL generation → Automated AI QA (content &
            pricing vs sheet) → Auto Go-Live & Exception Reporting.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {canRun && (
            <>
              <button
                onClick={() => onToggleAutoPoll(!status?.autoPollEnabled)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  status?.autoPollEnabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Auto-Poll: {status?.autoPollEnabled ? 'ON' : 'OFF'}
              </button>

              <button
                onClick={onResetDemo}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear All Data
              </button>

              <select
                value={selectedBrandScope}
                onChange={(e) => setSelectedBrandScope(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 bg-white cursor-pointer"
              >
                <option value="ALL">Scope: All {brands.length} Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.pendingUpload ?? 0} Upload)
                  </option>
                ))}
              </select>

              <button
                onClick={() =>
                  onRunPipeline(
                    selectedBrandScope === 'ALL' ? undefined : selectedBrandScope,
                    skipImageProcessing
                  )
                }
                disabled={running}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-sm transition cursor-pointer"
              >
                {running ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Running AI Pipeline...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Run Automation Pipeline ({(counts?.upload ?? 0) + (counts?.priceUpdate ?? 0)} Pending)
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Image Handling Mode Selector (Pre-Processed Drive SKU Folders vs Auto-Process) */}
      {canRun && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">
                Image Upload Mode (Before Pushing to Shopify)
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Choose whether your Drive SKU folders already contain final images or need resizing &amp; compression. Existing Shopify products with images are never overwritten.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setSkipImageProcessing(true)}
                className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer ${
                  skipImageProcessing
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold">Pre-Processed (Upload As-Is)</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Reads Drive SKU folders directly — no resize/re-compress
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSkipImageProcessing(false)}
                className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer ${
                  !skipImageProcessing
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold">Process Images (Sharp Resize)</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Resizes, crops &amp; compresses raw images before upload
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgraded 6-Stage End-to-End Flow */}
      <div className="bg-slate-950 text-white rounded-2xl p-5 border border-slate-800">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Sparkles className="w-4 h-4" />
            Upgraded Zero-Manual-QA Workflow
          </div>
          <span className="text-xs text-slate-400">
            Replaces manual UI image uploads & manual QA testing
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {PIPELINE_STAGES.map((stage, idx) => (
            <div
              key={stage.num}
              className="relative bg-slate-900/90 border border-slate-800 rounded-xl p-3.5"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 text-xs font-bold flex items-center justify-center">
                  {stage.num}
                </span>
                {idx < PIPELINE_STAGES.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 hidden xl:block" />
                )}
              </div>
              <div className="text-xs font-bold text-white">{stage.title}</div>
              <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">{stage.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Queued (`Upload`)</div>
          <div className="text-2xl font-bold text-indigo-600 mt-1">{counts?.upload ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Ready for next batch run</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Auto-Published (`GO live`)</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{counts?.goLive ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">QA passed & Active on Shopify</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Blocked (`Not to take`)</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{counts?.notToTake ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Kept Draft with QA Reasons</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Held (`Dont Upload`)</div>
          <div className="text-2xl font-bold text-slate-700 mt-1">{counts?.dontUpload ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Awaiting Dev format verification</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Images Optimized (Last Run)</div>
          <div className="text-2xl font-bold text-sky-600 mt-1">
            {latestRun?.summary.imagesProcessed ?? 0}
            {latestRun && latestRun.summary.imagesFailed > 0 && (
              <span className="text-sm font-semibold text-rose-500 ml-1.5">
                ({latestRun.summary.imagesFailed} err)
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">1600×1600 WebP/JPEG + Alt Text</div>
        </div>
      </div>

      {/* Latest Run Results: Image Processing + Automated QA Decisions */}
      {latestRun ? (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left 2 cols: SKU Execution Cards */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Latest Automation Run Results ({latestRun.results.length} SKUs Processed)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Triggered by {latestRun.triggeredBy} • {new Date(latestRun.startedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                  {latestRun.summary.qaPassedAndWentLive} Live
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold">
                  {latestRun.summary.qaRejectedNotToTake} Blocked
                </span>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {latestRun.results.map((item) => {
                const isLive = item.finalStatus === 'GO live';
                return (
                  <div key={item.sku} className="p-5 hover:bg-slate-50/70 transition">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                            {item.sku}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                              isLive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {isLive ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {item.finalStatus} ({item.productStatus || 'Draft'})
                          </span>
                        </div>

                        {item.productUrl && (
                          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-indigo-600">
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-md font-mono">{item.productUrl}</span>
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-slate-800">
                          QA Score: {item.qaReport?.score ?? 0}/100
                        </div>
                        <button
                          onClick={() => onInspectSkuQA(item.sku)}
                          className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold mt-1 cursor-pointer"
                        >
                          Inspect Full QA Diff →
                        </button>
                      </div>
                    </div>

                    {/* Processed Images Strip */}
                    {item.images.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2.5">
                        {item.images.map((img) => (
                          <div
                            key={img.index}
                            className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs ${
                              img.status === 'processed'
                                ? 'bg-slate-50 border-slate-200'
                                : 'bg-rose-50 border-rose-200'
                            }`}
                          >
                            {img.status === 'processed' ? (
                              <img
                                src={img.publicPreviewUrl}
                                alt={img.altText}
                                className="w-10 h-10 rounded object-cover border border-slate-200 bg-white"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded bg-rose-100 text-rose-600 flex items-center justify-center">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="max-w-[210px]">
                              <div className="font-mono text-[11px] font-semibold truncate text-slate-800">
                                {img.seoFilename}
                              </div>
                              {img.status === 'processed' ? (
                                <div className="text-[10px] text-slate-500">
                                  {img.originalWidth}×{img.originalHeight} →{' '}
                                  <strong className="text-emerald-700">
                                    {img.processedWidth}×{img.processedHeight} {img.format.toUpperCase()}
                                  </strong>{' '}
                                  ({img.compressionRatio}% saved)
                                </div>
                              ) : (
                                <div className="text-[10px] text-rose-700 truncate">{img.error}</div>
                              )}
                              {img.altText && (
                                <div className="text-[10px] text-slate-400 truncate">
                                  Alt: {img.altText}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Why Not Go Live Box */}
                    {!isLive && item.reason && (
                      <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
                        <div className="flex items-center gap-1.5 font-bold text-rose-800 mb-1">
                          <ShieldAlert className="w-4 h-4" />
                          Why Not Go Live (Written to Master Sheet Reason Column):
                        </div>
                        <p className="leading-relaxed">{item.reason}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Col: Live Pipeline Log & Slack Notifications */}
          <div className="space-y-6">
            {/* Slack Feed */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Bell className="w-4 h-4 text-indigo-600" />
                  Slack Alerts & Reports
                </div>
                <span className="text-[11px] text-slate-500">
                  {status?.integrations.slack.channel}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500 text-center">
                    Run the pipeline to dispatch Go-Live alerts and Exception Reports.
                  </div>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <div key={n.id} className="p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-bold ${
                            n.type === 'go_live' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {n.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                          {n.mode}
                        </span>
                      </div>
                      <pre className="mt-2 whitespace-pre-wrap font-sans text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        {n.body}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Execution Trace */}
            <div className="bg-slate-950 text-slate-200 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-bold text-slate-300">
                Pipeline Execution Console ({latestRun.logs.length} events)
              </div>
              <div className="p-3.5 max-h-80 overflow-y-auto space-y-2 font-mono text-[11px]">
                {latestRun.logs.map((entry, idx) => (
                  <div key={idx} className="leading-relaxed">
                    <span className="text-slate-500">
                      {new Date(entry.timestamp).toLocaleTimeString()}{' '}
                    </span>
                    <span
                      className={
                        entry.level === 'success'
                          ? 'text-emerald-400'
                          : entry.level === 'warn'
                          ? 'text-amber-400'
                          : entry.level === 'error'
                          ? 'text-rose-400'
                          : 'text-sky-400'
                      }
                    >
                      [{entry.stage}]
                    </span>{' '}
                    {entry.sku && <span className="text-indigo-300">({entry.sku}) </span>}
                    <span>{entry.message}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <Sparkles className="w-10 h-10 text-indigo-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900">Clean Workspace — Ready for Your Test / Live Store</h3>
          <p className="text-sm text-slate-500 max-w-xl mx-auto mt-1.5">
            All dummy data has been cleared. Connect your Shopify Test Store in{' '}
            <strong>Store & Sheet Setup</strong>, link or import any of your 6 brand sheets (
            <strong>VIP, ALFA, Skybags, Aristocrat, Caprese, Savoy Paris</strong>), mark rows as{' '}
            <code className="px-1.5 py-0.5 bg-slate-100 rounded text-xs">Upload</code> or{' '}
            <code className="px-1.5 py-0.5 bg-slate-100 rounded text-xs">Price Update</code>, and
            click <strong>Run Automation Pipeline</strong>.
          </p>
        </div>
      )}
    </div>
  );
}
