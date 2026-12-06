import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import {
  type FinanceDecimalInstance,
  type FinanceDecimalValue,
  toFinanceDecimal,
} from '../precision/decimalContext.js';

export function assertFiniteDecimal(
  value: FinanceDecimalValue,
  fieldName: string,
): FinanceDecimalInstance {
  let parsed: FinanceDecimalInstance;
  try {
    parsed = toFinanceDecimal(value);
  } catch (error) {
    throw new FinanceDomainError(
      `Invalid numeric input for "${fieldName}"`,
      { fieldName, received: String(value) },
      error,
    );
  }

  if (!parsed.isFinite()) {
    throw new FinanceDomainError(`"${fieldName}" must be a finite decimal number`, {
      fieldName,
      received: String(value),
    });
  }

  return parsed;
}

export function assertPositiveDecimal(
  value: FinanceDecimalValue,
  fieldName: string,
): FinanceDecimalInstance {
  const parsed = assertFiniteDecimal(value, fieldName);
  if (parsed.lte(0)) {
    throw new FinanceDomainError(`"${fieldName}" must be strictly greater than zero`, {
      fieldName,
      received: parsed.toString(),
    });
  }
  return parsed;
}

export function assertNonNegativeDecimal(
  value: FinanceDecimalValue,
  fieldName: string,
): FinanceDecimalInstance {
  const parsed = assertFiniteDecimal(value, fieldName);
  if (parsed.lt(0)) {
    throw new FinanceDomainError(`"${fieldName}" must be zero or positive`, {
      fieldName,
      received: parsed.toString(),
    });
  }
  return parsed;
}
