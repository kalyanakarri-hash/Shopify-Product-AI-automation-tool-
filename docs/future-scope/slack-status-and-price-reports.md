# Future scope: Slack task status and price-update reports

Status: **Planned, not implemented.** This document records the idea so it can be picked up later. No code has been changed for it.

## Problem

`server/src/services/slackService.ts` posts only through an incoming webhook. A webhook can send a new message, but it cannot:

- add or remove reactions,
- edit a message,
- reply in a thread,
- upload a file.

The thread where the price-update result is reported is currently written by hand.

## Proposed approach

### 1. Slack bot connection

- Create a Slack app and install it to the workspace.
- Bot scopes: `chat:write`, `reactions:write`, `reactions:read`, `files:write`, `channels:history`.
- Invite the bot to the task channel (`#vip-industries-platform`).
- Environment variables: `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`.
- The existing webhook stays as a fallback for the go-live and exception messages.

### 2. Status display toggle

- Setting: `slackStatusMode: 'reaction' | 'text'`, default `'reaction'`.
- Exposed as a switch in `client/src/components/SettingsView.tsx`.

### 3. Status map

| Status | Slack shortcode |
|---|---|
| To do | `:clipboard:` |
| In progress | `:hourglass_flowing_sand:` |
| Completed | `:white_check_mark:` |
| Needs human intervention | `:raised_hand:` |
| Failed | `:x:` |

- **Reaction mode:** remove the previous status emoji, then add the new one.
- **Text mode:** edit a single status line at the top of the message.

### 4. Task-to-message mapping

- When a task starts, save the Slack message timestamp against the task ID, so later updates target the same message.

### 5. Price-update report workbook

One `.xlsx` with two tabs (if separate files are wanted instead, change this section):

- **Price Update Failed:** SKU, row, reason code, reason. Example reason: "not uploaded yet".
- **Price Update Successful:** SKU, old price, new price, compare-at price.

### 6. Posting the result

- Post a summary in the task thread with the counts.
- Upload the workbook to the thread.
- Set the parent message's reaction to `:white_check_mark:` when all SKUs pass, or `:raised_hand:` when any fail.

### 7. Testing

- Run a 3-SKU pilot.
- Check reactions in Slack, both toggle modes, and that both tabs contain the correct rows.

## Open questions

- How does the price-update run store per-SKU results? This needs to be read before the report code can be written.
- Two tabs in one workbook, or two separate files?

## Files that would change

- `server/src/services/slackService.ts`
- The price-update pipeline (to be confirmed)
- `client/src/components/SettingsView.tsx`
- `server/src/config/env.ts`
- `.env.example`
- A new report builder module
