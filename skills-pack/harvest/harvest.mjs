// Collect VIP ops work done on THIS machine, from every agent, into one folder to bring back to the skill pack.
// Read only: it never changes the agents' files. Secrets are masked.
//
//   node harvest/harvest.mjs --label <machine-name> [--since 2026-11-01] [--repo "C:\path\to\Shopify tool repo"]
//        [--match shopify,vip,caprese]   words that make a session relevant (folder or what was asked)
//        [--exclude code\vip,theme]      folder words to skip (e.g. storefront theme repos)
//
// Output: ops-notes/<today>-<label>/
//   sessions.md        every matching session (Claude Code, Codex, Antigravity): date, folder, what the user asked
//   memory/            Claude Code memory notes from matching projects
//   antigravity/       Antigravity task / plan / walkthrough notes from matching conversations
//   repo/              docs/*.md and one-off scripts from the tool repo changed since --since (if --repo given)
//   README.md          what was collected and what to do next
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith('--') ? [...a, [x.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]] : a), []));
if (!args.label || args.label === true) { console.error('usage: node harvest/harvest.mjs --label <machine-name> [--since YYYY-MM-DD] [--repo <tool repo path>] [--match words]'); process.exit(1); }
const since = new Date(args.since && args.since !== true ? args.since : Date.now() - 45 * 864e5);
const match = String(args.match && args.match !== true ? args.match : 'shopify,vip,caprese,skybags,aristocrat,alfa,savoy,master sheet,productsheet,sku')
  .toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const exclude = String(args.exclude && args.exclude !== true ? args.exclude : '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const excluded = (s) => exclude.some((w) => String(s).toLowerCase().includes(w));
const recent = (iso) => !iso || new Date(iso) >= since;
const HOME = os.homedir();
const here = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const outDir = path.join(here, 'ops-notes', `${new Date().toISOString().slice(0, 10)}-${String(args.label).replace(/[^\w.-]+/g, '-')}`);
fs.mkdirSync(outDir, { recursive: true });

// tool-generated prompts (the tool calling Claude itself), not operator work
const TOOL_PROMPTS = [/^You are a Shopify Catalog Normalization Engine/, /^You are an Automated Shopify Product QA Auditor/, /^Write a single concise, SEO-friendly/];
const SECRET = [
  [/shpat_[A-Za-z0-9]+/g, 'shpat_***'], [/sk-ant-[A-Za-z0-9_-]+/g, 'sk-ant-***'], [/sk-[A-Za-z0-9]{20,}/g, 'sk-***'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[private key removed]'],
  [/("private_key"\s*:\s*")[^"]+/g, '$1***'], [/((?:token|secret|password|api[_-]?key)\s*[=:]\s*)["']?[^\s"',]{8,}/gi, '$1***'],
  [/xox[abp]-[A-Za-z0-9-]+/g, 'xox*-***'], [/ghp_[A-Za-z0-9]+/g, 'ghp_***'],
];
const mask = (s) => SECRET.reduce((t, [re, rep]) => t.replace(re, rep), String(s));
const relevant = (s) => match.some((w) => s.toLowerCase().includes(w));
const clip = (s, n = 600) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)} …` : s; };
const walk = (dir, test, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, test, out); else if (test(p)) out.push(p);
  }
  return out;
};
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (typeof x === 'string' ? x : x?.text ?? x?.input_text ?? '')).join(' ') : '');

const sessions = [];

// ---- Claude Code: ~/.claude/projects/<project>/<session>.jsonl and memory/ ----
const claudeProjects = path.join(HOME, '.claude', 'projects');
let memCount = 0;
if (fs.existsSync(claudeProjects)) {
  for (const proj of fs.readdirSync(claudeProjects)) {
    const pdir = path.join(claudeProjects, proj);
    if (!fs.statSync(pdir).isDirectory()) continue;
    for (const f of fs.readdirSync(pdir).filter((x) => x.endsWith('.jsonl'))) {
      const fp = path.join(pdir, f);
      if (fs.statSync(fp).mtime < since) continue;
      const asks = []; let cwd = '', first = '';
      for (const line of fs.readFileSync(fp, 'utf8').split('\n')) {
        let d; try { d = JSON.parse(line); } catch { continue; }
        cwd ||= d.cwd || ''; first ||= d.timestamp || '';
        if (d.type !== 'user' || d.isMeta || d.isSidechain) continue;
        const t = textOf(d.message?.content).trim();
        if (!t || t.startsWith('<') || TOOL_PROMPTS.some((re) => re.test(t))) continue;
        asks.push(clip(t));
      }
      if (asks.length && recent(first) && !excluded(cwd || proj) && (relevant(proj) || relevant(cwd) || asks.some(relevant))) sessions.push({ agent: 'Claude Code', when: first, where: cwd || proj, id: f.replace('.jsonl', ''), asks });
    }
    const mem = path.join(pdir, 'memory');
    if ((relevant(proj)) && fs.existsSync(mem)) {
      const dest = path.join(outDir, 'memory', proj.slice(-40));
      fs.mkdirSync(dest, { recursive: true });
      for (const m of fs.readdirSync(mem).filter((x) => x.endsWith('.md'))) { fs.writeFileSync(path.join(dest, m), mask(fs.readFileSync(path.join(mem, m), 'utf8'))); memCount++; }
    }
  }
}

// ---- Codex: ~/.codex/sessions/**/rollout-*.jsonl ----
for (const fp of walk(path.join(HOME, '.codex', 'sessions'), (p) => p.endsWith('.jsonl'))) {
  if (fs.statSync(fp).mtime < since) continue;
  const asks = []; let cwd = '', first = '';
  for (const line of fs.readFileSync(fp, 'utf8').split('\n')) {
    let d; try { d = JSON.parse(line); } catch { continue; }
    first ||= d.timestamp || '';
    const p = d.payload || d;
    cwd ||= p.cwd || '';
    const isUser = (p.type === 'message' && p.role === 'user') || p.type === 'user_message';
    if (!isUser) continue;
    const t = (textOf(p.content) || p.message || '').trim();
    if (!t || t.startsWith('<') || TOOL_PROMPTS.some((re) => re.test(t))) continue;
    asks.push(clip(t));
  }
  if (asks.length && recent(first) && !excluded(cwd) && (relevant(cwd) || asks.some(relevant))) sessions.push({ agent: 'Codex', when: first, where: cwd, id: path.basename(fp, '.jsonl'), asks });
}

// ---- Antigravity: ~/.gemini/antigravity/brain/<conversation>/*.md ----
let agCount = 0;
const brain = path.join(HOME, '.gemini', 'antigravity', 'brain');
if (fs.existsSync(brain)) {
  for (const conv of fs.readdirSync(brain)) {
    const dir = path.join(brain, conv);
    if (!fs.statSync(dir).isDirectory() || fs.statSync(dir).mtime < since) continue;
    const mds = fs.readdirSync(dir).filter((x) => x.endsWith('.md'));
    const joined = mds.map((m) => fs.readFileSync(path.join(dir, m), 'utf8')).join('\n');
    if (!relevant(joined)) continue;
    const dest = path.join(outDir, 'antigravity', conv.slice(0, 12));
    fs.mkdirSync(dest, { recursive: true });
    for (const m of mds) fs.writeFileSync(path.join(dest, m), mask(fs.readFileSync(path.join(dir, m), 'utf8')));
    agCount++;
    sessions.push({ agent: 'Antigravity', when: fs.statSync(dir).mtime.toISOString(), where: `antigravity/${conv.slice(0, 12)}`, id: conv, asks: [clip(joined.split('\n').find((l) => l.trim()) || '(see files)')] });
  }
}

// ---- tool repo: docs and one-off scripts changed since --since ----
let repoCount = 0;
if (args.repo && args.repo !== true && fs.existsSync(args.repo)) {
  const pick = (p) => /\.(md|csv|py|mjs|cjs|js|ts)$/i.test(p) && !/node_modules|dist[\\/]|\.git[\\/]|client[\\/]src|server[\\/]src[\\/](services|routes)/.test(p) && !/\.env/.test(p);
  for (const sub of ['docs', 'scripts', path.join('server', 'src', 'scripts'), 'exports']) {
    for (const fp of walk(path.join(args.repo, sub), pick)) {
      const st = fs.statSync(fp);
      if (st.mtime < since || st.size > 400_000) continue;
      const rel = path.relative(args.repo, fp);
      const dest = path.join(outDir, 'repo', rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, mask(fs.readFileSync(fp, 'utf8')));
      repoCount++;
    }
  }
}

// ---- write ----
sessions.sort((a, b) => String(a.when).localeCompare(String(b.when)));
const md = [`# Sessions on ${args.label} since ${since.toISOString().slice(0, 10)}`, '',
  ...sessions.flatMap((s) => [`## ${String(s.when).slice(0, 16).replace('T', ' ')} · ${s.agent} · ${s.where}`, `id: ${s.id}`, '', ...s.asks.map((a) => `- ${mask(a)}`), ''])];
fs.writeFileSync(path.join(outDir, 'sessions.md'), md.join('\n'));
const byAgent = sessions.reduce((m, s) => ((m[s.agent] = (m[s.agent] || 0) + 1), m), {});
fs.writeFileSync(path.join(outDir, 'README.md'), [
  `# Harvest from ${args.label}`, '', `Collected ${new Date().toISOString()} for work since ${since.toISOString().slice(0, 10)}.`, '',
  `| Source | Count |`, `|---|---|`,
  ...Object.entries(byAgent).map(([k, v]) => `| ${k} sessions | ${v} |`),
  `| Claude Code memory notes | ${memCount} |`, `| Antigravity notes | ${agCount} |`, `| Tool repo files | ${repoCount} |`, '',
  'Secrets were masked by pattern. Read the files before sharing them anywhere else.', '',
  'Next: in an agent on this machine, run the prompt in `harvest/HARVEST.md` (step 3) to write SUMMARY.md here.',
].join('\n'));
console.log({ out: outDir, ...byAgent, memoryNotes: memCount, antigravityNotes: agCount, repoFiles: repoCount });
