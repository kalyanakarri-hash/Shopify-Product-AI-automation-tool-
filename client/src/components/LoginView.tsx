import React, { useState } from 'react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { apiFetch, AuthUser, setStoredToken } from '../lib/api';

export default function LoginView({ onLogin }: { onLogin: (user: AuthUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <main className="signin">
      <div className="signin-card">
        <div className="identity">
          <span className="brand-mark">VIP</span> Shopify Ops
        </div>
        <h1>Sign in to Operations</h1>
        <p className="muted">
          Manage brand sheets, catalog automation, QA and exports with your work account.
        </p>
        <form onSubmit={handleSubmit} className="grid gap-5 my-6">
          <label>
            Work email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <div role="alert" className="load-error">
              {error}
            </div>
          )}
          <button type="submit" disabled={loading} className="action primary">
            {loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} />
          </button>
        </form>
        <div className="flex gap-2 text-xs muted">
          <LockKeyhole size={16} className="shrink-0" />
          <p>
            Access is role-based. Failed attempts are logged and rate-limited. Unicommerce stock is
            read-only.
          </p>
        </div>
      </div>
    </main>
  );
}
