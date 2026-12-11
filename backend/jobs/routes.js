import { enqueueHelperStatus, jobId, visibleJob } from './store.js';

export function registerJobRoutes(router, pool, { authenticate, administrator, wrap, data, fail }) {
  router.post('/jobs/helper-status', authenticate, administrator, wrap(async (req, res) => {
    if (Object.keys(req.body ?? {}).length) return fail(res, 400, 'INVALID_INPUT', 'Expected an empty request.');
    return data(res, await enqueueHelperStatus(pool, req.user), 202);
  }));

  const getJob = (logs) => wrap(async (req, res) => {
    const id = jobId(req.params.id);
    if (!id) return fail(res, 400, 'INVALID_INPUT', 'Invalid job ID.');
    const after = req.query.after === undefined ? 0 : jobId(req.query.after);
    if (logs && after === null) return fail(res, 400, 'INVALID_INPUT', 'Invalid log cursor.');
    const job = await visibleJob(pool, id, req.user);
    if (!job) return fail(res, 404, 'NOT_FOUND', 'Job not found.');
    if (!logs) return data(res, job);

    const { rows } = await pool.query(
      'SELECT id,message,created_at FROM job_logs WHERE job_id=$1 AND id>$2 ORDER BY id LIMIT 101',
      [id, after],
    );
    const entries = rows.slice(0, 100);
    return data(res, { entries, nextAfter: rows.length > 100 ? entries.at(-1).id : null });
  });
  router.get('/jobs/:id', authenticate, getJob(false));
  router.get('/jobs/:id/logs', authenticate, getJob(true));
}
