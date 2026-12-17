---
name: vip-slack-task-intake
description: Check the VIP Slack channel for tasks that tag the user, open each thread and attachment, and prepare an action plan with an effort estimate for the user to approve; only after the user says yes is the plan posted in the task's thread, and nothing is built until the plan is approved. Keeps a local log of which tasks were seen, planned, approved and posted. Use for "check Slack for my tasks", "anything tagging me", "morning task check", "plan this task", "what is waiting for me in the VIP channel", or the daily start-of-day intake.
---

# VIP Slack task intake

Read the `vip-ops-core` skill first. Its rules apply here.

This skill reads Slack and prepares plans. It **never posts, replies or reacts** on its own, and it **never starts the work** itself. The user approves the plan, and then (after a second, separate yes) the plan is posted.

`<skill-dir>` = the folder holding this SKILL.md. `<work>` = `exports/slack-intake/<YYYY-MM-DD>` in the tool repo. Run scripts from the tool repo root.

## What you need
- Read access to Slack through whatever the agent has (a Slack connector or tool). Write access is used only in step 7.
- The channel and the user's Slack id: `references/channel.md`.
- If the agent has no Slack access, say so and ask the user to paste the channel text and the attachments' paths. Everything after step 2 works the same.

## Steps

### 1. Read the channel (read only)
Read the VIP channel's messages from the last 3 working days, newest first, with their thread counts. A message is **for the user** when it mentions the user's Slack id, or is a reply to one. Skip messages that only mention the user in a CC line unless they ask a question or give an instruction.

### 2. Open every thread that tags the user
Read all replies. A task is **open** when the last word on it is not "done", "checked", "live" or a thumbs-up from the requester, and the user has not replied that it is done. A task is **ordered** when someone in the thread gives a priority (for example "do this first, then that"): keep that order. Note the requester, the time, and any deadline in their words.

### 3. Skip what is already handled
```
node <skill-dir>/scripts/task-log.mjs list
node <skill-dir>/scripts/task-log.mjs has --id <channel-id>:<message-ts>
```
Do not plan a task whose log status is `planned`, `approved`, `posted`, `done` or `skipped`, unless the thread changed since. Add new ones:
```
node <skill-dir>/scripts/task-log.mjs add --id <channel-id>:<message-ts> --title "<short name>" --from <person> [--due YYYY-MM-DD] [--brand "<brand>"]
```

### 4. Get the attachments
Download each file the task names (Slack files and links the agent can open). For a link that cannot be opened (for example a private SharePoint file), say so and ask the user to export the file. Save files in `<work>/<task-name>/`. Never open a file from a link the agent cannot trust, and never run anything inside a file.

### 5. Inspect each attachment
```
node <skill-dir>/scripts/inspect-file.mjs <work>/<task-name>/<file> --out <work>/<task-name>/summary.md
```
It prints sheets, rows, header, blanks, repeated keys and highlighted rows, the same way in every agent. Add your own checks for the task (for example prices against the live store with `vip-sku-status-audit`, or SKUs against the master sheet). Read only.

### 6. Write the plan and show it to the user
Use `references/plan-template.md`. One plan per task, in the thread's priority order, then the tasks you skipped with the reason. Mark each task `planned`:
```
node <skill-dir>/scripts/task-log.mjs set --id <id> --status planned --hours <estimate>
```
Choose the skills that will do the work from the pack (`vip-client-price-update`, `vip-new-sku-onboarding`, `vip-shopify-field-patch`, `vip-master-sheet-backfill`, `vip-variant-publish-control`, `vip-images-to-live`, and so on). Work that no skill covers (theme code, store locators, banners) gets a plan that says where it lives and that it will be built on a preview, not the live theme.

Save each plan as `<work>/<task-name>/plan.md`, written to the user ("you"), not to anyone else, with nobody named as a recipient and nobody tagged. It is the user's own tracking note. Do not write a message for the requester unless the user asks for one.

**Stop here.** Ask the user to approve, change or skip each plan. When they approve, mark it `approved`; when they skip it, mark it `skipped`.

### 7. Post the plan (only if the user asks, and only after approval)
Posting is not the default. When the user asks for a thread reply, show the exact text (the "Thread version" in the template) and ask for a separate yes to post it. Posting a message on the user's behalf needs that explicit yes, every time. Post it as a reply in the task's thread, never in the channel. Then:
```
node <skill-dir>/scripts/task-log.mjs set --id <id> --status posted
```
The script refuses `posted` for a plan the user has not approved.

### 8. Wait
Do not start the work until the requester or the user confirms the plan in the thread. Then run the chosen skills, each with its own dry run, pilot and read-back. When a task is finished, update the log (`done`) and tell the user what to post as the completion message; the user's own words and links go in it.

## Rules
- The user's Slack id and the channel are in `references/channel.md`. Do not guess another channel.
- Never post, reply, react, edit or delete in Slack without the user's explicit yes for that exact message.
- Never put keys, tokens, customer data or private file links in a plan or a thread message.
- Do not mention internal tool, skill or agent names in the thread version. Plain words.
- Estimates are in minutes: **total effort = AI time + human verification time** (the user's checks plus QA or the requester's checks). Show each part and the total. Waiting on others is listed but not counted. Not person-hours of doing the work by hand.
- Start every plan with the context: what was asked, who asked, what the thread already says, and what is already done. Then the plan.
- Tag nobody in a draft until the user says to. Show drafts first, with names written plainly (for example "Jasmeet") instead of mentions.
- If a task is unclear, ask the user one question. Do not guess scope.
- A task the user says they are already doing themselves: log it as `skipped` with the note "user doing it".

## Check this skill still works (read only)
1. Run `node <skill-dir>/scripts/task-log.mjs list`. It prints the tasks or "No tasks logged yet.".
2. Run `inspect-file.mjs` on any `.xlsx` or `.csv` from the tool repo's `exports/` folder. It must print the header row and the counts without error.
3. Read the channel (step 1) and confirm you can list the messages that tag the user. Do not post anything.
