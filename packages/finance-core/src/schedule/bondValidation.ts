import {
  BUSINESS_DAY_CONVENTIONS,
  COMPOUNDING_FREQUENCIES,
  STUB_CONVENTIONS,
  type BusinessDayConvention,
  type CompoundingFrequency,
  type DayCountConvention,
  type StubConvention,
} from '@yubi/shared';
import { createHolidayCalendar, type HolidayCalendar } from '../dates/businessCalendar.js';
import { type CalendarDate, compareDates, isEndOfMonth, parseIsoDate } from '../dates/isoDate.js';
import { assertValidDayCountConvention } from '../dayCount/dayCount.js';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import {
  type FinanceDecimalInstance,
  type FinanceDecimalValue,
} from '../precision/decimalContext.js';
import { assertNonNegativeDecimal, assertPositiveDecimal } from '../validation/numericGuards.js';

export interface BondScheduleInput {
  faceValue: FinanceDecimalValue;
  couponRate: FinanceDecimalValue;
  redemptionValue?: FinanceDecimalValue;
  issueDate: string;
  settlementDate: string;
  maturityDate: string;
  frequency: CompoundingFrequency;
  dayCount: DayCountConvention;
  businessDayConvention?: BusinessDayConvention;
  stubConvention?: StubConvention;
  endOfMonth?: boolean;
  holidays?: readonly string[];
}

export interface ValidatedBondParameters {
  readonly faceValue: FinanceDecimalInstance;
  readonly couponRate: FinanceDecimalInstance;
  readonly redemptionValue: FinanceDecimalInstance;
  readonly issueDate: CalendarDate;
  readonly settlementDate: CalendarDate;
  readonly maturityDate: CalendarDate;
  readonly frequency: CompoundingFrequency;
  readonly dayCount: DayCountConvention;
  readonly businessDayConvention: BusinessDayConvention;
  readonly stubConvention: StubConvention;
  readonly endOfMonth: boolean;
  readonly calendar: HolidayCalendar;
}

export function assertValidFrequency(frequency: number): asserts frequency is CompoundingFrequency {
  if (!COMPOUNDING_FREQUENCIES.includes(frequency as CompoundingFrequency)) {
    throw new FinanceDomainError(`Unsupported coupon frequency: ${frequency}`, {
      frequency,
      supported: COMPOUNDING_FREQUENCIES,
    });
  }
}

export function assertValidBusinessDayConvention(
  convention: string,
): asserts convention is BusinessDayConvention {
  if (!BUSINESS_DAY_CONVENTIONS.includes(convention as BusinessDayConvention)) {
    throw new FinanceDomainError(`Unsupported business-day convention: "${convention}"`, {
      convention,
      supported: BUSINESS_DAY_CONVENTIONS,
    });
  }
}

export function assertValidStubConvention(
  convention: string,
): asserts convention is StubConvention {
  if (!STUB_CONVENTIONS.includes(convention as StubConvention)) {
    throw new FinanceDomainError(`Unsupported stub convention: "${convention}"`, {
      convention,
      supported: STUB_CONVENTIONS,
    });
  }
}

/**
 * Validates all fixed-income bond inputs and date ordering invariants before schedule generation.
 * Note: couponRate is expressed as a decimal rate per annum (e.g., "0.05" for 5.00%).
 */
export function validateBondParameters(input: BondScheduleInput): ValidatedBondParameters {
  const faceValue = assertPositiveDecimal(input.faceValue, 'faceValue');
  const couponRate = assertNonNegativeDecimal(input.couponRate, 'couponRate');
  const redemptionValue =
    input.redemptionValue !== undefined
      ? assertPositiveDecimal(input.redemptionValue, 'redemptionValue')
      : faceValue;

  const issueDate = parseIsoDate(input.issueDate, 'issueDate');
  const settlementDate = parseIsoDate(input.settlementDate, 'settlementDate');
  const maturityDate = parseIsoDate(input.maturityDate, 'maturityDate');

  if (compareDates(settlementDate, issueDate) < 0) {
    throw new FinanceDomainError('settlementDate must be on or after issueDate', {
      issueDate: issueDate.iso,
      settlementDate: settlementDate.iso,
    });
  }

  if (compareDates(maturityDate, settlementDate) <= 0) {
    throw new FinanceDomainError('maturityDate must be strictly after settlementDate', {
      settlementDate: settlementDate.iso,
      maturityDate: maturityDate.iso,
    });
  }

  assertValidFrequency(input.frequency);
  assertValidDayCountConvention(input.dayCount);

  const businessDayConvention = input.businessDayConvention ?? 'FOLLOWING';
  assertValidBusinessDayConvention(businessDayConvention);

  const stubConvention = input.stubConvention ?? 'SHORT_FIRST';
  assertValidStubConvention(stubConvention);

  const defaultEom =
    stubConvention === 'SHORT_LAST' || stubConvention === 'LONG_LAST'
      ? isEndOfMonth(issueDate)
      : isEndOfMonth(maturityDate);
  const endOfMonth = input.endOfMonth ?? defaultEom;

  const calendar = createHolidayCalendar(input.holidays);

  return {
    faceValue,
    couponRate,
    redemptionValue,
    issueDate,
    settlementDate,
    maturityDate,
    frequency: input.frequency,
    dayCount: input.dayCount,
    businessDayConvention,
    stubConvention,
    endOfMonth,
    calendar,
  };
}
