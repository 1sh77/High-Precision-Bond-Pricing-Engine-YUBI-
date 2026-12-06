import { DAY_COUNT_CONVENTIONS, type DayCountConvention } from '@yubi/shared';
import {
  type CalendarDate,
  compareDates,
  daysInMonth,
  daysInYear,
  diffDays,
  makeCalendarDate,
  parseIsoDate,
} from '../dates/isoDate.js';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import { type FinanceDecimalInstance, toFinanceDecimal } from '../precision/decimalContext.js';

function normalizeDateInput(input: string | CalendarDate, fieldName: string): CalendarDate {
  return typeof input === 'string' ? parseIsoDate(input, fieldName) : input;
}

export function assertValidDayCountConvention(
  convention: string,
): asserts convention is DayCountConvention {
  if (!DAY_COUNT_CONVENTIONS.includes(convention as DayCountConvention)) {
    throw new FinanceDomainError(`Unsupported day-count convention: "${convention}"`, {
      convention,
      supported: DAY_COUNT_CONVENTIONS,
    });
  }
}

/**
 * Computes the exact year fraction (day-count fraction) over [startDate, endDate)
 * using 28-digit Decimal.js arithmetic and exact ISDA/SIA definitions.
 */
export function calculateDayCountFraction(
  startDateInput: string | CalendarDate,
  endDateInput: string | CalendarDate,
  convention: DayCountConvention,
): FinanceDecimalInstance {
  assertValidDayCountConvention(convention);

  const start = normalizeDateInput(startDateInput, 'startDate');
  const end = normalizeDateInput(endDateInput, 'endDate');

  const cmp = compareDates(start, end);
  if (cmp > 0) {
    throw new FinanceDomainError('Day-count endDate must be on or after startDate', {
      startDate: start.iso,
      endDate: end.iso,
      convention,
    });
  }

  if (cmp === 0) {
    return toFinanceDecimal(0);
  }

  switch (convention) {
    case 'ACT/365F':
      return toFinanceDecimal(diffDays(start, end)).div(365);

    case 'ACT/360':
      return toFinanceDecimal(diffDays(start, end)).div(360);

    case 'ACT/ACT_ISDA': {
      if (start.year === end.year) {
        return toFinanceDecimal(diffDays(start, end)).div(daysInYear(start.year));
      }

      const firstYearBoundary = makeCalendarDate(start.year + 1, 1, 1);
      const firstYearFraction = toFinanceDecimal(diffDays(start, firstYearBoundary)).div(
        daysInYear(start.year),
      );

      const fullIntermediateYears = end.year - start.year - 1;

      const lastYearBoundary = makeCalendarDate(end.year, 1, 1);
      const lastYearFraction = toFinanceDecimal(diffDays(lastYearBoundary, end)).div(
        daysInYear(end.year),
      );

      return firstYearFraction.plus(fullIntermediateYears).plus(lastYearFraction);
    }

    case '30/360_US': {
      let d1 = start.day;
      let d2 = end.day;

      const isStartLastFeb = start.month === 2 && start.day === daysInMonth(start.year, 2);
      const isEndLastFeb = end.month === 2 && end.day === daysInMonth(end.year, 2);

      if (isStartLastFeb && isEndLastFeb) {
        d2 = 30;
      }
      if (isStartLastFeb) {
        d1 = 30;
      }
      if (d2 === 31 && (d1 === 30 || d1 === 31)) {
        d2 = 30;
      }
      if (d1 === 31) {
        d1 = 30;
      }

      const dayUnits = 360 * (end.year - start.year) + 30 * (end.month - start.month) + (d2 - d1);
      return toFinanceDecimal(dayUnits).div(360);
    }

    case '30E/360': {
      const d1 = start.day === 31 ? 30 : start.day;
      const d2 = end.day === 31 ? 30 : end.day;

      const dayUnits = 360 * (end.year - start.year) + 30 * (end.month - start.month) + (d2 - d1);
      return toFinanceDecimal(dayUnits).div(360);
    }
  }
}
