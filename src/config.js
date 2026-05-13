import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(rootDir, 'data');

function numberEnv(name, fallback, minimum) {
  const raw = Number.parseInt(process.env[name] ?? '', 10);
  const value = Number.isFinite(raw) ? raw : fallback;
  return Math.max(value, minimum);
}

export const config = {
  rootDir,
  dataDir,
  statePath: path.join(dataDir, 'state.json'),
  publicDir: path.join(rootDir, 'public'),
  port: numberEnv('PORT', 3000, 1),
  host: process.env.HOST ?? '0.0.0.0',
  thresholdYen: numberEnv('THRESHOLD_YEN', 1000, 1),
  departureFilter: process.env.DEPARTURE_FILTER ?? '',
  intervalMinutes: numberEnv('MONITOR_INTERVAL_MINUTES', 15, 10),
  seedExistingOnFirstRun: (process.env.SEED_EXISTING_ON_FIRST_RUN ?? 'true') !== 'false',
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000',
  discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL ?? '',
  discordMention: process.env.DISCORD_MENTION ?? '',
  sourceUrl: 'https://www.bushikaku.net/'
};
