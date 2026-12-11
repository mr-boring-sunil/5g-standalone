import { audit, transaction } from '../auth/store.js';
import { jobId } from '../jobs/store.js';
import { alertTemplates, getMetric, metricCatalog, validateRule } from './registry.js';
import { queryPrometheus, ranges, readMetric } from './prometheus.js';

export function registerPerformanceRoutes(router, pool, { authenticate, wrap, data, fail }) {
  const root = '/performance';
  const unavailable = (res) => fail(res, 503, 'UNAVAILABLE', 'Prometheus data is unavailable.');
  router.get(root + '/metrics', authenticate, wrap(async (_req, res) => {
    const catalog = metricCatalog();
    const metrics = await Promise.all(catalog.map(async (metric) => {
      const series = await readMetric(metric.id).catch(() => []);
      return { ...metric, available: series.some((row) => row.points.some((point) => point[1] !== null)), series };
    }));
    return data(res, { metrics, templates: alertTemplates() });
  }));

  router.get(root + '/history', authenticate, wrap(async (req, res) => {
    const { metric, range } = req.query;
    if (typeof metric !== 'string' || !getMetric(metric) || typeof range !== 'string' || !Object.hasOwn(ranges, range)) {
      return fail(res, 400, 'INVALID_INPUT', 'Select a registered metric and supported time range.');
    }
    try {
      return data(res, { metric, range, series: await readMetric(metric, range) });
    } catch { return unavailable(res); }
  }));

  router.get(root + '/health', authenticate, wrap(async (_req, res) => {
    const targets = await queryPrometheus('query', { query: 'up', lookback_delta: '45s' }).catch(() => null);
    const { rows } = await pool.query(`
      SELECT after_state, completed_at FROM linux_configuration_history
      WHERE operation->>'operation' IN ('test.ping','test.throughput') AND outcome='VERIFIED'
      ORDER BY completed_at DESC LIMIT 20
    `);
    return data(res, {
      prometheus: targets ? 'available' : 'unavailable',
      targets: (targets ?? []).map(({ metric, value }) => ({
        job: metric.job, instance: metric.instance, status: value[1] === '1' ? 'up' : 'down',
      })),
      probes: rows,
    });
  }));

  router.get(root + '/alerts', authenticate, wrap(async (_req, res) => {
    const [rules, states, alerts] = await Promise.all([
      pool.query('SELECT * FROM performance_rules ORDER BY id'),
      pool.query(`SELECT *, (available AND evaluated_at > now() - interval '45 seconds') AS fresh
                  FROM performance_rule_state ORDER BY rule_id, series`),
      pool.query('SELECT * FROM performance_alerts ORDER BY (closed_at IS NULL) DESC, id DESC LIMIT 200'),
    ]);
    return data(res, { rules: rules.rows, states: states.rows, alerts: alerts.rows });
  }));

  const save = (editing) => wrap(async (req, res) => {
    if (!['administrator', 'operator'].includes(req.user.role)) {
      await audit(pool, 'performance.threshold', 'denied', req.user.id);
      return fail(res, 403, 'FORBIDDEN', 'Operator access required.');
    }
    const rule = validateRule(req.body);
    const id = editing ? jobId(req.params.id) : null;
    if (!rule || (editing && !id)) return fail(res, 400, 'INVALID_INPUT', 'Invalid threshold configuration.');
    const result = await transaction(pool, async (db) => {
      let existing;
      if (editing) {
        ({ rows: [existing] } = await db.query('SELECT * FROM performance_rules WHERE id=$1 FOR UPDATE', [id]));
        if (!existing) return null;
      } else {
        await db.query('SELECT pg_advisory_xact_lock(505005)');
        const count = await db.query('SELECT count(*)::int AS count FROM performance_rules');
        if (count.rows[0].count >= 100) return 'limit';
      }
      if (rule.series !== null && (existing?.series !== rule.series || existing.metric_id !== rule.metricId)) {
        const readings = await readMetric(rule.metricId).catch(() => null);
        if (!readings) return 'unavailable';
        if (!readings.some((reading) => reading.name === rule.series)) return 'series';
      }
      const values = [rule.metricId, rule.series, rule.direction, rule.threshold, rule.holdSeconds, rule.enabled];
      if (editing && values.every((value, index) => value === existing[
        ['metric_id', 'series', 'direction', 'threshold', 'hold_seconds', 'enabled'][index]
      ])) return existing;
      const { rows: [saved] } = editing
        ? await db.query(`UPDATE performance_rules SET metric_id=$1,series=$2,direction=$3,
            threshold=$4,hold_seconds=$5,enabled=$6,revision=revision+1 WHERE id=$7 RETURNING *`, [...values, id])
        : await db.query(`INSERT INTO performance_rules (metric_id,series,direction,threshold,hold_seconds,enabled)
            VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, values);
      if (editing) {
        await db.query(`UPDATE performance_alerts SET closed_at=now(),close_reason='configuration_changed'
          WHERE rule_id=$1 AND closed_at IS NULL`, [id]);
        await db.query('DELETE FROM performance_rule_state WHERE rule_id=$1', [id]);
      }
      await audit(db, editing ? 'performance.threshold.update' : 'performance.threshold.create', 'success', req.user.id);
      return saved;
    });
    if (!result) return fail(res, 404, 'NOT_FOUND', 'Threshold not found.');
    if (result === 'unavailable') return unavailable(res);
    if (result === 'series') return fail(res, 400, 'INVALID_INPUT', 'Unknown metric series.');
    if (result === 'limit') return fail(res, 409, 'LIMIT_REACHED', 'Threshold limit reached.');
    return data(res, result, editing ? 200 : 201);
  });
  router.post(root + '/rules', authenticate, save(false));
  router.patch(root + '/rules/:id', authenticate, save(true));
}
