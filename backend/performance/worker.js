import { setTimeout } from 'node:timers/promises';
import pg from 'pg';
import { evaluateRules } from './evaluate.js';

if (process.getuid?.() === 0) throw new Error('Run the performance evaluator as an unprivileged user.');
const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
pool.on('error', () => console.error('Performance evaluator database connection failed.'));
const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop.abort());
try {
  while (!stop.signal.aborted) {
    const start = Date.now();
    try { await evaluateRules(pool); } catch { console.error('Performance alert evaluation failed.'); }
    try { await setTimeout(Math.max(0, 15000 - (Date.now() - start)), undefined, { signal: stop.signal }); }
    catch (error) { if (!stop.signal.aborted) throw error; }
  }
} finally {
  await pool.end();
}
