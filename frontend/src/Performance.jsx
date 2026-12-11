import React, { useEffect, useRef, useState } from 'react';
import { request } from './auth.jsx';

const root = '/performance';
const colors = ['#1763ac', '#b94719', '#16704e', '#7434a6', '#9e3865'];
const emptyRule = { metricId: 'cpu', series: null, direction: 'above', threshold: 90, holdSeconds: 120, enabled: true };

function HistoryPlot({ rows, unit }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const { width, height } = canvas.current;
    ctx.clearRect(0, 0, width, height);
    const points = rows.flatMap((row) => row.points);
    const values = points.filter((point) => point[1] !== null);
    if (!values.length) return;
    const start = points.reduce((min, [time]) => Math.min(min, time), Infinity);
    const end = points.reduce((max, [time]) => Math.max(max, time), -Infinity);
    const low = values.reduce((min, [, value]) => Math.min(min, value), 0);
    const high = values.reduce((max, [, value]) => Math.max(max, value), 1);
    const x = (time) => 80 + ((time - start) / Math.max(1, end - start)) * (width - 100);
    const y = (value) => 15 + (1 - (value - low) / Math.max(1, high - low)) * (height - 45);
    ctx.fillStyle = '#172a3f';
    ctx.font = '12px sans-serif';
    for (const value of [low, (low + high) / 2, high]) {
      ctx.strokeStyle = '#dbe4ec';
      ctx.beginPath();
      ctx.moveTo(80, y(value));
      ctx.lineTo(width - 20, y(value));
      ctx.stroke();
      ctx.fillText(`${Number(value.toPrecision(4))} ${unit}`, 0, y(value) + 4);
    }
    ctx.fillText(new Date(start * 1000).toLocaleString(), 80, height - 5);
    ctx.textAlign = 'right';
    ctx.fillText(new Date(end * 1000).toLocaleString(), width - 20, height - 5);
    ctx.textAlign = 'left';
    rows.forEach(({ points: samples }, index) => {
      ctx.strokeStyle = colors[index % colors.length];
      let drawing = false;
      let previousTime;
      const step = samples.length > 1
        ? samples.slice(1).reduce((min, [time], i) => Math.min(min, time - samples[i][0]), Infinity)
        : Infinity;
      ctx.beginPath();
      for (const [time, value] of samples) {
        if (value === null) drawing = false;
        else if (drawing && time - previousTime <= step * 1.5) ctx.lineTo(x(time), y(value));
        else {
          ctx.moveTo(x(time), y(value));
          ctx.lineTo(x(time) + 1, y(value));
          drawing = true;
        }
        previousTime = time;
      }
      ctx.stroke();
    });
  }, [rows, unit]);
  return <>
    <canvas className="performance-chart" width="900" height="250" ref={canvas} role="img"
      aria-label={`Time series chart in ${unit}. Download the CSV for exact samples.`} />
    <ul>{rows.map((row, i) => <li key={row.name ?? i} style={{ color: colors[i % colors.length] }}>{row.name ?? 'Host'}</li>)}</ul>
  </>;
}

function downloadHistory(rows, metric, range) {
  const quote = (value) => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const records = rows.flatMap((row) => row.points.map(([time, value]) =>
    [metric.id, row.name, new Date(time * 1000).toISOString(), value, metric.unit].map(quote).join(',')));
  const content = new Blob([['metric,series,time,value,unit', ...records].join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = `performance-${metric.id}-${range}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Performance({ role }) {
  const [catalog, setCatalog] = useState({ metrics: [], templates: [] });
  const [health, setHealth] = useState(null);
  const [alerts, setAlerts] = useState({ alerts: [], rules: [], states: [] });
  const [metricId, setMetricId] = useState('cpu');
  const [range, setRange] = useState('1h');
  const [samples, setSamples] = useState(null);
  const [rule, setRule] = useState(emptyRule);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const metric = catalog.metrics.find((item) => item.id === metricId);
  const ruleMetric = catalog.metrics.find((item) => item.id === rule.metricId);
  const writable = role === 'administrator' || role === 'operator';

  async function refresh() {
    const results = await Promise.allSettled([
      request(root + '/metrics'), request(root + '/health'), request(root + '/alerts'),
    ]);
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') [setCatalog, setHealth, setAlerts][index](result.value);
    });
    const failure = results.find((result) => result.status === 'rejected');
    setError(failure ? failure.reason.message : '');
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const result = await request(`${root}/history?metric=${encodeURIComponent(metricId)}&range=${range}`);
        if (active) { setSamples(result.series); setHistoryError(''); }
      } catch (failure) {
        if (active) { setSamples(null); setHistoryError(failure.message); }
      } finally { busy = false; }
    }
    setSamples(null);
    setHistoryError('');
    void load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [metricId, range]);

  function edit(item) {
    setEditing(item.id);
    setRule({ metricId: item.metric_id, direction: item.direction, threshold: item.threshold,
      holdSeconds: item.hold_seconds, enabled: item.enabled, series: item.series });
  }

  async function save(event) {
    event.preventDefault();
    try {
      await request(root + '/rules' + (editing ? '/' + editing : ''), {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(rule),
      });
      setEditing(null);
      setRule(emptyRule);
      await refresh();
    } catch (failure) { setError(failure.message); }
  }

  return <section>
    {error && <p role="alert">{error}</p>}
    <h2>Service health</h2>
    <p>Prometheus {health?.prometheus ?? 'checking'}</p>
    {health?.targets.length ? <ul>{health.targets.map((target) => (
      <li key={target.job + target.instance}>{target.job} · {target.instance} · {target.status}</li>
    ))}</ul> : <p>Scrape targets unavailable</p>}
    <h2>Latest measurements</h2>
    <div className="network-table"><table>
      <thead><tr><th>Metric</th><th>Series</th><th>Value</th></tr></thead>
      <tbody>{catalog.metrics.flatMap((item) => item.available
        ? item.series.map((row, i) => <tr key={item.id + (row.name ?? i)}>
          <th scope="row">{item.title}</th><td>{row.name ?? 'Host'}</td>
          <td>{row.points[0]?.[1] === null ? 'Unavailable' : `${Number(row.points[0][1].toPrecision(5))} ${item.unit}`}</td>
        </tr>)
        : [<tr key={item.id}><th scope="row">{item.title}</th><td>—</td><td>Unavailable</td></tr>])}</tbody>
    </table></div>
    <h3>Latest lab probes</h3>
    {['ping', 'throughput'].map((test) => {
      const probe = health?.probes.find((entry) => entry.after_state?.test === test);
      const result = probe?.after_state;
      return <p key={test}>{test === 'ping' ? 'Ping' : 'Throughput'} · {result
        ? test === 'ping'
          ? `${result.lossPercent}% packet loss; ${result.roundTripMs?.average ?? 'unavailable'} ms average RTT`
          : `${(result.receiverBitsPerSecond / 1000000).toFixed(2)} Mbit/s received`
        : 'Unavailable'}</p>;
    })}
    <h2>Metric history</h2>
    <form>
      <label>Metric <select value={metricId} onChange={(event) => setMetricId(event.target.value)}>
        {catalog.metrics.map((item) => <option key={item.id} value={item.id}>{item.title} ({item.unit})</option>)}
      </select></label>
      <label>Range <select value={range} onChange={(event) => setRange(event.target.value)}>
        {['1h', '6h', '24h', '7d', '30d'].map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <button type="button" disabled={!metric || !samples?.length} onClick={() => downloadHistory(samples, metric, range)}>Download CSV</button>
    </form>
    {historyError && <p role="status">{historyError}</p>}
    {samples && (samples.length && metric ? <HistoryPlot rows={samples} unit={metric.unit} /> : <p>No samples in this range</p>)}
    <h2>Thresholds and alerts</h2>
    {writable && <form onSubmit={save}>
      <label>Template <select value="" onChange={(event) => {
        const template = catalog.templates.find((item) => item.id === event.target.value);
        if (template) { setRule(template); setEditing(null); }
      }}>
        <option value="">Choose template</option>
        {catalog.templates.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <label>Metric <select value={rule.metricId} onChange={(event) => setRule({ ...rule, metricId: event.target.value, series: null })}>
        {catalog.metrics.map((item) => <option key={item.id} value={item.id}>{item.title} ({item.unit})</option>)}
      </select></label>
      {ruleMetric?.label && <label>Series <select value={rule.series ?? ''} onChange={(event) => setRule({ ...rule, series: event.target.value || null })}>
        <option value="">All series</option>
        {[...new Set([rule.series, ...ruleMetric.series.map((row) => row.name)].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}
      </select></label>}
      <label>Condition <select value={rule.direction} onChange={(event) => setRule({ ...rule, direction: event.target.value })}>
        <option value="above">Above</option><option value="below">Below</option>
      </select></label>
      <label>Threshold <input type="number" min={ruleMetric?.min} max={ruleMetric?.max} step="any" required
        value={rule.threshold} onChange={(event) => setRule({ ...rule, threshold: event.target.value === '' ? '' : Number(event.target.value) })} /></label>
      <label>Hold (seconds) <input type="number" min="0" max="86400" required value={rule.holdSeconds}
        onChange={(event) => setRule({ ...rule, holdSeconds: event.target.value === '' ? '' : Number(event.target.value) })} /></label>
      <label><input type="checkbox" checked={rule.enabled} onChange={(event) => setRule({ ...rule, enabled: event.target.checked })} /> Enabled</label>
      <button disabled={!ruleMetric}>{editing ? 'Save threshold' : 'Add threshold'}</button>
      {editing && <button type="button" onClick={() => { setEditing(null); setRule(emptyRule); }}>Cancel</button>}
    </form>}
    <ul>{alerts.rules.map((item) => <li key={item.id}>
      {catalog.metrics.find((entry) => entry.id === item.metric_id)?.title ?? item.metric_id} · {item.series ?? 'all series'}
      {' · '}{item.direction} {item.threshold} for {item.hold_seconds}s
      {' · '}{!item.enabled ? 'disabled' : alerts.states.some((state) => state.rule_id === item.id && state.fresh) ? 'evaluating' : 'unavailable'}
      {' '}{writable && <button type="button" onClick={() => edit(item)}>Edit</button>}
    </li>)}</ul>
    {alerts.alerts.length ? <ul>{alerts.alerts.map((item) => <li key={item.id}>
      {item.rule_snapshot.metric_id} · {item.series || 'Host'} · {item.closed_at ? `resolved (${item.close_reason})` : 'firing'}
      {' · '}{new Date(item.opened_at).toLocaleString()}
    </li>)}</ul> : <p>No alerts recorded</p>}
  </section>;
}
