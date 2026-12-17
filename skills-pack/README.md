# vip-ops-skills (skills-pack/ in the automation repo)

Skills for VIP Bags Shopify catalog work (VIP, ALFA, Skybags, Aristocrat, Caprese, Savoy Paris), used with the Shopify Product AI automation tool and the `VIP D2C - Productsheet` master sheet.

**One source, every agent.** The skills use the open Agent Skills format (`skills/<name>/SKILL.md` + `scripts/`), so Claude Code, Codex and Antigravity read the same files. The checks, comparisons and writes are done by scripts, so the result is the same whichever agent runs them.

## Skills

| Skill | Use it for |
|---|---|
| `vip-ops-core` | The rules every task follows. Read first by every other skill. |
| `vip-ops-setup` | Read-only setup check for a machine: tools, packages, installed skills, where keys come from, Shopify and sheet access. Never touches keys. |
| `vip-client-price-update` | Re-price existing products from a client sheet's highlighted rows (pilot 3, per-SKU log, read-back, undo, sheet sync, report). |
| `vip-sku-status-audit` | "Are these SKUs live?": status per SKU on Shopify and in the sheet, with mismatches; optional sheet fix. |
| `vip-new-sku-onboarding` | New SKUs from a client listing file: checks, product-grouping preview, add rows to the right tab, safe `Upload`. |
| `vip-shopify-field-patch` | Content fixes by SKU: title, description, tags, SEO, barcode, metafields. Plan with old and new values, pilot, log, verify, undo. |
| `vip-master-sheet-backfill` | Fill blank sheet cells from Shopify (URL, status, product ID; prices and EAN only when blank). Dry run, read-back, undo. |
| `vip-variant-publish-control` | Hide or show one colour on the store, or keep whole products in Draft; marks sheet rows `Not to take`. |
| `vip-images-to-live` | Readiness check, queue `Image Upload` rows, take ready Draft products live with sheet update. |
| `vip-daily-product-update-report` | The daily "Today's Product Update" in the house format, plus a links file for internal review. Read only. |
| `vip-session-handover` | End-of-session note (done, open, waiting, next) in `docs/handover/`, and the open items at the next start. |
| `vip-slack-task-intake` | Reads the VIP Slack channel for tasks that tag you, inspects attachments, drafts an action plan with an hour estimate for your approval, and posts it in the thread only after your yes. |


## Install

This pack lives inside the automation repo, in `skills-pack/`, and is versioned with it. Install it at project level, for all three agents at once, from the automation repo's root:

```
cd <path to Shopify-Product-AI-automation-tool->
npx skills add ./skills-pack -a claude-code -a codex -a antigravity -s "*" -y -p --copy
```

| Agent | Reads skills from (project) |
|---|---|
| Claude Code | `.claude/skills/` |
| Codex | `.agents/skills/` |
| Antigravity | `.agents/skills/` |

The scripts run from the tool repo (for its `node_modules`). They need Node 18+, and Python 3 with `openpyxl`. Keys are read from environment variables, a `VIP_OPS_ENV` file, or the tool's own `.env` and Store & Sheet Setup. After installing, run the `vip-ops-setup` check:
```
node .agents/skills/vip-ops-setup/scripts/setup-check.mjs
```

## Update

On every machine, after the pack changes: pull the automation repo, then run the same install command again from its root (the installed copies are git-ignored, so they must be re-installed after each pull):
```
cd <tool repo>
git pull
npx skills add ./skills-pack -a claude-code -a codex -a antigravity -s "*" -y -p --copy
```

## Change a skill

1. Edit files under `skills/<name>/`. Shared code goes in `shared/vipops.mjs`; then run `node tools/sync-shared.mjs`.
2. Run `node tools/check.mjs`. It fails on wording that only one agent understands (slash commands, agent tool names, agent folders, shell variables), broken script references, or out-of-sync shared code.
3. Re-run the skill's read-only **"Check this skill still works"** section.
4. Bump `version` in `pack.json` and add a `CHANGELOG.md` entry.
5. Commit in the automation repo (only the `skills-pack/` files and `skills-lock.json`), then run Update on every machine.

Write skill steps as plain instructions and plain commands, with `<skill-dir>` for the skill's folder and comma-separated SKU lists. Never use agent-specific features in a SKILL.md.

## Other machines

Work done on another machine goes through `harvest/HARVEST.md`: collect there, summarise, bring the folder to `ops-notes/`, then merge into the skills here.
