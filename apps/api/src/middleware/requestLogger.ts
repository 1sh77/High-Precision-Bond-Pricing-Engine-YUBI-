import type { NextFunction, Request, Response } from 'express';
import type { ApiEnv } from '../config/env.js';

const LOG_LEVEL_PRIORITY: Record<ApiEnv['LOG_LEVEL'], number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export function createRequestLogger(logLevel: ApiEnv['LOG_LEVEL']) {
  const minPriority = LOG_LEVEL_PRIORITY[logLevel];

  return function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
    const startNs = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs =
        Math.round((Number(process.hrtime.bigint() - startNs) / 1_000_000) * 100) / 100;
      const status = res.statusCode;
      const eventLevel: ApiEnv['LOG_LEVEL'] =
        status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';

      if (LOG_LEVEL_PRIORITY[eventLevel] < minPriority) {
        return;
      }

      const logEntry = JSON.stringify({
        level: eventLevel,
        event: 'http_request',
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: status,
        durationMs,
        timestamp: new Date().toISOString(),
      });

      if (eventLevel === 'error') {
        console.error(logEntry);
      } else if (eventLevel === 'warn') {
        console.warn(logEntry);
      } else {
        console.info(logEntry);
      }
    });

    next();
  };
}
