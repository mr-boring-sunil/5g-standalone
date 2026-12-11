import { createConnection } from 'node:net';

export function helperRequest(path, operation, args = {}) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ path });
    let sent = false;
    const unavailable = () => {
      socket.destroy();
      reject(Object.assign(new Error('Helper unavailable'), { code: sent && operation === 'linux.apply' ? 'UNVERIFIED' : 'UNAVAILABLE' }));
    };
    const timer = setTimeout(unavailable, operation === 'linux.apply' ? (args.operation?.startsWith('test.') ? 28500 : 10000) : 2500);
    let body = Buffer.alloc(0);
    socket.on('close', () => { clearTimeout(timer); unavailable(); });
    socket.on('error', unavailable);
    socket.on('connect', () => {
      sent = true;
      socket.end(JSON.stringify({ operation, args }) + '\n');
    });
    socket.on('data', (chunk) => {
      if (body.length + chunk.length > 256 * 1024) return unavailable();
      body = Buffer.concat([body, chunk]);
    });
    socket.on('end', () => {
      try {
        const result = JSON.parse(body.toString('utf8'));
        if (result && (Object.hasOwn(result, 'data') || result.error?.code)) return resolve(result);
      } catch {
        // Treat malformed replies as unavailable.
      }
      unavailable();
    });
  });
}

export async function helperStatus(path) {
  const { data } = await helperRequest(path, 'helper.status');
  if (data?.available !== true || data.protocolVersion !== 1) throw new Error('Helper unavailable');
}
