---
name: vip-ops-core
description: Ground rules for every VIP Bags Shopify catalog task (brands VIP, ALFA, Skybags, Aristocrat, Caprese, Savoy Paris) done with the Shopify Product AI automation tool and the "VIP D2C - Productsheet" master sheet. Read this before any other vip-* skill, and on its own for any VIP Bags Shopify product, price, image, SKU or master-sheet task.
---

# VIP ops core rules

Every `vip-*` skill follows these rules. If a rule here and a skill disagree, this file wins; report the conflict.

## Where things are

| Thing | Where |
|---|---|
| Store | Shopify store for `vipbags.com` (Admin API token in the tool's `.env`) |
| Tool | The "Shopify Product AI automation tool" repo. **Run every vip-* script from its root folder.** |
| Master sheet | Google Sheet `VIP D2C - Productsheet`, id `1WZ8wYc48naDC2Q5qOe4xhsaCvg2uhf8Fb2facR0KnEg` |
| Brand tabs | `VIP`, `ALFA`, `Skybags`, `Aristocrat`, `Caprese`, `Savoy Paris`. Same columns in every tab. `Master Sheet` tab is a backup: never read or write it. |
| Keys | Read only, from environment variables, a `VIP_OPS_ENV` file, or the tool's `.env` / Store & Sheet Setup (see `vip-ops-setup`) |
| Work files | `exports/<skill>/<brand>-<YYYY-MM-DD>/` in the tool repo (gitignored) |
| Reports | `docs/` in the tool repo |

Master sheet columns used by the skills (found by header name, never by letter): `Brand`, `Seller SKU`, `EAN`, `Style code`, `Product Name for PDP`, `Colour`, `MRP`, `LP`, `Consumer Discount`, `Capacity (Ltr)`, `Tablet Sleeve`, `Automation Status`, `Raw Image Links (Drive / OneDrive)`, `Reason`, `Product URL`, `Product Status`, `Shopify Product ID`, `Last Updated`, `Selling Price`. Full list: [references/master-sheet.md](references/master-sheet.md).

## Never

1. **Never set an existing product to `Upload`.** `Upload` always creates a new product, so an existing SKU gets a duplicate. For existing products use `Image Upload` (images, and price/title sync for Drafts) or `Price Update`.
2. **Never write inventory or stock.** Unicommerce owns it.
3. **Never use Matrixify.** Use the tool or these skills' scripts. If no path exists, stop and ask.
4. **Never put a row in the wrong brand tab**, or in `Master Sheet`. The tool does not filter by the `Brand` column.
5. **Never change an Active product's price, title or status by sheet sync** without the user's yes. Draft products follow the sheet (sheet is the source of truth for Drafts).
6. **Never widen scope.** Highlighted rows mean only highlighted rows; a SKU list means only those SKUs.
7. **Never touch keys.** Never create, edit, move, print or commit a key, token, `.env` file or service account file, and never paste one into chat. The user sets keys; `vip-ops-setup` only checks them.

## Always: the change protocol

Every task that changes Shopify or the master sheet goes through these steps, in this order:

1. **Read only first.** Build a plan file (CSV) and show counts.
2. **Stop and confirm** with the user: what changes, how many, what is flagged.
3. **Pilot 3** items (Active, no flags). Read them back. Give the user the product URLs. **Wait for a yes.**
4. **The rest.** Logs are written per item as it happens, so a stopped run keeps its log.
5. **Read back every item** and report mismatches.
6. **Keep the undo data** (old values) next to the log.
7. **Final report** in `docs/`, with what was done, what was not and why, and what needs a client check.

## Completion claims

Before saying a task is done, finished or verified, the report must answer three questions:

1. **Which exact SKUs changed?** List them, or point to the log file. Count cells, rows, unique SKUs and products separately; do not mix them.
2. **Which system confirmed it?** Name each one separately: the sheet, Shopify Admin read-back, the storefront page. A sheet value alone does not prove Shopify, and Admin alone does not prove what a customer sees.
3. **What is still unchecked?** Say so with a count, for example "5 of 276 live SKUs checked on the website; 271 not checked". Never round unchecked items up to done.

Keep these states apart: staged in the sheet, run in Shopify, read back, checked on the website. Use "done" only for the states that were confirmed.

Any import of a file with `Price Update` rows into the tool **auto-starts the pipeline for every queued row of that brand**. Pilot files must be separate files.

## Data rules

- Same style in different colours = **one Shopify product with colour variants**. Group key: Style code / title without colour.
- Client price sheets: Selling Price = MRP x (1 - Discount). Use the sheet's Selling Price column unless the user says otherwise. Flag typed (non-formula) prices. Keep 2 decimals; confirm rounding once.
- Capacity must fit the dimensions (H x L x W / 1000 = outer volume in litres). A 1.87 L "capacity" on a cabin bag was wrong (real 45 L).
- `Tablet Sleeve` and `Laptop Sleeve` are Yes/No values, not sizes such as `4.6"`.
- Google Sheets read limit is 60 per minute: read whole tabs in one call, never row by row in a loop.

Images: follow the `pdp-image-processing` rules (1920x2400 4:5 WebP, <=200 KB, `0.webp` main). Drive: one folder link in `Raw Image Links`, one subfolder per SKU named exactly as the SKU, shared with the service account.

## Talking to the user

The user operates the tool through its web UI and is not a developer.
- Give **plain numbered UI steps**, a **small table of numbers** to check, and a clear **"stop here if ..."**.
- Ask **one question at a time**, with the recommended answer first.
- No code, script paths or file:line references in questions. Put them in reports only if useful.

## Estimating effort (confirmed by the user, 17 Dec)
Whenever you estimate a task, use this method, in minutes (and about hours):
- **Total effort = AI time + human verification time.**
- **AI time**: how long the agent needs to run the steps (reading, comparing, writing, running a skill). Not how long a person would take by hand.
- **Human verification time**: what the user checks (dry-run results, pilot links, lists to approve) plus what others check (QA, the requester), each with who and how many minutes.
- **Waiting on others** (images, answers, access, a reply) is elapsed time, not effort. List it, do not count it.
- Show the parts and the total, give a range, and mark "first guess" when a key fact is not known yet. Start with the context (what was asked, by whom, what is already done).

## Requirements and running scripts

- New machine, changed keys, or a script says Shopify / Google is not set up or blocked: use the `vip-ops-setup` skill.
- Node.js 18+ and Python 3 with `openpyxl` (`pip install openpyxl`).
- Each skill's scripts live in the `scripts/` folder next to its `SKILL.md`. Commands in the skills write that folder as `<skill-dir>/scripts/`: replace `<skill-dir>` with the folder the SKILL.md was loaded from. Commands use only plain arguments (no shell variables), so they work the same in PowerShell, bash and zsh. SKU lists are comma separated: `--only SKU1,SKU2,SKU3`.
- Use `python` (or `python3` where that is the name). Run Python with `-I`.

## Learnings

When a run teaches something new (a client's sheet quirk, a rule the user decides, a tool bug), write it at the end of the report under **Learnings**, and tell the user it should be added to the skill pack. Do not edit installed skill files in place: the `skills-pack/` folder in the automation repo is the source, and edits there reach every agent and machine after the install command is run.
