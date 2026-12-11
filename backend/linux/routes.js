import { audit, transaction } from '../auth/store.js';
import { helperRequest } from '../jobs/helper-client.js';
import { jobId } from '../jobs/store.js';
import { validateOperation } from './operations.js';

export function registerLinuxRoutes(router, pool, { authenticate, administrator, wrap, data, fail }) {
  router.get('/linux/labs', authenticate, administrator, wrap(async (_req, res) => {
    try {
      const reply = await helperRequest(process.env.HELPER_SOCKET || '/run/ran-helper/helper.sock', 'linux.inventory');
      if (Array.isArray(reply.data)) return data(res, reply.data);
    } catch {
      // An unreachable helper has the same API result as a disabled helper.
    }
    return fail(res, 503, 'UNAVAILABLE', 'Linux lab helper unavailable.');
  }));

  router.post('/linux/operations', authenticate, administrator, wrap(async (req, res) => {
    const operation = validateOperation(req.body);
    if (!operation) return fail(res, 400, 'INVALID_INPUT', 'Invalid operation, target, or confirmation.');
    const job = await transaction(pool, async (db) => {
      const { rows: [created] } = await db.query(
        "INSERT INTO jobs (owner_id,kind) VALUES ($1,'linux.apply') RETURNING id", [req.user.id],
      );
      await db.query('INSERT INTO linux_configuration_history (job_id,actor_id,operation) VALUES ($1,$2,$3)',
        [created.id, req.user.id, operation]);
      await db.query("INSERT INTO job_logs (job_id,message) VALUES ($1,'Job queued.')", [created.id]);
      await audit(db, 'linux.configuration.enqueue', 'success', req.user.id);
      return created;
    });
    return data(res, job, 202);
  }));

  router.get('/linux/history', authenticate, administrator, wrap(async (req, res) => {
    const before = req.query.before === undefined ? 2147483648 : jobId(req.query.before);
    if (!before) return fail(res, 400, 'INVALID_INPUT', 'Invalid history cursor.');
    const { rows } = await pool.query(
      'SELECT * FROM linux_configuration_history WHERE job_id < $1::bigint ORDER BY job_id DESC LIMIT 51', [before],
    );
    const entries = rows.slice(0, 50);
    return data(res, { entries, nextBefore: rows.length > 50 ? entries.at(-1).job_id : null });
  }));
}
