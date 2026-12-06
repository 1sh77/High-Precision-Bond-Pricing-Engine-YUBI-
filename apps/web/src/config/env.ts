import { z } from 'zod';

const webEnvSchema = z.object({
  VITE_API_BASE_URL: z.string().trim().optional().default(''),
});

export interface WebEnv {
  apiBaseUrl: string;
}

export function getWebEnv(rawEnv: Record<string, unknown> = import.meta.env): WebEnv {
  const parsed = webEnvSchema.parse(rawEnv);
  const normalizedBase = parsed.VITE_API_BASE_URL.replace(/\/+$/, '');
  return {
    apiBaseUrl: normalizedBase,
  };
}
