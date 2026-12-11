import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const fields = ['bytes', 'packets', 'errors', 'dropped'];

export function parseIpJson(output) {
  const records = JSON.parse(output, (key, value, context) => {
    if (fields.includes(key) && typeof value === 'number' && /^\d+$/.test(context?.source ?? '')) {
      return context.source;
    }
    return value;
  });
  if (!Array.isArray(records)) throw new Error('Expected an iproute2 JSON array');
  return records;
}

function counters(stats) {
  return Object.fromEntries(fields.map((key) => [key, stats?.[key] ?? null]));
}

export function normalizeLinks(records) {
  return records.map((link) => ({
    index: link.ifindex,
    name: link.ifname,
    adminUp: link.flags?.includes('UP') ?? null,
    state: link.operstate ?? null,
    mac: link.link_type === 'ether' ? link.address ?? null : null,
    addresses: (link.addr_info ?? []).map(({ local, prefixlen, family }) => ({
      address: local, prefixLength: prefixlen, family,
    })),
    rx: counters((link.stats64 ?? link.stats)?.rx),
    tx: counters((link.stats64 ?? link.stats)?.tx),
  }));
}

export function normalizeRoutes(records, family) {
  return records.map((route) => ({
    family,
    destination: route.dst ?? 'default',
    table: route.table ?? 'main',
    gateway: route.gateway ?? route.via?.host ?? null,
    device: route.dev ?? null,
    metric: route.metric ?? null,
    type: route.type ?? 'unicast',
    nextHops: (route.nexthops ?? []).map((hop) => ({
      gateway: hop.gateway ?? hop.via?.host ?? null,
      device: hop.dev ?? null,
      weight: hop.weight ?? null,
    })),
  }));
}

async function ip(args) {
  const { stdout } = await execute('/usr/sbin/ip', args, { timeout: 1500, maxBuffer: 1024 * 1024 });
  return parseIpJson(stdout);
}

export function createNetworkSampler() {
  let reading;
  let sampledAt = -Infinity;
  let frame;
  return async function sample() {
    if (reading) return reading;
    if (performance.now() - sampledAt < 2000) return frame;
    reading = (async () => {
      try {
        // Wait for all subprocesses to exit before allowing another sample.
        const results = await Promise.allSettled([
          ip(['-j', '-s', 'address', 'show']),
          ip(['-j', '-4', 'route', 'show', 'table', 'all']),
          ip(['-j', '-6', 'route', 'show', 'table', 'all']),
        ]);
        if (results.some((result) => result.status === 'rejected')) throw new Error('ip unavailable');
        const [links, ipv4, ipv6] = results.map((result) => result.value);
        frame = {
          type: 'network.snapshot',
          data: {
            collectedAt: new Date().toISOString(),
            interfaces: normalizeLinks(links),
            routes: [...normalizeRoutes(ipv4, 'IPv4'), ...normalizeRoutes(ipv6, 'IPv6')],
          },
        };
      } catch {
        frame = { type: 'network.unavailable', error: { code: 'UNAVAILABLE', message: 'Live network data is unavailable.' } };
      } finally {
        sampledAt = performance.now();
      }
      return frame;
    })();
    try { return await reading; } finally { reading = undefined; }
  };
}
