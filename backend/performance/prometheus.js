import { getMetric } from './registry.js';

export const ranges = Object.freeze({
  '1h': [3600, 15], '6h': [21600, 60], '24h': [86400, 180],
  '7d': [604800, 900], '30d': [2592000, 3600],
});

export async function queryPrometheus(path, params) {
  const base = new URL(process.env.PROMETHEUS_URL || 'http://127.0.0.1:9090');
  if (!['http:', 'https:'].includes(base.protocol)) throw new Error('Invalid Prometheus URL');
  const url = new URL('/api/v1/' + path, base);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
  const body = await response.json();
  if (!response.ok || body.status !== 'success' || !Array.isArray(body.data?.result)) throw new Error('Prometheus unavailable');
  return body.data.result;
}

function point([timestamp, value]) {
  const number = Number(value);
  return [timestamp, Number.isFinite(number) ? number : null];
}

function series(rows, definition, range) {
  return rows.map((row) => ({
    name: definition.label ? row.metric[definition.label] ?? null : null,
    points: range ? row.values.map(point) : [point(row.value)],
  })).filter((row) => !definition.label || row.name !== null);
}

export async function readMetric(id, range) {
  const definition = getMetric(id);
  if (!definition) throw new Error('Unknown metric');
  const query = definition.query;
  if (range) {
    const [duration, step] = ranges[range];
    const end = Math.floor(Date.now() / 1000);
    return series(await queryPrometheus('query_range', { query, end, start: end - duration, step }), definition, true);
  }
  return series(await queryPrometheus('query', { query, lookback_delta: '45s' }), definition, false);
}
