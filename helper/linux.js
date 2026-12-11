import { checkTools, defaultRoot, policyMatches, readQdiscs, removePolicy, setPolicy, shapedFields, testTraffic } from './traffic.js';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { validateOperation } from '../backend/linux/operations.js';

const execute = promisify(execFile);
const identity = async (path) => {
  const info = await stat(path, { bigint: true });
  return `${info.dev}:${info.ino}`;
};
const reject = (code) => ({ error: { code } });

async function ip(args, deadline) {
  const timeout = deadline - Date.now();
  if (timeout <= 0) throw new Error('Deadline reached');
  return (await execute('/usr/sbin/ip', args, {
    timeout: Math.min(1500, timeout), killSignal: 'SIGKILL', maxBuffer: 256 * 1024,
  })).stdout;
}

const kindOf = (link) => link?.linkinfo?.info_kind;
const routeFamily = (destination) => destination.includes(':') ? '-6' : '-4';
function routeDestination(row, family) {
  if (!row.dst || row.dst === 'default') return family === '-4' ? '0.0.0.0/0' : '::/0';
  return row.dst.includes('/') ? row.dst : `${row.dst}/${family === '-4' ? 32 : 128}`;
}

async function hostNetworkIdentity() {
  return identity('/proc/1/ns/net').catch((error) => {
    if (['EACCES', 'EPERM'].includes(error.code)) return null;
    throw error;
  });
}

export async function isolatedLabEnabled() {
  if (process.env.RAN_LAB_MUTATIONS !== '1') return false;
  const [net, hostNet, mountInfo] = await Promise.all([
    identity('/proc/self/ns/net'),
    hostNetworkIdentity(),
    readFile('/proc/self/mountinfo', 'utf8'),
  ]);
  const privateMount = mountInfo.split('\n').some((line) => {
    const [mount, filesystem] = line.split(' - ');
    const fields = mount.split(' ');
    return fields[3] === '/' && fields[4] === '/run/netns'
      && !fields.slice(6).some((field) => field.startsWith('shared:'))
      && filesystem?.startsWith('tmpfs ');
  });
  if (!privateMount || net === hostNet) return false;
  // A capability-bounded process may not be permitted to inspect PID 1's
  // namespace link. The dedicated service starts with only loopback either way.
  const links = JSON.parse(await ip(['-j', 'link', 'show'], Date.now() + 1500));
  return links.length === 1 && links[0].ifname === 'lo' && links[0].link_type === 'loopback';
}

export function createLab() {
  const labs = new Map();
  let busy = false;

  function inventory() {
    return [...labs.values()].map(({ namespace, id, blocked, links, routes, policies }) => ({
      namespace, id, blocked, links: [...links.values()], routes: [...routes.values()], policies: [...policies.values()],
    }));
  }

  async function apply(input) {
    const args = validateOperation(input);
    if (!args) return reject('INVALID_REQUEST');
    if (busy) return reject('BUSY');
    busy = true;
    const isTest = args.operation.startsWith('test.');
    const deadline = Date.now() + (isTest ? 22000 : 8500);
    const { operation, namespace } = args;
    const handle = `/run/netns/${namespace}`;
    const lab = labs.get(namespace);
    let attempted = false;
    let before = null;
    try {
      if (operation === 'namespace.create') {
        if (lab || labs.size >= 16) return reject('CONFLICT');
        if (await identity(handle).catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        })) return reject('CONFLICT');
        attempted = true;
        await ip(['netns', 'add', namespace], deadline);
        const inode = await identity(handle);
        if (inode === await identity('/proc/self/ns/net') || inode === await hostNetworkIdentity()) throw new Error('Unsafe namespace');
        await ip(['-n', namespace, '-j', 'link', 'show'], deadline);
        const id = randomUUID();
        labs.set(namespace, { namespace, id, inode, blocked: false, links: new Map(), routes: new Map(), policies: new Map() });
        return { data: { before, after: { namespace, id } } };
      }

      if (!lab || lab.id !== args.namespaceId || lab.blocked || await identity(handle) !== lab.inode) return reject('STALE_TARGET');
      const inLab = (command) => ip(['-n', namespace, ...command], deadline);
      const readLinks = async () => JSON.parse(await inLab(['-j', '-d', 'link', 'show']));
      const links = await readLinks();
      const findLink = (name) => links.find((item) => item.ifname === name);
      const managed = (name) => {
        const entry = lab.links.get(name);
        const actual = findLink(name);
        return entry && actual?.ifindex === entry.index && kindOf(actual) === entry.kind ? entry : null;
      };
      async function mutate(command) {
        if (await identity(handle) !== lab.inode) throw new Error('Namespace changed');
        attempted = true;
        await inLab(command);
      }

      if (operation.startsWith('tc.') || isTest) {
        const policy = lab.policies.get(args.name);
        if (operation === 'tc.apply' && managed(args.name)?.id !== args.linkId) return reject('STALE_TARGET');
        if (args.name && !managed(args.name)) return reject('STALE_TARGET');
        if (isTest || operation === 'tc.remove') {
          if (args.name && (!policy || policy.id !== args.policyId)) return reject('STALE_TARGET');
        }
        if (args.name) {
          await checkTools('/usr/sbin/tc');
          before = await readQdiscs(namespace, args.name, deadline);
          if (policy ? before.filter((row) => row.root).length !== 1
            || !before.some((row) => policyMatches(row, policy)) : !defaultRoot(before)) return reject('CONFLICT');
        }
        if (isTest) {
          const measured = await testTraffic(operation, policy ? shapedFields(policy) : null, deadline);
          return { data: { before: null, after: measured } };
        }

        if (await identity(handle) !== lab.inode) return reject('STALE_TARGET');
        attempted = true;
        if (operation === 'tc.remove') {
          await removePolicy(namespace, args.name, deadline);
          const after = await readQdiscs(namespace, args.name, deadline);
          if (!defaultRoot(after)) throw new Error('Policy removal verification failed');
          lab.policies.delete(args.name);
          return { data: { before, after } };
        }
        const next = { ...shapedFields(args), name: args.name, id: randomUUID() };
        await setPolicy(namespace, args.name, next, Boolean(policy), deadline);
        const after = await readQdiscs(namespace, args.name, deadline);
        if (after.filter((row) => row.root).length !== 1 || !after.some((row) => policyMatches(row, next))) {
          throw new Error('Policy verification failed');
        }
        lab.policies.set(args.name, next);
        return { data: { before, after } };
      }

      if (operation === 'namespace.delete') {
        if (args.targetId !== lab.id) return reject('STALE_TARGET');
        if (lab.links.size || lab.routes.size || links.some((link) => link.ifname !== 'lo')) return reject('DEPENDENCIES');
        if ((await ip(['netns', 'pids', namespace], deadline)).trim()) return reject('DEPENDENCIES');
        before = { namespace, id: lab.id };
        attempted = true;
        await ip(['netns', 'delete', namespace], deadline);
        if (await identity(handle).catch((error) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        })) throw new Error('Namespace still present');
        labs.delete(namespace);
        return { data: { before, after: null } };
      }

      if (operation.startsWith('route.')) {
        const { destination, device, gateway } = args;
        const family = routeFamily(destination);
        const readRoutes = async () => JSON.parse(await inLab(['-j', family, 'route', 'show', 'table', 'main']));
        const find = (rows) => rows.filter((row) => routeDestination(row, family) === destination);
        const current = find(await readRoutes());
        const owned = lab.routes.get(destination);
        const add = operation === 'route.add';
        const deleting = operation === 'route.delete';
        const matches = (rows, entry) => rows.length === 1 && rows[0].dev === entry.device
          && (rows[0].gateway ?? null) === entry.gateway && (rows[0].metric ?? 0) === entry.metric;
        if (add && (current.length || owned || lab.routes.size >= 32)) return reject('CONFLICT');
        if (!add && (!owned || owned.id !== args.targetId || !matches(current, owned) || !managed(owned.device))) return reject('STALE_TARGET');
        if (!deleting && !managed(device)) return reject('STALE_TARGET');
        before = current[0] ?? null;
        const target = deleting ? owned : { device, gateway: gateway ?? null, metric: args.metric ?? (family === '-6' ? 1024 : 0) };
        await mutate([family, 'route', deleting ? 'del' : add ? 'add' : 'replace', destination,
          ...(target.gateway ? ['via', target.gateway] : []), 'dev', target.device, 'metric', String(target.metric), 'table', 'main']);
        const after = find(await readRoutes());
        if (deleting ? after.length : !matches(after, target)) throw new Error('Route verification failed');
        if (deleting) lab.routes.delete(destination);
        else lab.routes.set(destination, { ...target, destination, id: randomUUID() });
        return { data: { before, after: after[0] ?? null } };
      }

      const [kind, action] = operation.split('.');
      const { name, peer, parent, vlanId } = args;
      if (action === 'delete') {
        const entry = managed(name);
        if (!entry || entry.id !== args.targetId || entry.kind !== kind || (entry.peer && !managed(entry.peer))) return reject('STALE_TARGET');
        const deleting = new Set([name, entry.peer].filter(Boolean));
        if ([...deleting].some((item) => lab.policies.has(item))
          || [...lab.links.values()].some((item) => deleting.has(item.parent))
          || [...lab.routes.values()].some((item) => deleting.has(item.device))
          || links.some((item) => deleting.has(item.link) && !deleting.has(item.ifname))) return reject('DEPENDENCIES');
        before = links.filter((item) => deleting.has(item.ifname));
        await mutate(['link', 'delete', 'dev', name]);
        if ((await readLinks()).some((item) => deleting.has(item.ifname))) throw new Error('Link deletion verification failed');
        for (const item of deleting) lab.links.delete(item);
        return { data: { before, after: null } };
      }

      if (findLink(name) || lab.links.has(name) || (peer && (findLink(peer) || lab.links.has(peer))) || lab.links.size >= 24) return reject('CONFLICT');
      if (parent && !managed(parent)) return reject('STALE_TARGET');
      const command = ['link', 'add', ...(parent ? ['link', parent] : []), 'name', name, 'type', kind];
      if (peer) command.push('peer', 'name', peer);
      if (parent) command.push('id', String(vlanId));
      await mutate(command);
      const fresh = await readLinks();
      const created = fresh.find((item) => item.ifname === name);
      const other = peer && fresh.find((item) => item.ifname === peer);
      if (kindOf(created) !== kind
        || (peer && (kindOf(other) !== kind || (created.link_index !== other.ifindex && created.link !== peer) || (other.link_index !== created.ifindex && other.link !== name)))
        || (parent && (created.linkinfo.info_data?.id !== vlanId
          || (created.link !== parent && created.link_index !== managed(parent).index)))) throw new Error('Link verification failed');
      lab.links.set(name, { name, kind, index: created.ifindex, id: randomUUID(), peer, parent, vlanId });
      if (other) lab.links.set(peer, { name: peer, kind, index: other.ifindex, id: randomUUID(), peer: name });
      return { data: { before, after: other ? [created, other] : [created] } };
    } catch (error) {
      if (error.code === 'UNAVAILABLE') return reject('UNAVAILABLE');
      if (isTest) return { error: { code: error.code === 'CLEANUP_FAILED' ? 'CLEANUP_FAILED' : 'TEST_FAILED' }, before };
      if (attempted && lab) lab.blocked = true;
      if (attempted && !lab) labs.set(namespace, { namespace, id: randomUUID(), blocked: true, links: new Map(), routes: new Map(), policies: new Map() });
      return { error: { code: attempted ? 'UNVERIFIED' : 'STALE_TARGET' }, before };
    } finally {
      busy = false;
    }
  }

  return { inventory, apply };
}
