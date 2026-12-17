// Tracks which Slack tasks were seen, planned, approved, posted and done, so no agent repeats or skips one.
// File: exports/slack-intake/tasks.json in the tool repo (local, not committed). Never stores message text beyond a short title.
//   node <skill-dir>/scripts/task-log.mjs add  --id C0A91E7MZAM:1797418495.256089 --title "Savoy store locator" --from Drishti [--due 2026-12-17] [--brand "Savoy Paris"]
//   node <skill-dir>/scripts/task-log.mjs set  --id <id> --status planned|approved|posted|waiting|done|skipped [--note "..."] [--hours 3.5]
//   node <skill-dir>/scripts/task-log.mjs list [--open] | has --id <id>
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, parseArgs, istNow, exit } from './vipops.mjs';

const FILE = path.join(ROOT, 'exports', 'slack-intake', 'tasks.json');
const STATUSES = ['new', 'planned', 'approved', 'posted', 'waiting', 'done', 'skipped'];
// planned = plan shown to the user; approved = user said yes to the plan; posted = plan posted in the thread
const { pos: [cmd], opt } = parseArgs();
if (!['add', 'set', 'list', 'has'].includes(cmd)) { console.error('Usage: task-log.mjs add|set|list|has ... (see the top of this script)'); await exit(2); }
const load = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : []);
const save = (t) => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(t, null, 2) + '\n'); };
const tasks = load();
const id = opt.id && opt.id !== true ? String(opt.id) : '';
const find = () => tasks.find((t) => t.id === id);

if (cmd === 'has') { console.log(find() ? `yes: ${find().status}` : 'no'); await exit(find() ? 0 : 1); }
if (cmd === 'list') {
  const rows = tasks.filter((t) => !opt.open || !['done', 'skipped'].includes(t.status));
  if (!rows.length) console.log(opt.open ? 'No open tasks.' : 'No tasks logged yet.');
  rows.forEach((t, i) => console.log(`${i + 1}. [${t.status}] ${t.title} (from ${t.from || '?'}${t.due ? `, due ${t.due}` : ''}${t.hours ? `, est ${t.hours}h` : ''}) ${t.id}${t.note ? ` - ${t.note}` : ''}`));
  await exit(0);
}
if (!id) { console.error('--id <channel>:<message ts> is required'); await exit(2); }
if (cmd === 'add') {
  if (find()) { console.log(`Already logged: ${find().title} [${find().status}]`); await exit(0); }
  if (!opt.title) { console.error('--title is required'); await exit(2); }
  tasks.push({ id, title: String(opt.title).slice(0, 120), from: opt.from || '', due: opt.due || '', brand: opt.brand || '', status: 'new', added: istNow(), updated: istNow() });
  save(tasks); console.log(`Logged: ${opt.title}`); await exit(0);
}
if (cmd === 'set') {
  const t = find();
  if (!t) { console.error(`No task ${id}. Run add first.`); await exit(1); }
  if (!STATUSES.includes(String(opt.status))) { console.error(`--status must be one of ${STATUSES.join(', ')}`); await exit(2); }
  // a plan is never "posted" before the user approved it
  if (opt.status === 'posted' && t.status !== 'approved') { console.error(`Refused: "${t.title}" is ${t.status}. A plan can be marked posted only after the user approved it (status approved).`); await exit(1); }
  t.status = opt.status; t.updated = istNow();
  if (opt.note) t.note = String(opt.note).slice(0, 200);
  if (opt.hours) t.hours = Number(opt.hours);
  save(tasks); console.log(`${t.title}: ${t.status}`); await exit(0);
}
