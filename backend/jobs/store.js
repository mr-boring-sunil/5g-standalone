import { audit, transaction } from '../auth/store.js';

const columns = 'id, owner_id, kind, status, revision, error_code, created_at, started_at, finished_at';

export function jobId(value) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647
    ? Number(value) : null;
}

export async function visibleJob(db, id, user) {
  const { rows: [job] } = await db.query(
    `SELECT ${columns} FROM jobs WHERE id=$1 AND (owner_id=$2 OR $3='administrator')`,
    [id, user.id, user.role],
  );
  return job;
}

export function enqueueHelperStatus(pool, user) {
  return transaction(pool, async (db) => {
    const { rows: [job] } = await db.query(
      "INSERT INTO jobs (owner_id,kind) VALUES ($1,'helper.status') RETURNING id", [user.id],
    );
    await log(db, job.id, 'Job queued.');
    await audit(db, 'job.helper-status.enqueue', 'success', user.id);
    return job;
  });
}

function log(db, id, message) {
  return db.query('INSERT INTO job_logs (job_id,message) VALUES ($1,$2)', [id, message]);
}

export function claim(pool) {
  return transaction(pool, async (db) => {
    await db.query(`
      WITH expired AS (
        UPDATE jobs SET status='failed', error_code='CLAIM_EXPIRED', finished_at=now(), revision=revision+1
        WHERE status='running' AND lease_until<=now() RETURNING id
      )
       , history AS (
        UPDATE linux_configuration_history SET outcome='UNVERIFIED', completed_at=now()
        WHERE job_id IN (SELECT id FROM expired) RETURNING job_id
      )
      INSERT INTO job_logs (job_id,message) SELECT id,'Worker claim expired.' FROM expired
    `);
    const { rows: [job] } = await db.query(`
      UPDATE jobs SET status='running', started_at=now(), lease_until=now()+CASE WHEN kind='linux.apply' THEN interval '35 seconds' ELSE interval '15 seconds' END, revision=revision+1
      WHERE id=(SELECT id FROM jobs WHERE status='queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING id,kind,revision
    `);
    if (job) await log(db, job.id, 'Worker claimed job.');
    return job;
  });
}

export function finish(pool, job, errorCode, observation) {
  return transaction(pool, async (db) => {
    const result = await db.query(`
      UPDATE jobs SET status=$3, error_code=$4, finished_at=now(), revision=revision+1
      WHERE id=$1 AND revision=$2 AND status='running' AND lease_until>now()
    `, [job.id, job.revision, errorCode ? 'failed' : 'succeeded', errorCode]);
    if (!result.rowCount) return;
    await log(db, job.id, errorCode ? `Job failed: ${errorCode}.` : 'Helper responded successfully.');
    if (job.kind === 'linux.apply') {
      await db.query(
        'UPDATE linux_configuration_history SET outcome=$2,before_state=$3,after_state=$4,completed_at=now() WHERE job_id=$1',
        [job.id, errorCode ?? 'VERIFIED', JSON.stringify(observation?.before ?? null), JSON.stringify(observation?.after ?? null)],
      );
    }
  });
}
