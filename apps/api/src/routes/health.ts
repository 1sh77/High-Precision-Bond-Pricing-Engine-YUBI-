import { ENGINE_CAPABILITIES } from '@yubi/finance-core';
import type { HealthStatusResponse } from '@yubi/shared';
import { Router } from 'express';
import type { ApiEnv } from '../config/env.js';

export function createHealthRouter(env: ApiEnv): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const payload: HealthStatusResponse = {
      status: 'ok',
      service: 'yubi-bond-api',
      version: '0.1.0',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime() * 100) / 100,
      timestamp: new Date().toISOString(),
      engine: ENGINE_CAPABILITIES,
    };

    res.status(200).json(payload);
  });

  return router;
}
