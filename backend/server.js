import { startMetricsListener } from './performance/listener.js';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createApp } from './app.js';
import { attachJobUpdates } from './jobs/updates.js';
import { readConfig } from './config.js';

if (process.getuid?.() === 0) throw new Error('Run the API as an unprivileged user.');

const { host, port } = readConfig();
const { HTTPS_ORIGIN, TLS_CERT_PATH, TLS_KEY_PATH } = process.env;
if (!HTTPS_ORIGIN?.startsWith('https://') || new URL(HTTPS_ORIGIN).origin !== HTTPS_ORIGIN
  || !TLS_CERT_PATH || !TLS_KEY_PATH) {
  throw new Error('Set HTTPS_ORIGIN to an HTTPS origin and provide TLS_CERT_PATH and TLS_KEY_PATH.');
}
const frontend = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
pool.on('error', () => console.error('An idle PostgreSQL connection failed.'));
const server = createServer(
  { cert: readFileSync(TLS_CERT_PATH), key: readFileSync(TLS_KEY_PATH) },
  createApp({ pool, origin: HTTPS_ORIGIN, frontend }),
);
attachJobUpdates(server, pool, HTTPS_ORIGIN);
server.listen(port, host, () => console.log(`HTTPS API listening on ${host}:${port}`));

if (process.env.METRICS_PORT) startMetricsListener(process.env.METRICS_PORT);
