import React, { useEffect, useState } from 'react';
import { request } from './auth.jsx';

const operationOptions = [
  ['namespace.create', 'Create namespace'], ['namespace.delete', 'Delete namespace'],
  ['veth.create', 'Create veth pair'], ['veth.delete', 'Delete veth pair'],
  ['bridge.create', 'Create bridge'], ['bridge.delete', 'Delete bridge'],
  ['vlan.create', 'Create VLAN'], ['vlan.delete', 'Delete VLAN'],
  ['tc.apply', 'Apply traffic policy'], ['test.ping', 'Run ping test'], ['test.throughput', 'Run throughput test'],
  ['route.add', 'Add route'], ['route.replace', 'Replace route'], ['route.delete', 'Delete route'],
];

export function LinuxLab() {
  const [labs, setLabs] = useState([]);
  const [history, setHistory] = useState({ entries: [] });
  const [operation, setOperation] = useState('namespace.create');
  const [namespace, setNamespace] = useState('');
  const [message, setMessage] = useState('');
  const [job, setJob] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const lab = labs.find((item) => item.namespace === namespace);
  const [kind, action] = operation.split('.');
  const testing = kind === 'test';
  const deleting = action === 'delete';
  const creatingNamespace = operation === 'namespace.create';
  const selectingRoute = kind === 'route' && action !== 'add';

  function refresh() {
    request('/linux/labs').then((result) => { setLabs(result); setReady(true); }).catch((error) => {
      setReady(false);
      setMessage(error.message);
    });
    request('/linux/history').then(setHistory).catch((error) => setMessage(error.message));
  }

  useEffect(refresh, []);
  useEffect(() => {
    if (!job) return;
    function update(snapshot) {
      setMessage(snapshot.error_code ? `Job ${snapshot.id}: ${snapshot.error_code}` : `Job ${snapshot.id}: ${snapshot.status}`);
      if (snapshot.status === 'failed' || snapshot.status === 'succeeded') {
        setJob(null);
        refresh();
      }
    }
    const socket = new WebSocket(`wss://${location.host}/api/jobs/updates?jobId=${job}`);
    socket.onmessage = ({ data }) => update(JSON.parse(data).data);
    const timer = setInterval(() => {
      request(`/jobs/${job}`).then(update).catch((error) => setMessage(error.message));
    }, 2000);
    return () => { clearInterval(timer); socket.close(); };
  }, [job]);

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const command = { ...fields, operation };
    if (testing) {
      delete command.policy;
      if (fields.policy) {
        const policy = lab?.policies?.find((item) => item.id === fields.policy);
        if (!policy) return setMessage('Refresh the lab inventory and select a policy.');
        command.name = policy.name;
        command.policyId = policy.id;
      }
    }
    for (const field of ['rateKbit', 'delayMs', 'lossPercent']) {
      if (fields[field]) command[field] = Number(fields[field]);
      else delete command[field];
    }
    if (lab && !creatingNamespace) command.namespaceId = lab.id;
    if (operation === 'tc.apply') command.linkId = lab?.links.find((link) => link.name === fields.name)?.id;
    if (kind === 'namespace' && deleting) command.targetId = lab?.id;
    if (deleting && kind !== 'namespace' && kind !== 'route') {
      command.targetId = lab?.links.find((link) => link.name === fields.name)?.id;
    }
    if (selectingRoute) command.targetId = lab?.routes.find((route) => route.destination === fields.destination)?.id;
    if (fields.metric) command.metric = Number(fields.metric);
    else delete command.metric;
    if (fields.vlanId) command.vlanId = Number(fields.vlanId);
    if (!creatingNamespace && (!lab || lab.blocked)) return setMessage('Select an available lab namespace.');
    await enqueue(command);
  }

  async function enqueue(command) {
    setSubmitting(true);
    try {
      const result = await request('/linux/operations', { method: 'POST', body: JSON.stringify(command) });
      setJob(result.id);
      setMessage(`Job ${result.id}: queued`);
    } catch (error) { setMessage(error.message); }
    finally { setSubmitting(false); }
  }

  async function moreHistory() {
    try {
      const next = await request(`/linux/history?before=${history.nextBefore}`);
      setHistory({ ...next, entries: [...history.entries, ...next.entries] });
    } catch (error) { setMessage(error.message); }
  }

  const linkSelect = (name, label, links) => <label>{label}<select name={name} required defaultValue="">
    <option value="" disabled>Select interface</option>
    {links.map((link) => <option key={link.id}>{link.name}</option>)}
  </select></label>;

  return <section>
    <h2>Lab configuration</h2>
    <button type="button" onClick={refresh}>Refresh lab inventory</button>
    <form onSubmit={submit}>
      <label>Operation <select value={operation} onChange={(event) => setOperation(event.target.value)}>
        {operationOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {creatingNamespace
        ? <label>Namespace <input name="namespace" placeholder="ran-lab-example" required /></label>
        : <label>Namespace <select name="namespace" value={namespace} onChange={(event) => setNamespace(event.target.value)} required>
          <option value="">Select namespace</option>
          {labs.map((item) => <option key={item.id} disabled={item.blocked}>{item.namespace}</option>)}
        </select></label>}
      {['veth', 'bridge', 'vlan'].includes(kind) && (deleting
        ? linkSelect('name', 'Interface', lab?.links.filter((item) => item.kind === kind) ?? [])
        : <label>Interface name <input name="name" placeholder="lab-example" required /></label>)}
      {operation === 'veth.create' && <label>Peer <input name="peer" placeholder="lab-peer" required /></label>}
      {operation === 'vlan.create' && <>
        {linkSelect('parent', 'Parent', lab?.links ?? [])}
        <label>VLAN ID <input name="vlanId" type="number" min="1" max="4094" required /></label>
      </>}
      {kind === 'route' && (selectingRoute
        ? <label>Destination <select name="destination" required defaultValue="">
          <option value="" disabled>Select route</option>
          {lab?.routes.map((route) => <option key={route.id}>{route.destination}</option>)}
        </select></label>
        : <label>Destination CIDR <input name="destination" placeholder="192.0.2.0/24" required /></label>)}
      {kind === 'route' && !deleting && <>
        {linkSelect('device', 'Device', lab?.links ?? [])}
        <label>Gateway <input name="gateway" /></label>
        <label>Metric <input name="metric" type="number" min="1" max="4294967295" /></label>
      </>}
      {operation === 'tc.apply' && <>
        {linkSelect('name', 'Interface', lab?.links ?? [])}
        <label>Rate (kbit/s) <input name="rateKbit" type="number" min="64" max="100000" /></label>
        <label>Delay (ms) <input name="delayMs" type="number" min="1" max="1000" /></label>
        <label>Loss (%) <input name="lossPercent" type="number" min="0.1" max="100" step="0.1" /></label>
      </>}
      {testing && <label>Disposable test link policy <select name="policy" key={namespace}>
        <option value="">Unshaped baseline</option>
        {lab?.policies?.map((policy) => <option key={policy.id} value={policy.id}>{policy.name}</option>)}
      </select></label>}
      {deleting && <label>Type the exact target to confirm deletion <input name="confirmation" required /></label>}
      <button disabled={!ready || submitting || Boolean(job)}>{deleting ? 'Confirm deletion' : 'Apply'}</button>
    </form>
    {labs.some((item) => item.policies?.length) && <>
      <h3>Managed traffic policies</h3>
      <ul>{labs.flatMap((item) => (item.policies ?? []).map((policy) => <li key={policy.id}>
        {item.namespace} · {policy.name}
        {policy.rateKbit && ` · ${policy.rateKbit} kbit/s`}
        {policy.delayMs && ` · ${policy.delayMs} ms`}
        {policy.lossPercent && ` · ${policy.lossPercent}% loss`}{' '}
        <button type="button" disabled={!ready || submitting || Boolean(job) || item.blocked}
          aria-label={`Remove policy from ${item.namespace} ${policy.name}`}
          onClick={() => enqueue({ operation: 'tc.remove', namespace: item.namespace,
            namespaceId: item.id, name: policy.name, policyId: policy.id })}>Remove policy</button>
      </li>))}</ul>
    </>}
    <p role="status">{message}</p>
    <h3>Configuration history</h3>
    <ul>{history.entries.map((entry) => <li key={entry.job_id}>
      Job {entry.job_id} · {entry.operation.operation} · {entry.operation.namespace} · {entry.outcome}
      {entry.after_state?.test === 'ping' && <p>
        Disposable test link · {entry.after_state.received}/{entry.after_state.sent} replies · {entry.after_state.lossPercent}% loss
        {entry.after_state.roundTripMs && ` · ${entry.after_state.roundTripMs.average} ms average RTT`}
      </p>}
      {entry.after_state?.test === 'throughput' && <p>
        Disposable test link · {(entry.after_state.senderBitsPerSecond / 1e6).toFixed(2)} Mbit/s sent
        {' · '}{(entry.after_state.receiverBitsPerSecond / 1e6).toFixed(2)} Mbit/s received
      </p>}
      <details><summary>Observed state</summary>
        <pre>{JSON.stringify({ before: entry.before_state, after: entry.after_state }, null, 2)}</pre>
      </details>
    </li>)}</ul>
    {history.nextBefore && <button type="button" onClick={moreHistory}>Older entries</button>}
  </section>;
}
