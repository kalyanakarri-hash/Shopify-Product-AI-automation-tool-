import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  FileSpreadsheet,
  ShieldCheck,
  Download,
  Settings,
  LogOut,
  Shield,
  LockKeyhole,
} from 'lucide-react';
import ViewBoundary from './components/ViewBoundary';
import {
  apiFetch,
  AuthUser,
  BrandSheetConfig,
  MasterSheetRow,
  PipelineRunRecord,
  QAReport,
  SlackNotificationRecord,
} from './lib/api';
import { useResource } from './lib/useResource';
import PipelineDashboard, { type SystemStatus } from './components/PipelineDashboard';

const MobileNavigation = lazy(() => import('./components/MobileNavigation'));
const Notifications = lazy(() => import('./components/Notifications'));
const ConnectionIssues = lazy(() => import('./components/ConnectionIssues'));
const narrow = window.matchMedia('(max-width: 1023px)');

const loadView = {
  sheet: () => import('./components/MasterSheetView'),
  qa: () => import('./components/QAExceptionsView'),
  export: () => import('./components/ExportPortalView'),
  settings: () => import('./components/SettingsView'),
  admin: () => import('./components/AdminAuditView'),
};
type TabId = 'dashboard' | keyof typeof loadView;
const MasterSheetView = lazy(loadView.sheet);
const QAExceptionsView = React.memo(lazy(loadView.qa));
const ExportPortalView = React.memo(lazy(loadView.export));
const SettingsView = React.memo(lazy(loadView.settings));
const AdminAuditView = React.memo(lazy(loadView.admin));
const noBrands: BrandSheetConfig[] = [];

export default function Workspace({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedQaSku, setSelectedQaSku] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<PipelineRunRecord | null>(null);
  const [running, setRunning] = useState(false);
  const [mobile, setMobile] = useState(narrow.matches);
  useEffect(() => {
    const resize = () => {
      setMobile(narrow.matches);
      if (!narrow.matches) setDrawerOpen(false);
    };
    narrow.addEventListener('change', resize);
    return () => narrow.removeEventListener('change', resize);
  }, []);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string }>();
  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  const system = useResource<SystemStatus>('/api/system/status');
  const sheets = useResource<{ rows: MasterSheetRow[]; brands: BrandSheetConfig[] }>('/api/sheet');
  const runs = useResource<{ runs: PipelineRunRecord[] }>('/api/pipeline/runs');
  const qa = useResource<{ reports: QAReport[] }>('/api/qa/reports');
  const messages = useResource<{ notifications: SlackNotificationRecord[] }>(
    '/api/slack/notifications',
  );
  const { data: status, refresh: refreshStatus } = system;
  const { data: sheet, refresh: refreshSheet } = sheets;
  const { data: history, refresh: refreshRuns } = runs;
  const { data: reports, refresh: refreshQa } = qa;
  const { data: slack, refresh: refreshSlack } = messages;
  const brands = status?.brands ?? sheet?.brands ?? noBrands;
  const blockedCount = useMemo(
    () => sheet?.rows.filter((r) => r.automationStatus === 'Not to take').length,
    [sheet],
  );
  const refreshAll = useCallback(async () => {
    await Promise.all([
      refreshStatus(),
      refreshSheet(),
      refreshRuns(),
      refreshQa(),
      refreshSlack(),
    ]);
  }, [refreshStatus, refreshSheet, refreshRuns, refreshQa, refreshSlack]);

  const runId = activeRun?.status === 'running' ? activeRun.id : null;
  const completedCount = activeRun?.results.length ?? 0;
  const onPollStart = React.useEffectEvent(() => completedCount);
  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    let polling = false;
    let lastCompleted = onPollStart();
    let lastSheetRefresh = 0;
    const timer = setInterval(async () => {
      if (polling) return;
      polling = true;
      try {
        const { run } = await apiFetch<{ run: PipelineRunRecord }>(`/api/pipeline/runs/${runId}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || run.id !== runId) return;
        setActiveRun(run);
        if (run.status !== 'running') {
          clearInterval(timer);
          setRunning(false);
          void refreshAll();
          if (run.status === 'completed') {
            const s = run.summary;
            showToast(
              'success',
              `Automation complete: ${s.imagesProcessed} image(s) processed, ${s.qaPassedAndWentLive} auto-published LIVE, ${s.qaRejectedNotToTake} blocked with QA reasons.`,
            );
          } else {
            showToast('error', run.progress?.currentStepLabel || 'Pipeline run failed');
          }
        } else if (run.results.length > lastCompleted && Date.now() - lastSheetRefresh > 20_000) {
          lastCompleted = run.results.length;
          lastSheetRefresh = Date.now();
          void refreshSheet();
        }
      } catch (error) {
        if (!controller.signal.aborted) console.error('Progress poll error:', error);
      } finally {
        polling = false;
      }
    }, 650);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [runId, refreshAll, refreshSheet, showToast]);

  const handleAttachRun = useCallback((run: PipelineRunRecord | null | undefined) => {
    if (!run) return;
    setActiveRun(run);
    setRunning(run.status === 'running');
  }, []);

  const handleRunPipeline = useCallback(
    async (options?: { skus?: string[]; brandId?: string; skipImageProcessing?: boolean }) => {
      setRunning(true);
      try {
        const res = await apiFetch<{ run: PipelineRunRecord }>('/api/pipeline/run', {
          method: 'POST',
          body: JSON.stringify({ ...(options || {}), async: true }),
        });
        setActiveRun(res.run);
        if (res.run.status !== 'running') {
          setRunning(false);
          await refreshAll();
        }
      } catch (err) {
        setRunning(false);
        showToast('error', err instanceof Error ? err.message : 'Pipeline execution failed');
      }
    },
    [refreshAll, showToast],
  );

  const runSku = useCallback(
    (sku: string) => handleRunPipeline({ skus: [sku] }),
    [handleRunPipeline],
  );

  async function handleToggleAutoPoll(enabled: boolean) {
    try {
      await apiFetch('/api/system/config', {
        method: 'PATCH',
        body: JSON.stringify({ autoPollEnabled: enabled }),
      });
      await refreshAll();
      showToast('success', `Auto-Poll scheduler ${enabled ? 'ENABLED' : 'PAUSED'}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to toggle auto-poll');
    }
  }

  async function handleResetDemo() {
    try {
      await apiFetch('/api/system/reset-demo', { method: 'POST' });
      await refreshAll();
      showToast('success', 'Demo master sheets and simulated Shopify catalog reset.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Reset failed');
    }
  }

  const handleInspectSkuQA = useCallback((sku: string) => {
    setSelectedQaSku(sku);
    setActiveTab('qa');
  }, []);

  const canOperate = user.role !== 'viewer';
  const canConfigure = user.role === 'admin' || user.role === 'developer';
  const navItems: Array<{
    id: TabId;
    label: string;
    icon: typeof Activity;
    badge?: number | string;
  }> = [
    { id: 'dashboard', label: 'Automation Center', icon: Activity },
    {
      id: 'sheet',
      label: brands.length ? `${brands.length} Brand Sheets` : 'Brand Sheets',
      icon: FileSpreadsheet,
    },
    { id: 'qa', label: 'AI QA & Exceptions', icon: ShieldCheck, badge: blockedCount || undefined },
    { id: 'export', label: 'Exporter', icon: Download },
    { id: 'settings', label: 'Store & Sheet Setup', icon: Settings },
    ...(canOperate ? [{ id: 'admin' as TabId, label: 'Admin & Audit Log', icon: Shield }] : []),
  ];

  const navigation = (
    <div className="rail">
      <div className="identity">
        <span className="brand-mark">VIP</span> Shopify Ops
      </div>
      <nav aria-label="Workspace">
        {navItems.map(({ id, label, icon: Icon, badge }) => {
          const preload = () => {
            if (id !== 'dashboard') void loadView[id]().catch(() => {});
          };
          return (
            <button
              key={id}
              aria-current={activeTab === id ? 'page' : undefined}
              onMouseEnter={preload}
              onFocus={preload}
              onClick={() => {
                setActiveTab(id);
                setDrawerOpen(false);
              }}
            >
              <Icon size={17} /> {label}
              {badge !== undefined && <span className="nav-count">{badge}</span>}
            </button>
          );
        })}
      </nav>
      <div className="account">
        <strong>{user.name}</strong>
        <span>{user.role}</span>
        <button onClick={onLogout}>
          <LogOut size={16} /> Sign Out
        </button>
      </div>
    </div>
  );
  const required = {
    dashboard: [system], settings: [system], sheet: [sheets], qa: [qa, sheets], export: [], admin: [],
  }[activeTab];
  const waiting = required.some(source => !source.data);
  const unavailable = required.some(source => !source.data && source.issue);
  const viewName = navItems.find(item => item.id === activeTab)?.label;
  const loading = (
    <div role="status" className="panel muted">
      {unavailable ? `${viewName} is unavailable.` : `Loading ${viewName}…`}
    </div>
  );
  const issues = Object.entries({
    'Store status': system,
    'Brand sheets': sheets,
    'Run history': runs,
    'QA reports': qa,
    'Slack notifications': messages,
  }).flatMap(([name, source]) =>
    source.issue ? [{ ...source.issue, name, stale: Boolean(source.data) }] : [],
  );
  return (
    <div className="workspace">
      <aside className="desktop-rail">{navigation}</aside>
      <main className="workspace-main">
        <div className="context-bar">
          {mobile && (
            <Suspense fallback={<span className="mobile-toggle">…</span>}>
              <MobileNavigation {...{ navigation, drawerOpen, setDrawerOpen }} />
            </Suspense>
          )}
          <span className="environment" data-mode={status?.integrations.mode}>
            {!status
              ? system.issue ? 'Mode unavailable' : 'Checking mode…'
              : status.integrations.mode === 'live'
                ? 'Live production'
                : 'Simulation sandbox'}
          </span>
          <span className="stock">
            <LockKeyhole size={13} /> <span className="hidden sm:inline">Unicommerce</span> Stock
            read-only
          </span>
          <span className="ml-auto truncate hidden sm:block">{user.name}</span>
        </div>
        {issues.length > 0 && (
          <Suspense fallback={null}>
            <ConnectionIssues issues={issues} />
          </Suspense>
        )}
        <ViewBoundary key={activeTab}>
          <Suspense fallback={loading}>
            {waiting && loading}
            {activeTab === 'dashboard' && status && (
              <PipelineDashboard
                status={status}
                brands={brands}
                runs={history?.runs}
                activeRun={activeRun}
                notifications={slack?.notifications}
                running={running}
                canRun={canOperate}
                onRunPipeline={(brandId, skipImageProcessing) =>
                  handleRunPipeline({
                    ...(brandId ? { brandId } : {}),
                    skipImageProcessing,
                  })
                }
                onToggleAutoPoll={handleToggleAutoPoll}
                onResetDemo={handleResetDemo}
                onInspectSkuQA={handleInspectSkuQA}
                onDismissActiveRun={() => setActiveRun(null)}
              />
            )}

            {activeTab === 'sheet' && sheet && (
              <MasterSheetView
                rows={sheet.rows}
                brands={brands}
                activeRun={activeRun}
                running={running}
                canEdit={canOperate}
                onRefresh={refreshAll}
                onAttachRun={handleAttachRun}
                onRunSingleSku={runSku}
                onRunBrand={(brandId) => handleRunPipeline({ brandId })}
                onInspectSkuQA={handleInspectSkuQA}
                onOpenSettings={() => setActiveTab('settings')}
                onDismissActiveRun={() => setActiveRun(null)}
              />
            )}

            {activeTab === 'qa' && reports && sheet && (
              <QAExceptionsView
                reports={reports.reports}
                sheetRows={sheet.rows}
                initialSelectedSku={selectedQaSku}
                canEdit={canOperate}
                onRefresh={refreshAll}
                onRunSingleSku={runSku}
              />
            )}

            {activeTab === 'export' && <ExportPortalView />}

            {activeTab === 'settings' && status && (
              <SettingsView
                integrations={status.integrations}
                brands={brands}
                imageConfig={status.imageConfig}
                qaConfig={status.qaConfig}
                canEdit={canConfigure}
                onSaved={refreshAll}
              />
            )}

            {activeTab === 'admin' && canOperate && (
              <AdminAuditView currentUser={user} brands={brands} onNotify={showToast} />
            )}
          </Suspense>
        </ViewBoundary>
        {notice && (
          <Suspense fallback={<p role="status">{notice.text}</p>}>
            <Notifications notice={notice} />
          </Suspense>
        )}
      </main>
    </div>
  );
}
