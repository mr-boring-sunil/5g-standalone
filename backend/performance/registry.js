const metrics = new Map();
const templates = new Map();
const collectors = new Map();

export function registerMetric(definition) {
  const { id, query, label, min = 0, max = Number.MAX_SAFE_INTEGER } = definition;
  if (!/^[a-z][a-z0-9-]+$/.test(id) || typeof query !== 'string' || !query.trim()
    || (label && !/^[a-z_][a-z0-9_]*$/.test(label)) || !Number.isFinite(min) || !Number.isFinite(max)
    || min >= max || metrics.has(id)) throw new Error('Invalid or duplicate metric definition');
  metrics.set(id, Object.freeze({ ...definition, min, max }));
}

export function registerAlertTemplate(template) {
  if (templates.has(template.id) || !validateRule(template)) throw new Error('Invalid or duplicate alert template');
  templates.set(template.id, Object.freeze({ ...template }));
}

export function registerCollector(name, collect) {
  if (!/^ran_[a-zA-Z0-9_]+$/.test(name) || typeof collect !== 'function' || collectors.has(name)) {
    throw new Error('Invalid or duplicate collector');
  }
  collectors.set(name, collect);
}

export async function exposition() {
  const lines = await Promise.all([...collectors].map(async ([name, collect]) => {
    const value = await collect();
    if (!Number.isFinite(value)) throw new Error('Collector returned no finite sample');
    return `# TYPE ${name} gauge\n${name} ${value}\n`;
  }));
  return lines.join('');
}

export const getMetric = (id) => metrics.get(id);
export const metricCatalog = () => [...metrics.values()].map(({ query, ...metadata }) => metadata);
export const alertTemplates = () => [...templates.values()];

export function validateRule(body) {
  const definition = getMetric(body?.metricId);
  if (!definition || !['above', 'below'].includes(body.direction) || !Number.isFinite(body.threshold)
    || body.threshold < definition.min || body.threshold > definition.max
    || !Number.isInteger(body.holdSeconds) || body.holdSeconds < 0 || body.holdSeconds > 86400
    || typeof body.enabled !== 'boolean'
    || (body.series !== null && (!definition.label || typeof body.series !== 'string'
      || !body.series.trim() || body.series.length > 256 || /[\u0000-\u001f]/.test(body.series)))) return null;
  return { metricId: body.metricId, direction: body.direction, threshold: body.threshold,
    holdSeconds: body.holdSeconds, enabled: body.enabled, series: body.series };
}

const filesystem = 'job="node",fstype!~"tmpfs|devtmpfs|overlay|squashfs|nsfs|ramfs|autofs"';
const receive = 'rate(node_network_receive_bytes_total{job="node"}[2m]) * 8';
const transmit = 'rate(node_network_transmit_bytes_total{job="node"}[2m]) * 8';
const speed = '(node_network_speed_bytes{job="node"} > 0) * 8';
const percent = { unit: '%', max: 100 };
function hostMetric(definition) {
  registerMetric({ ...definition, query: `(${definition.query}) and on() (max(up{job="node"}) == 1)` });
}
hostMetric({ id: 'cpu', title: 'CPU usage', ...percent,
  query: '100 * (1 - avg(rate(node_cpu_seconds_total{job="node",mode="idle"}[2m])))' });
hostMetric({ id: 'memory', title: 'Memory used', ...percent,
  query: '100 * (1 - node_memory_MemAvailable_bytes{job="node"} / node_memory_MemTotal_bytes{job="node"})' });
hostMetric({ id: 'disk-use', title: 'Disk used', ...percent, label: 'mountpoint',
  query: `100 * (1 - node_filesystem_avail_bytes{${filesystem}} / (node_filesystem_size_bytes{${filesystem}} > 0))` });
hostMetric({ id: 'disk-capacity', title: 'Disk capacity', unit: 'bytes', label: 'mountpoint',
  query: `node_filesystem_size_bytes{${filesystem}}` });
hostMetric({ id: 'disk-used-bytes', title: 'Disk used', unit: 'bytes', label: 'mountpoint',
  query: `node_filesystem_size_bytes{${filesystem}} - node_filesystem_avail_bytes{${filesystem}}` });
hostMetric({ id: 'rx', title: 'Receive throughput', unit: 'bit/s', label: 'device', query: receive });
hostMetric({ id: 'tx', title: 'Transmit throughput', unit: 'bit/s', label: 'device', query: transmit });
hostMetric({ id: 'rx-utilization', title: 'Receive link utilization', unit: '%', label: 'device',
  query: `100 * (${receive}) / (${speed})` });
hostMetric({ id: 'tx-utilization', title: 'Transmit link utilization', unit: '%', label: 'device',
  query: `100 * (${transmit}) / (${speed})` });
registerAlertTemplate({ id: 'cpu-high', title: 'Sustained high CPU', metricId: 'cpu', series: null,
  direction: 'above', threshold: 90, holdSeconds: 120, enabled: true });
registerCollector('ran_api_up', () => 1);
