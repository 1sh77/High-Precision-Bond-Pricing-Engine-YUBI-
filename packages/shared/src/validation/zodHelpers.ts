import { type ZodError, type ZodTypeAny, type z } from 'zod';
import { AppError, ErrorCode, type ValidationIssue } from '../errors/AppError.js';

export function formatZodIssues(error: ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : '<root>',
    message: issue.message,
    code: issue.code,
  }));
}

/**
 * Validates unknown input against a Zod schema and throws a standardized AppError on failure.
 */
export function parseWithSchema<TSchema extends ZodTypeAny>(
  schema: TSchema,
  input: unknown,
  errorMessage = 'Request validation failed',
): z.infer<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError({
      code: ErrorCode.VALIDATION_ERROR,
      message: errorMessage,
      statusCode: 400,
      details: {
        issues: formatZodIssues(result.error),
      },
      cause: result.error,
    });
  }

  return result.data;
}
