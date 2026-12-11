import { createApp } from './app.js';
import { readConfig } from './config.js';

if (process.getuid?.() === 0) {
  throw new Error('Run the API as an unprivileged user.');
}

const { host, port } = readConfig();
createApp().listen(port, host, () => {
  console.log(`API listening on ${host}:${port}`);
});
