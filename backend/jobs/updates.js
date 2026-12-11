import { createNetworkSampler } from '../linux/snapshot.js';
import { WebSocket, WebSocketServer } from 'ws';
import { readSession } from '../auth/session.js';
import { jobId, visibleJob } from './store.js';

const CAPACITY = 64;
const MAX_BUFFER = 65536;

export function attachJobUpdates(server, pool, origin) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  let pending = 0;
  const sampleNetwork = createNetworkSampler();

  server.on('upgrade', async (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    const deny = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if (request.headers.origin !== origin) return deny('403 Forbidden');
    if (sockets.clients.size + pending >= CAPACITY) return deny('503 Service Unavailable');

    pending++;
    const timer = setTimeout(() => socket.destroy(), 5000);
    try {
      const url = new URL(request.url, origin);
      const id = jobId(url.searchParams.get('jobId'));
      const network = url.pathname === '/api/linux/updates';
      if (!network && (url.pathname !== '/api/jobs/updates' || !id)) return deny('404 Not Found');
      const { cookie } = request.headers;
      const { user } = await readSession(pool, cookie);
      if (!user) return deny('401 Unauthorized');
      const job = network ? null : await visibleJob(pool, id, user);
      if (!network && !job) return deny('404 Not Found');
      if (socket.destroyed) return;

      sockets.handleUpgrade(request, socket, head, (ws) => {
        let revision = job?.revision;
        let previousFrame;
        let checking = false;
        let alive = true;
        ws.on('error', () => ws.terminate());
        ws.on('message', () => ws.close(1008, 'Server updates only'));
        ws.on('pong', () => { alive = true; });
        if (job) ws.send(JSON.stringify({ type: 'job.updated', data: job }));
        const pulse = setInterval(() => {
          if (!alive) return ws.terminate();
          alive = false;
          ws.ping();
        }, 15000);
        async function publish() {
          if (checking || ws.readyState !== WebSocket.OPEN) return;
          checking = true;
          try {
            const current = await readSession(pool, cookie);
            if (!current.user) return ws.close(1008, 'Session invalid');
            if (ws.bufferedAmount > MAX_BUFFER) return ws.terminate();
            if (network) {
              const frame = await sampleNetwork();
              if (frame !== previousFrame && ws.readyState === WebSocket.OPEN) {
                previousFrame = frame;
                ws.send(JSON.stringify(frame));
              }
              return;
            }
            const latest = await visibleJob(pool, id, current.user);
            if (!latest) return ws.close(1008, 'Access denied');
            if (latest.revision !== revision && ws.readyState === WebSocket.OPEN) {
              revision = latest.revision;
              ws.send(JSON.stringify({ type: 'job.updated', data: latest }));
            }
          } catch {
            ws.close(1011, 'Updates unavailable');
          } finally {
            checking = false;
          }
        }
        const poll = setInterval(publish, 1000);
        if (network) void publish();
        ws.on('close', () => { clearInterval(pulse); clearInterval(poll); });
      });
    } catch {
      deny('503 Service Unavailable');
    } finally {
      clearTimeout(timer);
      pending--;
    }
  });

  return sockets;
}
