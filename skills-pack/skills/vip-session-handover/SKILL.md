---
name: vip-session-handover
description: Write a handover note at the end of a VIP Bags catalog session (done, open, waiting on client, next step, lessons) from the logs the vip-* skills wrote, saved in the tool repo's docs/handover so any agent on any machine can continue; and at the start of a session, read the latest notes' open items. Use for "handover", "wrap up the session", "what is pending", "where did we leave off", "continue from yesterday", or before switching agent, account or machine.
---

# VIP session handover

Read the `vip-ops-core` skill first. Its rules apply here.

Writes only `docs/handover/<YYYY-MM-DD>-<topic>.md` in the tool repo. `<skill-dir>` = the folder holding this SKILL.md. Run from the tool repo root.

## At the start of a session
```
node <skill-dir>/scripts/handover.mjs latest
```
Read the open, waiting and next items to the user in 3 to 6 lines, and ask which to pick up. Check any item against live data before acting on it (notes can be stale).

## At the end of a session

### 1. Collect the facts
```
node <skill-dir>/scripts/handover.mjs collect --topic caprese-prices
```
Use `--since <YYYY-MM-DD>` when the work started before today. It lists the files the skills wrote under `exports/` (with DONE / FAILED / OK counts from each log), the repo's changed docs and the to-do files, and creates the note with empty sections (or reuses today's note for the same topic).

### 2. Fill in the note
Edit the sections above the `---` line, from this session and the facts only:
- **Done**: what changed, where (Shopify, which sheet tab), counts, and the log file paths.
- **Open**: started but not finished, with the exact next command (for example the `apply` without `--limit`).
- **Waiting on**: client (images, prices, approvals), user (tool run, key or IP setup) or store admin, each with SKUs.
- **Next**: the first thing to do next time.
- **Learned**: new rules or gotchas. Also tell the user they belong in the skill pack (`skills-pack/`, `vip-ops-core` Learnings), so every agent gets them.

Never put keys, tokens or customer data in the note.

### 3. Tell the user
The note's path and its Open / Waiting on lines. Committing it is the user's call.

## Check this skill still works
Run `latest`. Then run `collect --topic selfcheck`, check that the new note lists the `exports/` folders, and delete `docs/handover/<today>-selfcheck.md`.
