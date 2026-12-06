import { Decimal } from 'decimal.js';

export const FINANCE_PRECISION_DIGITS = 28;
export const FINANCE_ROUNDING_MODE = Decimal.ROUND_HALF_EVEN;
export const FINANCE_ROUNDING_LABEL = 'ROUND_HALF_EVEN';

/**
 * Isolated Decimal constructor for all YubiBond calculations.
 * Cloning prevents accidental mutation of global Decimal settings by external code
 * and enforces deterministic banker's rounding (half-even) at 28 significant digits.
 */
export const FinanceDecimal = Decimal.clone({
  precision: FINANCE_PRECISION_DIGITS,
  rounding: FINANCE_ROUNDING_MODE,
  toExpNeg: -9,
  toExpPos: 21,
});

export type FinanceDecimalValue = Decimal.Value;
export type FinanceDecimalInstance = Decimal;

export function toFinanceDecimal(value: FinanceDecimalValue): FinanceDecimalInstance {
  return new FinanceDecimal(value);
}

export function formatFixedDecimal(value: FinanceDecimalValue, decimalPlaces = 6): string {
  return toFinanceDecimal(value).toFixed(decimalPlaces);
}
