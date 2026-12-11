import { transaction } from '../auth/store.js';
import { readMetric } from './prometheus.js';

export async function applyEvaluation(db, rule, samples, now) {
  const guard = await db.query('SELECT 1 FROM performance_rules WHERE id=$1 AND revision=$2 AND enabled FOR UPDATE',
    [rule.id, rule.revision]);
  if (!guard.rowCount) return;
  const previous = await db.query('SELECT * FROM performance_rule_state WHERE rule_id=$1', [rule.id]);
  const old = new Map(previous.rows.map((state) => [state.series, state]));
  const readings = new Map(samples.filter((row) => rule.series === null || row.name === rule.series)
    .map((row) => [row.name ?? '', row.points.at(-1)?.[1] ?? null]));
  const names = new Set([...old.keys(), ...readings.keys()]);
  if (!names.size) names.add(rule.series ?? '');

  for (const name of names) {
    const state = old.get(name);
    if (state && state.evaluated_at >= now) continue;
    const value = readings.get(name);
    const available = Number.isFinite(value);
    const breached = available && (rule.direction === 'above' ? value > rule.threshold : value < rule.threshold);
    const continuous = state?.pending_since && now - state.evaluated_at <= 30000;
    const pending = breached ? (continuous ? state.pending_since : now) : null;
    if (pending && now - pending >= rule.hold_seconds * 1000) {
      await db.query(`
        INSERT INTO performance_alerts (rule_id,series,opened_at,opened_value,rule_snapshot)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (rule_id,series) WHERE closed_at IS NULL DO NOTHING
      `, [rule.id, name, now, value, rule]);
    } else if (available && !breached) {
      await db.query(`
        UPDATE performance_alerts SET closed_at=$3,close_reason='recovered'
        WHERE rule_id=$1 AND series=$2 AND closed_at IS NULL
      `, [rule.id, name, now]);
    }
    await db.query(`
      INSERT INTO performance_rule_state (rule_id,series,evaluated_at,pending_since,available)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT (rule_id,series) DO UPDATE
      SET evaluated_at=EXCLUDED.evaluated_at,pending_since=EXCLUDED.pending_since,available=EXCLUDED.available
    `, [rule.id, name, now, pending, available]);
  }
}

export async function evaluateRules(pool) {
  const { rows: rules } = await pool.query('SELECT * FROM performance_rules WHERE enabled ORDER BY id');
  const now = new Date();
  const metrics = new Map();
  await Promise.all([...new Set(rules.map((rule) => rule.metric_id))].map(async (id) => {
    metrics.set(id, await readMetric(id).catch(() => []));
  }));
  for (const rule of rules) {
    await transaction(pool, (db) => applyEvaluation(db, rule, metrics.get(rule.metric_id), now));
  }
}
