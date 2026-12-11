import { isolatedLabEnabled } from './linux.js';
import { createHelper } from './server.js';

if (Number(process.env.LISTEN_PID) !== process.pid || process.env.LISTEN_FDS !== '1') {
  throw new Error('Start the helper through its systemd Unix socket unit.');
}
createHelper({ mutations: await isolatedLabEnabled() }).listen({ fd: 3 });
