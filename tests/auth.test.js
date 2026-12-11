import WebSocket from 'ws';
import { createHelper } from '../helper/server.js';
import { attachJobUpdates } from '../backend/jobs/updates.js';
import { runNextJob } from '../backend/jobs/run.js';
import { claim } from '../backend/jobs/store.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:https';
import test from 'node:test';
import pg from 'pg';
import { createApp } from '../backend/app.js';
import { hashPassword, verifyPassword } from '../backend/auth/password.js';

test('password hashes use distinct salts and verify without plaintext storage', async () => {
  const password = 'a long test password';
  const first = await hashPassword(password);
  assert.notEqual(first, await hashPassword(password));
  assert.ok(!first.includes(password));
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword('different password', first), false);
});

test('HTTPS integration for sessions, jobs, and live network monitoring', {
  skip: process.env.AUTH_INTEGRATION !== '1' && 'Requires a disposable migrated PostgreSQL database and TLS files',
}, async (context) => {
  const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
  context.after(() => pool.end());
  assert.equal((await pool.query('SELECT id FROM users LIMIT 1')).rowCount, 0, 'Use a fresh disposable database');
  const password = 'a long test password';
  const { rows: [admin] } = await pool.query(
    "INSERT INTO users (username,password_hash,role) VALUES ('admin',$1,'administrator') RETURNING id",
    [await hashPassword(password)],
  );
  const cert = readFileSync(process.env.TLS_CERT_PATH);
  const key = readFileSync(process.env.TLS_KEY_PATH);
  const origin = 'https://localhost';
  const server = createServer({ key, cert }, createApp({ pool, origin }));
  const updates = attachJobUpdates(server, pool, origin);
  server.listen(0, '127.0.0.1');
  context.after(() => {
    for (const ws of updates.clients) ws.terminate();
    return new Promise((resolve) => server.close(resolve));
  });
  await once(server, 'listening');

  function call(method, path, cookie, body, suppliedOrigin = origin) {
    return new Promise((resolve, reject) => {
      const req = request({
        host: '127.0.0.1', servername: 'localhost', port: server.address().port, ca: cert,
        method, path: `/api${path}`, headers: {
          Origin: suppliedOrigin, Cookie: cookie ?? '', 'Content-Type': 'application/json',
        },
      }, async (res) => {
        try {
          let text = '';
          for await (const chunk of res) text += chunk;
          resolve({ status: res.statusCode, cookie: res.headers['set-cookie']?.[0], body: JSON.parse(text) });
        } catch (error) { reject(error); }
      });
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  async function login(username) {
    const response = await call('POST', '/auth/login', null, { username, password });
    assert.equal(response.status, 200);
    assert.match(response.cookie, /Secure/);
    assert.match(response.cookie, /HttpOnly/);
    assert.match(response.cookie, /SameSite=Strict/);
    return response.cookie.split(';')[0];
  }
  const adminCookie = await login('admin');
  const threshold = { metricId: 'cpu', series: null, direction: 'above', threshold: 90, holdSeconds: 30, enabled: true };
  const added = await call('POST', '/performance/rules', adminCookie, threshold);
  assert.equal(added.status, 201);
  assert.equal((await call('PATCH', `/performance/rules/${added.body.data.id}`, adminCookie,
    { ...threshold, enabled: false })).status, 200);
  assert.equal((await call('GET', '/performance/history?metric=not-registered&range=1h', adminCookie)).status, 400);

  const invalidLab = await call('POST', '/linux/operations', adminCookie, { operation: 'namespace.create', namespace: 'host' });
  assert.equal(invalidLab.status, 400);
  const labJob = await call('POST', '/linux/operations', adminCookie, {
    operation: 'namespace.create', namespace: 'ran-lab-api',
  });
  assert.equal(labJob.status, 202);
  assert.equal(await runNextJob(pool, '/tmp/nonexistent-ran-lab-helper.sock'), true);
  const labHistory = await call('GET', '/linux/history', adminCookie);
  assert.equal(labHistory.body.data.entries[0].job_id, labJob.body.data.id);
  assert.equal(labHistory.body.data.entries[0].outcome, 'UNAVAILABLE');
  const queued = await call('POST', '/jobs/helper-status', adminCookie, {});
  assert.equal(queued.status, 202);
  const jobId = queued.body.data.id;
  const url = `wss://127.0.0.1:${server.address().port}/api/jobs/updates?jobId=${jobId}`;
  const connect = (cookie, site = origin) => new WebSocket(url, {
    ca: cert, servername: 'localhost', origin: site, headers: cookie ? { Cookie: cookie } : {},
  });
  async function denied(cookie, site, status) {
    const socket = connect(cookie, site);
    socket.on('error', () => {});
    const [req, response] = await once(socket, 'unexpected-response');
    assert.equal(response.statusCode, status);
    response.resume();
    req.destroy();
  }
  await denied(undefined, origin, 401);
  await denied(adminCookie, 'https://example.test', 403);
  const networkUrl = `wss://127.0.0.1:${server.address().port}/api/linux/updates`;
  const networkConnect = (cookie, site = origin) => new WebSocket(networkUrl, {
    ca: cert, servername: 'localhost', origin: site, headers: cookie ? { Cookie: cookie } : {},
  });
  for (const [cookie, site, status] of [[null, origin, 401], [adminCookie, 'https://example.test', 403]]) {
    const socket = networkConnect(cookie, site);
    socket.on('error', () => {});
    const [req, response] = await once(socket, 'unexpected-response');
    assert.equal(response.statusCode, status);
    response.resume();
    req.destroy();
  }
  async function networkSnapshot(socket) {
    const [message] = await once(socket, 'message');
    const frame = JSON.parse(message);
    assert.equal(frame.type, 'network.snapshot');
    return frame.data;
  }
  const adminNetwork = networkConnect(adminCookie);
  const initialNetwork = await networkSnapshot(adminNetwork);
  const loopback = (snapshot) => snapshot.interfaces.find((link) => link.name === 'lo');
  assert.ok(loopback(initialNetwork).addresses.some((entry) => entry.address === '127.0.0.1'));
  assert.ok(initialNetwork.routes.some((route) => route.family === 'IPv4'));
  const nextNetwork = networkSnapshot(adminNetwork);
  await call('GET', '/health');
  assert.ok(BigInt(loopback(await nextNetwork).rx.bytes) > BigInt(loopback(initialNetwork).rx.bytes));

  const updatesSocket = connect(adminCookie);
  assert.equal(JSON.parse((await once(updatesSocket, 'message'))[0]).data.status, 'queued');
  const finished = once(updatesSocket, 'message');
  const dir = await mkdtemp(join(tmpdir(), 'ran-jobs-'));
  const socketPath = join(dir, 'status.sock');
  const helper = createHelper().listen(socketPath);
  context.after(async () => {
    await new Promise((resolve) => helper.close(resolve));
    await rm(dir, { recursive: true });
  });
  await once(helper, 'listening');
  assert.deepEqual((await Promise.all([runNextJob(pool, socketPath), runNextJob(pool, socketPath)])).sort(), [false, true]);
  let [update] = await finished;
  if (JSON.parse(update).data.status === 'running') [update] = await once(updatesSocket, 'message');
  assert.equal(JSON.parse(update).data.status, 'succeeded');
  assert.equal((await call('GET', `/jobs/${jobId}/logs`, adminCookie)).body.data.entries.length, 3);

  const unavailable = await call('POST', '/jobs/helper-status', adminCookie, {});
  await runNextJob(pool, join(dir, 'missing.sock'));
  const failed = await call('GET', `/jobs/${unavailable.body.data.id}`, adminCookie);
  assert.equal(failed.body.data.error_code, 'UNAVAILABLE');

  const expiring = await call('POST', '/jobs/helper-status', adminCookie, {});
  await claim(pool);
  await pool.query("UPDATE jobs SET lease_until=now() WHERE id=$1", [expiring.body.data.id]);
  assert.equal(await claim(pool), undefined);
  assert.equal((await call('GET', `/jobs/${expiring.body.data.id}`, adminCookie)).body.data.error_code, 'CLAIM_EXPIRED');

  for (const [method, path] of [['GET', '/users'], ['POST', '/users'], ['PATCH', `/users/${admin.id}`], ['GET', '/audit']]) {
    assert.equal((await call(method, path)).status, 401);
  }
  assert.equal((await call('GET', '/users', adminCookie)).status, 200);
  for (const change of [{ role: 'operator' }, { active: false }]) {
    assert.equal((await call('PATCH', `/users/${admin.id}`, adminCookie, change)).status, 409);
  }
  assert.equal((await call('POST', '/auth/login', null, { username: 'admin', password }, 'https://example.test')).status, 403);

  for (const role of ['operator', 'viewer']) {
    const created = await call('POST', '/users', adminCookie, { username: role, role, password });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.password_hash, undefined);
    const cookie = await login(role);
    const performanceAlerts = await call('GET', '/performance/alerts', cookie);
    assert.equal(performanceAlerts.status, 200);
    const change = await call('POST', '/performance/rules', cookie, threshold);
    assert.equal(change.status, role === 'operator' ? 201 : 403);
    const updatedRule = await call('PATCH', `/performance/rules/${added.body.data.id}`, cookie, threshold);
    assert.equal(updatedRule.status, role === 'operator' ? 200 : 403);

    assert.equal((await call('POST', '/linux/operations', cookie, {
      operation: 'test.ping', namespace: 'ran-lab-api',
    })).status, 403);
    assert.equal((await call('GET', '/linux/labs', cookie)).status, 403);
    assert.equal((await call('GET', '/linux/history', cookie)).status, 403);
    const networkSocket = networkConnect(cookie);
    await networkSnapshot(networkSocket);
    assert.equal((await call('POST', '/jobs/helper-status', cookie, {})).status, 403);
    assert.equal((await call('GET', `/jobs/${jobId}`, cookie)).status, 404);
    assert.equal((await call('GET', `/jobs/${jobId}/logs`, cookie)).status, 404);
    await denied(cookie, origin, 404);
    assert.equal((await call('GET', '/auth/me', cookie)).body.data.role, role);
    for (const [method, path] of [['GET', '/users'], ['POST', '/users'], ['PATCH', `/users/${admin.id}`], ['GET', '/audit']]) {
      assert.equal((await call(method, path, cookie)).status, 403);
    }
    const networkClosed = once(networkSocket, 'close');
    assert.equal((await call('POST', '/auth/logout', cookie)).status, 200);
    assert.equal((await networkClosed)[0], 1008);
    assert.equal((await call('GET', '/auth/me', cookie)).status, 401);

    const second = await login(role);
    const updated = await call('PATCH', `/users/${created.body.data.id}`, adminCookie, { active: false });
    assert.equal(updated.status, 200);
    assert.equal((await call('GET', '/auth/me', second)).status, 401);
    const inactive = await call('POST', '/auth/login', null, { username: role, password });
    const unknown = await call('POST', '/auth/login', null, { username: 'unknown', password });
    assert.equal(inactive.status, 401);
    assert.deepEqual(inactive.body, unknown.body);
  }
  await pool.query("ALTER TABLE audit_events ADD CONSTRAINT test_fail_audit CHECK (action <> 'user.create') NOT VALID");
  try {
    const failed = await call('POST', '/users', adminCookie, { username: 'rollback', role: 'viewer', password });
    assert.equal(failed.status, 500);
    assert.equal((await pool.query("SELECT id FROM users WHERE username='rollback'")).rowCount, 0);
  } finally {
    await pool.query('ALTER TABLE audit_events DROP CONSTRAINT test_fail_audit');
  }
  const audit = await call('GET', '/audit', adminCookie);
  assert.equal(audit.status, 200);
  assert.ok(audit.body.data.some((event) => event.outcome === 'denied'));
  assert.ok(audit.body.data.some((event) => event.action === 'user.update'));
  assert.ok(audit.body.data.some((event) => event.action === 'performance.threshold.update'));
  assert.ok(!JSON.stringify(audit.body).includes(password));
  assert.ok(!JSON.stringify(audit.body).includes(adminCookie));
  const closed = once(updatesSocket, 'close');
  await pool.query('UPDATE sessions SET expires_at=now()');
  assert.equal((await closed)[0], 1008);
  assert.equal((await call('GET', '/auth/me', adminCookie)).status, 401);
});
