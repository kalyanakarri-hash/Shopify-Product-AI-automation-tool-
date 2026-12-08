# client

## Overview
Vite + React + TypeScript + Tailwind CSS frontend package for the Shopify AI Catalog Automation & Export Portal. Proxies `/api` and `/processed-images` to `http://localhost:3001` in development and outputs production bundles to `../dist/client`.

## Interface
- `[index.html]`: HTML shell providing `#root` mount point and loading `/src/main.tsx`.
- `[vite.config.ts]`: Default-exported Vite configuration setting `root` to `client/`, React plugin, PostCSS (`tailwind.config.cjs` + `autoprefixer`), dev server on port `5173` with `/api` and `/processed-images` proxies to `http://localhost:3001`, and build output to `../dist/client`.
- `[tsconfig.json]`: TypeScript config (`ES2022`, `react-jsx`, `strict: true`, `noEmit: true`) scoped to `src`.
- `[tailwind.config.cjs]`: Tailwind CSS content globs (`./client/index.html`, `./client/src/**/*.{js,ts,jsx,tsx}`).
- `[src](./src/README.md)`: Application entrypoint, root `App` shell, feature view `components`, and `lib/api` transport/types.

## Invariants
- `[vite.config.ts]`: Production build outputs to `../dist/client` with `emptyOutDir: true`; dev server proxies `/api` and `/processed-images` to `http://localhost:3001`.
- `[tsconfig.json]`: Enforces `"strict": true` and `"isolatedModules": true` across `src`.

## Side Effects
- `[vite.config.ts]`: Production build writes bundled static assets into `../dist/client` (clearing prior contents).

## Verification
- Run: `npm run build:client`
