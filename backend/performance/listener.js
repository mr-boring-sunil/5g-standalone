import { createServer } from 'node:http';
import { exposition } from './registry.js';

export function startMetricsListener(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid METRICS_PORT');
  const server = createServer(async (req, res) => {
    if (req.method !== 'GET' || req.url !== '/metrics') {
      res.writeHead(404).end();
      return;
    }
    try {
      const metrics = await exposition();
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' }).end(metrics);
    } catch {
      res.writeHead(503).end();
    }
  });
  server.listen(port, '127.0.0.1');
  return server;
}
