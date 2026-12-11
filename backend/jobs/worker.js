import { setTimeout } from 'node:timers/promises';
import pg from 'pg';
import { runNextJob } from './run.js';

if (process.getuid?.() === 0) throw new Error('Run the worker as an unprivileged user.');
const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
pool.on('error', () => console.error('An idle worker database connection failed.'));
const socketPath = process.env.HELPER_SOCKET || '/run/ran-helper/helper.sock';
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stopping = true; });
try {
  while (!stopping) {
    try {
      if (await runNextJob(pool, socketPath)) continue;
    } catch {
      console.error('Worker database operation failed.');
    }
    await setTimeout(500);
  }
} finally {
  await pool.end();
}
