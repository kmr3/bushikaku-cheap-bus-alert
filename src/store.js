import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

const emptyState = {
  version: 1,
  createdAt: null,
  vapidKeys: null,
  seenEligibleIds: [],
  subscriptions: [],
  latestDeals: [],
  events: [],
  lastRun: null,
  settings: {
    thresholdYen: config.thresholdYen,
    intervalMinutes: config.intervalMinutes,
    seedExistingOnFirstRun: config.seedExistingOnFirstRun
  }
};

export async function ensureState() {
  await fs.mkdir(config.dataDir, { recursive: true });
  try {
    await fs.access(config.statePath);
  } catch {
    await writeState({ ...emptyState, createdAt: new Date().toISOString() });
  }
}

export async function readState() {
  await ensureState();
  const raw = await fs.readFile(config.statePath, 'utf8');
  const state = { ...emptyState, ...JSON.parse(raw) };
  return {
    ...state,
    settings: {
      ...emptyState.settings,
      ...state.settings,
      thresholdYen: config.thresholdYen,
      departureFilter: config.departureFilter,
      intervalMinutes: config.intervalMinutes,
      seedExistingOnFirstRun: config.seedExistingOnFirstRun
    }
  };
}

export async function writeState(state) {
  await fs.mkdir(config.dataDir, { recursive: true });
  const tmpPath = `${config.statePath}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  await fs.rename(tmpPath, config.statePath);
}

export async function updateState(updater) {
  const state = await readState();
  const nextState = await updater(state);
  await writeState(nextState);
  return nextState;
}

export function trimList(items, limit) {
  return items.slice(0, limit);
}

export function stateFilePath() {
  return path.resolve(config.statePath);
}
