import type { BondFormState } from '../types/workstation';

const STRICT_DECIMAL_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Pure display formatter for decimal strings returned by the backend.
 * Performs string-level trimming/rounding only for readable table cells.
 */
export function formatDisplayDecimal(value: string, maxDecimals = 6): string {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return value;
  }
  const dotIndex = value.indexOf('.');
  if (dotIndex === -1) {
    return value;
  }
  const fractional = value.slice(dotIndex + 1);
  if (fractional.length <= maxDecimals) {
    return value;
  }
  return num.toFixed(maxDecimals);
}

export function validateBondFormInputs(
  form: BondFormState,
  options: { requireYield?: boolean } = {},
): string | null {
  if (form.bondId.trim().length === 0) {
    return 'Bond ID is required.';
  }
  if (!STRICT_DECIMAL_RE.test(form.faceValue.trim())) {
    return 'Face value must be a valid decimal number.';
  }
  if (!STRICT_DECIMAL_RE.test(form.couponRate.trim())) {
    return 'Coupon rate must be a valid decimal rate (e.g., 0.05 for 5%).';
  }
  if (!STRICT_DECIMAL_RE.test(form.redemptionValue.trim())) {
    return 'Redemption value must be a valid decimal number.';
  }
  if (options.requireYield && !STRICT_DECIMAL_RE.test(form.yieldToMaturity.trim())) {
    return 'Yield to maturity must be a valid decimal rate (e.g., 0.055 for 5.5%).';
  }
  if (
    !ISO_DATE_RE.test(form.issueDate) ||
    !ISO_DATE_RE.test(form.settlementDate) ||
    !ISO_DATE_RE.test(form.maturityDate)
  ) {
    return 'Issue, settlement, and maturity dates must use YYYY-MM-DD format.';
  }
  return null;
}
