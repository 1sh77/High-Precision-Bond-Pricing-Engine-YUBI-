import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FinanceDomainError,
  addMonthsWithAnchor,
  adjustBusinessDay,
  createHolidayCalendar,
  dayOfWeek,
  daysInMonth,
  daysInYear,
  diffDays,
  fromEpochDays,
  isBusinessDay,
  isEndOfMonth,
  isLeapYear,
  makeCalendarDate,
  parseIsoDate,
  toEpochDays,
} from '../index.js';

describe('Calendar date and business-day adjustment engine', () => {
  it('handles leap years, century rules, and February lengths accurately', () => {
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2025)).toBe(false);

    expect(daysInYear(2024)).toBe(366);
    expect(daysInYear(2025)).toBe(365);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
    expect(isEndOfMonth(parseIsoDate('2024-02-29'))).toBe(true);
    expect(isEndOfMonth(parseIsoDate('2024-02-28'))).toBe(false);
  });

  it('rejects malformed and nonexistent calendar dates', () => {
    expect(() => parseIsoDate('2025-02-29')).toThrowError(FinanceDomainError);
    expect(() => parseIsoDate('2024-02-30')).toThrowError(FinanceDomainError);
    expect(() => parseIsoDate('2024-13-01')).toThrowError(FinanceDomainError);
    expect(() => parseIsoDate('2024-04-31')).toThrowError(FinanceDomainError);
    expect(() => parseIsoDate('01-01-2024')).toThrowError(FinanceDomainError);
    expect(() => parseIsoDate('')).toThrowError(FinanceDomainError);
  });

  it('preserves anchor day and end-of-month across February and 30-day months', () => {
    const jan31 = parseIsoDate('2025-01-31');
    const feb = addMonthsWithAnchor(jan31, 1, 31, true);
    const mar = addMonthsWithAnchor(jan31, 2, 31, true);
    expect(feb.iso).toBe('2025-02-28');
    expect(mar.iso).toBe('2025-03-31');

    const leapFeb = parseIsoDate('2024-02-29');
    expect(addMonthsWithAnchor(leapFeb, 6, 29, true).iso).toBe('2024-08-31');
    expect(addMonthsWithAnchor(leapFeb, 6, 29, false).iso).toBe('2024-08-29');
    expect(addMonthsWithAnchor(leapFeb, 12, 29, false).iso).toBe('2025-02-28');
  });

  it('applies Following, Preceding, and Modified Following across weekends and holidays', () => {
    // 2026-01-31 is Saturday; Following is 2026-02-02 (Monday, next month) -> Modified Following falls back to 2026-01-30 (Friday)
    const jan31Sat = parseIsoDate('2026-01-31');
    expect(dayOfWeek(jan31Sat)).toBe(6);

    expect(adjustBusinessDay(jan31Sat, 'FOLLOWING').iso).toBe('2026-02-02');
    expect(adjustBusinessDay(jan31Sat, 'PRECEDING').iso).toBe('2026-01-30');
    expect(adjustBusinessDay(jan31Sat, 'MODIFIED_FOLLOWING').iso).toBe('2026-01-30');
    expect(adjustBusinessDay(jan31Sat, 'UNADJUSTED').iso).toBe('2026-01-31');

    // Mid-month weekend: 2025-03-15 (Saturday) -> Modified Following advances to Monday 2025-03-17
    const midSat = parseIsoDate('2025-03-15');
    expect(adjustBusinessDay(midSat, 'MODIFIED_FOLLOWING').iso).toBe('2025-03-17');

    // Holiday calendar: Monday 2025-03-17 is a holiday -> Following advances to Tuesday 2025-03-18
    const calendar = createHolidayCalendar(['2025-03-17', '2026-01-30']);
    expect(isBusinessDay(parseIsoDate('2025-03-17'), calendar)).toBe(false);
    expect(adjustBusinessDay(midSat, 'FOLLOWING', calendar).iso).toBe('2025-03-18');
    // If Friday 2026-01-30 is also a holiday, Modified Following steps back to Thursday 2026-01-29
    expect(adjustBusinessDay(jan31Sat, 'MODIFIED_FOLLOWING', calendar).iso).toBe('2026-01-29');
  });

  it('rejects invalid holiday calendar entries', () => {
    expect(() => createHolidayCalendar(['2025-02-29'])).toThrowError(FinanceDomainError);
  });

  it('round-trips epoch days and matches UTC calendar arithmetic across arbitrary dates', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1900, max: 2150 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 31 }),
        (year, month, rawDay) => {
          const day = Math.min(rawDay, daysInMonth(year, month));
          const date = makeCalendarDate(year, month, day);
          const epochDays = toEpochDays(date);
          expect(fromEpochDays(epochDays)).toEqual(date);

          const utcDays = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
          expect(epochDays).toBe(utcDays);
          expect(diffDays(makeCalendarDate(1970, 1, 1), date)).toBe(utcDays);
        },
      ),
    );
  });
});
