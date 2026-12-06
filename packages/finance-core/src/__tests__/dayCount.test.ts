import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FinanceDomainError,
  calculateDayCountFraction,
  daysInMonth,
  fromEpochDays,
  makeCalendarDate,
  toEpochDays,
} from '../index.js';

describe('Day-count conventions', () => {
  it('computes ACT/365F and ACT/360 accurately across leap and non-leap years', () => {
    // 2024-01-01 to 2024-07-01 is 182 days (includes Feb 29, 2024)
    expect(calculateDayCountFraction('2024-01-01', '2024-07-01', 'ACT/365F').toFixed(10)).toBe(
      '0.4986301370',
    );
    expect(calculateDayCountFraction('2024-01-01', '2024-07-01', 'ACT/360').toFixed(10)).toBe(
      '0.5055555556',
    );
  });

  it('computes ACT/ACT_ISDA accurately across year boundaries and multi-year leap spans', () => {
    // Full leap year 2024 -> 366 / 366 = 1
    expect(calculateDayCountFraction('2024-01-01', '2025-01-01', 'ACT/ACT_ISDA').toString()).toBe(
      '1',
    );

    // 2024-07-01 to 2025-07-01:
    // 184 days in 2024 (out of 366) + 181 days in 2025 (out of 365) = 133406 / 133590
    const dcf = calculateDayCountFraction('2024-07-01', '2025-07-01', 'ACT/ACT_ISDA');
    expect(dcf.toFixed(12)).toBe('0.998622651396');

    // Multi-year span: 2023-12-31 to 2025-01-02:
    // 1/365 (2023) + 1 (full 2024) + 1/365 (2025) = 1 + 2/365
    const multi = calculateDayCountFraction('2023-12-31', '2025-01-02', 'ACT/ACT_ISDA');
    expect(multi.toFixed(12)).toBe('1.005479452055');
  });

  it('computes 30/360_US and 30E/360 distinctly on 31st and February EOM boundaries', () => {
    // 2025-01-30 to 2025-03-31:
    // 30/360_US: d1=30, d2=31 -> d2 becomes 30 because d1==30 -> 60/360 = 1/6
    // 30E/360: d1=30, d2=31 -> d2 becomes 30 -> 60/360 = 1/6
    expect(calculateDayCountFraction('2025-01-30', '2025-03-31', '30/360_US').toFixed(10)).toBe(
      '0.1666666667',
    );
    expect(calculateDayCountFraction('2025-01-30', '2025-03-31', '30E/360').toFixed(10)).toBe(
      '0.1666666667',
    );

    // 2025-01-15 to 2025-03-31 (d1=15, d2=31):
    // 30/360_US: d2 remains 31 because d1 < 30 -> (30*2 + 16) / 360 = 76 / 360
    // 30E/360: d2 becomes 30 unconditionally -> (30*2 + 15) / 360 = 75 / 360
    expect(calculateDayCountFraction('2025-01-15', '2025-03-31', '30/360_US').toFixed(10)).toBe(
      '0.2111111111',
    );
    expect(calculateDayCountFraction('2025-01-15', '2025-03-31', '30E/360').toFixed(10)).toBe(
      '0.2083333333',
    );

    // February end-of-month rule in 30/360_US vs 30E/360:
    // 2024-02-29 to 2024-03-31:
    // 30/360_US: d1 is last day of Feb -> d1=30; then d2=31 & d1=30 -> d2=30 -> 30/360 = 1/12
    // 30E/360: d1=29, d2=30 -> (30 + 1)/360 = 31/360
    expect(calculateDayCountFraction('2024-02-29', '2024-03-31', '30/360_US').toFixed(10)).toBe(
      '0.0833333333',
    );
    expect(calculateDayCountFraction('2024-02-29', '2024-03-31', '30E/360').toFixed(10)).toBe(
      '0.0861111111',
    );

    // Both dates last day of Feb: 2024-02-29 to 2025-02-28 -> exact 1.0 in 30/360_US
    expect(calculateDayCountFraction('2024-02-29', '2025-02-28', '30/360_US').toString()).toBe('1');
  });

  it('returns zero for equal dates and rejects inverted intervals or unknown conventions', () => {
    expect(calculateDayCountFraction('2025-05-01', '2025-05-01', 'ACT/365F').toString()).toBe('0');
    expect(() => calculateDayCountFraction('2025-05-02', '2025-05-01', 'ACT/365F')).toThrowError(
      FinanceDomainError,
    );
    expect(() =>
      calculateDayCountFraction('2025-05-01', '2025-05-02', 'ACT/366' as never),
    ).toThrowError(FinanceDomainError);
  });

  it('satisfies additivity for ACT/360, ACT/365F, and ACT/ACT_ISDA', () => {
    const startEpoch = toEpochDays(makeCalendarDate(2022, 1, 1));
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1500 }),
        fc.integer({ min: 0, max: 1500 }),
        fc.integer({ min: 0, max: 1500 }),
        fc.constantFrom('ACT/360', 'ACT/365F', 'ACT/ACT_ISDA') as fc.Arbitrary<
          'ACT/360' | 'ACT/365F' | 'ACT/ACT_ISDA'
        >,
        (offset1, delta1, delta2, convention) => {
          const d1 = fromEpochDays(startEpoch + offset1);
          const d2 = fromEpochDays(startEpoch + offset1 + delta1);
          const d3 = fromEpochDays(startEpoch + offset1 + delta1 + delta2);

          const direct = calculateDayCountFraction(d1, d3, convention);
          const split = calculateDayCountFraction(d1, d2, convention).plus(
            calculateDayCountFraction(d2, d3, convention),
          );

          expect(direct.minus(split).abs().lt('1e-24')).toBe(true);
        },
      ),
    );
  });

  it('validates 30/360_US and 30E/360 across 1-year calendar spans including Feb 29', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2020, max: 2030 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 31 }),
        (y, m, rawD) => {
          const d = Math.min(rawD, daysInMonth(y, m));
          const start = makeCalendarDate(y, m, d);
          const endDay = Math.min(d, daysInMonth(y + 1, m));
          const end = makeCalendarDate(y + 1, m, endDay);
          if (m === 2 && d === 29) {
            expect(calculateDayCountFraction(start, end, '30/360_US').toString()).toBe('1');
          } else {
            expect(calculateDayCountFraction(start, end, '30E/360').toString()).toBe('1');
          }
        },
      ),
    );
  });
});
