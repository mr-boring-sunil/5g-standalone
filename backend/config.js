export function readConfig(env = process.env) {
  const host = env.HOST ?? '127.0.0.1';
  const port = Number(env.PORT ?? '3000');

  if (!host.trim() || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Set HOST to a listen address and PORT to an integer from 1 to 65535.');
  }

  return { host, port };
}
