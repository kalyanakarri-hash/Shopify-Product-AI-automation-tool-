// Pack checks. Run before every commit:  node tools/check.mjs
// Fails (exit 1) if a skill would behave differently in Claude Code, Codex or Antigravity, or is broken.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const problems = [], notes = [];
const shared = fs.readFileSync(path.join(root, 'shared', 'vipops.mjs'), 'utf8');

// Wording that only one agent understands. SKILL.md must use plain steps and plain commands.
const AGENT_SPECIFIC = [
  [/\$ARGUMENTS|\$\{CLAUDE_[A-Z_]+\}|CLAUDE_PLUGIN_ROOT/, 'Claude-only variable'],
  [/AskUserQuestion|TodoWrite|\bTask tool\b|\bSkill tool\b|update_plan|wrap_up/, 'agent-specific tool name'],
  [/(^|\s)\/[a-z][a-z-]+(\s|$)(?![^`]*`)/m, 'slash command (not every agent has it)'],
  [/\.claude[\\/]|\.codex[\\/]|\.gemini[\\/]|\.agents[\\/]/, 'agent-specific folder'],
  [/\$SK\b|\$env:|%[A-Z]+%/, 'shell-specific variable (use <skill-dir>)'],
  [/--only\s+"?[A-Z0-9]+;/, 'semicolon SKU list (breaks in bash): use commas'],
];

const skillsDir = path.join(root, 'skills');
const names = fs.readdirSync(skillsDir).filter((d) => fs.statSync(path.join(skillsDir, d)).isDirectory());
for (const name of names) {
  const dir = path.join(skillsDir, name);
  const fp = path.join(dir, 'SKILL.md');
  if (!fs.existsSync(fp)) { problems.push(`${name}: no SKILL.md`); continue; }
  const text = fs.readFileSync(fp, 'utf8');
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!fm) { problems.push(`${name}: SKILL.md has no front matter`); continue; }
  const meta = Object.fromEntries(fm[1].split(/\r?\n/).map((l) => l.match(/^([a-z_-]+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]));
  const body = fm[2];
  if (meta.name !== name) problems.push(`${name}: front matter name "${meta.name}" must equal the folder name`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) problems.push(`${name}: name must be lowercase-hyphen, max 64`);
  if (!meta.description) problems.push(`${name}: description missing`);
  else if (meta.description.length > 1024) problems.push(`${name}: description ${meta.description.length} chars (max 1024)`);
  for (const [k, v] of Object.entries(meta)) {
    // strict YAML (used by Codex and the skills installer) rejects these in unquoted values; Claude Code accepts them
    if (!/^["']/.test(v) && (/:\s/.test(v) || /\s#/.test(v) || /^[\[{&*!|>%@`]/.test(v))) problems.push(`${name}: front matter "${k}" has ": ", " #" or a special first character; reword or quote it (strict YAML parsers reject it)`);
  }
  if (Object.keys(meta).some((k) => !['name', 'description', 'license', 'metadata', 'compatibility', 'allowed-tools'].includes(k))) notes.push(`${name}: extra front matter keys ${Object.keys(meta).join(', ')}`);
  for (const [re, why] of AGENT_SPECIFIC) { const m = body.match(re); if (m) problems.push(`${name}: ${why}: "${m[0].trim()}"`); }
  if (name !== 'vip-ops-core' && !/vip-ops-core/.test(body)) problems.push(`${name}: must tell the agent to read vip-ops-core first`);
  if (body.split('\n').length > 500) notes.push(`${name}: SKILL.md over 500 lines; move detail to references/`);
  // every referenced script exists
  for (const m of body.matchAll(/<skill-dir>\/scripts\/([\w.-]+)/g)) if (!fs.existsSync(path.join(dir, 'scripts', m[1]))) problems.push(`${name}: references missing script scripts/${m[1]}`);
  for (const m of body.matchAll(/\]\((references\/[^)]+)\)/g)) if (!fs.existsSync(path.join(dir, m[1]))) problems.push(`${name}: broken link ${m[1]}`);
  // scripts: shared copy identical, syntax OK
  const sdir = path.join(dir, 'scripts');
  if (fs.existsSync(sdir)) {
    for (const f of fs.readdirSync(sdir)) {
      const p = path.join(sdir, f);
      if (f === 'vipops.mjs') { if (fs.readFileSync(p, 'utf8') !== shared) problems.push(`${name}: scripts/vipops.mjs differs from shared/ (run node tools/sync-shared.mjs)`); continue; }
      if (f.endsWith('.mjs')) {
        const src = fs.readFileSync(p, 'utf8');
        if (src.includes("from './vipops.mjs'") && !fs.existsSync(path.join(sdir, 'vipops.mjs'))) problems.push(`${name}: ${f} imports vipops.mjs but the copy is missing`);
        if (/process\.exit\(/.test(src)) problems.push(`${name}: ${f} uses process.exit (use await exit() from vipops)`);
        try { execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' }); } catch (e) { problems.push(`${name}: ${f} syntax: ${String(e.stderr).split('\n')[0]}`); }
      }
      if (f.endsWith('.py')) {
        for (const py of ['python', 'python3']) {
          try { execFileSync(py, ['-I', '-c', 'import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read())', p], { stdio: 'pipe' }); break; } catch (e) { if (e.code !== 'ENOENT') { problems.push(`${name}: ${f} syntax`); break; } }
        }
      }
    }
  }
}

// version / changelog in step
const pj = JSON.parse(fs.readFileSync(path.join(root, 'pack.json'), 'utf8'));
const cl = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
if (!cl.includes(`## ${pj.version}`)) problems.push(`CHANGELOG.md has no "## ${pj.version}" entry (pack.json version)`);
const listed = new Set(pj.skills);
names.forEach((n) => { if (!listed.has(n)) problems.push(`pack.json does not list skill ${n}`); });
pj.skills.forEach((n) => { if (!names.includes(n)) problems.push(`pack.json lists missing skill ${n}`); });

notes.forEach((n) => console.log('note:', n));
if (problems.length) { problems.forEach((p) => console.log('FAIL:', p)); console.log(`\n${problems.length} problem(s).`); process.exitCode = 1; }
else console.log(`OK: ${names.length} skills, version ${pj.version}`);
