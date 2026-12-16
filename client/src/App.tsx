import { lazy, Suspense, useEffect, useState } from 'react';
import { apiFetch, AuthUser, getStoredToken, setStoredToken } from './lib/api';
import ViewBoundary from './components/ViewBoundary';
import LoginView from './components/LoginView';

const loadWorkspace = () => import('./Workspace');
const Workspace = lazy(loadWorkspace);

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function verifySession() {
      if (getStoredToken()) {
        void loadWorkspace().catch(() => {});
        try {
          const res = await apiFetch<{ user: AuthUser }>('/api/auth/me', {
            signal: controller.signal,
          });
          if (!controller.signal.aborted) setUser(res.user);
        } catch {
          if (!controller.signal.aborted) setStoredToken(null);
        }
      }
      if (!controller.signal.aborted) setAuthChecked(true);
    }
    void verifySession();
    return () => controller.abort();
  }, []);

  const loading = (
    <div className="session-loading" role="status">
      Opening Shopify Ops…
    </div>
  );
  if (!authChecked) return loading;
  if (!user) return <LoginView onLogin={setUser} />;

  return (
    <ViewBoundary>
      <Suspense fallback={loading}>
        <Workspace
          key={user.id}
          user={user}
          onLogout={() => {
            setStoredToken(null);
            setUser(null);
          }}
        />
      </Suspense>
    </ViewBoundary>
  );
}
