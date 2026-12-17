// Session handover notes for VIP ops work, so the next session (any agent, any machine) can pick up.
// Run from the tool repo root.
//   node <skill-dir>/scripts/handover.mjs collect [--since YYYY-MM-DD] --topic caprese-prices   -> facts + a new note skeleton
//   node <skill-dir>/scripts/handover.mjs latest [--n 3]                                         -> newest notes, open items first
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, readCsv, parseArgs, today, istNow, exit } from './vipops.mjs';

const { pos: [cmd], opt } = parseArgs();
const DIR = path.join(ROOT, 'docs', 'handover');
if (!['collect', 'latest'].includes(cmd)) { console.error('Usage: handover.mjs collect [--since YYYY-MM-DD] --topic <words> | latest [--n 3]'); await exit(2); }

if (cmd === 'latest') {
  const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).sort().reverse() : [];
  if (!files.length) { console.log('No handover notes yet (docs/handover/).'); await exit(0); }
  for (const f of files.slice(0, Number(opt.n || 3))) {
    const text = fs.readFileSync(path.join(DIR, f), 'utf8');
    const open = text.split(/\n(?=## )/).filter((s) => /^## (Open|Waiting|Next)/i.test(s)).join('\n').trim();
    console.log(`=== docs/handover/${f}\n${open || '(no open items)'}\n`);
  }
  await exit(0);
}

// ---------- collect ----------
const since = String(opt.since || today());
const sinceMs = new Date(`${since}T00:00:00+05:30`).getTime();
const topic = String(opt.topic || 'session').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const facts = [];

// 1. logs and plans the vip-* skills wrote under exports/
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const files = walk(path.join(ROOT, 'exports')).filter((f) => /\.(csv|md|txt|json)$/i.test(f) && fs.statSync(f).mtimeMs >= sinceMs);
const byFolder = {};
for (const f of files) (byFolder[path.relative(ROOT, path.dirname(f)).replace(/\\/g, '/')] ??= []).push(f);
facts.push(`## Files written since ${since} (exports/)`, '');
if (!files.length) facts.push('- none');
for (const [dir, list] of Object.entries(byFolder).sort()) {
  facts.push(`- \`${dir}/\``);
  for (const f of list.sort()) {
    let note = '';
    if (/-log\.csv$|-verify\.csv$/.test(f)) {
      try {
        const rows = readCsv(f);
        const key = ['Result', 'Action'].find((k) => rows[0] && k in rows[0]);
        if (key) { const c = rows.reduce((m, r) => ((m[r[key]] = (m[r[key]] || 0) + 1), m), {}); note = ` (${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(', ')})`; }
      } catch { note = ''; }
    }
    facts.push(`  - ${path.basename(f)}${note}`);
  }
}

// 2. docs changed (to-do lists, reports) and git state
let git = '';
try { git = execFileSync('git', ['status', '--short', '--', 'docs', 'AGENTS.md', 'CLAUDE.md', 'skills-lock.json'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { git = '(git not available)'; }
const branch = (() => { try { return execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return '?'; } })();
facts.push('', `## Repo state (branch ${branch})`, '', git ? git.split('\n').map((l) => `- \`${l.trim()}\``).join('\n') : '- docs clean');
const todos = fs.existsSync(path.join(ROOT, 'docs')) ? fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => /todo|status/i.test(f)) : [];
if (todos.length) facts.push('', '## To-do and status docs', '', ...todos.map((f) => `- docs/${f}`));

fs.mkdirSync(DIR, { recursive: true });
const note = path.join(DIR, `${today()}-${topic}.md`);
if (fs.existsSync(note)) {
  console.log(`A note already exists: ${path.relative(ROOT, note)}. Add to it; facts below.\n`);
} else {
  fs.writeFileSync(note, [
    `# Handover: ${topic.replace(/-/g, ' ')} (${istNow()} IST)`, '',
    '## Done', '', '- <what changed, where, with counts; link the log files>', '',
    '## Open', '', '- <started but not finished; exact next command or step>', '',
    '## Waiting on', '', '- <client / user / store admin: what, for which SKUs>', '',
    '## Next', '', '- <first thing the next session should do>', '',
    '## Learned', '', '- <rules or gotchas found today; also add them to the skill pack in skills-pack/>', '',
    '---', '', ...facts, '',
  ].join('\n'));
  console.log(`New note: ${path.relative(ROOT, note)} (fill in the sections above the line).\n`);
}
console.log(facts.join('\n'));
await exit(0);
