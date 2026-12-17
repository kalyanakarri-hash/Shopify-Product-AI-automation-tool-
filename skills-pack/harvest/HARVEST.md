# Harvest: bring another machine's VIP ops work into the skill pack

Use this on any machine where VIP Bags Shopify work was done with Claude Code, Codex or Antigravity. You collect that machine's sessions, notes and scripts into this repo, and the agent here folds the lessons into the skills.

## On the other machine

1. **Get the pack.** Pull the automation repo on that machine; the pack is its `skills-pack/` folder.
2. **Collect.** Open a terminal in the `skills-pack` folder and run (change the label and the path):
   ```
   node harvest/harvest.mjs --label office-pc --since 2026-11-01 --repo "C:\path\to\Shopify-Product-AI-automation-tool-"
   ```
   This creates `ops-notes/<date>-office-pc/` and prints counts. Stop here if every count is 0: check the `--since` date and that the agent histories are on this machine.
3. **Summarise.** Open any agent (Claude Code, Codex or Antigravity) in the `skills-pack` folder and paste:

   > Read `harvest/HARVEST.md` section "Summary prompt" and do it for the newest folder in `ops-notes/`.

4. **Check it.** Open `ops-notes/<date>-office-pc/SUMMARY.md` and remove anything that should not leave the machine.
5. **Bring it back.** Zip the `ops-notes/<date>-office-pc/` folder and send it over (Drive), or copy it into `skills-pack/ops-notes/` in the automation repo on the main PC (do not commit it unless asked).

## On the main machine

6. Put the folder in `ops-notes/` (pull, or unzip). Then ask the agent:

   > Merge the new harvest in `ops-notes/` into the skills: follow "Merge prompt" in `harvest/HARVEST.md`.

7. Review the changes. Then update every agent on every machine (see README, "Update").

## Summary prompt

For the given `ops-notes/<folder>/`:
1. Read `README.md`, `sessions.md`, `memory/`, `antigravity/` and `repo/`.
2. Write `SUMMARY.md` in that folder with these sections:
   - **Tasks done**: one line each (date, brand, what, outcome), grouped by kind: price update, new SKUs, status check, images, sheet sync, other.
   - **Skill match**: for each task, the vip-* skill that covers it (`vip-client-price-update`, `vip-new-sku-onboarding`, `vip-sku-status-audit`, `vip-ops-core`), or "no skill yet".
   - **New rules and decisions**: anything the user decided or corrected, with date and a quote of the user's words.
   - **Client sheet quirks**: brand, file name pattern, tab, header row, colours used, odd columns.
   - **Scripts made**: path, what each does, whether a skill already has it.
   - **Open items**: unfinished work, waiting on client, tool bugs.
3. Skip work that isn't catalog operations (storefront theme or code changes, unrelated projects); list it in one line at the end.
4. Do not change anything outside that folder.

## Merge prompt

For each `ops-notes/*/SUMMARY.md` not yet listed in `ops-notes/MERGED.md`:
1. Compare each rule, quirk and script with the skills in `skills/`.
2. Put a new rule in the skill it belongs to (or `vip-ops-core` if it is general). Keep the wording short and dated.
3. Turn a useful one-off script into a skill script only if a skill needs it. Use `shared/vipops.mjs` and run `node tools/sync-shared.mjs`.
4. Add a "no skill yet" task that happened 2+ times to the roadmap in `README.md`.
5. Run `node tools/check.mjs`. Bump the version and add a `CHANGELOG.md` entry naming the harvest folder.
6. Add the folder name and date to `ops-notes/MERGED.md`.
