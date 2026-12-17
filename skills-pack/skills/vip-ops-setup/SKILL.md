---
name: vip-ops-setup
description: Set up and check a computer for the vip-* VIP Bags skills (Claude Code, Codex or Antigravity). Runs a read-only check of Node, Python and openpyxl, the tool repo and its packages, the installed skills, which Shopify and Google settings are present and where each comes from (never the values), and one test read from Shopify and the master sheet, then lists plain fix steps. Use on a new or second machine, after changing keys, when a vip-* script says Shopify or Google is not set up or blocked, or for "setup", "check my setup", "is everything connected".
---

# VIP ops setup

Read the `vip-ops-core` skill first. Its rules apply here.

**Keys belong to the user.** The agent never creates, edits, moves, prints or copies a key, token or `.env` file, and never pastes one into chat. It only runs the check and explains the steps; the user sets the keys.

`<skill-dir>` = the folder holding this SKILL.md. Run from the tool repo root.

## Steps

### 1. Run the check (read only)
```
node <skill-dir>/scripts/setup-check.mjs
```
Without network reads:
```
node <skill-dir>/scripts/setup-check.mjs --offline
```
It prints a table (OK / MISSING / FAIL / WARN / INFO / OPTIONAL / SKIPPED) and a numbered **To do** list. It exits with code 0 when all the required checks pass. Two extra lines are read only: **up to date** says whether the installed skills match `skills-pack/` (WARN means re-run the install command from the repo `AGENTS.md`), and **Auto-Poll (as saved)** shows the saved Auto-Poll state (WARN when ON: pause it on the tool's Pipeline page before queueing a batch, and put it back afterwards; the saved value can lag a running server, so confirm on that page). `SHOPIFY_ONLINE_STORE_PUBLICATION_ID` is needed by `vip-images-to-live`; without it nothing goes live.

### 2. Report
Show the user the table and the To do list in plain words. For anything about keys, give the steps under "Setting the keys" and let the user do them. Then run the check again.

### 3. Done when
All required lines are OK. The Shopify read test names the store, and the master sheet read lists the 6 brand tabs.

## Setting the keys (the user does this)

The scripts read keys in this order. The first place that has a value wins.

**Shopify:** `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_ACCESS_TOKEN` are required. `SHOPIFY_API_VERSION`, `SHOPIFY_STOREFRONT_URL` and `SHOPIFY_ONLINE_STORE_PUBLICATION_ID` are optional.
1. **Environment variables** with those names, set in the user's own way (system settings, a password manager or a secrets tool).
2. **A separate file** in `.env` format, kept outside any git repo, with the environment variable `VIP_OPS_ENV` set to its full path.
3. **The tool repo's `.env`**, which the tool itself also uses.

**Google (master sheet):**
1. `VIP_OPS_GOOGLE_KEY_FILE` = full path to the service account JSON file.
2. `GOOGLE_APPLICATION_CREDENTIALS` = full path to that file.
3. The key pasted in the tool's **Store & Sheet Setup** page.

The master sheet must be shared with the service account's email as Editor (the check prints that email). Drive image folders must be shared with it as Viewer.

**Shopify blocks unknown IPs.** If the read test says the IP is blocked, the store admin must allow this network in the Shopify app's settings, or the user must work from an allowed network. Nothing else fixes it.

## Check this skill still works
Run step 1 with `--offline`. Every "Computer", "Tool repo" and "Skills" line must be OK on a set-up machine, and no key value may appear anywhere in the output.
