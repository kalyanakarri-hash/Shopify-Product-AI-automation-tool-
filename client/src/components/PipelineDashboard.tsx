import React, { useState } from 'react';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Image as ImageIcon,
  ShieldAlert,
  ChevronDown,
  ExternalLink,
  Bell,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { BrandSheetConfig, PipelineRunRecord, SlackNotificationRecord } from '../lib/api';

import { Button } from '@ui-sdk/react/button';
import type { ImageConfig, QAConfig } from '../lib/api';

const LivePipelineProgress = React.lazy(() => import('./LivePipelineProgress'));

export interface SystemStatus {
  brands: BrandSheetConfig[];
  imageConfig: ImageConfig;
  qaConfig: QAConfig;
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
  status: SystemStatus;
  brands: BrandSheetConfig[];
  runs?: PipelineRunRecord[];
  activeRun: PipelineRunRecord | null;
  notifications?: SlackNotificationRecord[];
  running: boolean;
  canRun: boolean;
  onRunPipeline: (brandId?: string, skipImageProcessing?: boolean) => void;
  onToggleAutoPoll: (enabled: boolean) => void;
  onResetDemo: () => void;
  onInspectSkuQA: (sku: string) => void;
  onDismissActiveRun: () => void;
}

const PIPELINE_STAGES = [
  {
    num: '1',
    title: 'Master Sheet Scan',
    desc: 'Detects rows marked Upload & checks Unicommerce guard',
  },
  {
    num: '2',
    title: 'Auto Image Processing',
    desc: 'Google/MS Drive → 1920×2400 WebP/JPEG + SEO Alt Text',
  },
  {
    num: '3',
    title: 'Claude Draft Push',
    desc: 'Formats titles/handles & uploads Draft + processed media',
  },
  {
    num: '4',
    title: 'Preview URL Gen',
    desc: 'Writes Shopify preview Product URL back to Master Sheet',
  },
  {
    num: '5',
    title: 'Automated AI QA',
    desc: 'Zero manual QA: diffs all content, pricing, images & URL',
  },
  {
    num: '6',
    title: 'Auto Go-Live / Report',
    desc: 'GO live + Active + Slack OR Not to take + itemized Reason',
  },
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
  const latestRun = activeRun || runs?.[0] || status?.stats.latestRun || null;
  const counts = status?.stats.statusCounts;

  const slackFeed = (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Bell className="w-4 h-4 text-indigo-600" />
          Slack Alerts & Reports
        </div>
        <span className="text-[11px] text-slate-500">{status?.integrations.slack.channel}</span>
      </div>
      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
        {!notifications ? (
          <p className="p-4 muted">Waiting for notifications…</p>
        ) : notifications.length === 0 ? (
          <div className="p-5 text-xs text-slate-500 text-center">No recent notifications.</div>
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
  );
  const brandOverview = (
    <section className="panel">
      <h2>Brand overview</h2>
      <p className="muted text-xs mt-1 mb-3">Pending · Upload + Price Update</p>
      {brands.map((brand) => (
        <div key={brand.id} className="flex justify-between gap-2 py-2 border-t border-slate-100">
          <span>{brand.name}</span>
          <strong className="tabular-nums">{brand.pendingUpload ?? 0}</strong>
        </div>
      ))}
    </section>
  );
  const metrics = [
    ['Queued · Upload', counts.upload, 'text-indigo-700'],
    ['GO live', counts.goLive, 'text-emerald-700'],
    ['Not to take', counts.notToTake, 'text-rose-700'],
    ['Dont Upload', counts.dontUpload, ''],
    ['Last run images', latestRun?.summary.imagesProcessed ?? 0, ''],
  ] as const;

  return (
    <div className="view">
      <div className="page-head">
        <h1>Automation Center</h1>
        {canRun && (
          <div className="actions">
            <Button
              className="action"
              onClick={() => onToggleAutoPoll(!status.autoPollEnabled)}
              aria-pressed={status.autoPollEnabled}
              data-agent-confirm="Change the automatic pipeline schedule"
            >
              <Clock size={15} /> Auto-Poll {status.autoPollEnabled ? 'On' : 'Off'}
            </Button>
            <Button
              className="action danger"
              onClick={onResetDemo}
              disabled={running}
              data-agent-confirm="Clear runtime catalog and pipeline data"
            >
              <RotateCcw size={15} /> Clear All Data
            </Button>
          </div>
        )}
      </div>
      {canRun && (
        <section className="panel">
          <div className="actions run-controls">
            <select
              aria-label="Brand scope"
              className="action"
              value={selectedBrandScope}
              onChange={(event) => setSelectedBrandScope(event.target.value)}
            >
              <option value="ALL">All {brands.length} brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.pendingUpload ?? 0} pending)
                </option>
              ))}
            </select>
            <fieldset className="image-options">
              <legend className="sr-only">Image upload mode</legend>
              <label>
                <input
                  type="radio"
                  name="images"
                  checked={skipImageProcessing}
                  onChange={() => setSkipImageProcessing(true)}
                />{' '}
                Pre-processed
              </label>
              <label>
                <input
                  type="radio"
                  name="images"
                  checked={!skipImageProcessing}
                  onChange={() => setSkipImageProcessing(false)}
                />{' '}
                Process images
              </label>
            </fieldset>
            <Button
              className="action primary ml-auto"
              disabled={running}
              data-agent-confirm="Run catalog automation for the selected scope"
              onClick={() =>
                onRunPipeline(
                  selectedBrandScope === 'ALL' ? undefined : selectedBrandScope,
                  skipImageProcessing,
                )
              }
            >
              {running ? (
                <>
                  <RefreshCw className="animate-spin" size={15} /> Running AI Pipeline…
                </>
              ) : (
                <>
                  <Play size={15} /> Run pipeline · {counts.upload + (counts.priceUpdate ?? 0)}{' '}
                  pending
                </>
              )}
            </Button>
          </div>
          <p className="muted text-[13px] mt-3">
            {skipImageProcessing
              ? 'Upload Drive images as provided.'
              : 'Resize, crop and compress raw images with Sharp.'}{' '}
            Existing images stay in place. Pending includes Upload and Price Update.
          </p>
        </section>
      )}
      {(running || activeRun) && (
        <React.Suspense fallback={<p role="status">Loading progress…</p>}>
          <LivePipelineProgress
            activeRun={activeRun}
            running={running}
            onInspectQA={onInspectSkuQA}
            onDismissCompleted={onDismissActiveRun}
          />
        </React.Suspense>
      )}
      <dl className="metrics panel">
        {metrics.map(([label, value, color]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={color}>
              {value}
              {label === 'Last run images' && !!latestRun?.summary.imagesFailed && (
                <span className="text-sm text-rose-700">
                  {' '}
                  ({latestRun.summary.imagesFailed} failed)
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <details className="workflow">
        <summary>
          How the six stages work <ChevronDown size={16} />
        </summary>
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 py-3">
          {PIPELINE_STAGES.map((stage) => (
            <li key={stage.num} className="panel">
              <strong>
                {stage.num}. {stage.title}
              </strong>
              <p className="muted mt-1">{stage.desc}</p>
            </li>
          ))}
        </ol>
      </details>
      {/* Latest Run Results: Image Processing + Automated QA Decisions */}
      {latestRun ? (
        <div className="grid xl:grid-cols-3 gap-4">
          {/* Left 2 cols: SKU Execution Cards */}
          <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Latest Automation Run Results ({latestRun.results.length} SKUs Processed)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Triggered by {latestRun.triggeredBy} •{' '}
                  {new Date(latestRun.startedAt).toLocaleString()}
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
                  <div key={item.sku} className="result-item p-4 hover:bg-slate-50/70">
                    <div className="flex items-start justify-between flex-wrap gap-4">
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
                                loading="lazy"
                                decoding="async"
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
                                    {img.processedWidth}×{img.processedHeight}{' '}
                                    {img.format.toUpperCase()}
                                  </strong>{' '}
                                  ({img.compressionRatio}% saved)
                                </div>
                              ) : (
                                <div className="text-[10px] text-rose-700 truncate">
                                  {img.error}
                                </div>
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
            {slackFeed}
            {brandOverview}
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
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <section className="panel">
              <h2>Latest run</h2>
              <div className="rounded-lg bg-indigo-50 text-indigo-950 p-4 mt-3">
                <strong>{runs ? 'No runs yet' : 'Waiting for run history…'}</strong>
                <p className="mt-1">
                  Connect your store in Store &amp; Sheet Setup, then link or import a brand sheet.
                  Run progress and QA results will appear here.
                </p>
              </div>
            </section>
            {slackFeed}
          </div>
          {brandOverview}
        </div>
      )}
    </div>
  );
}
