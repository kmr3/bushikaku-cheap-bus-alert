import webpush from 'web-push';
import { config } from './config.js';
import { updateState } from './store.js';

export async function ensureVapidKeys() {
  let publicKey = null;

  await updateState((state) => {
    if (!state.vapidKeys) {
      state.vapidKeys = webpush.generateVAPIDKeys();
    }
    publicKey = state.vapidKeys.publicKey;
    webpush.setVapidDetails(
      `mailto:local-user@example.com`,
      state.vapidKeys.publicKey,
      state.vapidKeys.privateKey
    );
    return state;
  });

  return publicKey;
}

export function configureWebPush(vapidKeys) {
  if (!vapidKeys) return;
  webpush.setVapidDetails(
    `mailto:local-user@example.com`,
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );
}

function formatYen(value) {
  return `${Number(value).toLocaleString('ja-JP')}円`;
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildDiscordPayload(deal, index, total) {
  const mention = config.discordMention ? `${config.discordMention}\n` : '';
  const countLabel = total > 1 ? ` ${index + 1}/${total}` : '';

  return {
    username: 'バス最安値アラート',
    content: `${mention}${config.thresholdYen.toLocaleString('ja-JP')}円以下の新着バス候補${countLabel}`,
    embeds: [
      {
        title: `${deal.route} / ${deal.month}`,
        url: deal.url,
        description: `**${formatYen(deal.priceYen)}**`,
        color: 1273699,
        fields: [
          {
            name: 'リンク',
            value: deal.url,
            inline: false
          }
        ],
        footer: {
          text: 'バス比較なび 最安値情報'
        },
        timestamp: new Date().toISOString()
      }
    ]
  };
}

async function notifyDiscord(deals) {
  if (!config.discordWebhookUrl) return { enabled: false, sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  let lastError = null;

  for (const [index, deal] of deals.entries()) {
    const response = await fetch(config.discordWebhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(buildDiscordPayload(deal, index, deals.length))
    });

    if (response.ok) {
      sent += 1;
      await sleep(350);
      continue;
    }

    if (response.status === 429) {
      const rateLimit = await response.json().catch(() => ({}));
      const retryAfterMs = Math.ceil(Number(rateLimit.retry_after ?? 1) * 1000);
      await sleep(Math.max(retryAfterMs, 1000));

      const retry = await fetch(config.discordWebhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildDiscordPayload(deal, index, deals.length))
      });

      if (retry.ok) {
        sent += 1;
        await sleep(350);
        continue;
      }

      const body = await retry.text().catch(() => '');
      failed += 1;
      lastError = `Discord通知に失敗しました: HTTP ${retry.status} ${body}`;
      console.error(`[discord] ${lastError}`);
      continue;
    }

      const body = await response.text().catch(() => '');
    failed += 1;
    lastError = `Discord通知に失敗しました: HTTP ${response.status} ${body}`;
    console.error(`[discord] ${lastError}`);
  }

  return { enabled: true, sent, failed, error: lastError };
}

async function notifyWebPush(deals) {
  if (deals.length === 0) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  const staleEndpoints = new Set();

  const state = await updateState((current) => current);
  configureWebPush(state.vapidKeys);

  const payload = JSON.stringify({
    title: `${deals.length}件の${config.thresholdYen.toLocaleString('ja-JP')}円以下バス候補`,
    body: `${deals[0].route} ${deals[0].month} ${formatYen(deals[0].priceYen)} ほか`,
    url: config.publicBaseUrl,
    deals
  });

  await Promise.all(
    state.subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(subscription, payload);
        sent += 1;
      } catch (error) {
        failed += 1;
        if (error.statusCode === 404 || error.statusCode === 410) {
          staleEndpoints.add(subscription.endpoint);
        }
      }
    })
  );

  if (staleEndpoints.size > 0) {
    await updateState((current) => ({
      ...current,
      subscriptions: current.subscriptions.filter((item) => !staleEndpoints.has(item.endpoint))
    }));
  }

  return { sent, failed };
}

export async function notifySubscribers(deals) {
  if (deals.length === 0) {
    return {
      webPush: { sent: 0, failed: 0 },
      discord: { enabled: Boolean(config.discordWebhookUrl), sent: 0, failed: 0 }
    };
  }

  const [webPush, discord] = await Promise.all([
    notifyWebPush(deals),
    notifyDiscord(deals)
  ]);

  return { webPush, discord };
}
