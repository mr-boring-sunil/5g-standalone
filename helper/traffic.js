import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const ip = '/usr/sbin/ip';
const tc = '/usr/sbin/tc';
const ping = '/usr/bin/ping';
const iperf = '/usr/bin/iperf3';
const ss = '/usr/bin/ss';
const handle = 'd100:';

export const shapedFields = ({ rateKbit, delayMs, lossPercent }) => ({
  ...(rateKbit === undefined ? {} : { rateKbit }),
  ...(delayMs === undefined ? {} : { delayMs }),
  ...(lossPercent === undefined ? {} : { lossPercent }),
});

export async function run(path, args, deadline, maxTime = 1500) {
  const timeout = Math.min(maxTime, deadline - Date.now());
  if (timeout <= 0) throw new Error('Deadline reached');
  return (await execute(path, args, {
    env: { PATH: '/usr/sbin:/usr/bin', LC_ALL: 'C' },
    timeout, killSignal: 'SIGKILL', maxBuffer: 256 * 1024,
  })).stdout;
}

export async function checkTools(...paths) {
  try {
    await Promise.all(paths.map((path) => access(path, constants.X_OK)));
  } catch {
    throw Object.assign(new Error('Missing tool'), { code: 'UNAVAILABLE' });
  }
}

export const readQdiscs = async (namespace, name, deadline) => JSON.parse(
  await run(tc, ['-n', namespace, '-j', '-d', 'qdisc', 'show', 'dev', name], deadline),
);

export function policyMatches(row, policy) {
  const opts = row?.options;
  return row?.root === true && row.handle === handle && row.kind === 'netem' && opts?.limit === 1000
    && (opts.rate?.rate ?? 0) * 8 === (policy.rateKbit ?? 0) * 1000
    && Math.abs((opts.delay?.delay ?? 0) * 1000 - (policy.delayMs ?? 0)) < 0.01
    && Math.abs((opts['loss-random']?.loss ?? 0) * 100 - (policy.lossPercent ?? 0)) < 0.001;
}

export function defaultRoot(rows) {
  return rows.filter((row) => row.root).every((row) => row.kind === 'noqueue' && row.handle === '0:');
}

export async function setPolicy(namespace, name, policy, replace, deadline) {
  const command = ['-n', namespace, 'qdisc', replace ? 'replace' : 'add', 'dev', name, 'root', 'handle', handle, 'netem', 'limit', '1000'];
  if (policy.rateKbit) command.push('rate', `${policy.rateKbit}kbit`);
  if (policy.delayMs) command.push('delay', `${policy.delayMs}ms`);
  if (policy.lossPercent) command.push('loss', `${policy.lossPercent}%`);
  await run(tc, command, deadline);
}

export const removePolicy = (namespace, name, deadline) => run(
  tc, ['-n', namespace, 'qdisc', 'del', 'dev', name, 'root', 'handle', handle, 'netem'], deadline,
);

function pingMetrics(output) {
  const summary = /(\d+) packets transmitted, (\d+) received,.*?([\d.]+)% packet loss/.exec(output);
  if (!summary) throw new Error('Unexpected ping output');
  const times = /(?:min\/avg\/max\/mdev) = ([\d.]+)\/([\d.]+)\/([\d.]+)\/([\d.]+)/.exec(output);
  return {
    sent: Number(summary[1]), received: Number(summary[2]), lossPercent: Number(summary[3]),
    roundTripMs: times ? { min: Number(times[1]), average: Number(times[2]), max: Number(times[3]), deviation: Number(times[4]) } : null,
  };
}

export async function testTraffic(operation, policy, deadline) {
  const isPing = operation === 'test.ping';
  await checkTools(ip, ...(policy ? [tc] : []), ...(isPing ? [ping] : [iperf, ss]));
  const base = 'ran-probe-' + randomBytes(8).toString('hex');
  const left = base + '-a';
  const right = base + '-b';
  const sender = '198.18.0.1';
  const receiver = '198.18.0.2';
  const port = '5201';
  const created = [];
  let server;
  try {
    for (const namespace of [left, right]) {
      const path = `/run/netns/${namespace}`;
      const absent = await access(path, constants.F_OK).then(() => false, (error) => {
        if (error.code === 'ENOENT') return true;
        throw error;
      });
      if (!absent) throw new Error('Probe namespace already exists');
      created.push(namespace);
      await run(ip, ['netns', 'add', namespace], deadline);
    }
    await run(ip, ['-n', left, 'link', 'add', 'name', 'probe-a', 'type', 'veth', 'peer', 'name', 'probe-b', 'netns', right], deadline);
    for (const [namespace, device, address] of [[left, 'probe-a', sender], [right, 'probe-b', receiver]]) {
      await run(ip, ['-n', namespace, 'address', 'add', address + '/30', 'dev', device], deadline);
      await run(ip, ['-n', namespace, 'link', 'set', 'dev', device, 'up'], deadline);
    }
    if (policy) {
      await setPolicy(left, 'probe-a', policy, false, deadline);
      if (!(await readQdiscs(left, 'probe-a', deadline)).some((row) => policyMatches(row, policy))) throw new Error('Probe qdisc verification failed');
    }
    if (isPing) {
      let output;
      try {
        output = await run(ip, ['netns', 'exec', left, ping, '-4', '-n', '-I', sender, '-c', '5', '-W', '1', '-w', '7', receiver], deadline, 8000);
      } catch (error) {
        if (error.code !== 1) throw error;
        output = error.stdout;
      }
      return { test: 'ping', policy: policy ?? null, ...pingMetrics(output) };
    }
    server = execute(ip, ['netns', 'exec', right, iperf, '-s', '-1', '-B', receiver, '-p', port], {
      timeout: Math.max(1, deadline - Date.now()), killSignal: 'SIGKILL', maxBuffer: 65536,
    });
    // Attach a handler immediately so an early server failure is never unhandled.
    void server.catch(() => {});
    let ready = false;
    while (Date.now() < deadline - 7000 && server.child.exitCode === null) {
      const listeners = await run(ip, ['netns', 'exec', right, ss, '-H', '-ltn', 'sport', '=', ':' + port], deadline);
      if (listeners.includes(receiver + ':' + port)) {
        ready = true;
        break;
      }
      await wait(100);
    }
    if (!ready) throw new Error('iperf server unavailable');
    const output = JSON.parse(await run(ip, ['netns', 'exec', left, iperf, '-c', receiver, '-B', sender,
      '-p', port, '-t', '5', '-b', '100M', '--connect-timeout', '2000', '-J'], deadline, 10000));
    const sent = output.end?.sum_sent?.bits_per_second;
    const received = output.end?.sum_received?.bits_per_second;
    if (!Number.isFinite(sent) || !Number.isFinite(received)) throw new Error('Missing throughput metrics');
    return { test: 'throughput', policy: policy ?? null, senderBitsPerSecond: sent, receiverBitsPerSecond: received };
  } finally {
    if (server) {
      server.child.kill('SIGKILL');
      await server.catch(() => {});
    }
    const cleanup = await Promise.allSettled(created.map(async (namespace) => {
      try {
        await access(`/run/netns/${namespace}`, constants.F_OK);
      } catch (error) {
        if (error.code === 'ENOENT') return;
        throw error;
      }
      await run(ip, ['netns', 'delete', namespace], Date.now() + 2000);
    }));
    if (cleanup.some((item) => item.status === 'rejected')) {
      throw Object.assign(new Error('Probe namespace cleanup failed'), { code: 'CLEANUP_FAILED' });
    }
  }
}
