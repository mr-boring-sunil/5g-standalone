import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeLinks, normalizeRoutes, parseIpJson } from '../backend/linux/snapshot.js';

test('network normalization preserves exact counters and missing values', () => {
  const [link] = normalizeLinks(parseIpJson(
    '[{"ifindex":2,"ifname":"eth0","flags":["UP"],"link_type":"ether","address":"01:02:03:04:05:06","stats64":{"rx":{"bytes":9007199254740993,"packets":0}}}]',
  ));
  assert.equal(link.rx.bytes, '9007199254740993');
  assert.equal(link.rx.packets, '0');
  assert.equal(link.tx.bytes, null);
  assert.equal(link.adminUp, true);
  assert.deepEqual(link.addresses, []);
  assert.deepEqual(normalizeRoutes([], 'IPv6'), []);
  const [route] = normalizeRoutes([{ nexthops: [{ gateway: '192.0.2.1', dev: 'eth0', weight: 2 }] }], 'IPv4');
  assert.equal(route.destination, 'default');
  assert.deepEqual(route.nextHops, [{ gateway: '192.0.2.1', device: 'eth0', weight: 2 }]);
});
