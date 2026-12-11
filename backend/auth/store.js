export async function transaction(pool, work) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export function audit(db, action, outcome, actor = null, target = null) {
  return db.query(
    'INSERT INTO audit_events (action, outcome, actor_id, target_id) VALUES ($1,$2,$3,$4)',
    [action, outcome, actor, target],
  );
}

export const roles = ['administrator', 'operator', 'viewer'];
export const usernameValid = (value) => typeof value === 'string' && /^[a-z0-9_.-]{3,64}$/.test(value);
export const passwordValid = (value) => typeof value === 'string' && value.length >= 12 && Buffer.byteLength(value) <= 256;
