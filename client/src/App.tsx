import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  FileSpreadsheet,
  ShieldCheck,
  Download,
  Settings,
  LogOut,
  Sparkles,
  Shield,
} from 'lucide-react';
import {
  apiFetch,
  AuthUser,
  BrandSheetConfig,
  getStoredToken,
  ImageConfig,
  MasterSheetRow,
  PipelineRunRecord,
  QAConfig,
  QAReport,
  setStoredToken,
  SlackNotificationRecord,
} from './lib/api';
import LoginView from './components/LoginView';
import PipelineDashboard from './components/PipelineDashboard';
import MasterSheetView from './components/MasterSheetView';
import QAExceptionsView from './components/QAExceptionsView';
import ExportPortalView from './components/ExportPortalView';
import SettingsView from './components/SettingsView';
import AdminAuditView from './components/AdminAuditView';

type TabId = 'dashboard' | 'sheet' | 'qa' | 'export' | 'settings' | 'admin';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [selectedQaSku, setSelectedQaSku] = useState<string | null>(null);

  const [status, setStatus] = useState<any>(null);
  const [brands, setBrands] = useState<BrandSheetConfig[]>([]);
  const [sheetRows, setSheetRows] = useState<MasterSheetRow[]>([]);
  const [runs, setRuns] = useState<PipelineRunRecord[]>([]);
  const [activeRun, setActiveRun] = useState<PipelineRunRecord | null>(null);
  const [qaReports, setQaReports] = useState<QAReport[]>([]);
  const [notifications, setNotifications] = useState<SlackNotificationRecord[]>([]);
  const [running, setRunning] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const refreshAll = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const [sysData, sheetData, runsData, qaData, slackData] = await Promise.all([
        apiFetch<any>('/api/system/status'),
        apiFetch<{ rows: MasterSheetRow[]; brands: BrandSheetConfig[] }>('/api/sheet'),
        apiFetch<{ runs: PipelineRunRecord[] }>('/api/pipeline/runs'),
        apiFetch<{ reports: QAReport[] }>('/api/qa/reports'),
        apiFetch<{ notifications: SlackNotificationRecord[] }>('/api/slack/notifications'),
      ]);
      setStatus(sysData);
      setBrands(sysData.brands || sheetData.brands || []);
      setSheetRows(sheetData.rows);
      setRuns(runsData.runs);
      setQaReports(qaData.reports);
      setNotifications(slackData.notifications);
    } catch (err) {
      console.error('Refresh error:', err);
    }
  }, []);

  useEffect(() => {
    async function verifySession() {
      if (!getStoredToken()) {
        setAuthChecked(true);
        return;
      }
      try {
        const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
        setUser(res.user);
      } catch {
        setStoredToken(null);
      } finally {
        setAuthChecked(true);
      }
    }
    verifySession();
  }, []);

  useEffect(() => {
    if (user) {
      refreshAll();
    }
  }, [user, refreshAll]);

  // Live 650ms polling while a pipeline run is executing so progress bar, step logs & sheet rows update in real time
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'running') return;
    let cancelled = false;
    let lastCompletedSkus = activeRun.results.length;
    // Re-reading the sheet reads every brand tab from Google (60 reads/min limit), so during a
    // run refresh the rows at most every 20s, not after every SKU.
    let lastSheetRefresh = 0;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ run: PipelineRunRecord }>(`/api/pipeline/runs/${activeRun.id}`);
        if (cancelled) return;
        setActiveRun(res.run);
        if (res.run.results.length > lastCompletedSkus && Date.now() - lastSheetRefresh > 20_000) {
          lastCompletedSkus = res.run.results.length;
          lastSheetRefresh = Date.now();
          // Refresh sheet rows live as each SKU finishes (Draft -> GO live / Not to take)
          apiFetch<{ rows: MasterSheetRow[] }>('/api/sheet')
            .then((s) => {
              if (!cancelled) setSheetRows(s.rows);
            })
            .catch(() => {});
        }
        if (res.run.status !== 'running') {
          setRunning(false);
          clearInterval(timer);
          await refreshAll();
          if (res.run.status === 'completed') {
            const s = res.run.summary;
            showToast(
              'success',
              `Automation complete: ${s.imagesProcessed} image(s) processed, ${s.qaPassedAndWentLive} auto-published LIVE, ${s.qaRejectedNotToTake} blocked with QA reasons.`
            );
          } else {
            showToast('error', res.run.progress?.currentStepLabel || 'Pipeline run failed');
          }
        }
      } catch (err) {
        console.error('Progress poll error:', err);
      }
    }, 650);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeRun?.id, activeRun?.status, refreshAll]);

  function handleAttachRun(run: PipelineRunRecord | null | undefined) {
    if (!run) return;
    setActiveRun(run);
    setRunning(run.status === 'running');
  }

  async function handleRunPipeline(options?: {
    skus?: string[];
    brandId?: string;
    skipImageProcessing?: boolean;
  }) {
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
  }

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
      showToast('success', 'Demo 5-Brand Master Sheets and simulated Shopify catalog reset.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Reset failed');
    }
  }

  function handleInspectSkuQA(sku: string) {
    setSelectedQaSku(sku);
    setActiveTab('qa');
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white text-sm">
        Initializing Shopify Automation Portal...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={(u) => setUser(u)} />;
  }

  const canOperate = user.role !== 'viewer';
  const canConfigure = user.role === 'admin' || user.role === 'developer';
  const blockedCount = sheetRows.filter((r) => r.automationStatus === 'Not to take').length;

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<any>;
    badge?: number | string;
  }> = [
    { id: 'dashboard', label: 'Automation Center', icon: Activity },
    { id: 'sheet', label: `${brands.length || 6} Brand Sheets`, icon: FileSpreadsheet, badge: `${brands.length || 6}B` },
    { id: 'qa', label: 'AI QA & Exceptions', icon: ShieldCheck, badge: blockedCount || undefined },
    { id: 'export', label: 'Exporter', icon: Download },
    { id: 'settings', label: 'Store & Sheet Setup', icon: Settings },
    ...(canOperate
      ? [{ id: 'admin' as TabId, label: 'Admin & Audit Log', icon: Shield }]
      : []),
  ];

  return (
    <div className="min-h-screen flex bg-slate-100/80">
      <aside className="w-64 bg-slate-950 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            Shopify AI Ops
          </div>
          <div className="text-sm font-bold text-white mt-1 leading-snug">
            {brands.length || 6}-Brand Catalog & Export Portal
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.id === 'qa'
                        ? 'bg-rose-500/20 text-rose-300'
                        : active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs">
          <div className="font-semibold text-white">{user.name}</div>
          <div className="text-slate-400 text-[11px] uppercase tracking-wide mt-0.5">
            Role: {user.role}
          </div>
          <button
            onClick={handleLogout}
            className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        {toast && (
          <div
            className={`mb-5 px-4 py-3 rounded-xl text-xs font-semibold border shadow-sm ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {toast.text}
          </div>
        )}

        <div className="max-w-7xl mx-auto">
          {activeTab === 'dashboard' && (
            <PipelineDashboard
              status={status}
              brands={brands}
              runs={runs}
              activeRun={activeRun}
              notifications={notifications}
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

          {activeTab === 'sheet' && (
            <MasterSheetView
              rows={sheetRows}
              brands={brands}
              activeRun={activeRun}
              running={running}
              canEdit={canOperate}
              onRefresh={refreshAll}
              onAttachRun={handleAttachRun}
              onRunSingleSku={(sku) => handleRunPipeline({ skus: [sku] })}
              onRunBrand={(brandId) => handleRunPipeline({ brandId })}
              onInspectSkuQA={handleInspectSkuQA}
              onOpenSettings={() => setActiveTab('settings')}
              onDismissActiveRun={() => setActiveRun(null)}
            />
          )}

          {activeTab === 'qa' && (
            <QAExceptionsView
              reports={qaReports}
              sheetRows={sheetRows}
              initialSelectedSku={selectedQaSku}
              canEdit={canOperate}
              onRefresh={refreshAll}
              onRunSingleSku={(sku) => handleRunPipeline({ skus: [sku] })}
            />
          )}

          {activeTab === 'export' && <ExportPortalView />}

          {activeTab === 'settings' && status && (
            <SettingsView
              integrations={status.integrations}
              brands={brands}
              imageConfig={status.imageConfig as ImageConfig}
              qaConfig={status.qaConfig as QAConfig}
              canEdit={canConfigure}
              onSaved={refreshAll}
            />
          )}

          {activeTab === 'admin' && canOperate && (
            <AdminAuditView
              currentUser={user}
              brands={brands}
              onNotify={showToast}
            />
          )}
        </div>
      </main>
    </div>
  );
}
