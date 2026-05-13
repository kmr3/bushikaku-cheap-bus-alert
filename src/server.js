import express from 'express';
import { config } from './config.js';
import { ensureVapidKeys } from './notifier.js';
import { getMonitorStatus, runCheck, startMonitor } from './monitor.js';
import { ensureState, readState, stateFilePath, updateState } from './store.js';

await ensureState();
const publicKey = await ensureVapidKeys();

const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(express.static(config.publicDir));

app.get('/healthz', (_request, response) => {
  response.json({ ok: true });
});

app.get('/api/config', async (_request, response) => {
  const state = await readState();
  response.json({
    publicKey,
    thresholdYen: state.settings.thresholdYen,
    departureFilter: state.settings.departureFilter,
    intervalMinutes: state.settings.intervalMinutes,
    sourceUrl: config.sourceUrl,
    statePath: stateFilePath()
  });
});

app.get('/api/status', async (_request, response) => {
  const state = await readState();
  response.json({
    monitor: getMonitorStatus(),
    lastRun: state.lastRun,
    events: state.events.slice(0, 10),
    latestDeals: state.latestDeals.slice(0, 60),
    subscriptions: state.subscriptions.length,
    settings: state.settings
  });
});

app.post('/api/subscriptions', async (request, response) => {
  const subscription = request.body;
  if (!subscription?.endpoint) {
    response.status(400).json({ error: '通知の登録情報が不正です。' });
    return;
  }

  const state = await updateState((current) => {
    const withoutDuplicate = current.subscriptions.filter((item) => item.endpoint !== subscription.endpoint);
    return {
      ...current,
      subscriptions: [subscription, ...withoutDuplicate]
    };
  });

  response.json({ ok: true, subscriptions: state.subscriptions.length });
});

app.delete('/api/subscriptions', async (request, response) => {
  const endpoint = request.body?.endpoint;
  if (!endpoint) {
    response.status(400).json({ error: '解除する通知登録が見つかりません。' });
    return;
  }

  const state = await updateState((current) => ({
    ...current,
    subscriptions: current.subscriptions.filter((item) => item.endpoint !== endpoint)
  }));

  response.json({ ok: true, subscriptions: state.subscriptions.length });
});

app.post('/api/check', async (request, response) => {
  try {
    const result = await runCheck({
      notify: request.body?.notify !== false,
      forceNotifyExisting: request.body?.forceNotifyExisting === true
    });
    response.json({
      ok: true,
      skipped: result.skipped ?? false,
      lastRun: {
        checkedAt: result.checkedAt,
        totalDeals: result.totalDeals,
        eligibleDeals: result.eligibleDeals?.length ?? result.eligibleDeals,
        newDeals: result.newDeals?.length ?? result.newDeals,
        seeded: result.seeded,
        notification: result.notification
      },
      newDeals: result.newDeals ?? []
    });
  } catch (error) {
    response.status(500).json({ ok: false, error: error.message });
  }
});

app.listen(config.port, config.host, () => {
  startMonitor();
  console.log(`Cheap Bus Alert is running on ${config.host}:${config.port}`);
});
