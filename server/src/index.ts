import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import cron from 'node-cron';
import { env } from './config/env.js';
import apiRouter from './routes/api.js';
import { stateStore } from './store/stateStore.js';
import { getPipelineRunningState, runAutomationPipeline } from './services/pipelineService.js';

const app = express();

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: env.automationMode,
    timestamp: new Date().toISOString(),
  });
});

// Serve sharp-processed product images for instant QA visual inspection & simulation previews
fs.mkdirSync(env.processedImagesDir, { recursive: true });
app.use('/processed-images', express.static(env.processedImagesDir));

// API routes
app.use('/api', apiRouter);

// Serve built React frontend in production
const clientDistDir = path.join(env.rootDir, 'dist', 'client');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

// Background Auto-Polling Scheduler (watches Master Sheet for rows marked "Upload")
if (!process.env.VERCEL && cron.validate(env.autoPollCron)) {
  cron.schedule(env.autoPollCron, async () => {
    if (!stateStore.isAutoPollEnabled() || getPipelineRunningState()) {
      return;
    }
    try {
      const sheet = stateStore.getMasterSheet();
      const hasPending = sheet.some(
        (r) => r.automationStatus === 'Upload' || r.automationStatus === 'Price Update'
      );
      if (hasPending || stateStore.getStoreConnection().mode === 'live') {
        console.log(`[Auto-Poll] Triggering automated catalog pipeline (${env.autoPollCron})...`);
        await runAutomationPipeline({ triggeredBy: 'Auto-Poll Scheduler' });
      }
    } catch (err) {
      console.error('[Auto-Poll] Pipeline error:', err);
    }
  });
}

if (!process.env.VERCEL) {
  app.listen(env.port, () => {
    console.log(`\n🚀 Shopify AI Product Automation & Export Portal running on http://localhost:${env.port}`);
    console.log(`   Mode: ${env.automationMode.toUpperCase()} | Unicommerce Inventory Write Guard: ACTIVE (Read-Only)`);
    console.log(`   Auto-Poll Cron: ${env.autoPollCron} (${stateStore.isAutoPollEnabled() ? 'ENABLED' : 'PAUSED'})\n`);
  });
}

export default app;
