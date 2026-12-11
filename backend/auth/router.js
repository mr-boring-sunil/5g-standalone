import { registerPerformanceRoutes } from '../performance/routes.js';
import { registerLinuxRoutes } from '../linux/routes.js';
import { registerJobRoutes } from '../jobs/routes.js';
import { readSession } from './session.js';
import express from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from './password.js';
import { audit, transaction, roles, usernameValid, passwordValid } from './store.js';

const cookie = '__Host-session';
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'strict', path: '/' };
const lifetime = 8 * 60 * 60 * 1000;
const columns = 'id, username, role, active';
const digest = (token) => createHash('sha256').update(token).digest('hex');
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
const data = (res, value, status = 200) => res.status(status).json({ data: value });
const invalid = (res) => fail(res, 400, 'INVALID_INPUT', 'Invalid request fields.');

export function authRouter(pool, origin) {
  const router = express.Router();
  const dummyHash = `scrypt:131072:8:1:${randomBytes(16).toString('hex')}:${'0'.repeat(128)}`;
  const attempts = new Map();
  let windowEnd = 0;
  let hashing = 0;

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (['POST', 'PATCH'].includes(req.method) && req.get('origin') !== origin) {
      return fail(res, 403, 'FORBIDDEN', 'Request origin denied.');
    }
    next();
  });
  router.use(express.json({ limit: '4kb' }));

  router.post('/auth/login', wrap(async (req, res) => {
    const { username, password } = req.body ?? {};
    if (!usernameValid(username) || typeof password !== 'string' || Buffer.byteLength(password) > 256) {
      await audit(pool, 'login', 'failure');
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid credentials.');
    }
    if (Date.now() >= windowEnd) {
      attempts.clear();
      windowEnd = Date.now() + 60_000;
    }
    const address = req.socket.remoteAddress;
    const count = attempts.get(address) ?? 0;
    if (hashing >= 2 || count >= 20 || (!attempts.has(address) && attempts.size >= 10000)) {
      return fail(res, 429, 'RATE_LIMITED', 'Try again later.');
    }
    attempts.set(address, count + 1);
    hashing++;
    try {
      const { rows: [user] } = await pool.query('SELECT * FROM users WHERE username=$1', [username]);
      const valid = await verifyPassword(password, user?.password_hash ?? dummyHash);
      const identity = await transaction(pool, async (db) => {
        const { rows: [current] } = await db.query(
          `SELECT ${columns}, password_hash FROM users WHERE id=$1 FOR UPDATE`, [user?.id ?? null],
        );
        if (!valid || !current?.active || current.password_hash !== user.password_hash) {
          await audit(db, 'login', 'failure', null, user?.id);
          return null;
        }
        const token = randomBytes(32).toString('hex');
        await db.query('INSERT INTO sessions VALUES ($1,$2,$3)', [digest(token), current.id, new Date(Date.now() + lifetime)]);
        await audit(db, 'login', 'success', current.id);
        const { password_hash, ...publicUser } = current;
        return { token, publicUser };
      });
      if (!identity) return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid credentials.');
      res.cookie(cookie, identity.token, { ...cookieOptions, maxAge: lifetime });
      return data(res, identity.publicUser);
    } finally {
      hashing--;
    }
  }));

  const authenticate = wrap(async (req, res, next) => {
    const { sessionDigest, user } = await readSession(pool, req.get('cookie'));
    req.sessionDigest = sessionDigest;
    if (!user) {
      await audit(pool, 'authorization', 'denied');
      return fail(res, 401, 'UNAUTHENTICATED', 'Sign in required.');
    }
    req.user = user;
    next();
  });

  const administrator = wrap(async (req, res, next) => {
    if (req.user.role === 'administrator') return next();
    await audit(pool, 'authorization', 'denied', req.user.id);
    return fail(res, 403, 'FORBIDDEN', 'Administrator access required.');
  });

  router.get('/auth/me', authenticate, (req, res) => data(res, req.user));
  router.post('/auth/logout', authenticate, wrap(async (req, res) => {
    await transaction(pool, async (db) => {
      await db.query('DELETE FROM sessions WHERE digest=$1', [req.sessionDigest]);
      await audit(db, 'logout', 'success', req.user.id);
    });
    res.clearCookie(cookie, cookieOptions);
    return data(res, { signedOut: true });
  }));

  router.get('/users', authenticate, administrator, wrap(async (_req, res) => {
    return data(res, (await pool.query(`SELECT ${columns} FROM users ORDER BY id`)).rows);
  }));
  router.get('/audit', authenticate, administrator, wrap(async (_req, res) => {
    return data(res, (await pool.query('SELECT * FROM audit_events ORDER BY id DESC LIMIT 100')).rows);
  }));

  const save = (create) => wrap(async (req, res) => {
    const body = req.body;
    const id = Number(req.params.id);
    if (!body || Array.isArray(body) || typeof body !== 'object' || !Object.keys(body).length
      || Object.keys(body).some((key) => !['username', 'password', 'role', 'active'].includes(key))
      || ((create || 'username' in body) && !usernameValid(body.username))
      || ((create || 'password' in body) && !passwordValid(body.password))
      || ((create || 'role' in body) && !roles.includes(body.role))
      || ('active' in body && typeof body.active !== 'boolean')
      || (!create && (!/^[1-9]\d*$/.test(req.params.id) || id > 2147483647))) return invalid(res);

    let hash;
    if (body.password) {
      if (hashing >= 2) return fail(res, 429, 'RATE_LIMITED', 'Try again later.');
      hashing++;
      try { hash = await hashPassword(body.password); } finally { hashing--; }
    }

    try {
      const result = await transaction(pool, async (db) => {
        await db.query('SELECT pg_advisory_xact_lock(505002)');
        const actor = await db.query(
          "SELECT 1 FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=$1 AND u.active AND u.role='administrator' AND s.digest=$2 AND s.expires_at>now()",
          [req.user.id, req.sessionDigest],
        );
        if (!actor.rowCount) return 'denied';
        let user;
        if (create) {
          ({ rows: [user] } = await db.query(
            `INSERT INTO users (username,password_hash,role,active) VALUES ($1,$2,$3,$4) RETURNING ${columns}`,
            [body.username, hash, body.role, body.active ?? true],
          ));
        } else {
          const { rows: [old] } = await db.query(`SELECT ${columns} FROM users WHERE id=$1 FOR UPDATE`, [id]);
          if (!old) return 'missing';
          const role = body.role ?? old.role;
          const active = body.active ?? old.active;
          if (old.active && old.role === 'administrator' && (!active || role !== old.role)) {
            const other = await db.query("SELECT 1 FROM users WHERE active AND role='administrator' AND id<>$1 LIMIT 1", [id]);
            if (!other.rowCount) return 'last';
          }
          ({ rows: [user] } = await db.query(
            `UPDATE users SET username=$2, role=$3, active=$4, password_hash=COALESCE($5,password_hash) WHERE id=$1 RETURNING ${columns}`,
            [id, body.username ?? old.username, role, active, hash ?? null],
          ));
          if (hash || role !== old.role || !active) await db.query('DELETE FROM sessions WHERE user_id=$1', [id]);
        }
        await audit(db, create ? 'user.create' : 'user.update', 'success', req.user.id, user.id);
        return user;
      });
      if (result === 'denied') {
        await audit(pool, 'authorization', 'denied', req.user.id);
        return fail(res, 403, 'FORBIDDEN', 'Administrator access required.');
      }
      if (result === 'missing') return fail(res, 404, 'NOT_FOUND', 'User not found.');
      if (result === 'last') return fail(res, 409, 'LAST_ADMIN', 'Keep at least one active Administrator.');
      return data(res, result, create ? 201 : 200);
    } catch (error) {
      if (error.code === '23505') return fail(res, 409, 'USERNAME_TAKEN', 'Username already exists.');
      throw error;
    }
  });
  router.post('/users', authenticate, administrator, save(true));
  router.patch('/users/:id', authenticate, administrator, save(false));
  registerJobRoutes(router, pool, { authenticate, administrator, wrap, data, fail });
  registerLinuxRoutes(router, pool, { authenticate, administrator, wrap, data, fail });
  registerPerformanceRoutes(router, pool, { authenticate, wrap, data, fail });
  return router;
}
