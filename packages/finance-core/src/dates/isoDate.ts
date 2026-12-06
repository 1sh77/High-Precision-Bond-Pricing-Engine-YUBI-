import { FinanceDomainError } from '../errors/FinanceDomainError.js';

export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly iso: string;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAYS_IN_MONTH_NON_LEAP = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12 || !Number.isInteger(month)) {
    throw new FinanceDomainError(`Invalid calendar month: ${month}`, { year, month });
  }
  if (month === 2 && isLeapYear(year)) {
    return 29;
  }
  const baseDays = DAYS_IN_MONTH_NON_LEAP[month - 1];
  if (baseDays === undefined) {
    throw new FinanceDomainError(`Invalid calendar month: ${month}`, { year, month });
  }
  return baseDays;
}

export function makeCalendarDate(year: number, month: number, day: number): CalendarDate {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new FinanceDomainError(`Calendar year out of supported range [1..9999]: ${year}`, {
      year,
    });
  }
  const maxDay = daysInMonth(year, month);
  if (!Number.isInteger(day) || day < 1 || day > maxDay) {
    throw new FinanceDomainError(
      `Invalid day ${day} for ${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`,
      { year, month, day },
    );
  }
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, iso };
}

/**
 * Strictly parses an ISO-8601 calendar date (YYYY-MM-DD) without JS Date timezone shifts
 * or silent month/day rollover.
 */
export function parseIsoDate(input: string, fieldName = 'date'): CalendarDate {
  if (typeof input !== 'string') {
    throw new FinanceDomainError(`"${fieldName}" must be an ISO YYYY-MM-DD string`, {
      fieldName,
      received: String(input),
    });
  }

  const trimmed = input.trim();
  const match = ISO_DATE_PATTERN.exec(trimmed);
  if (!match) {
    throw new FinanceDomainError(
      `Invalid ISO date format for "${fieldName}": expected YYYY-MM-DD`,
      {
        fieldName,
        received: input,
      },
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  try {
    return makeCalendarDate(year, month, day);
  } catch (error) {
    if (error instanceof FinanceDomainError) {
      throw new FinanceDomainError(
        `Invalid calendar date for "${fieldName}": ${error.message}`,
        { fieldName, received: input },
        error,
      );
    }
    throw error;
  }
}

/**
 * Converts a proleptic Gregorian date to integer days since 1970-01-01
 * using Howard Hinnant's civil-from-days algorithm (timezone-free).
 */
export function toEpochDays(date: CalendarDate): number {
  const y = date.year - (date.month <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (date.month + (date.month > 2 ? -3 : 9)) + 2) / 5) + date.day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function fromEpochDays(epochDays: number): CalendarDate {
  if (!Number.isInteger(epochDays)) {
    throw new FinanceDomainError(`Epoch days must be an integer: ${epochDays}`, { epochDays });
  }
  const z = epochDays + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  const year = y + (month <= 2 ? 1 : 0);
  return makeCalendarDate(year, month, day);
}

export function addDays(date: CalendarDate, deltaDays: number): CalendarDate {
  if (!Number.isInteger(deltaDays)) {
    throw new FinanceDomainError(`deltaDays must be an integer: ${deltaDays}`, { deltaDays });
  }
  return fromEpochDays(toEpochDays(date) + deltaDays);
}

export function diffDays(start: CalendarDate, end: CalendarDate): number {
  return toEpochDays(end) - toEpochDays(start);
}

export function compareDates(a: CalendarDate, b: CalendarDate): -1 | 0 | 1 {
  const diff = toEpochDays(a) - toEpochDays(b);
  if (diff < 0) return -1;
  if (diff > 0) return 1;
  return 0;
}

/**
 * Returns 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
 */
export function dayOfWeek(date: CalendarDate): number {
  return (((toEpochDays(date) + 4) % 7) + 7) % 7;
}

export function isEndOfMonth(date: CalendarDate): boolean {
  return date.day === daysInMonth(date.year, date.month);
}

/**
 * Shifts a calendar date by an integer number of months, preserving end-of-month
 * or clamping to the anchor day when shorter months (e.g., February) are reached.
 */
export function addMonthsWithAnchor(
  date: CalendarDate,
  deltaMonths: number,
  anchorDay: number,
  preserveEndOfMonth: boolean,
): CalendarDate {
  if (!Number.isInteger(deltaMonths)) {
    throw new FinanceDomainError(`deltaMonths must be an integer: ${deltaMonths}`, { deltaMonths });
  }
  const totalMonths = date.year * 12 + (date.month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const targetDay = preserveEndOfMonth ? maxDay : Math.min(anchorDay, maxDay);
  return makeCalendarDate(targetYear, targetMonth, targetDay);
}
