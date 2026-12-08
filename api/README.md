# api

## Overview

Thin serverless entry point that re-exports the Express application (`app`) from `../server/src/index.js`.

## Interface

- `[index.ts:default]` (`app`): Default export re-exporting `app` imported from `../server/src/index.js`.

## Invariants

- None (no explicit invariants defined in `api/index.ts`; delegates directly to `../server/src/index.js`).

## Side Effects

- None (no direct side effects in `api/index.ts` beyond module evaluation triggered by importing `../server/src/index.js`).

## Verification

- Run: `npm run build`
