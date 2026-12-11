import { isIP } from 'node:net';

const fields = {
  'namespace.create': [], 'namespace.delete': [],
  'veth.create': ['name', 'peer'], 'veth.delete': ['name'],
  'bridge.create': ['name'], 'bridge.delete': ['name'],
  'vlan.create': ['name', 'parent', 'vlanId'], 'vlan.delete': ['name'],
  'route.add': ['destination', 'device', 'gateway', 'metric'],
  'route.replace': ['destination', 'device', 'gateway', 'metric'],
  'route.delete': ['destination'],
  'tc.apply': ['name', 'linkId', 'rateKbit', 'delayMs', 'lossPercent'],
  'tc.remove': ['name', 'policyId'],
  'test.ping': ['name', 'policyId'],
  'test.throughput': ['name', 'policyId'],
};

const linkName = (name) => typeof name === 'string' && /^lab-[a-z0-9][a-z0-9-]{0,10}$/.test(name);
const token = (value) => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);

function address(value) {
  if (typeof value !== 'string' || value.includes('%')) return null;
  const family = isIP(value);
  if (family === 4) return value;
  if (family === 6) return new URL(`http://[${value}]/`).hostname.slice(1, -1);
  return null;
}

function networkAddress(ip, prefix) {
  let value;
  let width;
  if (isIP(ip) === 4) {
    width = 32;
    value = ip.split('.').reduce((number, octet) => (number << 8n) | BigInt(octet), 0n);
  } else {
    width = 128;
    const halves = ip.split('::');
    const words = halves.flatMap((half) => half ? half.split(':') : []);
    if (halves.length === 2) words.splice(halves[0] ? halves[0].split(':').length : 0, 0, ...Array(8 - words.length).fill('0'));
    value = words.reduce((number, word) => (number << 16n) | BigInt('0x' + word), 0n);
  }
  const hostMask = (1n << BigInt(width - prefix)) - 1n;
  return (value & hostMask) === 0n;
}

export function validateOperation(input) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype || !Object.hasOwn(fields, input.operation)) return null;
  const { operation, namespace } = input;
  if (typeof namespace !== 'string' || !/^ran-lab-[a-z0-9][a-z0-9-]{0,22}$/.test(namespace)) return null;
  const test = operation.startsWith('test.');
  const deleting = operation.endsWith('.delete');
  const bound = deleting || operation === 'route.replace';
  const allowed = ['operation', 'namespace', ...fields[operation]];
  if (operation !== 'namespace.create') allowed.push('namespaceId');
  if (bound) allowed.push('targetId');
  if (deleting) allowed.push('confirmation');
  if (Object.keys(input).some((key) => !allowed.includes(key))) return null;
  if (operation !== 'namespace.create' && !token(input.namespaceId)) return null;
  if (bound && !token(input.targetId)) return null;

  for (const key of ['name', 'peer', 'parent', 'device']) {
    if (fields[operation].includes(key) && !(test && input.name === undefined && !input.policyId) && !linkName(input[key])) return null;
  }
  if (input.name && (input.name === input.peer || input.name === input.parent)) return null;
  if (operation === 'vlan.create' && (!Number.isInteger(input.vlanId) || input.vlanId < 1 || input.vlanId > 4094)) return null;

  if ((operation === 'tc.remove' || (test && input.name !== undefined)) && !token(input.policyId)) return null;
  if (test && input.name === undefined && input.policyId !== undefined) return null;
  if (operation === 'tc.apply') {
    if (!token(input.linkId)) return null;
    const limits = { rateKbit: [64, 100000], delayMs: [1, 1000], lossPercent: [1, 1000] };
    if (!Object.keys(limits).some((key) => Object.hasOwn(input, key))) return null;
    for (const [key, [minimum, maximum]] of Object.entries(limits)) {
      if (!Object.hasOwn(input, key)) continue;
      if (typeof input[key] !== 'number') return null;
      const percent = key === 'lossPercent';
      if (percent && !/^\d+(?:\.\d)?$/.test(String(input[key]))) return null;
      const value = percent ? Math.round(input[key] * 10) : input[key];
      if (!Number.isInteger(value) || value < minimum || value > maximum) return null;
    }
  }
  const result = { ...input };
  if (operation.startsWith('route.')) {
    if (typeof input.destination !== 'string') return null;
    const [host, prefix, ...extra] = input.destination.split('/');
    const ip = address(host);
    if (!ip || extra.length || !/^\d{1,3}$/.test(prefix ?? '') || Number(prefix) > (isIP(ip) === 4 ? 32 : 128)) return null;
    if (!networkAddress(ip, Number(prefix))) return null;
    result.destination = `${ip}/${Number(prefix)}`;
    if (input.metric !== undefined && (!Number.isInteger(input.metric) || input.metric < 1 || input.metric > 4294967295)) return null;
    if (input.gateway !== undefined && input.gateway !== '') {
      result.gateway = address(input.gateway);
      if (!result.gateway || isIP(result.gateway) !== isIP(ip)) return null;
    } else {
      delete result.gateway;
    }
  }
  if (deleting && input.confirmation !== (result.name ?? result.destination ?? namespace)) return null;
  return result;
}
