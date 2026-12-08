# client/src

## Overview
React application entrypoint, global Tailwind stylesheet, and top-level shell (`App`) managing authentication state, navigation tabs (`dashboard`, `sheet`, `qa`, `export`, `settings`, `admin`), live pipeline polling, and shared portal state.

## Interface
- `[main.tsx]`: Mounts `<App />` inside `<React.StrictMode>` on `#root` (`document.getElementById('root')!`) and imports `./index.css`.
- `[App.tsx:App]`: Default-exported root component orchestrating session verification (`GET /api/auth/me`), portal data refresh (`GET /api/system/status`, `/api/sheet`, `/api/pipeline/runs`, `/api/qa/reports`, `/api/slack/notifications`), pipeline execution (`POST /api/pipeline/run`), auto-poll toggle (`PATCH /api/system/config`), demo reset (`POST /api/system/reset-demo`), and tab routing.
- `[components](./components/README.md)`: Feature view components (`AdminAuditView`, `ExportPortalView`, `LivePipelineProgress`, `LoginView`, `MasterSheetView`, `PipelineDashboard`, `QAExceptionsView`, `SettingsView`).
- `[lib](./lib/README.md)`: API client (`apiFetch`, `downloadBlob`), token storage (`getStoredToken`, `setStoredToken`), and shared TypeScript domain types.

## Invariants
- `[App.tsx:App]`: Renders `LoginView` until `authChecked` is true and `user` is authenticated; clears stored token if `/api/auth/me` fails.
- `[App.tsx:App]`: Derives role permissions `canOperate = user.role !== 'viewer'` (gates `admin` tab and write/run actions) and `canConfigure = user.role === 'admin' || user.role === 'developer'` (gates `SettingsView` edits).
- `[App.tsx:App]`: Polls `/api/pipeline/runs/${activeRun.id}` every `650`ms only while `activeRun?.status === 'running'`, refreshing `/api/sheet` whenever `results.length` increases and refreshing all portal data on completion.
- `[App.tsx:handleRunPipeline]`: Always sends `{ ...options, async: true }` to `POST /api/pipeline/run`.

## Side Effects
- `[main.tsx]`: Mutates the `#root` DOM element via `ReactDOM.createRoot`.
- `[App.tsx:App]`: Issues `/api/*` network requests via `apiFetch`, clears `localStorage` token via `setStoredToken(null)` on auth failure or logout, and runs `setInterval` (`650`ms) / `setTimeout` (`5000`ms toast auto-dismiss) timers.

## Verification
- Run: `npm run build:client`
