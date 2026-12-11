import express from 'express';
import { authRouter } from './auth/router.js';

export function createApp({ pool, origin, frontend } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_request, response) => {
    response.json({ data: { status: 'ok' } });
  });

  if (pool) app.use('/api', authRouter(pool, origin));
  if (frontend) app.use(express.static(frontend));

  app.use((_request, response) => {
    response.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Route not found.' },
    });
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      return response.status(error.status).json({
        error: { code: 'INVALID_INPUT', message: 'Invalid JSON request body.' },
      });
    }
    response.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
    });
  });

  return app;
}
