import { ensureVapidKeys } from './notifier.js';
import { runCheck } from './monitor.js';
import { ensureState } from './store.js';

await ensureState();
await ensureVapidKeys();

const result = await runCheck({ notify: false });
console.log(JSON.stringify({
  checkedAt: result.checkedAt,
  totalDeals: result.deals.length,
  eligibleDeals: result.eligibleDeals.length,
  newDeals: result.newDeals.length,
  seeded: result.seeded,
  cheapest: result.eligibleDeals.slice(0, 10)
}, null, 2));
