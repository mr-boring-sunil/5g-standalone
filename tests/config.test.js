import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../backend/config.js';

test('uses loopback defaults and accepts environment overrides', () => {
  assert.deepEqual(readConfig({}), { host: '127.0.0.1', port: 3000 });
  assert.deepEqual(readConfig({ HOST: '0.0.0.0', PORT: '8080' }), {
    host: '0.0.0.0', port: 8080,
  });
});

test('rejects blank hosts and invalid ports', () => {
  assert.throws(() => readConfig({ HOST: ' ' }), /HOST/);
  for (const port of ['', '0', '-1', '65536', '3.5', 'abc']) {
    assert.throws(() => readConfig({ PORT: port }), /PORT/);
  }
});
