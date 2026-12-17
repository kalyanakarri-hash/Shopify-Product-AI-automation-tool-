// Copy shared/vipops.mjs into every skill that has a scripts/ folder with .mjs files.
// Run after editing shared/vipops.mjs:  node tools/sync-shared.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const src = path.join(root, 'shared', 'vipops.mjs');
const body = fs.readFileSync(src);
for (const name of fs.readdirSync(path.join(root, 'skills'))) {
  const dir = path.join(root, 'skills', name, 'scripts');
  if (!fs.existsSync(dir) || !fs.readdirSync(dir).some((f) => f.endsWith('.mjs') && f !== 'vipops.mjs')) continue;
  fs.writeFileSync(path.join(dir, 'vipops.mjs'), body);
  console.log(`synced ${name}/scripts/vipops.mjs`);
}
