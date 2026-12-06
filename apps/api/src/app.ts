import cors from 'cors';
import express, { type Express } from 'express';
import type { ApiEnv } from './config/env.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { createBenchmarkRouter } from './routes/benchmark.js';
import { createBondsRouter } from './routes/bonds.js';
import { createDemandRouter } from './routes/demand.js';
import { createHealthRouter } from './routes/health.js';

/**
 * Builds the configured Express application without binding a network port.
 * Separating app construction from server startup enables deterministic Supertest suites.
 */
export function createApp(env: ApiEnv): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(createRequestLogger(env.LOG_LEVEL));

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  app.use(
    cors({
      origin: allowedOrigins.length === 1 && allowedOrigins[0] === '*' ? '*' : allowedOrigins,
      methods: ['GET', 'POST', 'OPTIONS'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createHealthRouter(env));
  app.use('/api/bonds', createBondsRouter());
  app.use('/api/demand', createDemandRouter());
  app.use('/api/benchmark', createBenchmarkRouter());

  app.use(notFoundHandler);
  app.use(createErrorHandler(env.NODE_ENV));

  return app;
}
