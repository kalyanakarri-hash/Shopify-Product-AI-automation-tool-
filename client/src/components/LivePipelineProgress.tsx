import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import React from 'react';
import {
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Rocket,
  ShieldCheck,
  Store,
  Upload as UploadIcon,
  XCircle,
} from 'lucide-react';
import { PipelineProgressStepId, PipelineRunRecord } from '../lib/api';

interface ImportProgressState {
  active: boolean;
  fileName: string;
  stage: 'uploading' | 'parsing' | 'done' | 'error';
  percent: number;
  message: string;
}

interface Props {
  activeRun: PipelineRunRecord | null;
  running: boolean;
  importProgress?: ImportProgressState | null;
  onInspectQA?: (sku: string) => void;
  onDownloadUpdatedSheet?: () => void;
  onDismissCompleted?: () => void;
  onDismissImport?: () => void;
}

const STEPS: Array<{
  id: PipelineProgressStepId;
  shortLabel: string;
  subLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'sheet_read',
    shortLabel: '1. Read Sheet',
    subLabel: 'Queue & Unicommerce check',
    icon: FileSpreadsheet,
  },
  {
    id: 'image_automation',
    shortLabel: '2. Images & Alt Text',
    subLabel: '1920×2400 WebP + SEO',
    icon: ImageIcon,
  },
  {
    id: 'shopify_push',
    shortLabel: '3. Shopify Draft',
    subLabel: 'Push media + metafields',
    icon: Store,
  },
  {
    id: 'automated_qa',
    shortLabel: '4. Automated AI QA',
    subLabel: 'Content, Price & URL check',
    icon: ShieldCheck,
  },
  {
    id: 'go_live',
    shortLabel: '5. Go-Live / Report',
    subLabel: 'Publish or log Reason',
    icon: Rocket,
  },
];

export type { ImportProgressState };

export default function LivePipelineProgress({
  activeRun,
  running,
  importProgress,
  onInspectQA,
  onDownloadUpdatedSheet,
  onDismissCompleted,
  onDismissImport,
}: Props) {
  const isRunning = running || activeRun?.status === 'running';
  const isCompleted = !isRunning && activeRun?.status === 'completed';
  const isFailed = !isRunning && activeRun?.status === 'failed';
  const showRunProgress = isRunning || isCompleted || isFailed;
  const showImportProgress = Boolean(importProgress && !showRunProgress);

  // NEVER show a static/dummy progress bar when idle!
  if (!showRunProgress && !showImportProgress) {
    return null;
  }

  // Case 1: Live Spreadsheet Import Progress (only when user clicks Import CSV/XLSX)
  if (showImportProgress && importProgress) {
    const isErr = importProgress.stage === 'error';
    const isDone = importProgress.stage === 'done';
    return (
      <div
        className={`rounded-2xl border shadow-sm p-4 transition-all ${
          isErr
            ? 'bg-rose-50 border-rose-300'
            : isDone
              ? 'bg-emerald-50/80 border-emerald-300'
              : 'bg-indigo-50/80 border-indigo-300'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white ${
                isErr ? 'bg-rose-600' : isDone ? 'bg-emerald-600' : 'bg-indigo-600'
              }`}
            >
              {isErr ? (
                <XCircle className="w-4 h-4" />
              ) : isDone ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <UploadIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{importProgress.fileName}</span>
              </div>
              <div className="text-xs text-slate-600 mt-0.5">{importProgress.message}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-sm font-extrabold font-mono text-indigo-700">
              {importProgress.percent}%
            </span>
            {(isDone || isErr) && onDismissImport && (
              <button
                aria-label="Dismiss import"
                onClick={onDismissImport}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </div>
        <Progress value={importProgress.percent} aria-label="Sheet import" className="run-progress">
          <ProgressTrack className="mt-3 w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <ProgressIndicator
              className={`h-full rounded-full transition-all duration-300 ${
                isErr ? 'bg-rose-500' : isDone ? 'bg-emerald-500' : 'bg-indigo-600 animate-pulse'
              }`}
              style={{ width: `${Math.max(8, importProgress.percent)}%` }}
            />
          </ProgressTrack>
        </Progress>
      </div>
    );
  }

  // Case 2: Live Pipeline Execution Progress (only while Running or right after Completion/Failure)
  const progress = activeRun?.progress;
  const percent = isRunning
    ? (progress?.percent ?? 8)
    : isCompleted
      ? 100
      : (progress?.percent ?? 50);
  const recentLogs = (activeRun?.logs || []).slice(-4);

  return (
    <div
      className={`rounded-2xl border shadow-sm p-5 transition-all ${
        isRunning
          ? 'bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/70 border-indigo-300'
          : isCompleted
            ? 'bg-gradient-to-br from-emerald-50/70 via-white to-white border-emerald-300'
            : 'bg-rose-50/70 border-rose-300'
      }`}
    >
      {/* Top Row: Live Status + Real Percentage */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white ${
              isRunning ? 'bg-indigo-600' : isCompleted ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            {isRunning ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isCompleted ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <XCircle className="w-5 h-5" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-slate-900">
                {isRunning
                  ? progress?.currentStepLabel || 'Running AI Product Automation Pipeline...'
                  : isCompleted && activeRun
                    ? `Automation Complete — ${activeRun.summary.qaPassedAndWentLive} GO live • ${activeRun.summary.qaRejectedNotToTake} Blocked (Not to take)`
                    : `Automation Stopped — ${progress?.currentStepLabel || 'See error logs below'}`}
              </h2>
              {isRunning && progress?.currentSku && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-mono font-bold">
                  SKU {progress.currentSkuIndex}/{progress.totalSkus}: {progress.currentSku}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {isRunning
                ? progress?.currentSkuTitle
                  ? `Processing now: ${progress.currentSkuTitle}`
                  : 'Executing live steps against Shopify...'
                : isCompleted && activeRun
                  ? `Processed ${activeRun.summary.imagesProcessed} image(s), pushed ${activeRun.summary.pushedDrafts} Draft(s), ${activeRun.summary.qaPassedAndWentLive} auto-published LIVE.`
                  : 'Check the log details below and retry.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-lg font-extrabold font-mono text-indigo-700">{percent}%</span>
          {isCompleted && onDownloadUpdatedSheet && (
            <button
              onClick={onDownloadUpdatedSheet}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Updated Sheet (.xlsx)
            </button>
          )}
          {!isRunning && onDismissCompleted && (
            <button
              onClick={onDismissCompleted}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      {/* Real-Time Progress Bar */}
      <Progress value={percent} aria-label="Automation pipeline" className="run-progress">
        <ProgressTrack className="mt-4 w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
          <ProgressIndicator
            className={`h-full rounded-full transition-all duration-500 ${
              isFailed
                ? 'bg-rose-500'
                : isCompleted
                  ? 'bg-emerald-500'
                  : 'bg-indigo-600 animate-pulse'
            }`}
            style={{ width: `${Math.max(6, percent)}%` }}
          />
        </ProgressTrack>
      </Progress>

      {/* 5-Step Live Stepper */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {STEPS.map((step) => {
          const Icon = step.icon;
          const state = progress?.stepStates?.[step.id] || (isCompleted ? 'done' : 'pending');

          const cardClass =
            state === 'done'
              ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
              : state === 'active'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm ring-2 ring-indigo-300'
                : state === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-white/80 border-slate-200 text-slate-500';

          return (
            <div
              key={step.id}
              className={`rounded-xl border px-3 py-2.5 transition-all ${cardClass}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold truncate">
                  {state === 'active' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : state === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : state === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  ) : (
                    <Icon className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  )}
                  {step.shortLabel}
                </span>
                {state === 'pending' && <Circle className="w-2.5 h-2.5 opacity-40 shrink-0" />}
              </div>
              <div
                className={`text-[11px] mt-1 truncate ${
                  state === 'active'
                    ? 'text-indigo-100'
                    : state === 'done'
                      ? 'text-emerald-700'
                      : 'text-slate-400'
                }`}
              >
                {step.subLabel}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Step Log Feed while Running */}
      {isRunning && recentLogs.length > 0 && (
        <div className="mt-4 bg-slate-950 text-slate-200 rounded-xl p-3 font-mono text-[11px] space-y-1">
          {recentLogs.map((entry, idx) => (
            <div key={`${entry.timestamp}-${idx}`} className="flex items-start gap-2">
              <span className="text-slate-500 shrink-0">
                {new Date(entry.timestamp).toLocaleTimeString()}
              </span>
              {entry.sku && (
                <span className="text-indigo-300 font-bold shrink-0">[{entry.sku}]</span>
              )}
              <span
                className={
                  entry.level === 'error'
                    ? 'text-rose-300'
                    : entry.level === 'warn'
                      ? 'text-amber-300'
                      : entry.level === 'success'
                        ? 'text-emerald-300'
                        : 'text-slate-200'
                }
              >
                {entry.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Real Per-SKU Results Strip */}
      {activeRun && activeRun.results.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Processed SKUs ({activeRun.results.length}
            {progress?.totalSkus ? ` / ${progress.totalSkus}` : ''})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {activeRun.results.map((res) => {
              const live = res.finalStatus === 'GO live';
              return (
                <div
                  key={`${res.brandId}-${res.sku}-${res.rowNumber}`}
                  className={`rounded-xl border px-3 py-2 text-xs flex items-start justify-between gap-2 ${
                    live ? 'bg-emerald-50/80 border-emerald-200' : 'bg-rose-50/80 border-rose-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-slate-900">{res.sku}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          live ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                        }`}
                      >
                        {res.finalStatus}
                      </span>
                      {res.qaReport && (
                        <span className="text-[10px] font-semibold text-slate-500">
                          QA {res.qaReport.score}/100
                        </span>
                      )}
                    </div>
                    {live && res.productUrl ? (
                      <a
                        href={res.productUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline mt-1 truncate max-w-full"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{res.productUrl}</span>
                      </a>
                    ) : (
                      <div className="text-[11px] text-rose-800 mt-1 line-clamp-2">
                        {res.reason || 'Blocked by Automated QA'}
                      </div>
                    )}
                  </div>
                  {onInspectQA && (
                    <button
                      onClick={() => onInspectQA(res.sku)}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      QA Report
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
