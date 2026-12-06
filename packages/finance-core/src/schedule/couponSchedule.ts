import type {
  BusinessDayConvention,
  CompoundingFrequency,
  DayCountConvention,
  StubConvention,
} from '@yubi/shared';
import { adjustBusinessDay } from '../dates/businessCalendar.js';
import { addMonthsWithAnchor, type CalendarDate, compareDates } from '../dates/isoDate.js';
import { calculateDayCountFraction } from '../dayCount/dayCount.js';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import type { FinanceDecimalInstance } from '../precision/decimalContext.js';
import {
  type BondScheduleInput,
  type ValidatedBondParameters,
  validateBondParameters,
} from './bondValidation.js';

export interface CouponPeriod {
  readonly periodNumber: number;
  readonly accrualStartDate: CalendarDate;
  readonly accrualEndDate: CalendarDate;
  readonly unadjustedPaymentDate: CalendarDate;
  readonly paymentDate: CalendarDate;
  readonly isStub: boolean;
  readonly stubPosition: 'NONE' | 'FIRST' | 'LAST';
  readonly accrualFraction: FinanceDecimalInstance;
}

export interface CouponScheduleResult {
  readonly issueDate: CalendarDate;
  readonly settlementDate: CalendarDate;
  readonly maturityDate: CalendarDate;
  readonly frequency: CompoundingFrequency;
  readonly dayCount: DayCountConvention;
  readonly businessDayConvention: BusinessDayConvention;
  readonly stubType: StubConvention;
  readonly endOfMonth: boolean;
  readonly periods: readonly CouponPeriod[];
}

function buildBackwardDates(params: ValidatedBondParameters): {
  boundaries: CalendarDate[];
  hasStub: boolean;
} {
  const monthsPerPeriod = 12 / params.frequency;
  const anchorDay = params.maturityDate.day;
  const datesDesc: CalendarDate[] = [params.maturityDate];
  let hasStub = false;

  for (let step = 1; ; step += 1) {
    const candidate = addMonthsWithAnchor(
      params.maturityDate,
      -step * monthsPerPeriod,
      anchorDay,
      params.endOfMonth,
    );
    const cmp = compareDates(candidate, params.issueDate);

    if (cmp === 0) {
      datesDesc.push(params.issueDate);
      break;
    }

    if (cmp < 0) {
      hasStub = true;
      if (params.stubConvention === 'NONE') {
        throw new FinanceDomainError(
          'Issue and maturity dates do not align to a regular coupon schedule with stubConvention="NONE"',
          {
            issueDate: params.issueDate.iso,
            maturityDate: params.maturityDate.iso,
            frequency: params.frequency,
          },
        );
      }

      if (params.stubConvention === 'LONG_FIRST') {
        if (datesDesc.length < 2) {
          throw new FinanceDomainError(
            'Bond tenor is shorter than one coupon period; LONG_FIRST stub cannot be constructed',
            {
              issueDate: params.issueDate.iso,
              maturityDate: params.maturityDate.iso,
              frequency: params.frequency,
            },
          );
        }
        datesDesc.pop();
      }

      datesDesc.push(params.issueDate);
      break;
    }

    datesDesc.push(candidate);
  }

  return {
    boundaries: datesDesc.reverse(),
    hasStub,
  };
}

function buildForwardDates(params: ValidatedBondParameters): {
  boundaries: CalendarDate[];
  hasStub: boolean;
} {
  const monthsPerPeriod = 12 / params.frequency;
  const anchorDay = params.issueDate.day;
  const datesAsc: CalendarDate[] = [params.issueDate];
  let hasStub = false;

  for (let step = 1; ; step += 1) {
    const candidate = addMonthsWithAnchor(
      params.issueDate,
      step * monthsPerPeriod,
      anchorDay,
      params.endOfMonth,
    );
    const cmp = compareDates(candidate, params.maturityDate);

    if (cmp === 0) {
      datesAsc.push(params.maturityDate);
      break;
    }

    if (cmp > 0) {
      hasStub = true;
      if (params.stubConvention === 'LONG_LAST') {
        if (datesAsc.length < 2) {
          throw new FinanceDomainError(
            'Bond tenor is shorter than one coupon period; LONG_LAST stub cannot be constructed',
            {
              issueDate: params.issueDate.iso,
              maturityDate: params.maturityDate.iso,
              frequency: params.frequency,
            },
          );
        }
        datesAsc.pop();
      }

      datesAsc.push(params.maturityDate);
      break;
    }

    datesAsc.push(candidate);
  }

  return {
    boundaries: datesAsc,
    hasStub,
  };
}

export function generateCouponScheduleFromValidated(
  params: ValidatedBondParameters,
): CouponScheduleResult {
  const isForward = params.stubConvention === 'SHORT_LAST' || params.stubConvention === 'LONG_LAST';
  const { boundaries, hasStub } = isForward
    ? buildForwardDates(params)
    : buildBackwardDates(params);

  const actualStubType: StubConvention = hasStub ? params.stubConvention : 'NONE';
  const periods: CouponPeriod[] = [];

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const accrualStartDate = boundaries[i];
    const accrualEndDate = boundaries[i + 1];
    if (accrualStartDate === undefined || accrualEndDate === undefined) {
      throw new FinanceDomainError('Unexpected missing boundary in coupon schedule generation');
    }

    const unadjustedPaymentDate = accrualEndDate;
    const paymentDate = adjustBusinessDay(
      unadjustedPaymentDate,
      params.businessDayConvention,
      params.calendar,
    );

    const previousPeriod = periods[periods.length - 1];
    if (
      previousPeriod !== undefined &&
      compareDates(paymentDate, previousPeriod.paymentDate) <= 0
    ) {
      throw new FinanceDomainError(
        `Business-day adjustment produced duplicate or non-chronological payment date (${paymentDate.iso})`,
        {
          previousPaymentDate: previousPeriod.paymentDate.iso,
          paymentDate: paymentDate.iso,
          unadjustedPaymentDate: unadjustedPaymentDate.iso,
          businessDayConvention: params.businessDayConvention,
        },
      );
    }

    const isFirst = i === 0;
    const isLast = i === boundaries.length - 2;
    const isStub =
      hasStub &&
      ((isFirst &&
        (params.stubConvention === 'SHORT_FIRST' || params.stubConvention === 'LONG_FIRST')) ||
        (isLast &&
          (params.stubConvention === 'SHORT_LAST' || params.stubConvention === 'LONG_LAST')));

    const stubPosition: 'NONE' | 'FIRST' | 'LAST' = isStub ? (isFirst ? 'FIRST' : 'LAST') : 'NONE';

    const accrualFraction = calculateDayCountFraction(
      accrualStartDate,
      accrualEndDate,
      params.dayCount,
    );

    periods.push({
      periodNumber: i + 1,
      accrualStartDate,
      accrualEndDate,
      unadjustedPaymentDate,
      paymentDate,
      isStub,
      stubPosition,
      accrualFraction,
    });
  }

  return {
    issueDate: params.issueDate,
    settlementDate: params.settlementDate,
    maturityDate: params.maturityDate,
    frequency: params.frequency,
    dayCount: params.dayCount,
    businessDayConvention: params.businessDayConvention,
    stubType: actualStubType,
    endOfMonth: params.endOfMonth,
    periods,
  };
}

/**
 * Generates the complete coupon accrual and payment schedule from issueDate to maturityDate.
 */
export function generateCouponSchedule(input: BondScheduleInput): CouponScheduleResult {
  const validated = validateBondParameters(input);
  return generateCouponScheduleFromValidated(validated);
}
