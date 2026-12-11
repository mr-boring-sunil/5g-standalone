import { createLab } from './linux.js';
import { createServer } from 'node:net';

const MAX_BYTES = 4096;
const MAX_CONNECTIONS = 32;

export function createHelper({ mutations = false } = {}) {
  const lab = mutations ? createLab() : null;
  let connections = 0;
  return createServer({ allowHalfOpen: true }, (socket) => {
    socket.on('error', () => socket.destroy());
    if (connections >= MAX_CONNECTIONS) return socket.destroy();
    connections++;
    let timer = setTimeout(() => socket.destroy(), 2000);
    socket.on('close', () => { clearTimeout(timer); connections--; });
    let body = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      if (body.length + chunk.length > MAX_BYTES) return socket.destroy();
      body = Buffer.concat([body, chunk]);
    });
    socket.on('end', async () => {
      clearTimeout(timer);
      timer = setTimeout(() => socket.destroy(), 28000);
      let operation = 'rejected';
      let result = { error: { code: 'INVALID_REQUEST' } };
      try {
        const frame = /^([^\n]+)\n$/.exec(body.toString('utf8'));
        const request = frame && JSON.parse(frame[1]);
        if (request && Object.keys(request).length === 2 && request.operation === 'helper.status'
          && request.args && request.args.constructor === Object && !Object.keys(request.args).length) {
          operation = 'helper.status';
          result = { data: { available: true, protocolVersion: 1 } };
        } else if (request && Object.keys(request).length === 2 && ['linux.inventory', 'linux.apply'].includes(request.operation)
          && request.args && Object.getPrototypeOf(request.args) === Object.prototype) {
          operation = request.operation;
          if (!lab) result = { error: { code: 'UNAVAILABLE' } };
          else if (operation === 'linux.apply') result = await lab.apply(request.args);
          else if (!Object.keys(request.args).length) result = { data: lab.inventory() };
        }
      } catch {
        // Invalid JSON receives the same response as an invalid request.
      }
      console.log(JSON.stringify({ operation, outcome: result.error ? 'denied' : 'success' }));
      socket.end(JSON.stringify(result) + '\n');
    });
  });
}
