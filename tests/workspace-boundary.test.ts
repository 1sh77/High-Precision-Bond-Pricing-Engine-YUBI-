import { ENGINE_CAPABILITIES, FinanceDomainError } from '@yubi/finance-core';
import { AppError, COMPOUNDING_FREQUENCIES, DAY_COUNT_CONVENTIONS, ErrorCode } from '@yubi/shared';
import { describe, expect, it } from 'vitest';

describe('Cross-package contract consistency', () => {
  it('aligns finance-core capabilities with shared fixed-income domain constants', () => {
    expect(ENGINE_CAPABILITIES.supportedDayCounts).toEqual(DAY_COUNT_CONVENTIONS);
    expect(ENGINE_CAPABILITIES.supportedFrequencies).toEqual(COMPOUNDING_FREQUENCIES);
  });

  it('keeps FinanceDomainError compatible with AppError HTTP serialization', () => {
    const err = new FinanceDomainError('Negative coupon rate is invalid', { couponRate: '-1' });
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe(ErrorCode.FINANCE_DOMAIN_ERROR);
    expect(err.statusCode).toBe(422);
    expect(err.toResponse('trace-01').error.code).toBe(ErrorCode.FINANCE_DOMAIN_ERROR);
  });
});
