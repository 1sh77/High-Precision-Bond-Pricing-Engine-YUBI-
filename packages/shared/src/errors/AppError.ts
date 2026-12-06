export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  ENV_CONFIG_ERROR: 'ENV_CONFIG_ERROR',
  FINANCE_DOMAIN_ERROR: 'FINANCE_DOMAIN_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export interface ValidationIssue {
  path: string;
  message: string;
  code: string;
}

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
  timestamp: string;
}

export interface ApiErrorResponse {
  error: ApiErrorPayload;
}

export interface AppErrorOptions {
  code: ErrorCode;
  message: string;
  statusCode: number;
  details?: Record<string, unknown>;
  cause?: unknown;
}

/**
 * Base operational error shared across finance-core and the API layer.
 * Preserves structured error codes and HTTP status mappings without leaking stack traces.
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details: Record<string, unknown> | undefined;
  public readonly timestamp: string;

  public constructor(options: AppErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.details = options.details;
    this.timestamp = new Date().toISOString();
  }

  public toResponse(requestId?: string): ApiErrorResponse {
    const payload: ApiErrorPayload = {
      code: this.code,
      message: this.message,
      timestamp: this.timestamp,
    };

    if (this.details !== undefined) {
      payload.details = this.details;
    }

    if (requestId !== undefined) {
      payload.requestId = requestId;
    }

    return { error: payload };
  }
}
