import { calculateDemandElasticity } from '@yubi/finance-core';
import { parseWithSchema } from '@yubi/shared';
import { Router } from 'express';
import { sendSuccess } from '../utils/response.js';
import { demandElasticityRequestSchema } from '../validation/schemas.js';

export function createDemandRouter(): Router {
  const router = Router();

  router.post('/elasticity', (req, res) => {
    const parsed = parseWithSchema(
      demandElasticityRequestSchema,
      req.body,
      'Invalid demand elasticity payload',
    );
    const result = calculateDemandElasticity(parsed);
    sendSuccess(req, res, 200, result);
  });

  return router;
}
