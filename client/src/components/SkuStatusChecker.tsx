import { Textarea } from '@ui-sdk/react/textarea';
import { Button } from '@ui-sdk/react/button';
import React, { useState } from 'react';
import { ListChecks, Download } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface SkuStatusResult {
  sku: string;
  found: boolean;
  productId?: string;
  title?: string;
  handle?: string;
  vendor?: string;
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  publishedToOnlineStore?: boolean;
  isLive: boolean;
  adminUrl?: string;
}

type Verdict = 'Live' | 'Draft' | 'Archived' | 'Active, not published' | 'Not in Shopify';

function verdictOf(r: SkuStatusResult): Verdict {
  if (!r.found) return 'Not in Shopify';
  if (r.isLive) return 'Live';
  if (r.status === 'DRAFT') return 'Draft';
  if (r.status === 'ARCHIVED') return 'Archived';
  return 'Active, not published';
}

const VERDICT_STYLE: Record<Verdict, string> = {
  Live: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Draft: 'bg-amber-50 text-amber-700 border-amber-200',
  Archived: 'bg-slate-100 text-slate-600 border-slate-200',
  'Active, not published': 'bg-orange-50 text-orange-700 border-orange-200',
  'Not in Shopify': 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function SkuStatusChecker() {
  const [input, setInput] = useState('');
  const [results, setResults] = useState<SkuStatusResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runCheck() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ results: SkuStatusResult[] }>('/api/shopify/sku-status', {
        method: 'POST',
        body: JSON.stringify({ skus: input }),
      });
      // Show problems first so they're easy to act on.
      const order: Verdict[] = [
        'Not in Shopify',
        'Draft',
        'Active, not published',
        'Archived',
        'Live',
      ];
      setResults(
        [...res.results].sort((a, b) => order.indexOf(verdictOf(a)) - order.indexOf(verdictOf(b))),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check failed');
    } finally {
      setLoading(false);
    }
  }

  function downloadCsv() {
    if (!results) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['SKU', 'Result', 'Title', 'Status', 'Online Store', 'Shopify Admin Link'].map(esc).join(','),
      ...results.map((r) =>
        [
          r.sku,
          verdictOf(r),
          r.title,
          r.status,
          r.found ? (r.publishedToOnlineStore ? 'Published' : 'Not published') : '',
          r.adminUrl,
        ]
          .map(esc)
          .join(','),
      ),
    ];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sku-status-check.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const counts = (results || []).reduce<Record<string, number>>((acc, r) => {
    const v = verdictOf(r);
    acc[v] = (acc[v] || 0) + 1;
    return acc;
  }, {});
  const skuCount = input.split(/[\s,;]+/).filter(Boolean).length;

  return (
    <div className="panel checker">
      <div className="flex items-center gap-2">
        <ListChecks className="w-5 h-5 text-indigo-600" />
        <h2 className="text-sm font-bold text-slate-900">Check SKU status</h2>
      </div>
      <p className="text-xs text-slate-500">
        Paste one SKU per line or copy a column from Excel. This check is read-only.
      </p>

      <div className="checker-input">
        <Textarea
          aria-label="SKUs to check"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={2}
          placeholder={'HOMADMDCRD\nSGCHLMDBGE\n...'}
          className="w-full text-xs font-mono border border-slate-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />

        <div className="actions">
          <Button
            onClick={runCheck}
            disabled={loading || skuCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
          >
            {loading ? 'Checking...' : `Check ${skuCount || ''} SKU${skuCount === 1 ? '' : 's'}`}
          </Button>
          {results && (
            <button
              onClick={downloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download results (.csv)
            </button>
          )}
          {error && <span className="text-xs text-rose-600">{error}</span>}
        </div>
      </div>
      {results && (
        <>
          <div className="flex flex-wrap gap-2 text-xs">
            {(Object.keys(VERDICT_STYLE) as Verdict[])
              .filter((v) => counts[v])
              .map((v) => (
                <span key={v} className={`px-2 py-1 rounded-full border ${VERDICT_STYLE[v]}`}>
                  {v}: <strong>{counts[v]}</strong>
                </span>
              ))}
          </div>
          <div className="max-h-96 overflow-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 sticky top-0">
                <tr className="text-left text-slate-600">
                  <th className="p-2">SKU</th>
                  <th className="p-2">Result</th>
                  <th className="p-2">Title</th>
                  <th className="p-2">Shopify</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => {
                  const v = verdictOf(r);
                  return (
                    <tr key={r.sku} className="border-t border-slate-100">
                      <td className="p-2 font-mono">{r.sku}</td>
                      <td className="p-2">
                        <span className={`px-2 py-0.5 rounded-full border ${VERDICT_STYLE[v]}`}>
                          {v}
                        </span>
                      </td>
                      <td className="p-2 text-slate-700">{r.title || '—'}</td>
                      <td className="p-2">
                        {r.adminUrl ? (
                          <a
                            href={r.adminUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-600 hover:underline"
                          >
                            Open
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
