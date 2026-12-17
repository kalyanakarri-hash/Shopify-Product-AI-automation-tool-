# Changelog

## 0.5.6 (2026-12-17)

**Moved the pack into the automation repo.**

- **Where it was before:** a separate local git repo at `C:\Shiva\AI\vip-ops-skills` (created 12 Dec 2026, last commit `56de3f5`, v0.5.5). It was never pushed anywhere. The plan was a private GitHub repo under ShivaKanchiBDC, to be set up later.
- **Where it is now:** the `skills-pack/` folder in the automation repo (`Shopify-Product-AI-automation-tool-`), tracked by that repo's git and versioned with it. The old repo's git history was not carried over; the files are the v0.5.5 content plus this change.
- **Why:** on 17 Dec the user said to keep it in the automation repo only, with no separate GitHub repo. This gives one place to look and one repo to pull. The other PC, which shares no repo, now gets the skills by pulling the automation repo and running the install command once. The skills also change together with the tool code they read.
- **What we did:**
  - Copied the pack in (12 skills, the shared helper, the check tools, the harvest kit and the pack docs). Nothing secret was copied.
  - Changed the install, update, change and harvest steps in `README.md`, `AGENTS.md` and `harvest/HARVEST.md` to the new path.
  - Changed the source-of-truth comment in `shared/vipops.mjs`, and re-synced it into every skill.
  - Re-installed all 12 skills for Claude Code, Codex and Antigravity with `npx skills add ./skills-pack -a claude-code -a codex -a antigravity -s "*" -y -p --copy`. `skills-lock.json` now records `./skills-pack` as the source.
  - Updated the automation repo's `AGENTS.md` to say the pack lives in `skills-pack/`.
- **Checks:** `node tools/check.mjs` passes (12 skills, v0.5.6). The installed copies match the source in `.claude/skills/` and `.agents/skills/`. The setup check finds 12 skills for each agent group.
- **Things to remember:**
  - The installed copies are git-ignored, so re-run the install command after every pull.
  - The old folder `C:\Shiva\AI\vip-ops-skills` is a stale copy. Do not edit it.
  - No skill behaviour changed in this version.

## 0.5.5 (2026-12-17)
- `vip-ops-core`: the effort estimate method (total = AI time + human verification time; waiting listed, not counted) is now a pack-wide rule, confirmed by the user. `vip-slack-task-intake` already followed it.

## 0.5.4 (2026-12-17)
- `vip-slack-task-intake`: the task's total effort estimate is now AI time plus human verification time (user and others), shown as parts and a total. Waiting on others is listed but not counted.

## 0.5.3 (2026-12-17)
- `vip-slack-task-intake`: every plan now has a human verification section (who checks what, in minutes) next to the AI time, and the template says a plan without it is incomplete.

## 0.5.2 (2026-12-17)
- `vip-slack-task-intake`: each plan is saved as a note to the user (`plan.md`), with no recipient and no tags. A message for the requester is written only when the user asks, and posted only after a separate yes.

## 0.5.1 (2026-12-17)
- `vip-slack-task-intake`: estimates are now AI time in minutes (agent working time), with the user's review time and waiting on others as separate numbers. Plans start with context. Drafts tag nobody until the user says so.

## 0.5.0 (2026-12-17)
- `vip-slack-task-intake`: new. Finds tasks that tag the user in the VIP Slack channel, reads threads and attachments, writes a plan with an estimate for approval, posts it in the thread only after a separate yes, and tracks task status in a local log. Never posts or builds on its own. Scripts: `inspect-file.mjs` (same attachment summary in every agent) and `task-log.mjs` (refuses `posted` before `approved`).
- `vip-ops-setup` checks that all 12 skills are installed.

## 0.4.0 (2026-12-12)
- Six new skills, from the roadmap (each seen 2+ times in past work):
  - `vip-shopify-field-patch`: content fields and metafields by SKU, with plan, pilot, log, verify and undo. Refuses price, status, inventory, SKU and handle.
  - `vip-master-sheet-backfill`: fill sheet cells from Shopify, blank cells only by default, never overwrites prices or EAN; read-back and undo.
  - `vip-variant-publish-control`: hide/show one colour on the Online Store (API 2026-07 for these calls only), draft whole products, `Not to take` sheet block (9 Dec Caprese workflow).
  - `vip-images-to-live`: readiness verdict per SKU, queue `Image Upload`, go live with sheet update, undo.
  - `vip-daily-product-update-report`: facts and links for the daily update in the house format (9 Dec example).
  - `vip-session-handover`: handover notes in the tool repo's `docs/handover/`.
- Shared: `gql` takes a per-call API version; `onlineStorePub()` and `noUserErrors()` helpers; SKU lookups include the barcode.
- `vip-ops-setup` checks that all 11 skills are installed.

## 0.3.0 (2026-12-12)
- `vip-ops-setup`: new. A read-only setup check (Node, Python/openpyxl, tool repo and packages, installed skills, `.env` kept out of git, which Shopify / Google settings are present and where each comes from, one test read from Shopify and from the master sheet) with plain fix steps. It never shows key values.
- Keys can now come from environment variables, a file named by `VIP_OPS_ENV`, or the tool's `.env` (Shopify); and from `VIP_OPS_GOOGLE_KEY_FILE`, `GOOGLE_APPLICATION_CREDENTIALS`, or the tool's Store & Sheet Setup (Google). Scripts no longer require the tool's `.env` to exist.
- `vip-ops-core`: new rule "Never touch keys" (user decision, 12 Dec): agents only check keys; the user sets them.

## 0.2.0 (2026-12-12)
- New repo `vip-ops-skills`: one source for Claude Code, Codex and Antigravity (open Agent Skills format, installed with `npx skills`).
- `vip-ops-core`: shared rules (never `Upload` an existing SKU, never inventory, no Matrixify, change protocol with a 3-item pilot, plain-steps reporting) and master-sheet column reference.
- `vip-client-price-update`: moved from the tool repo's Claude plugin `vip-catalog-ops` (0.1.0). The scripts now use the shared helpers; SKU lists are comma separated; commands use `<skill-dir>` instead of shell variables.
- `vip-sku-status-audit`: new. Live / Draft / not-on-store / missing / duplicate per SKU, checked against the master sheet; optional sheet fix with dry run and read-back.
- `vip-new-sku-onboarding`: new. Pre-checks client rows (already on Shopify or in the sheet, EAN, prices, capacity vs dimensions, Yes/No fields, swapped colour titles, handle length) and previews product grouping with the tool's own handle rules. Appends rows with read-back, and a status guard that refuses `Upload` for existing SKUs.
- Harvest kit (`harvest/`) to bring another machine's sessions (Claude Code, Codex, Antigravity), memory notes and scripts into the pack.
- `tools/check.mjs` (agent-neutral wording, front matter, script references, shared code in sync) and `tools/sync-shared.mjs`.
- Shopify errors explain themselves (blocked IP, bad token). Scripts exit cleanly on Windows.

## 0.1.0 (2026-12-11)
- `client-price-update` as a Claude Code plugin skill inside the tool repo.
