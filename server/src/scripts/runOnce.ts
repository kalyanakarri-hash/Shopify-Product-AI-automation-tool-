import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { runAutomationPipeline } from '../services/pipelineService.js';

const LOCK_FILE = path.join(env.runtimeDir, 'pipeline.lock');

function isProcessAlive(pid: number): boolean {
  if (!Number.isFinite(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock(): boolean {
  fs.mkdirSync(env.runtimeDir, { recursive: true });
  if (fs.existsSync(LOCK_FILE)) {
    const raw = fs.readFileSync(LOCK_FILE, 'utf-8').trim();
    const existingPid = Number(raw);
    if (isProcessAlive(existingPid)) {
      return false;
    }
    fs.rmSync(LOCK_FILE, { force: true });
  }
  fs.writeFileSync(LOCK_FILE, String(process.pid), 'utf-8');
  return true;
}

async function main() {
  if (!acquireLock()) {
    console.log('Another pipeline instance is already running. Exiting cleanly.');
    process.exit(0);
  }

  try {
    const run = await runAutomationPipeline({
      triggeredBy: 'Headless CLI Runner',
      cleanupImages: process.env.KEEP_PROCESSED_IMAGES !== 'true',
    });
    console.log(JSON.stringify({ status: run.status, summary: run.summary }, null, 2));
    process.exit(run.status === 'completed' ? 0 : 1);
  } finally {
    fs.rmSync(LOCK_FILE, { force: true });
  }
}

main().catch((err) => {
  console.error('Headless pipeline failed:', err);
  fs.rmSync(LOCK_FILE, { force: true });
  process.exit(1);
});
