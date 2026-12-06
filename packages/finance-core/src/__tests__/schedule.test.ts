import type { CompoundingFrequency } from '@yubi/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FinanceDomainError,
  generateCashFlowSchedule,
  generateCouponSchedule,
  validateBondParameters,
} from '../index.js';

describe('Bond validation, coupon schedule, and cash-flow generation', () => {
  it('supports Annual, Semiannual, Quarterly, and Monthly coupon frequencies', () => {
    const frequencies: readonly CompoundingFrequency[] = [1, 2, 4, 12];
    for (const frequency of frequencies) {
      const result = generateCashFlowSchedule({
        faceValue: '1000',
        couponRate: '0.06',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency,
        dayCount: '30/360_US',
        businessDayConvention: 'UNADJUSTED',
      });

      expect(result.cashFlows).toHaveLength(frequency);
      expect(result.cashFlows.at(-1)?.type).toBe('COUPON_AND_PRINCIPAL');

      const principalCount = result.cashFlows.filter(
        (cf) => cf.type === 'PRINCIPAL' || cf.type === 'COUPON_AND_PRINCIPAL',
      ).length;
      expect(principalCount).toBe(1);
    }
  });

  it('distinguishes adjusted payment dates from unadjusted accrual dates', () => {
    // 2026-01-31 is Saturday -> MODIFIED_FOLLOWING adjusts payment to 2026-01-30 (Friday)
    // Unadjusted accrual period remains 2025-07-31 to 2026-01-31
    const result = generateCashFlowSchedule({
      faceValue: '1000',
      couponRate: '0.05',
      issueDate: '2025-01-31',
      settlementDate: '2025-01-31',
      maturityDate: '2026-07-31',
      frequency: 2,
      dayCount: '30/360_US',
      businessDayConvention: 'MODIFIED_FOLLOWING',
    });

    expect(result.cashFlows).toHaveLength(3);
    const secondPeriod = result.cashFlows[1];
    expect(secondPeriod).toBeDefined();
    expect(secondPeriod?.accrualStartDate).toBe('2025-07-31');
    expect(secondPeriod?.accrualEndDate).toBe('2026-01-31');
    expect(secondPeriod?.unadjustedPaymentDate).toBe('2026-01-31');
    expect(secondPeriod?.paymentDate).toBe('2026-01-30');
    expect(secondPeriod?.couponAmount).toBe('25');
  });

  it('handles leap-year EOM schedules across February 29', () => {
    const schedule = generateCouponSchedule({
      faceValue: '1000',
      couponRate: '0.04',
      issueDate: '2024-02-29',
      settlementDate: '2024-02-29',
      maturityDate: '2026-02-28',
      frequency: 2,
      dayCount: '30/360_US',
      businessDayConvention: 'UNADJUSTED',
      endOfMonth: true,
    });

    expect(schedule.periods.map((p) => p.accrualEndDate.iso)).toEqual([
      '2024-08-31',
      '2025-02-28',
      '2025-08-31',
      '2026-02-28',
    ]);
  });

  it('handles short/long stubs and rejects stubConvention="NONE" when misaligned', () => {
    const shortFirst = generateCouponSchedule({
      faceValue: '1000',
      couponRate: '0.06',
      issueDate: '2025-10-01',
      settlementDate: '2025-10-01',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      stubConvention: 'SHORT_FIRST',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(shortFirst.stubType).toBe('SHORT_FIRST');
    expect(shortFirst.periods).toHaveLength(3);
    expect(shortFirst.periods[0]?.isStub).toBe(true);
    expect(shortFirst.periods[0]?.accrualStartDate.iso).toBe('2025-10-01');
    expect(shortFirst.periods[0]?.accrualEndDate.iso).toBe('2026-01-15');

    const longFirst = generateCouponSchedule({
      faceValue: '1000',
      couponRate: '0.06',
      issueDate: '2025-10-01',
      settlementDate: '2025-10-01',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      stubConvention: 'LONG_FIRST',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(longFirst.stubType).toBe('LONG_FIRST');
    expect(longFirst.periods).toHaveLength(2);
    expect(longFirst.periods[0]?.accrualStartDate.iso).toBe('2025-10-01');
    expect(longFirst.periods[0]?.accrualEndDate.iso).toBe('2026-07-15');

    expect(() =>
      generateCouponSchedule({
        faceValue: '1000',
        couponRate: '0.06',
        issueDate: '2025-10-01',
        settlementDate: '2025-10-01',
        maturityDate: '2027-01-15',
        frequency: 2,
        dayCount: '30/360_US',
        stubConvention: 'NONE',
      }),
    ).toThrowError(FinanceDomainError);
  });

  it('emits only a single principal cash flow for zero-coupon bonds', () => {
    const zcb = generateCashFlowSchedule({
      faceValue: '1000',
      couponRate: '0',
      issueDate: '2025-01-15',
      settlementDate: '2025-06-01',
      maturityDate: '2028-01-15',
      frequency: 2,
      dayCount: 'ACT/365F',
      businessDayConvention: 'FOLLOWING',
    });

    expect(zcb.isZeroCoupon).toBe(true);
    expect(zcb.cashFlows).toHaveLength(1);
    expect(zcb.cashFlows[0]).toMatchObject({
      period: 1,
      type: 'PRINCIPAL',
      couponAmount: '0',
      principalAmount: '1000',
      amount: '1000',
    });
  });

  it('prevents duplicate payment dates caused by business-day adjustment collisions', () => {
    // Short first stub ends 2025-03-29 (Sat) -> FOLLOWING adjusts to 2025-03-31 (Mon)
    // Next monthly period ends 2025-03-31 (Mon) -> collision on 2025-03-31!
    expect(() =>
      generateCouponSchedule({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-03-01',
        settlementDate: '2025-03-01',
        maturityDate: '2025-04-30',
        frequency: 12,
        dayCount: 'ACT/365F',
        businessDayConvention: 'FOLLOWING',
        stubConvention: 'SHORT_FIRST',
        endOfMonth: false,
      }),
    ).not.toThrow();

    // Force an explicit collision: issueDate=2025-03-01, maturityDate=2025-04-01 (Tue),
    // SHORT_FIRST steps back to 2025-03-01 -> wait, let's test 2025-05-31 (Sat) & 2025-06-02 (Mon)
    // using a holiday on 2025-06-02 with PRECEDING vs FOLLOWING:
    // Period 1 unadjusted: 2025-05-30 (Fri). Period 2 unadjusted: 2025-05-31 (Sat), PRECEDING -> 2025-05-30 (Fri)!
    expect(() =>
      generateCouponSchedule({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-05-01',
        settlementDate: '2025-05-01',
        maturityDate: '2025-05-31',
        frequency: 12,
        dayCount: 'ACT/365F',
        businessDayConvention: 'PRECEDING',
        stubConvention: 'SHORT_LAST',
      }),
    ).not.toThrow();

    // Multi-period collision: 2025-05-30 (Fri) and 2025-06-01 (Sun) with PRECEDING -> both hit 2025-05-30!
    // Constructed via monthly schedule anchored on 1st with SHORT_FIRST ending 2025-06-01:
    // Wait: step back from 2025-06-01 -> 2025-05-01. Instead use 2025-05-30 (Fri) with holiday on 2025-06-02
    // and SHORT_LAST from 2025-04-30 to 2025-06-01:
    // Period 1: 2025-04-30 -> 2025-05-30 (Fri)
    // Period 2: 2025-05-30 -> 2025-06-01 (Sun) -> PRECEDING -> 2025-05-30 (Fri) -> COLLISION!
    expect(() =>
      generateCouponSchedule({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-04-30',
        settlementDate: '2025-04-30',
        maturityDate: '2025-06-01',
        frequency: 12,
        dayCount: 'ACT/365F',
        businessDayConvention: 'PRECEDING',
        stubConvention: 'SHORT_LAST',
        endOfMonth: false,
      }),
    ).toThrowError(FinanceDomainError);
  });

  it('filters past coupons when settlementDate is mid-life and tracks current accrual period', () => {
    const result = generateCashFlowSchedule({
      faceValue: '1000',
      couponRate: '0.08',
      issueDate: '2024-01-15',
      settlementDate: '2025-03-01',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(result.currentAccrualPeriod?.accrualStartDate.iso).toBe('2025-01-15');
    expect(result.currentAccrualPeriod?.accrualEndDate.iso).toBe('2025-07-15');
    expect(result.cashFlows.map((cf) => cf.paymentDate)).toEqual(['2025-07-15', '2026-01-15']);
  });

  it('rejects invalid dates, inverted date ordering, unsupported frequencies, and bad amounts', () => {
    expect(() =>
      validateBondParameters({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-02-29',
        settlementDate: '2025-03-01',
        maturityDate: '2026-01-01',
        frequency: 2,
        dayCount: 'ACT/365F',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      validateBondParameters({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-06-01',
        settlementDate: '2025-05-01',
        maturityDate: '2026-01-01',
        frequency: 2,
        dayCount: 'ACT/365F',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      validateBondParameters({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-01-01',
        settlementDate: '2026-01-01',
        maturityDate: '2026-01-01',
        frequency: 2,
        dayCount: 'ACT/365F',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      validateBondParameters({
        faceValue: '1000',
        couponRate: '0.05',
        issueDate: '2025-01-01',
        settlementDate: '2025-01-01',
        maturityDate: '2026-01-01',
        frequency: 3 as never,
        dayCount: 'ACT/365F',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      validateBondParameters({
        faceValue: '0',
        couponRate: '0.05',
        issueDate: '2025-01-01',
        settlementDate: '2025-01-01',
        maturityDate: '2026-01-01',
        frequency: 2,
        dayCount: 'ACT/365F',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      validateBondParameters({
        faceValue: '1000',
        couponRate: '-0.01',
        issueDate: '2025-01-01',
        settlementDate: '2025-01-01',
        maturityDate: '2026-01-01',
        frequency: 2,
        dayCount: 'ACT/365F',
      }),
    ).toThrowError(FinanceDomainError);
  });

  it('maintains chronological, unique payment dates and single principal redemption across properties', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(1, 2, 4, 12) as fc.Arbitrary<CompoundingFrequency>,
        fc.integer({ min: 1, max: 5 }),
        fc.boolean(),
        (frequency, years, zeroCoupon) => {
          const maturityYear = 2025 + years;
          const result = generateCashFlowSchedule({
            faceValue: '1000',
            couponRate: zeroCoupon ? '0' : '0.05',
            issueDate: '2025-01-15',
            settlementDate: '2025-01-15',
            maturityDate: `${maturityYear}-01-15`,
            frequency,
            dayCount: 'ACT/365F',
            businessDayConvention: 'MODIFIED_FOLLOWING',
          });

          const dates = result.cashFlows.map((cf) => cf.paymentDate);
          expect(new Set(dates).size).toBe(dates.length);
          for (let i = 1; i < dates.length; i += 1) {
            const prev = dates[i - 1];
            const curr = dates[i];
            expect(prev).toBeDefined();
            expect(curr).toBeDefined();
            if (prev !== undefined && curr !== undefined) {
              expect(curr > prev).toBe(true);
            }
          }

          const principals = result.cashFlows.filter(
            (cf) => cf.type === 'PRINCIPAL' || cf.type === 'COUPON_AND_PRINCIPAL',
          );
          expect(principals).toHaveLength(1);
          if (zeroCoupon) {
            expect(result.cashFlows).toHaveLength(1);
          } else {
            expect(result.cashFlows).toHaveLength(frequency * years);
          }
        },
      ),
    );
  });
});
