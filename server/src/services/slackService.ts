import { v4 as uuid } from 'uuid';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import { QAReport, SKUExecutionResult, SlackNotificationRecord } from '../types/index.js';

async function postSlackPayload(payload: Record<string, unknown>): Promise<{
  delivered: boolean;
  mode: 'live' | 'simulated';
}> {
  const webhookUrl = (
    stateStore.getStoreConnection().slackWebhookUrl ||
    env.slackWebhookUrl ||
    ''
  ).trim();
  if (!webhookUrl) {
    return { delivered: true, mode: 'simulated' };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return { delivered: res.ok, mode: 'live' };
  } catch {
    return { delivered: false, mode: 'live' };
  }
}

export async function sendGoLiveSlackNotification(
  liveResults: SKUExecutionResult[]
): Promise<SlackNotificationRecord | null> {
  if (liveResults.length === 0) return null;

  const lines = liveResults.map(
    (r) =>
      `• *${r.sku}* — ${r.normalized?.title || r.title} | QA Score: *${r.qaReport?.score ?? 100}/100* | Live URL: ${r.productUrl}`
  );

  const title = `✅ Automated QA Passed & Published Live (${liveResults.length} SKU${liveResults.length > 1 ? 's' : ''})`;
  const body = `All content, pricing, images, and preview URL checks matched the Master Sheet. Products are now *ACTIVE* on Shopify:\n${lines.join('\n')}`;

  const delivery = await postSlackPayload({
    text: `${title}\n${body}`,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: title },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: body },
      },
    ],
  });

  const record: SlackNotificationRecord = {
    id: uuid(),
    type: 'go_live',
    channel: env.slackChannelName,
    sentAt: new Date().toISOString(),
    delivered: delivery.delivered,
    mode: delivery.mode,
    title,
    body,
    skus: liveResults.map((r) => r.sku),
  };
  stateStore.addSlackNotification(record);
  return record;
}

export async function sendExceptionReportSlackNotification(
  rejectedReports: QAReport[]
): Promise<SlackNotificationRecord | null> {
  if (rejectedReports.length === 0) return null;

  const lines = rejectedReports.map(
    (rep) =>
      `• *${rep.sku}* (Row ${rep.rowNumber}) — *Not to take* | Codes: \`${rep.reasonCodes.join(', ')}\`\n   ↳ Reason: ${rep.summaryReason}`
  );

  const title = `🚨 Unpublished SKU Exception Report (${rejectedReports.length} Blocked from Go Live)`;
  const body = `The following SKUs failed Automated AI QA and remain in *Draft* (\`Not to take\`). Fix the listed issues in the Master Sheet and reset status to *Upload* to re-run:\n${lines.join('\n')}`;

  const delivery = await postSlackPayload({
    text: `${title}\n${body}`,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: title },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: body },
      },
    ],
  });

  const record: SlackNotificationRecord = {
    id: uuid(),
    type: 'exception_report',
    channel: env.slackChannelName,
    sentAt: new Date().toISOString(),
    delivered: delivery.delivered,
    mode: delivery.mode,
    title,
    body,
    skus: rejectedReports.map((r) => r.sku),
  };
  stateStore.addSlackNotification(record);
  return record;
}
