import ConfirmAction from './ConfirmAction';
import { Collapsible, CollapsibleTrigger, CollapsiblePanel } from '@ui-sdk/react/collapsible';
import { Button } from '@ui-sdk/react/button';
import React, { useEffect, useState } from 'react';
import {
  Save,
  CheckCircle2,
  AlertCircle,
  Sliders,
  Image as ImageIcon,
  Store,
  Plug,
  Layers,
  FlaskConical,
  HelpCircle,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiFetch, BrandSheetConfig, ImageConfig, QAConfig } from '../lib/api';

interface Props {
  integrations: any;
  brands: BrandSheetConfig[];
  imageConfig: ImageConfig;
  qaConfig: QAConfig;
  canEdit: boolean;
  onSaved: () => void;
}

export default function SettingsView({
  integrations,
  brands: initialBrands,
  imageConfig: initialImg,
  qaConfig: initialQa,
  canEdit,
  onSaved,
}: Props) {
  const [imgCfg, setImgCfg] = useState<ImageConfig>(initialImg);
  const [qaCfg, setQaCfg] = useState<QAConfig>(initialQa);
  const [brands, setBrands] = useState<BrandSheetConfig[]>(initialBrands);

  // Full Frontend Store Admin API & Credentials Form (zero code editing needed!)
  const [mode, setMode] = useState<'simulation' | 'live'>(integrations?.mode || 'simulation');
  const [shopifyDomain, setShopifyDomain] = useState(integrations?.shopify?.storeDomain || '');
  const [shopifyToken, setShopifyToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [shopifyTokenPreview, setShopifyTokenPreview] = useState('');
  const [shopifyApiVersion, setShopifyApiVersion] = useState('2025-01');
  const [shopifyStorefrontUrl, setShopifyStorefrontUrl] = useState('');
  const [publicationId, setPublicationId] = useState('');
  const [claudeMode, setClaudeMode] = useState<'auto' | 'cli' | 'api'>('auto');
  const [claudeCliPath, setClaudeCliPath] = useState('claude');
  const [anthropicApiKey, setAnthropicApiKey] = useState('');
  const [slackWebhookUrl, setSlackWebhookUrl] = useState('');
  const [googleSaJson, setGoogleSaJson] = useState('');
  const [googleSaSet, setGoogleSaSet] = useState(false);
  const [msTenantId, setMsTenantId] = useState('');
  const [msClientId, setMsClientId] = useState('');
  const [msClientSecret, setMsClientSecret] = useState('');

  const [testingShopify, setTestingShopify] = useState(false);
  const [shopifyTestResult, setShopifyTestResult] = useState<any>(null);
  const [brandTestResults, setBrandTestResults] = useState<Record<string, any>>({});
  const [savingConn, setSavingConn] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');

  useEffect(() => {
    setBrands(initialBrands);
  }, [initialBrands]);

  useEffect(() => {
    if (!canEdit) return;
    apiFetch<any>('/api/system/connection')
      .then((c) => {
        setMode(c.mode);
        setShopifyDomain(c.shopifyStoreDomain || '');
        setShopifyTokenPreview(c.shopifyAdminAccessTokenPreview || '');
        setShopifyApiVersion(c.shopifyApiVersion || '2025-01');
        setShopifyStorefrontUrl(c.shopifyStorefrontUrl || '');
        setPublicationId(c.shopifyOnlineStorePublicationId || '');
        if (c.claudeMode) setClaudeMode(c.claudeMode);
        if (c.claudeCliPath) setClaudeCliPath(c.claudeCliPath);
        setGoogleSaSet(Boolean(c.googleServiceAccountSet));
        setMsTenantId(c.msGraphTenantId || '');
        setMsClientId(c.msGraphClientId || '');
      })
      .catch(() => {});
  }, [canEdit]);

  async function handleModeSwitch(nextMode: 'simulation' | 'live') {
    setMode(nextMode);
    if (!canEdit) return;
    try {
      await apiFetch('/api/system/connection', {
        method: 'PATCH',
        body: JSON.stringify({ mode: nextMode }),
      });
      setStatusBanner(`Switched to ${nextMode === 'live' ? 'LIVE STORE' : 'SANDBOX'} mode.`);
      onSaved();
    } catch {
      // User can still click Save manually
    }
  }

  async function saveConnection(e: React.FormEvent) {
    e.preventDefault();
    setSavingConn(true);
    setStatusBanner('');
    try {
      await apiFetch('/api/system/connection', {
        method: 'PATCH',
        body: JSON.stringify({
          mode,
          shopifyStoreDomain: shopifyDomain,
          shopifyAdminAccessToken: shopifyToken || undefined,
          shopifyApiVersion,
          shopifyStorefrontUrl:
            shopifyStorefrontUrl || (shopifyDomain ? `https://${shopifyDomain}` : ''),
          shopifyOnlineStorePublicationId: publicationId,
          claudeMode,
          claudeCliPath: claudeCliPath || 'claude',
          anthropicApiKey: anthropicApiKey || undefined,
          slackWebhookUrl: slackWebhookUrl || undefined,
          googleServiceAccountJson: googleSaJson || undefined,
          msGraphTenantId: msTenantId,
          msGraphClientId: msClientId,
          msGraphClientSecret: msClientSecret || undefined,
        }),
      });
      if (shopifyToken) {
        setShopifyTokenPreview(`${shopifyToken.slice(0, 10)}••••••`);
      }
      setShopifyToken('');
      setAnthropicApiKey('');
      setSlackWebhookUrl('');
      setGoogleSaJson('');
      setMsClientSecret('');
      setStatusBanner(`Store Admin API & credentials saved! Active mode: ${mode.toUpperCase()}.`);
      onSaved();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save connection settings');
    } finally {
      setSavingConn(false);
    }
  }

  async function handleTestShopify() {
    setTestingShopify(true);
    setShopifyTestResult(null);
    try {
      const res = await apiFetch<any>('/api/system/test-shopify', {
        method: 'POST',
        body: JSON.stringify({
          domain: shopifyDomain,
          token: shopifyToken || undefined,
          apiVersion: shopifyApiVersion,
        }),
      });
      setShopifyTestResult(res);
      if (res.ok) {
        if (res.onlineStorePublicationId && !publicationId) {
          setPublicationId(res.onlineStorePublicationId);
        }
        if (res.primaryDomain && !shopifyStorefrontUrl) {
          setShopifyStorefrontUrl(res.primaryDomain);
        }
      }
    } catch (err) {
      setShopifyTestResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Connection test failed',
      });
    } finally {
      setTestingShopify(false);
    }
  }

  async function saveBrand(brand: BrandSheetConfig) {
    try {
      await apiFetch(`/api/brands/${brand.id}`, {
        method: 'PUT',
        body: JSON.stringify(brand),
      });
      setStatusBanner(`Saved Master Sheet mapping for ${brand.name}.`);
      onSaved();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save brand');
    }
  }

  async function addBrand() {
    const nextNum = brands.length + 1;
    try {
      const res = await apiFetch<{ brands: BrandSheetConfig[] }>('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          name: `Brand ${nextNum}`,
          code: `BR${nextNum}`,
          spreadsheetId: brands[0]?.spreadsheetId || '',
          sheetTabName: `Brand ${nextNum}`,
          defaultVendor: `Brand ${nextNum}`,
          enabled: true,
        }),
      });
      setBrands(res.brands);
      setStatusBanner(`Added Brand ${nextNum} Master Sheet.`);
      onSaved();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add brand');
    }
  }

  async function deleteBrand(brandId: string) {
    try {
      const res = await apiFetch<{ brands: BrandSheetConfig[] }>(`/api/brands/${brandId}`, {
        method: 'DELETE',
      });
      setBrands(res.brands);
      onSaved();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove brand');
    }
  }

  async function testBrandSheet(brand: BrandSheetConfig) {
    setBrandTestResults((prev) => ({ ...prev, [brand.id]: { loading: true } }));
    try {
      const res = await apiFetch<any>(`/api/brands/${brand.id}/test`, {
        method: 'POST',
        body: JSON.stringify({
          provider: brand.provider || 'microsoft-excel',
          spreadsheetId: brand.spreadsheetId,
          sheetTabName: brand.sheetTabName,
        }),
      });
      setBrandTestResults((prev) => ({ ...prev, [brand.id]: res }));
    } catch (err) {
      setBrandTestResults((prev) => ({
        ...prev,
        [brand.id]: { ok: false, error: err instanceof Error ? err.message : 'Test failed' },
      }));
    }
  }

  async function handleSavePolicies(e: React.FormEvent) {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      await apiFetch('/api/system/config', {
        method: 'PATCH',
        body: JSON.stringify({ imageConfig: imgCfg, qaConfig: qaCfg }),
      });
      setStatusBanner('Image Processing & Automated QA policy saved.');
      onSaved();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingPolicy(false);
    }
  }

  return (
    <div className="view setup">
      <div className="page-head">
        <div>
          <h1>Store &amp; Sheet Setup</h1>
          <p>{brands.length} brand sheets · Store connections, image processing and QA rules</p>
        </div>
        {!canEdit && <span className="muted">Read-only access</span>}
      </div>

      {statusBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
          ✅ {statusBanner}
        </div>
      )}

      {/* SECTION 1: Connect Dummy / Live Shopify Store directly from Frontend */}
      <div className="grid xl:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={saveConnection}
          className="xl:col-span-8 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 text-xs"
        >
          <div className="flex flex-wrap gap-2 items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Store className="w-4 h-4 text-indigo-600" />
              Shopify and connected services
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleModeSwitch('simulation')}
                className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                  mode === 'simulation' ? 'bg-amber-500 text-white' : 'text-slate-600'
                }`}
              >
                Sandbox Mode
              </button>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleModeSwitch('live')}
                className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                  mode === 'live' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                }`}
              >
                Live / Dummy Store
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="setup-1" className="block font-semibold text-slate-700 mb-1">
                Shopify Store Domain *
              </label>
              <input
                id="setup-1"
                disabled={!canEdit}
                placeholder="my-dummy-store.myshopify.com"
                value={shopifyDomain}
                onChange={(e) => setShopifyDomain(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="setup-2" className="block font-semibold text-slate-700 mb-1">
                Admin API Access Token (`shpat_...`) *
              </label>
              <div className="relative">
                <input
                  id="setup-2"
                  type={showToken ? 'text' : 'password'}
                  disabled={!canEdit}
                  placeholder={shopifyTokenPreview || 'shpat_xxxxxxxxxxxxxxxxxxxxxxxx'}
                  data-agent-secret=""
                  value={shopifyToken}
                  onChange={(e) => setShopifyToken(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 border border-slate-300 rounded-lg font-mono"
                />
                <button
                  type="button"
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="setup-3" className="block font-semibold text-slate-700 mb-1">
                Shopify Admin API Version
              </label>
              <select
                id="setup-3"
                disabled={!canEdit}
                value={shopifyApiVersion}
                onChange={(e) => setShopifyApiVersion(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono bg-white"
              >
                <option value="2025-01">2025-01 (Recommended)</option>
                <option value="2025-04">2025-04</option>
                <option value="2024-10">2024-10</option>
              </select>
            </div>
            <div>
              <label htmlFor="setup-4" className="block font-semibold text-slate-700 mb-1">
                Storefront URL (Preview & Live Links)
              </label>
              <input
                id="setup-4"
                disabled={!canEdit}
                placeholder="https://my-dummy-store.myshopify.com"
                value={shopifyStorefrontUrl}
                onChange={(e) => setShopifyStorefrontUrl(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="setup-5" className="block font-semibold text-slate-700 mb-1">
                Online Store Publication ID (Auto-Detected on Test)
              </label>
              <input
                id="setup-5"
                disabled={!canEdit}
                placeholder="gid://shopify/Publication/... (optional)"
                value={publicationId}
                onChange={(e) => setPublicationId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="setup-6" className="block font-semibold text-slate-700 mb-1">
                Claude Engine Mode (
                {integrations?.claude?.activeEngine === 'cli'
                  ? 'Claude CLI active ✓'
                  : integrations?.claude?.activeEngine === 'api'
                    ? 'API Key active ✓'
                    : 'Deterministic fallback'}
                )
              </label>
              <div className="grid gap-2">
                <select
                  id="setup-6"
                  disabled={!canEdit}
                  value={claudeMode}
                  onChange={(e) => setClaudeMode(e.target.value as 'auto' | 'cli' | 'api')}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="auto">Auto (API Key or Claude CLI)</option>
                  <option value="cli">Claude CLI (no API key needed)</option>
                  <option value="api">Anthropic API Key only</option>
                </select>
                <input
                  disabled={!canEdit || claudeMode === 'api'}
                  aria-label="Claude CLI command"
                  placeholder="claude"
                  value={claudeCliPath}
                  onChange={(e) => setClaudeCliPath(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  title="Path or command name for Claude CLI"
                />
              </div>
            </div>
            <div>
              <label htmlFor="setup-7" className="block font-semibold text-slate-700 mb-1">
                Claude AI API Key (Optional if using Claude CLI)
              </label>
              <input
                id="setup-7"
                type="password"
                disabled={!canEdit}
                placeholder={
                  integrations?.claude?.apiKeySet
                    ? 'Configured ✓ (enter to replace)'
                    : 'Optional — leave blank to use Claude CLI'
                }
                data-agent-secret=""
                value={anthropicApiKey}
                onChange={(e) => setAnthropicApiKey(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
            <div>
              <label htmlFor="setup-8" className="block font-semibold text-slate-700 mb-1">
                Slack Incoming Webhook URL
              </label>
              <input
                id="setup-8"
                type="password"
                disabled={!canEdit}
                placeholder={
                  integrations?.slack?.configured
                    ? 'Configured ✓'
                    : 'https://hooks.slack.com/services/...'
                }
                data-agent-secret=""
                value={slackWebhookUrl}
                onChange={(e) => setSlackWebhookUrl(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="setup-9" className="block font-semibold text-slate-700 mb-1">
                Google Service Account JSON{' '}
                {googleSaSet ? '(Configured ✓)' : '(For 6 Sheets & Drive)'}
              </label>
              <textarea
                id="setup-9"
                rows={2}
                disabled={!canEdit}
                placeholder='Paste {"type":"service_account",...} JSON here'
                data-agent-secret=""
                value={googleSaJson}
                onChange={(e) => setGoogleSaJson(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Optional Private Microsoft OneDrive / SharePoint Graph API */}
          <div className="grid sm:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
            <div>
              <label htmlFor="setup-10" className="block font-semibold text-slate-600 mb-1">
                MS Graph Tenant ID (Optional)
              </label>
              <input
                id="setup-10"
                disabled={!canEdit}
                placeholder="Private OneDrive only"
                value={msTenantId}
                onChange={(e) => setMsTenantId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
              />
            </div>
            <div>
              <label htmlFor="setup-11" className="block font-semibold text-slate-600 mb-1">
                MS Graph Client ID (Optional)
              </label>
              <input
                id="setup-11"
                disabled={!canEdit}
                placeholder="Private OneDrive only"
                value={msClientId}
                onChange={(e) => setMsClientId(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
              />
            </div>
            <div>
              <label htmlFor="setup-12" className="block font-semibold text-slate-600 mb-1">
                MS Graph Secret (Optional)
              </label>
              <input
                id="setup-12"
                type="password"
                disabled={!canEdit}
                placeholder="Private OneDrive only"
                data-agent-secret=""
                value={msClientSecret}
                onChange={(e) => setMsClientSecret(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
              />
            </div>
          </div>

          {shopifyTestResult && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                shopifyTestResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {shopifyTestResult.ok ? (
                <div className="space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Connected to {shopifyTestResult.shopName} ({shopifyTestResult.myshopifyDomain})!
                  </div>
                  <div>
                    Plan: <strong>{shopifyTestResult.planName}</strong> • Currency:{' '}
                    <strong>{shopifyTestResult.currencyCode}</strong> • Existing Products:{' '}
                    <strong>{shopifyTestResult.productCountSample}</strong> • Online Store Channel:{' '}
                    <strong>
                      {shopifyTestResult.onlineStorePublicationId ? 'Ready ✓' : 'Missing'}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {shopifyTestResult.error}
                </div>
              )}
            </div>
          )}

          {canEdit && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleTestShopify}
                disabled={testingShopify || !shopifyDomain}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 font-semibold cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                {testingShopify ? 'Pinging Shopify...' : 'Test Store Connection'}
              </button>

              <Button
                type="submit"
                disabled={savingConn}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
              >
                <Plug className="w-3.5 h-3.5" />
                {savingConn ? 'Saving...' : 'Save & Activate Connection'}
              </Button>
            </div>
          )}
        </form>

        {/* Right: Quick Dummy Store Setup Checklist */}
        <div className="xl:col-span-4">
          <Collapsible defaultOpen className="panel setup-guide">
            <CollapsibleTrigger>
              <HelpCircle size={16} /> Store setup guide
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <ol className="space-y-3 list-decimal list-inside mt-3 text-[13px] muted leading-relaxed">
                <li>
                  <strong className="text-slate-900">Free Dummy Store:</strong> Open{' '}
                  <code className="text-indigo-800">partners.shopify.com</code> → <em>Stores</em> →{' '}
                  <em>Add store</em> → <em>Create development store</em>.
                </li>
                <li>
                  <strong className="text-slate-900">Create Custom App:</strong> In Shopify Admin →{' '}
                  <em>Settings</em> → <em>Apps and sales channels</em> → <em>Develop apps</em> →{' '}
                  <em>Create an app</em>.
                </li>
                <li>
                  <strong className="text-slate-900">
                    Grant Admin API Scopes (Unicommerce Safe):
                  </strong>{' '}
                  Enable <code className="text-indigo-800">read_products</code>,{' '}
                  <code className="text-indigo-800">write_products</code>,{' '}
                  <code className="text-indigo-800">read_publications</code>,{' '}
                  <code className="text-indigo-800">write_publications</code>,{' '}
                  <code className="text-indigo-800">read_files</code>,{' '}
                  <code className="text-indigo-800">write_files</code>, and{' '}
                  <code className="text-indigo-800">read_inventory</code> (never enable{' '}
                  <code>write_inventory</code>). Install app & copy the <code>shpat_...</code>{' '}
                  token.
                </li>
                <li>
                  <strong className="text-slate-900">Test the connection</strong> Click{' '}
                  <strong>Test Store Connection</strong> → flip toggle to{' '}
                  <strong>Live / Dummy Store</strong> → click{' '}
                  <strong>Save & Activate Connection</strong>!
                </li>
              </ol>
            </CollapsiblePanel>
          </Collapsible>
        </div>
      </div>

      {/* SECTION 2: 6 Brands Master Sheet Mapper (Microsoft Excel Online OR Google Sheets) */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Layers className="w-4 h-4 text-indigo-600" />
              {brands.length} VIP Brands — Live Microsoft Excel / Google Master Sheet Links
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Paste each brand's{' '}
              <strong>Microsoft Excel Online (SharePoint / OneDrive) sharing link</strong> OR{' '}
              <strong>Google Spreadsheet ID</strong> once. With Auto-Poll ON, any status change to{' '}
              <code>Upload</code> or <code>Price Update</code> is detected automatically — no manual
              file uploads needed!
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={addBrand}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Brand Sheet
            </button>
          )}
        </div>

        <div className="space-y-3">
          {brands.map((b, idx) => {
            const testRes = brandTestResults[b.id];
            const provider = b.provider || 'microsoft-excel';
            return (
              <div
                key={b.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-xs"
              >
                <div className="brand-fields">
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`setup-13-${b.id}`}
                      className="block font-semibold text-slate-600 mb-1"
                    >
                      Brand Name
                    </label>
                    <input
                      id={`setup-13-${b.id}`}
                      disabled={!canEdit}
                      value={b.name}
                      onChange={(e) => {
                        const copy = [...brands];
                        copy[idx] = { ...b, name: e.target.value };
                        setBrands(copy);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`setup-14-${b.id}`}
                      className="block font-semibold text-slate-600 mb-1"
                    >
                      Cloud Source
                    </label>
                    <select
                      id={`setup-14-${b.id}`}
                      disabled={!canEdit}
                      value={provider}
                      onChange={(e) => {
                        const copy = [...brands];
                        copy[idx] = {
                          ...b,
                          provider: e.target.value as 'microsoft-excel' | 'google-sheets',
                        };
                        setBrands(copy);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-medium"
                    >
                      <option value="microsoft-excel">Microsoft Excel</option>
                      <option value="google-sheets">Google Sheets</option>
                    </select>
                  </div>
                  <div className="md:col-span-4">
                    <label
                      htmlFor={`setup-15-${b.id}`}
                      className="block font-semibold text-slate-600 mb-1"
                    >
                      {provider === 'microsoft-excel'
                        ? 'Microsoft SharePoint / OneDrive Excel Link'
                        : 'Google Spreadsheet ID'}
                    </label>
                    <input
                      id={`setup-15-${b.id}`}
                      disabled={!canEdit}
                      placeholder={
                        provider === 'microsoft-excel'
                          ? 'https://yourcompany.sharepoint.com/:x:/s/...'
                          : '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
                      }
                      value={b.spreadsheetId}
                      onChange={(e) => {
                        const copy = [...brands];
                        copy[idx] = { ...b, spreadsheetId: e.target.value };
                        setBrands(copy);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-[11px]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`setup-16-${b.id}`}
                      className="block font-semibold text-slate-600 mb-1"
                    >
                      Sheet Tab Name
                    </label>
                    <input
                      id={`setup-16-${b.id}`}
                      disabled={!canEdit}
                      value={b.sheetTabName}
                      onChange={(e) => {
                        const copy = [...brands];
                        copy[idx] = { ...b, sheetTabName: e.target.value };
                        setBrands(copy);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  {canEdit && (
                    <div className="md:col-span-2 flex items-center gap-1.5 justify-end">
                      <button
                        type="button"
                        onClick={() => testBrandSheet(b)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold cursor-pointer"
                      >
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => saveBrand(b)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                      {brands.length > 1 && (
                        <ConfirmAction
                          title="Remove brand sheet?"
                          label={`Remove ${b.name} brand sheet`}
                          message={`Remove "${b.name}" Master Sheet configuration?`}
                          className="action danger"
                          confirm="Remove configuration"
                          onConfirm={() => deleteBrand(b.id)}
                        >
                          <Trash2 size={15} />
                        </ConfirmAction>
                      )}
                    </div>
                  )}
                </div>

                {testRes && !testRes.loading && (
                  <div
                    className={`px-3 py-2 rounded-lg text-[11px] ${
                      testRes.ok
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {testRes.ok
                      ? `✅ Connected to "${testRes.spreadsheetTitle}" (Tab found • ${testRes.rowCount} rows • Tabs: ${(testRes.availableTabs || []).join(', ')})`
                      : `❌ ${testRes.error}`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 3: Image Processing & QA Rules */}
      <form onSubmit={handleSavePolicies} className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
            <ImageIcon className="w-4 h-4 text-indigo-600" />
            Automated Image Processing Rules (Point 3)
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="setup-17" className="block font-semibold text-slate-700 mb-1">
                Target Width (px)
              </label>
              <input
                id="setup-17"
                type="number"
                disabled={!canEdit}
                value={imgCfg.targetWidth}
                onChange={(e) => setImgCfg({ ...imgCfg, targetWidth: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="setup-18" className="block font-semibold text-slate-700 mb-1">
                Target Height (px)
              </label>
              <input
                id="setup-18"
                type="number"
                disabled={!canEdit}
                value={imgCfg.targetHeight}
                onChange={(e) => setImgCfg({ ...imgCfg, targetHeight: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="setup-19" className="block font-semibold text-slate-700 mb-1">
                Output Format
              </label>
              <select
                id="setup-19"
                disabled={!canEdit}
                value={imgCfg.outputFormat}
                onChange={(e) =>
                  setImgCfg({ ...imgCfg, outputFormat: e.target.value as 'webp' | 'jpeg' })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="webp">WebP (Recommended)</option>
                <option value="jpeg">JPEG (MozJPEG)</option>
              </select>
            </div>
            <div>
              <label htmlFor="setup-20" className="block font-semibold text-slate-700 mb-1">
                Quality (1-100)
              </label>
              <input
                id="setup-20"
                type="number"
                min={50}
                max={100}
                disabled={!canEdit}
                value={imgCfg.quality}
                onChange={(e) => setImgCfg({ ...imgCfg, quality: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
            <Sliders className="w-4 h-4 text-emerald-600" />
            Automated AI QA & Go-Live Thresholds
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="setup-21" className="block font-semibold text-slate-700 mb-1">
                Price Tolerance ($)
              </label>
              <input
                id="setup-21"
                type="number"
                step="0.01"
                disabled={!canEdit}
                value={qaCfg.priceTolerance}
                onChange={(e) => setQaCfg({ ...qaCfg, priceTolerance: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="setup-22" className="block font-semibold text-slate-700 mb-1">
                Min Images Required
              </label>
              <input
                id="setup-22"
                type="number"
                min={1}
                disabled={!canEdit}
                value={qaCfg.minImagesRequired}
                onChange={(e) => setQaCfg({ ...qaCfg, minImagesRequired: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={qaCfg.checkStorefrontUrl}
              onChange={(e) => setQaCfg({ ...qaCfg, checkStorefrontUrl: e.target.checked })}
            />
            <span className="text-slate-700 font-medium">
              Verify live HTTP reachability of Preview Product URL in Live mode
            </span>
          </label>

          {canEdit && (
            <div className="pt-2 flex justify-end">
              <Button
                type="submit"
                disabled={savingPolicy}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingPolicy ? 'Saving...' : 'Save Image & QA Rules'}
              </Button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
