import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import pg from 'pg';
import { hashPassword } from './password.js';
import { audit, passwordValid, transaction, usernameValid } from './store.js';

const username = process.argv[2];
if (!usernameValid(username) || !process.stdin.isTTY || process.getuid?.() === 0) {
  throw new Error('Run as an unprivileged user in a terminal with a valid username.');
}
const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
const prompt = createInterface({ input: process.stdin, output: muted, terminal: true });
let password;
try {
  process.stderr.write('Administrator password (hidden): ');
  password = await prompt.question('');
} finally {
  prompt.close();
  process.stderr.write('\n');
}
if (!passwordValid(password)) throw new Error('Use at least 12 characters and at most 256 UTF-8 bytes.');
const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
try {
  const hash = await hashPassword(password);
  await transaction(pool, async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(505002)');
    const result = await db.query("SELECT 1 FROM users WHERE role='administrator' LIMIT 1");
    if (result.rowCount) throw new Error('An Administrator already exists.');
    const { rows: [admin] } = await db.query(
      "INSERT INTO users (username,password_hash,role) VALUES ($1,$2,'administrator') RETURNING id",
      [username, hash],
    );
    await audit(db, 'user.bootstrap', 'success', null, admin.id);
  });
  console.log('Administrator created.');
} finally {
  await pool.end();
}
