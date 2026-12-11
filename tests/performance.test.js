import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { transaction } from '../backend/auth/store.js';
import { applyEvaluation, evaluateRules } from '../backend/performance/evaluate.js';
import { readMetric } from '../backend/performance/prometheus.js';
import { exposition, registerCollector, registerMetric, validateRule } from '../backend/performance/registry.js';

const rule = { metricId: 'cpu', series: null, direction: 'above', threshold: 80, holdSeconds: 15, enabled: true };

test('performance registry validates thresholds and exposes registered metrics', async () => {
  assert.deepEqual(validateRule(rule), rule);
  assert.equal(validateRule({ ...rule, metricId: 'up or vector(1)' }), null);
  assert.equal(validateRule({ ...rule, threshold: 101 }), null);
  assert.equal(validateRule({ ...rule, series: 'host' }), null);
  registerMetric({ id: 'test-metric', unit: 'count', query: 'ran_test_value' });
  registerCollector('ran_test_value', () => 7);
  assert.match(await exposition(), /ran_test_value 7/);
  assert.throws(() => registerMetric({ id: 'test-metric', query: 'other' }), /duplicate/);
});

test('durable rule evaluation handles missing samples and concurrent firings', {
  skip: process.env.AUTH_INTEGRATION !== '1' && 'Requires migrated disposable PostgreSQL',
}, async (context) => {
  const pool = new pg.Pool();
  context.after(() => pool.end());
  const { rows: [created] } = await pool.query(`
    INSERT INTO performance_rules (metric_id,direction,threshold,hold_seconds)
    VALUES ('cpu','above',80,15) RETURNING *
  `);
  const now = Date.now();
  const evaluate = (seconds, value) => transaction(pool, (db) => applyEvaluation(db, created,
    value === null ? [] : [{ name: null, points: [[0, value]] }], new Date(now + seconds * 1000)));
  const events = async () => (await pool.query(
    'SELECT * FROM performance_alerts WHERE rule_id=$1 ORDER BY id', [created.id],
  )).rows;
  await evaluate(0, 90);
  await evaluate(15, null);
  await evaluate(30, 90);
  assert.equal((await events()).length, 0);
  await Promise.all([evaluate(45, 90), evaluate(45, 95)]);
  assert.equal((await events()).length, 1);
  await evaluate(60, null);
  assert.equal((await events())[0].closed_at, null);
  await evaluate(75, 60);
  assert.equal((await events())[0].close_reason, 'recovered');
});

test('Prometheus serves real node_exporter and application metrics', {
  skip: process.env.PERFORMANCE_INTEGRATION !== '1' && 'Requires configured real Prometheus and node_exporter',
}, async (context) => {
  for (const id of ['cpu', 'memory', 'disk-use', 'disk-capacity', 'rx', 'tx']) {
    assert.ok((await readMetric(id)).some((row) => Number.isFinite(row.points[0]?.[1])), id);
  }
  assert.ok((await readMetric('cpu', '1h')).some((row) => row.points.length > 0));
  registerMetric({ id: 'test-scrape', unit: 'count', query: 'ran_api_up{job="platform"}' });
  assert.equal((await readMetric('test-scrape'))[0].points[0][1], 1);
  if (process.env.AUTH_INTEGRATION === '1') {
    const pool = new pg.Pool();
    context.after(() => pool.end());
    const { rows: [created] } = await pool.query(`
      INSERT INTO performance_rules (metric_id,direction,threshold,hold_seconds)
      VALUES ('test-scrape','above',0,0) RETURNING id
    `);
    await evaluateRules(pool);
    const { rows } = await pool.query('SELECT opened_value FROM performance_alerts WHERE rule_id=$1', [created.id]);
    assert.deepEqual(rows, [{ opened_value: 1 }]);
  }
  const receivers = await readMetric('rx');
  assert.ok(receivers.some((row) => row.name === 'lo'));
});
