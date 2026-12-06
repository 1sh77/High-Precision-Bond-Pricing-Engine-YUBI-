import { AppError, ErrorCode, formatZodIssues } from '@yubi/shared';
import { z } from 'zod';

const apiEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;

/**
 * Validates environment variables at startup so misconfigured deployments fail immediately
 * with a deterministic, human-readable list of schema issues.
 */
export function parseApiEnv(rawEnv: Record<string, string | undefined>): ApiEnv {
  const parsed = apiEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    throw new AppError({
      code: ErrorCode.ENV_CONFIG_ERROR,
      message: 'Invalid API environment configuration',
      statusCode: 500,
      details: {
        issues: formatZodIssues(parsed.error),
      },
      cause: parsed.error,
    });
  }
  return parsed.data;
}
