# React client

[App.tsx](./App.tsx) verifies the stored session and mounts the authenticated [Workspace](./Workspace.tsx) only for a signed-in user. Signing out unmounts the workspace and drops its data. The desktop rail and mobile drawer share the same navigation and role checks.

## Loading and updates

- [useResource](./lib/useResource.ts) starts independent reads for system status, sheets, QA reports, run history and Slack. A newer refresh cancels the previous read for that resource. A failed refresh offers a retry and identifies any data retained from the last successful read.
- The default dashboard loads with the workspace. Other views load on demand and can preload on navigation focus or hover. The workspace owns pipeline progress across tabs.
- During a run the workspace checks progress every 650 ms, skipping ticks while a read is in flight. New results can refresh the sheet at most once per 20 seconds. Completion refreshes all five resources.
- Only admin and developer can configure settings. The viewer has no run or row edit controls. The API enforces permissions independently.

## UI conventions

Keep the three ui-sdk and Tailwind imports in [index.css](./index.css) in order. Vite resolves the Tailwind 3 stylesheet through [tailwind.css](./tailwind.css). [workspace.css](./workspace.css) contains the responsive layout and shared styles. Use component-specific ui-sdk imports. Native form fields keep the sign-in path small, and native row selectors avoid a component instance per SKU.

## Verification

Run `npm run build`, `npx tsc --noEmit -p client/tsconfig.json`, then `npm run test:ui` from the repository root. The browser suite uses installed Chrome via playwright-core. Set `CHROME_CHANNEL=msedge` for Edge. All requests are intercepted, including login, sheet import and automation. No server, Shopify credentials or live catalog data are needed.

The suite checks compressed startup JavaScript and prints the median time from clicking All to the second animation frame after filtering 600 fixture rows. Compare on the same machine. These timings do not measure production services.
