import { AppError, ErrorCode, formatZodIssues } from '@yubi/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

interface BodyParserSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
}

function isMalformedJsonError(err: unknown): err is BodyParserSyntaxError {
  return (
    err instanceof SyntaxError &&
    typeof (err as BodyParserSyntaxError).type === 'string' &&
    (err as BodyParserSyntaxError).type === 'entity.parse.failed'
  );
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(
    new AppError({
      code: ErrorCode.NOT_FOUND,
      message: `Route not found: ${req.method} ${req.originalUrl}`,
      statusCode: 404,
    }),
  );
}

export function createErrorHandler(nodeEnv: 'development' | 'test' | 'production') {
  return function errorHandler(
    err: unknown,
    req: Request,
    res: Response,
    _next: NextFunction,
  ): void {
    const requestId = req.requestId;

    if (err instanceof AppError) {
      res.status(err.statusCode).json(err.toResponse(requestId));
      return;
    }

    if (err instanceof ZodError) {
      const validationError = new AppError({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Request validation failed',
        statusCode: 400,
        details: { issues: formatZodIssues(err) },
        cause: err,
      });
      res.status(validationError.statusCode).json(validationError.toResponse(requestId));
      return;
    }

    if (isMalformedJsonError(err)) {
      const jsonError = new AppError({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Malformed JSON request body',
        statusCode: 400,
        cause: err,
      });
      res.status(400).json(jsonError.toResponse(requestId));
      return;
    }

    const message =
      nodeEnv === 'production'
        ? 'An unexpected internal error occurred'
        : err instanceof Error
          ? err.message
          : 'Unknown error';

    const internalError = new AppError({
      code: ErrorCode.INTERNAL_ERROR,
      message,
      statusCode: 500,
      cause: err,
    });

    res.status(500).json(internalError.toResponse(requestId));
  };
}
