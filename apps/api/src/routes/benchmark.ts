import { getBenchmarkMetadata, runSafeBenchmark } from '@yubi/finance-core';
import { parseWithSchema } from '@yubi/shared';
import { Router } from 'express';
import { sendSuccess } from '../utils/response.js';
import { benchmarkQuerySchema } from '../validation/schemas.js';

export function createBenchmarkRouter(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const query = parseWithSchema(benchmarkQuerySchema, req.query, 'Invalid benchmark query');
    const shouldRun = query.run === 'true';
    const result = shouldRun ? runSafeBenchmark(query.iterations) : getBenchmarkMetadata();

    sendSuccess(req, res, 200, result);
  });

  return router;
}
