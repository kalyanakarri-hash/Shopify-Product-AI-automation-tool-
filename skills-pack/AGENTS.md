# Working on this repo (any agent)

This folder (`skills-pack/` in the automation repo) is the source of the `vip-*` skills. Claude Code, Codex and Antigravity all install them from here, so every change must work the same in all three.

- Skills: `skills/<name>/SKILL.md` (front matter `name` = folder name, plus `description`) and `scripts/`.
- Shared code: edit `shared/vipops.mjs` only, then run `node tools/sync-shared.mjs`. Never edit a skill's `scripts/vipops.mjs` copy.
- Before finishing any change: run `node tools/check.mjs` and `node tools/test-offline.mjs` (no Shopify or Google needed), re-run the changed skill's "Check this skill still works" section (read only), bump `pack.json` version, add a `CHANGELOG.md` entry.
- In SKILL.md: plain steps and plain commands only. Refer to the skill folder as `<skill-dir>`; SKU lists comma separated; no slash commands, agent tool names, agent folders or shell variables.
- Scripts run from the tool repo root and read its `.env`, `data/runtime/state.json` and `node_modules`. They must be read only unless given `--apply`, log per item, and read back what they wrote.
- Never commit secrets. `ops-notes/` holds harvested work notes: do not commit it unless the user says so.
- Merging a harvest from another machine: follow "Merge prompt" in `harvest/HARVEST.md`.
