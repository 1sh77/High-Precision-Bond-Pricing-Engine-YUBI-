import type { ApiSuccessResponse } from '@yubi/shared';
import type { Request, Response } from 'express';

export function sendSuccess<TData>(
  req: Request,
  res: Response,
  statusCode: number,
  data: TData,
): void {
  const payload: ApiSuccessResponse<TData> = {
    data,
    meta: {
      ...(req.requestId !== undefined ? { requestId: req.requestId } : {}),
      timestamp: new Date().toISOString(),
    },
  };

  res.status(statusCode).json(payload);
}
