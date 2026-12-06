import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError, ErrorCode, parseWithSchema } from '../index.js';

describe('@yubi/shared error and validation contracts', () => {
  it('serializes AppError into standard ApiErrorResponse format', () => {
    const err = new AppError({
      code: ErrorCode.VALIDATION_ERROR,
      message: 'Invalid bond input',
      statusCode: 400,
      details: { field: 'couponRate' },
    });

    const response = err.toResponse('req-123');
    expect(response.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(response.error.message).toBe('Invalid bond input');
    expect(response.error.details).toEqual({ field: 'couponRate' });
    expect(response.error.requestId).toBe('req-123');
    expect(Date.parse(response.error.timestamp)).not.toBeNaN();
  });

  it('parses valid input with parseWithSchema', () => {
    const schema = z.object({ port: z.number().int().positive() });
    expect(parseWithSchema(schema, { port: 4000 })).toEqual({ port: 4000 });
  });

  it('throws AppError with structured issues on schema failure', () => {
    const schema = z.object({ couponRate: z.string().min(1) });
    expect(() => parseWithSchema(schema, { couponRate: '' })).toThrowError(AppError);

    try {
      parseWithSchema(schema, { couponRate: '' });
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      const appErr = error as AppError;
      expect(appErr.code).toBe(ErrorCode.VALIDATION_ERROR);
      expect(appErr.statusCode).toBe(400);
      expect(appErr.details).toHaveProperty('issues');
    }
  });
});
