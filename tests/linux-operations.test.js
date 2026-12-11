import { defaultRoot, policyMatches } from '../helper/traffic.js';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import { validateOperation } from '../backend/linux/operations.js';
import { helperRequest } from '../backend/jobs/helper-client.js';
import { isolatedLabEnabled } from '../helper/linux.js';
import { createHelper } from '../helper/server.js';

const execute = promisify(execFile);
const identifier = 'e60263f0-881e-42ad-9f82-c902fe94389c';

test('lab operations reject host and malformed targets and require exact deletion confirmation', () => {
  const base = { namespace: 'ran-lab-test', namespaceId: identifier };
  assert.equal(validateOperation({ operation: 'bridge.create', ...base, name: 'eth0' }), null);
  assert.equal(validateOperation({ operation: 'namespace.create', namespace: 'host' }), null);
  assert.equal(validateOperation({ operation: 'vlan.create', ...base, name: 'lab-vlan', parent: 'lab-a', vlanId: 4095 }), null);
  const deletion = { operation: 'veth.delete', ...base, name: 'lab-a', targetId: identifier };
  assert.equal(validateOperation(deletion), null);
  assert.equal(validateOperation({ ...deletion, confirmation: 'lab-b' }), null);
  assert.deepEqual(validateOperation({ ...deletion, confirmation: 'lab-a' }), { ...deletion, confirmation: 'lab-a' });
  const route = { operation: 'route.add', ...base, device: 'lab-a' };
  assert.equal(validateOperation({ ...route, destination: '192.0.2.1/24' }), null);
  assert.equal(validateOperation({ ...route, destination: '192.0.2.0/24', gateway: '2001:db8::1' }), null);
  assert.equal(validateOperation({ ...route, destination: '2001:0db8::/64' }).destination, '2001:db8::/64');
});

test('validates traffic policy bounds, one-click removal, and fixed probe targets', () => {
  const base = { namespace: 'ran-lab-test', namespaceId: identifier };
  const policy = { ...base, operation: 'tc.apply', name: 'lab-a', linkId: identifier };
  assert.equal(validateOperation(policy), null);
  assert.equal(validateOperation({ ...policy, rateKbit: 63 }), null);
  assert.equal(validateOperation({ ...policy, delayMs: 1001 }), null);
  assert.equal(validateOperation({ ...policy, lossPercent: 0.11 }), null);
  assert.equal(validateOperation({ ...policy, rateKbit: 1000, delayMs: 10, lossPercent: 2.5 }).lossPercent, 2.5);
  assert.equal(validateOperation({ ...policy, name: 'eth0', rateKbit: 1000 }), null);
  assert.ok(validateOperation({ ...base, operation: 'tc.remove', name: 'lab-a', policyId: identifier }));
  assert.equal(validateOperation({ ...base, operation: 'test.ping', destination: '203.0.113.1' }), null);
  assert.ok(validateOperation({ ...base, operation: 'test.throughput' }));
  assert.equal(validateOperation({ ...base, operation: 'test.ping', name: 'lab-a' }), null);
});

test('only the expected managed netem qdisc is recognized', () => {
  const qdisc = { root: true, kind: 'netem', handle: 'd100:', options: {
    limit: 1000, rate: { rate: 125000 }, delay: { delay: 0.01 }, 'loss-random': { loss: 0.025 },
  } };
  const policy = { rateKbit: 1000, delayMs: 10, lossPercent: 2.5 };
  assert.equal(policyMatches(qdisc, policy), true);
  assert.equal(policyMatches({ ...qdisc, handle: '1:' }, policy), false);
  assert.equal(policyMatches(qdisc, { ...policy, delayMs: 15 }), false);
  assert.equal(defaultRoot([qdisc]), false);
  assert.equal(defaultRoot([{ root: true, kind: 'noqueue', handle: '0:' }]), true);
});

test('real lab namespace mutation lifecycle preserves the outer network', {
  skip: process.env.RAN_LAB_INTEGRATION !== '1' && 'Requires a private Linux namespace harness and namespace capabilities',
  timeout: 150000,
}, async () => {
  assert.equal(await isolatedLabEnabled(), true, 'Run in the isolated lab service environment');
  const dir = await mkdtemp(join(tmpdir(), 'ran-net-test-'));
  const path = join(dir, 'helper.sock');
  const name = 'ran-lab-' + randomBytes(5).toString('hex');
  const server = createHelper({ mutations: true }).listen(path);
  const ip = async (...args) => (await execute('/usr/sbin/ip', args, { timeout: 3000 })).stdout;
  const outer = async () => {
    const links = JSON.parse(await ip('-j', 'link', 'show'));
    const routes = JSON.parse(await ip('-j', 'route', 'show', 'table', 'all'));
    return { links: links.map(({ ifindex, ifname, address }) => ({ ifindex, ifname, address })), routes };
  };
  try {
    await once(server, 'listening');
    const before = await outer();
    const call = (operation, args = {}) => helperRequest(path, operation, args);
    const apply = (operation, fields = {}) => call('linux.apply', { operation, namespace: name, ...fields });
    const verify = async (...args) => {
      const result = await apply(...args);
      assert.ok(result.data, JSON.stringify(result));
      return result.data;
    };
    const inventory = async () => (await call('linux.inventory')).data.find((item) => item.namespace === name);
    const ns = (await verify('namespace.create')).after;
    const scope = { namespaceId: ns.id };
    assert.equal((await apply('bridge.create', { ...scope, namespaceId: identifier, name: 'lab-br' })).error.code, 'STALE_TARGET');
    assert.equal((await apply('bridge.create', { ...scope, name: 'eth0' })).error.code, 'INVALID_REQUEST');
    await verify('veth.create', { ...scope, name: 'lab-a', peer: 'lab-b' });
    await verify('bridge.create', { ...scope, name: 'lab-br' });
    const linkId = (await inventory()).links.find((item) => item.name === 'lab-a').id;
    const bridgeId = (await inventory()).links.find((item) => item.name === 'lab-br').id;
    assert.equal((await apply('tc.apply', { ...scope, name: 'lab-a', linkId: identifier, delayMs: 10 })).error.code, 'STALE_TARGET');
    await ip('netns', 'exec', name, '/usr/sbin/tc', 'qdisc', 'add', 'dev', 'lab-a', 'root', 'handle', '1:', 'netem', 'delay', '5ms');
    assert.equal((await apply('tc.apply', { ...scope, name: 'lab-a', linkId, delayMs: 10 })).error.code, 'CONFLICT');
    await ip('netns', 'exec', name, '/usr/sbin/tc', 'qdisc', 'del', 'dev', 'lab-a', 'root');
    await verify('tc.apply', { ...scope, name: 'lab-a', linkId, rateKbit: 1000, delayMs: 50 });
    await verify('tc.apply', { ...scope, name: 'lab-br', linkId: bridgeId, lossPercent: 100 });
    const trafficPolicy = (await inventory()).policies.find((item) => item.name === 'lab-a');
    const lossPolicy = (await inventory()).policies.find((item) => item.name === 'lab-br');
    const shaped = { ...scope, name: 'lab-a', policyId: trafficPolicy.id };
    const baseline = (await verify('test.ping', scope)).after;
    const delayed = (await verify('test.ping', shaped)).after;
    assert.equal(baseline.received, 5);
    assert.ok(delayed.roundTripMs.average >= baseline.roundTripMs.average + 25);
    const dropped = (await verify('test.ping', { ...scope, name: 'lab-br', policyId: lossPolicy.id })).after;
    assert.equal(dropped.received, 0);
    assert.equal(dropped.lossPercent, 100);
    const unshaped = (await verify('test.throughput', scope)).after;
    const limited = (await verify('test.throughput', shaped)).after;
    assert.ok(limited.receiverBitsPerSecond > 0 && limited.receiverBitsPerSecond < unshaped.receiverBitsPerSecond);
    assert.equal((await apply('test.throughput', { ...scope, name: 'lab-br', policyId: lossPolicy.id })).error.code, 'TEST_FAILED');
    assert.doesNotMatch(await ip('netns', 'list'), /ran-probe-/);
    assert.equal((await apply('tc.remove', { ...shaped, policyId: identifier })).error.code, 'STALE_TARGET');
    await verify('tc.remove', shaped);
    assert.deepEqual((await inventory()).policies.map((item) => item.name), ['lab-br']);
    await verify('tc.remove', { ...scope, name: 'lab-br', policyId: lossPolicy.id });

    await verify('vlan.create', { ...scope, name: 'lab-vlan', parent: 'lab-a', vlanId: 12 });
    const deletion = async (interfaceName) => ({ ...scope, name: interfaceName, confirmation: interfaceName,
      targetId: (await inventory()).links.find((item) => item.name === interfaceName).id });
    assert.equal((await apply('veth.delete', await deletion('lab-a'))).error.code, 'DEPENDENCIES');
    const destination = '192.0.2.0/24';
    await verify('route.add', { ...scope, destination, device: 'lab-br' });
    let route = (await inventory()).routes[0];
    await verify('route.replace', { ...scope, destination, device: 'lab-b', targetId: route.id });
    route = (await inventory()).routes[0];
    const ipv6 = '2001:db8::/64';
    await verify('route.add', { ...scope, destination: ipv6, device: 'lab-br' });
    const ipv6Route = (await inventory()).routes.find((item) => item.destination === ipv6);
    assert.equal((await apply('bridge.delete', await deletion('lab-br'))).error.code, 'DEPENDENCIES');
    const installed = JSON.parse(await ip('-n', name, '-j', 'route', 'show'));
    assert.ok(installed.some((item) => item.dst === destination && item.dev === 'lab-b'));
    assert.equal((await apply('route.delete', { ...scope, destination, targetId: route.id })).error.code, 'INVALID_REQUEST');
    await verify('route.delete', { ...scope, destination, targetId: route.id, confirmation: destination });
    await verify('route.delete', { ...scope, destination: ipv6, targetId: ipv6Route.id, confirmation: ipv6 });
    await verify('vlan.delete', await deletion('lab-vlan'));
    await verify('veth.delete', await deletion('lab-a'));
    await verify('bridge.delete', await deletion('lab-br'));
    await verify('namespace.delete', { ...scope, targetId: ns.id, confirmation: name });
    assert.equal(await inventory(), undefined);
    assert.deepEqual(await outer(), before);
  } finally {
    if ((await ip('netns', 'list')).split('\n').some((line) => line.split(' ')[0] === name)) {
      await ip('netns', 'delete', name);
    }
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true });
  }
});
