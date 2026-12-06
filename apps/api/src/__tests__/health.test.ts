import { AppError, ErrorCode } from '@yubi/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseApiEnv } from '../config/env.js';

describe('@yubi/api foundation', () => {
  const testEnv = parseApiEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    HOST: '127.0.0.1',
    CORS_ORIGIN: 'http://localhost:5173',
    LOG_LEVEL: 'error',
  });

  it('returns 200 and engine telemetry on GET /api/health', async () => {
    const app = createApp(testEnv);
    const res = await request(app).get('/api/health').set('x-request-id', 'health-check-001');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('health-check-001');
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'yubi-bond-api',
      environment: 'test',
      engine: {
        name: 'yubi-finance-core',
        precisionDigits: 28,
        roundingMode: 'ROUND_HALF_EVEN',
      },
    });
  });

  it('returns structured 404 ApiErrorResponse on unknown routes', async () => {
    const app = createApp(testEnv);
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });
    expect(typeof res.body.error.requestId).toBe('string');
  });

  it('fails fast with ENV_CONFIG_ERROR when environment variables are invalid', () => {
    expect(() =>
      parseApiEnv({
        NODE_ENV: 'staging',
        PORT: 'not-a-port',
      }),
    ).toThrowError(AppError);

    try {
      parseApiEnv({ PORT: '99999' });
    } catch (error) {
      const appErr = error as AppError;
      expect(appErr.code).toBe(ErrorCode.ENV_CONFIG_ERROR);
    }
  });
});
