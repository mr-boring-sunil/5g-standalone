import { claim, finish } from './store.js';
import { helperRequest, helperStatus } from './helper-client.js';

const linuxErrors = new Set(['UNAVAILABLE', 'UNVERIFIED', 'INVALID_REQUEST', 'BUSY', 'CONFLICT', 'DEPENDENCIES', 'STALE_TARGET', 'TEST_FAILED', 'CLEANUP_FAILED']);

export async function runNextJob(pool, socketPath) {
  const job = await claim(pool);
  if (!job) return false;

  let errorCode = 'UNKNOWN_JOB';
  let observation;
  if (job.kind === 'helper.status') {
    try {
      await helperStatus(socketPath);
      errorCode = null;
    } catch {
      errorCode = 'UNAVAILABLE';
    }
  } else if (job.kind === 'linux.apply') {
    const { rows: [entry] } = await pool.query(
      "SELECT h.operation, u.active AND u.role='administrator' AS authorized FROM linux_configuration_history h JOIN users u ON u.id=h.actor_id WHERE job_id=$1",
      [job.id],
    );
    errorCode = 'FORBIDDEN';
    if (entry?.authorized) {
      try {
        const result = await helperRequest(socketPath, 'linux.apply', entry.operation);
        errorCode = result.data ? null : linuxErrors.has(result.error?.code) ? result.error.code : 'UNVERIFIED';
        observation = result.data ?? { before: result.before };
      } catch (error) {
        errorCode = linuxErrors.has(error.code) ? error.code : 'UNVERIFIED';
      }
    }
  }
  await finish(pool, job, errorCode, observation);
  return true;
}
