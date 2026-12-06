import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_CAPABILITIES,
  FINANCE_PRECISION_DIGITS,
  FinanceDecimal,
  FinanceDomainError,
  assertFiniteDecimal,
  assertNonNegativeDecimal,
  assertPositiveDecimal,
  formatFixedDecimal,
  toFinanceDecimal,
} from '../index.js';

describe('@yubi/finance-core deterministic precision context', () => {
  it('avoids IEEE-754 binary floating-point drift', () => {
    const sum = toFinanceDecimal('0.1').plus('0.2');
    expect(sum.toString()).toBe('0.3');
    expect(formatFixedDecimal(sum, 2)).toBe('0.30');
  });

  it('applies banker rounding (ROUND_HALF_EVEN) deterministically', () => {
    expect(new FinanceDecimal('2.5').toFixed(0)).toBe('2');
    expect(new FinanceDecimal('3.5').toFixed(0)).toBe('4');
    expect(ENGINE_CAPABILITIES.precisionDigits).toBe(FINANCE_PRECISION_DIGITS);
  });

  it('validates positive, non-negative, and finite decimal guards', () => {
    expect(assertPositiveDecimal('1000', 'faceValue').toString()).toBe('1000');
    expect(assertNonNegativeDecimal('0', 'couponRate').toString()).toBe('0');

    expect(() => assertPositiveDecimal('0', 'faceValue')).toThrowError(FinanceDomainError);
    expect(() => assertNonNegativeDecimal('-0.01', 'couponRate')).toThrowError(FinanceDomainError);
    expect(() => assertFiniteDecimal('not-a-number', 'yield')).toThrowError(FinanceDomainError);
    expect(() => assertFiniteDecimal('Infinity', 'yield')).toThrowError(FinanceDomainError);
  });

  it('preserves additive commutativity across arbitrary finite decimals', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        (aCents, bCents) => {
          const a = toFinanceDecimal(aCents).div(100);
          const b = toFinanceDecimal(bCents).div(100);
          expect(a.plus(b).equals(b.plus(a))).toBe(true);
        },
      ),
    );
  });
});
