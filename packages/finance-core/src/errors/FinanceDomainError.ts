import { AppError, ErrorCode } from '@yubi/shared';

/**
 * Domain error raised when financial inputs or invariants violate fixed-income rules.
 */
export class FinanceDomainError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, cause?: unknown) {
    super({
      code: ErrorCode.FINANCE_DOMAIN_ERROR,
      message,
      statusCode: 422,
      ...(details !== undefined ? { details } : {}),
      ...(cause !== undefined ? { cause } : {}),
    });
  }
}
