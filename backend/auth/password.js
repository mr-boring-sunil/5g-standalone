import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const cost = { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64, cost);
  return `scrypt:131072:8:1:${salt}:${key.toString('hex')}`;
}

export async function verifyPassword(password, hash) {
  const [, , , , salt, hex] = hash.split(':');
  const expected = Buffer.from(hex, 'hex');
  return timingSafeEqual(await derive(password, salt, expected.length, cost), expected);
}
