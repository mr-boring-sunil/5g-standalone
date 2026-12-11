import { createHash } from 'node:crypto';

export async function readSession(pool, cookie) {
  const token = /(?:^|;\s*)__Host-session=([a-f0-9]{64})(?=;|$)/.exec(cookie ?? '')?.[1];
  if (!token) return {};
  const sessionDigest = createHash('sha256').update(token).digest('hex');
  const { rows: [user] } = await pool.query(
    'SELECT u.id,u.username,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.digest=$1 AND s.expires_at > now() AND u.active',
    [sessionDigest],
  );
  return { sessionDigest, user };
}
