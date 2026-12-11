import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createHelper } from '../helper/server.js';
import { helperStatus } from '../backend/jobs/helper-client.js';

test('Unix socket helper accepts only the fixed status request', async (context) => {
  const directory = await mkdtemp(join(tmpdir(), 'ran-helper-'));
  const path = join(directory, 'helper.sock');
  const server = createHelper().listen(path);
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true });
  });
  await once(server, 'listening');
  await helperStatus(path);

  async function send(body) {
    const socket = createConnection({ path });
    let response = '';
    socket.on('error', () => {});
    socket.on('data', (chunk) => { response += chunk; });
    await once(socket, 'connect');
    if (body !== undefined) socket.end(body);
    await new Promise((resolve) => socket.once('close', resolve));
    return response;
  }

  for (const body of [
    '{"operation":"unknown","args":{}}\n',
    '{"operation":"helper.status","args":{"unexpected":true}}\n',
    '{"operation":"helper.status","args":{}}\n{}\n',
    '{bad json}\n',
  ]) {
    assert.deepEqual(JSON.parse(await send(body)), { error: { code: 'INVALID_REQUEST' } });
  }
  assert.equal(await send('x'.repeat(4097)), '');
  assert.equal(await send(), '');
});
