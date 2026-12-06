import type { BusinessDayConvention } from '@yubi/shared';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import { addDays, type CalendarDate, dayOfWeek, parseIsoDate } from './isoDate.js';

const MAX_ADJUSTMENT_SEARCH_DAYS = 366;

export interface HolidayCalendar {
  readonly holidayDates: ReadonlySet<string>;
}

/**
 * Normalizes and validates an optional list of ISO holiday dates (YYYY-MM-DD).
 */
export function createHolidayCalendar(holidays?: readonly string[]): HolidayCalendar {
  const holidayDates = new Set<string>();
  if (holidays === undefined) {
    return { holidayDates };
  }

  for (let index = 0; index < holidays.length; index += 1) {
    const raw = holidays[index];
    if (raw === undefined) {
      continue;
    }
    const parsed = parseIsoDate(raw, `holidays[${index}]`);
    holidayDates.add(parsed.iso);
  }

  return { holidayDates };
}

export function isWeekend(date: CalendarDate): boolean {
  const dow = dayOfWeek(date);
  return dow === 0 || dow === 6;
}

export function isHoliday(date: CalendarDate, calendar?: HolidayCalendar): boolean {
  return calendar !== undefined && calendar.holidayDates.has(date.iso);
}

export function isBusinessDay(date: CalendarDate, calendar?: HolidayCalendar): boolean {
  return !isWeekend(date) && !isHoliday(date, calendar);
}

function stepToBusinessDay(
  date: CalendarDate,
  step: 1 | -1,
  calendar?: HolidayCalendar,
): CalendarDate {
  let cursor = date;
  for (let count = 0; count <= MAX_ADJUSTMENT_SEARCH_DAYS; count += 1) {
    if (isBusinessDay(cursor, calendar)) {
      return cursor;
    }
    cursor = addDays(cursor, step);
  }

  throw new FinanceDomainError(
    `Unable to locate a business day within ${MAX_ADJUSTMENT_SEARCH_DAYS} days of ${date.iso}`,
    { startDate: date.iso, step },
  );
}

/**
 * Adjusts a non-business date according to the specified institutional convention.
 */
export function adjustBusinessDay(
  date: CalendarDate,
  convention: BusinessDayConvention,
  calendar?: HolidayCalendar,
): CalendarDate {
  switch (convention) {
    case 'UNADJUSTED':
      return date;
    case 'FOLLOWING':
      return stepToBusinessDay(date, 1, calendar);
    case 'PRECEDING':
      return stepToBusinessDay(date, -1, calendar);
    case 'MODIFIED_FOLLOWING': {
      const following = stepToBusinessDay(date, 1, calendar);
      if (following.year !== date.year || following.month !== date.month) {
        return stepToBusinessDay(date, -1, calendar);
      }
      return following;
    }
  }
}
