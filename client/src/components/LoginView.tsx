import React, { useState } from 'react';
import { ShieldCheck, Sparkles, Lock, ArrowRight } from 'lucide-react';
import { apiFetch, AuthUser, setStoredToken } from '../lib/api';

const PRESET_ACCOUNTS = [
  { label: 'Admin', email: 'admin@storeops.local', pass: 'admin123', desc: 'Full Pipeline, QA, Config & Exports' },
  { label: 'Project Manager (Ops)', email: 'ops@storeops.local', pass: 'ops123', desc: 'Master Sheet, Run Pipeline & Exports' },
  { label: 'Shopify Dev', email: 'dev@storeops.local', pass: 'dev123', desc: 'Format Verification, Pipeline & Settings' },
  { label: 'Export Viewer', email: 'viewer@storeops.local', pass: 'viewer123', desc: 'Read-Only Export Portal & Reports' },
];

export default function LoginView({ onLogin }: { onLogin: (user: AuthUser) => void }) {
  const [email, setEmail] = useState('admin@storeops.local');
  const [password, setPassword] = useState('admin123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl grid md:grid-cols-5 bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/80">
        {/* Left Brand Panel */}
        <div className="md:col-span-2 bg-slate-950 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              Zero-Manual-QA AI Pipeline
            </div>
            <h1 className="text-2xl font-bold tracking-tight leading-snug">
              Shopify AI Catalog Automation & Export Portal
            </h1>
            <p className="text-slate-400 text-sm mt-3 leading-relaxed">
              Automated Google Drive / OneDrive image processing, Claude AI Shopify draft upload,
              automated Sheet-vs-Shopify content & pricing QA, instant Go-Live publishing, and
              self-hosted Matrixify-free data exports.
            </p>
          </div>

          <div className="mt-8 space-y-3 text-xs text-slate-300 border-t border-slate-800 pt-5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Unicommerce Boundary Enforced:</strong> Zero stock
                mutations during upload; stock is strictly read-only in Exports.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white">Role-Based Portal Access:</strong> Team members export
                reports & inspect QA without needing Shopify Admin logins.
              </span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="md:col-span-3 p-8 flex flex-col justify-center">
          <h2 className="text-xl font-bold text-slate-900">Sign in to Operations Portal</h2>
          <p className="text-sm text-slate-500 mt-1">
            Use your internal team role credentials or select a quick-fill account below.
          </p>

          <div className="grid grid-cols-2 gap-2 mt-5">
            {PRESET_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className={`text-left p-2.5 rounded-lg border text-xs transition ${
                  email === acc.email
                    ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <div className="font-semibold">{acc.label}</div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">{acc.desc}</div>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-sm py-2.5 px-4 rounded-lg transition cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Access Portal'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
