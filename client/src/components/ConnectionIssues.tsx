import { useState } from 'react';
import { CircleAlert, Copy, Info, X } from 'lucide-react';
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';
import type { ResourceIssue } from '../lib/useResource';

type Issue = ResourceIssue & { name: string; stale: boolean };

function reason({ status, invalidResponse }: Issue) {
  if (invalidResponse) return 'The server returned an unreadable response.';
  if (!status) return 'Could not reach the server.';
  if (status === 401) return 'Your session needs authentication.';
  if (status === 403) return 'Access was denied.';
  if (status === 408 || status === 504) return 'The request timed out.';
  if (status === 429) return 'Too many requests. The service is limiting traffic.';
  if (status === 503) return 'The service is temporarily unavailable.';
  return status >= 500 ? 'The server could not complete the request.' : 'The request failed.';
}

export default function ConnectionIssues({ issues }: { issues: Issue[] }) {
  const [feedback, setFeedback] = useState('');
  const diagnostics = issues.map(issue => [
    issue.name, reason(issue), issue.time.toISOString(),
    `GET ${issue.path}`, issue.status ? `HTTP ${issue.status}` : 'No HTTP status',
  ].join(' | ')).join('\n');

  async function copy() {
    try {
      await navigator.clipboard.writeText(diagnostics);
      setFeedback('Copied');
    } catch {
      setFeedback('Copy unavailable. Select the details above.');
    }
  }

  return (
    <div className="connection-summary">
      <CircleAlert size={17} aria-hidden />
      <span role="alert">{issues.length} connection {issues.length === 1 ? 'issue' : 'issues'} detected</span>
      <Popover openOnHover delay={180} closeDelay={150} onOpenChange={() => setFeedback('')}>
        <PopoverTrigger><Info size={15} aria-hidden /> Details</PopoverTrigger>
        <PopoverContent className="connection-panel" align="end" sideOffset={8} collisionPadding={12}>
          <div className="flex items-center justify-between">
            <PopoverTitle>Connection issues ({issues.length})</PopoverTitle>
            <PopoverClose aria-label="Close details"><X size={18} /></PopoverClose>
          </div>
          {issues.map(issue => (
            <div className="connection-item" key={issue.path}>
              <strong>{issue.name}</strong>
              <p>{reason(issue)}</p>
              {issue.stale && <p>Showing the last available data.</p>}
              <small>Last checked {issue.time.toLocaleTimeString()}</small>
            </div>
          ))}
          <details onToggle={() => setFeedback('')}>
            <summary>Technical details</summary>
            <pre>{diagnostics}</pre>
          </details>
          <button type="button" onClick={copy}><Copy size={14} aria-hidden /> Copy diagnostics</button>
          <span role="status">{feedback}</span>
        </PopoverContent>
      </Popover>
    </div>
  );
}
