import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { Input } from '@ui-sdk/react/input';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Search,
  Download,
  RefreshCw,
  UserPlus,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Users,
} from 'lucide-react';
import {
  AdminUserRecord,
  apiFetch,
  AuditLogEntry,
  AuthUser,
  BrandSheetConfig,
  downloadBlob,
  UserRole,
} from '../lib/api';

interface AdminAuditViewProps {
  currentUser: AuthUser;
  brands: BrandSheetConfig[];
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const CATEGORY_TABS = [
  { id: 'uploads', label: 'Sheet Uploads & Edits' },
  { id: 'all', label: 'All Activity' },
  { id: 'pipeline', label: 'Pipeline & Sync' },
  { id: 'exports', label: 'Exports' },
  { id: 'auth', label: 'Auth & Security' },
  { id: 'admin', label: 'Admin Changes' },
];

export default function AdminAuditView({ currentUser, brands, onNotify }: AdminAuditViewProps) {
  const isAdmin = currentUser.role === 'admin';
  const [subTab, setSubTab] = useState<'audit' | 'users' | 'password'>('audit');

  // Audit Log state
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);
  const [category, setCategory] = useState('uploads');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Admin Users state
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [securityMeta, setSecurityMeta] = useState<{
    usingDefaultJwtSecret: boolean;
    mode: string;
    tokenExpiry: string;
    rateLimitWindowMinutes: number;
    rateLimitMaxAttempts: number;
  } | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('ops');
  const [newPassword, setNewPassword] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Own Password state
  const [currentPw, setCurrentPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const [revision, setRevision] = useState(0);
  const loadAuditLogs = () => setRevision((value) => value + 1);
  const previousQuery = useRef<{ category: string; brandFilter: string; revision: number } | null>(
    null,
  );

  useEffect(() => {
    const prev = previousQuery.current;
    const typing =
      prev?.category === category && prev.brandFilter === brandFilter && prev.revision === revision;
    previousQuery.current = { category, brandFilter, revision };
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        setLoadingLogs(true);
        try {
          const params = new URLSearchParams();
          if (category !== 'all') params.set('category', category);
          if (brandFilter !== 'ALL') params.set('brandId', brandFilter);
          if (search.trim()) params.set('search', search.trim());
          params.set('limit', '250');

          const data = await apiFetch<{ total: number; logs: AuditLogEntry[] }>(
            `/api/audit-logs?${params.toString()}`,
            { signal },
          );
          if (signal.aborted) return;
          setLogs(data.logs);
          setTotalLogs(data.total);
        } catch (err) {
          if (!signal.aborted)
            onNotify('error', err instanceof Error ? err.message : 'Failed to load audit logs');
        } finally {
          if (!signal.aborted) setLoadingLogs(false);
        }
      },
      typing ? 220 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [category, brandFilter, search, onNotify, revision]);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch<{ users: AdminUserRecord[]; security: any }>('/api/admin/users');
      setUsers(data.users);
      setSecurityMeta(data.security);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load users');
    }
  }, [isAdmin, onNotify]);

  useEffect(() => {
    if (isAdmin && subTab === 'users') {
      loadUsers();
    }
  }, [isAdmin, subTab, loadUsers]);

  async function handleExportAudit() {
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (brandFilter !== 'ALL') params.set('brandId', brandFilter);
      if (search.trim()) params.set('search', search.trim());
      await downloadBlob(`/api/audit-logs/export?${params.toString()}`, {}, 'audit-log.xlsx');
      onNotify('success', 'Audit log exported to Excel.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Export failed');
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await apiFetch<{ users: AdminUserRecord[] }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          role: newRole,
          password: newPassword,
        }),
      });
      setUsers(res.users);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      onNotify('success', `User ${newEmail} created.`);
      loadAuditLogs();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleUpdateUser(
    userId: string,
    patch: { role?: UserRole; active?: boolean; newPassword?: string },
  ) {
    try {
      const res = await apiFetch<{ users: AdminUserRecord[] }>(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUsers(res.users);
      setResetTargetId(null);
      setResetPasswordVal('');
      onNotify('success', 'User account updated.');
      loadAuditLogs();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update user');
    }
  }

  async function handleChangeOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    setChangingPw(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currentPw, newPassword: nextPw }),
      });
      setCurrentPw('');
      setNextPw('');
      onNotify('success', 'Your password has been updated.');
      loadAuditLogs();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Password change failed');
    } finally {
      setChangingPw(false);
    }
  }

  return (
    <Tabs
      className="view admin-view"
      value={subTab}
      activation="manual"
      onValueChange={(value) => setSubTab(value as typeof subTab)}
    >
      <div className="page-head">
        <div>
          <h1>Admin &amp; Audit Log</h1>
          <p>Review activity, export audit records and manage account access.</p>
        </div>
        <TabsList aria-label="Administration">
          <TabsTab value="audit">Audit Log ({totalLogs})</TabsTab>
          {isAdmin && (
            <TabsTab value="users">
              <Users size={15} /> Users &amp; Security
            </TabsTab>
          )}
          <TabsTab value="password">
            <KeyRound size={15} /> My Password
          </TabsTab>
        </TabsList>
      </div>
      <TabsPanel value="audit">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_TABS.map((t) => (
                  <button
                    key={t.id}
                    aria-pressed={category === t.id}
                    onClick={() => setCategory(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      category === t.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={loadAuditLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  onClick={handleExportAudit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Audit (.xlsx)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <div className="relative flex-1 min-w-[195px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  aria-label="Search audit log"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by uploader name, email, filename, SKU, or brand..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <select
                aria-label="Audit brand"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white font-medium text-slate-700"
              >
                <option value="ALL">All Brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 uppercase text-[11px]">
                  <th className="py-3 px-4 font-semibold">Timestamp</th>
                  <th className="py-3 px-4 font-semibold">Uploaded By / User</th>
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold">Brand & File</th>
                  <th className="py-3 px-4 font-semibold">Details</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No audit events recorded for this filter yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const sampleSkus = Array.isArray(log.details?.sampleSkus)
                      ? (log.details?.sampleSkus as string[])
                      : [];
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/80 align-top">
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleString()}
                          {log.ipAddress && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              IP: {log.ipAddress}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{log.userName}</div>
                          <div className="text-[11px] text-slate-500">{log.userEmail}</div>
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold uppercase">
                            {log.userRole}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              log.action === 'SHEET_IMPORT'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : log.action === 'AUTH_LOGIN_FAILED'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {log.action === 'SHEET_IMPORT' && (
                              <FileSpreadsheet className="w-3 h-3" />
                            )}
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {log.brandName && (
                            <div className="font-semibold text-slate-800">{log.brandName}</div>
                          )}
                          {log.filename && (
                            <div className="text-[11px] text-indigo-700 font-medium break-all">
                              {log.filename}
                            </div>
                          )}
                          {typeof log.rowCount === 'number' && (
                            <div className="text-[11px] text-slate-500">{log.rowCount} row(s)</div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <div className="text-slate-700">{log.summary}</div>
                          {sampleSkus.length > 0 && (
                            <div className="mt-1 text-[11px] text-slate-500 font-mono">
                              SKUs: {sampleSkus.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {log.status === 'success' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Success
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                              <XCircle className="w-3.5 h-3.5" />
                              Failed
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </TabsPanel>

      {isAdmin && (
        <TabsPanel value="users">
          <div className="space-y-6">
            {securityMeta && (
              <div
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                  securityMeta.usingDefaultJwtSecret
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <div>
                    <strong>Security Posture:</strong>{' '}
                    {securityMeta.usingDefaultJwtSecret
                      ? 'Set a strong JWT_SECRET in .env before deploying to production.'
                      : 'Custom JWT_SECRET configured.'}{' '}
                    Login brute-force limit: {securityMeta.rateLimitMaxAttempts} attempts /{' '}
                    {securityMeta.rateLimitWindowMinutes} min. Session TTL:{' '}
                    {securityMeta.tokenExpiry}.
                  </div>
                </div>
              </div>
            )}

            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 font-bold text-slate-900 text-sm">
                  Team Accounts ({users.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <div
                      key={u.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          {u.name}
                          {!u.active && (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              DISABLED
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500">{u.email}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Last login:{' '}
                          {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          disabled={u.id === currentUser.id}
                          onChange={(e) =>
                            handleUpdateUser(u.id, { role: e.target.value as UserRole })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                        >
                          <option value="admin">admin</option>
                          <option value="ops">ops</option>
                          <option value="developer">developer</option>
                          <option value="viewer">viewer</option>
                        </select>

                        <button
                          type="button"
                          disabled={u.id === currentUser.id}
                          onClick={() => handleUpdateUser(u.id, { active: !u.active })}
                          className={`px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer disabled:opacity-40 ${
                            u.active
                              ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {u.active ? 'Disable' : 'Enable'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(resetTargetId === u.id ? null : u.id);
                            setResetPasswordVal('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                        >
                          Reset PW
                        </button>
                      </div>

                      {resetTargetId === u.id && (
                        <div className="w-full flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          <input
                            type="password"
                            aria-label={`New password for ${u.name}`}
                            value={resetPasswordVal}
                            onChange={(e) => setResetPasswordVal(e.target.value)}
                            placeholder="New password (min 8 chars)"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateUser(u.id, { newPassword: resetPasswordVal })
                            }
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                          >
                            Save Password
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 h-fit">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-4">
                  <UserPlus className="w-4 h-4 text-indigo-600" />
                  Add Team Member
                </h3>
                <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
                  <div>
                    <label htmlFor="account-1" className="block font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      id="account-1"
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="account-2" className="block font-semibold text-slate-700 mb-1">
                      Work Email
                    </label>
                    <input
                      id="account-2"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="priya@company.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="account-3" className="block font-semibold text-slate-700 mb-1">
                      Role
                    </label>
                    <select
                      id="account-3"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="ops">ops (Upload Sheets & Run Pipeline)</option>
                      <option value="developer">developer (Config & Pipeline)</option>
                      <option value="viewer">viewer (Read-Only Exports)</option>
                      <option value="admin">admin (Full Security & Admin)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="account-4" className="block font-semibold text-slate-700 mb-1">
                      Initial Password (min 8 chars)
                    </label>
                    <input
                      id="account-4"
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {creatingUser ? 'Creating...' : 'Create Account'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </TabsPanel>
      )}

      <TabsPanel value="password">
        <div className="max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h3 className="font-bold text-slate-900 text-sm mb-1">Change Your Password</h3>
          <p className="text-xs text-slate-500 mb-4">
            Signed in as <strong>{currentUser.email}</strong> ({currentUser.role})
          </p>
          <form onSubmit={handleChangeOwnPassword} className="space-y-3 text-xs">
            <div>
              <label htmlFor="account-5" className="block font-semibold text-slate-700 mb-1">
                Current Password
              </label>
              <input
                id="account-5"
                type="password"
                required
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label htmlFor="account-6" className="block font-semibold text-slate-700 mb-1">
                New Password (min 8 characters)
              </label>
              <input
                id="account-6"
                type="password"
                required
                minLength={8}
                value={nextPw}
                onChange={(e) => setNextPw(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <button
              type="submit"
              disabled={changingPw}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              {changingPw ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </TabsPanel>
    </Tabs>
  );
}
