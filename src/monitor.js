import { config } from './config.js';
import { fetchLowestPriceDeals, filterByDeparture, findEligibleDeals } from './scraper.js';
import { notifySubscribers } from './notifier.js';
import { readState, trimList, updateState } from './store.js';

let running = false;
let lastResult = null;

export async function runCheck({ notify = true, forceNotifyExisting = false } = {}) {
  if (running) {
    return { skipped: true, reason: '前回の確認がまだ実行中です。' };
  }

  running = true;
  const startedAt = new Date().toISOString();

  try {
    const stateBefore = await readState();
    const thresholdYen = stateBefore.settings?.thresholdYen ?? config.thresholdYen;
    const departureFilter = stateBefore.settings?.departureFilter ?? config.departureFilter;
    const deals = await fetchLowestPriceDeals();
    const eligibleDeals = filterByDeparture(findEligibleDeals(deals, thresholdYen), departureFilter);
    const seen = new Set(stateBefore.seenEligibleIds ?? []);
    const isFirstRun = !stateBefore.lastRun;
    const shouldSeed = isFirstRun && stateBefore.settings?.seedExistingOnFirstRun && !forceNotifyExisting;
    const newDeals = shouldSeed ? [] : eligibleDeals.filter((deal) => forceNotifyExisting || !seen.has(deal.id));
    const observedIds = eligibleDeals.map((deal) => deal.id);
    const notificationResult = notify ? await notifySubscribers(newDeals) : { sent: 0, failed: 0 };

    const event = {
      checkedAt: startedAt,
      totalDeals: deals.length,
      eligibleDeals: eligibleDeals.length,
      newDeals: newDeals.length,
      seeded: shouldSeed,
      notification: notificationResult
    };

    await updateState((state) => ({
      ...state,
      seenEligibleIds: [...new Set([...(state.seenEligibleIds ?? []), ...observedIds])],
      latestDeals: trimList(deals, 300),
      events: trimList([event, ...(state.events ?? [])], 100),
      lastRun: {
        ...event,
        finishedAt: new Date().toISOString()
      }
    }));

    lastResult = {
      ...event,
      thresholdYen,
      departureFilter,
      deals,
      eligibleDeals,
      newDeals
    };

    return lastResult;
  } catch (error) {
    const event = {
      checkedAt: startedAt,
      error: error.message
    };

    await updateState((state) => ({
      ...state,
      events: trimList([event, ...(state.events ?? [])], 100),
      lastRun: {
        ...event,
        finishedAt: new Date().toISOString()
      }
    }));

    lastResult = event;
    throw error;
  } finally {
    running = false;
  }
}

export function startMonitor() {
  const intervalMs = config.intervalMinutes * 60 * 1000;
  runCheck().catch((error) => {
    console.error(`[monitor] ${error.message}`);
  });

  return setInterval(() => {
    runCheck().catch((error) => {
      console.error(`[monitor] ${error.message}`);
    });
  }, intervalMs);
}

export function getMonitorStatus() {
  const summary = lastResult
    ? {
        checkedAt: lastResult.checkedAt,
        totalDeals: lastResult.totalDeals,
        eligibleDeals: Array.isArray(lastResult.eligibleDeals) ? lastResult.eligibleDeals.length : lastResult.eligibleDeals,
        newDeals: Array.isArray(lastResult.newDeals) ? lastResult.newDeals.length : lastResult.newDeals,
        seeded: lastResult.seeded,
        departureFilter: lastResult.departureFilter,
        error: lastResult.error
      }
    : null;

  return {
    running,
    lastResult: summary,
    intervalMinutes: config.intervalMinutes
  };
}
