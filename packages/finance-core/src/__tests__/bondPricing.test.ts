import type { CompoundingFrequency, DayCountConvention } from '@yubi/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FinanceDecimal,
  FinanceDomainError,
  priceBond,
  priceBondInstrument,
  toFinanceDecimal,
} from '../index.js';

describe('High-precision bond pricing engine', () => {
  it('prices a par coupon bond on issue/coupon date exactly to faceValue', () => {
    const result = priceBond({
      bondId: 'UST-PAR-2Y',
      faceValue: '1000',
      couponRate: '0.06',
      yieldToMaturity: '0.06',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(result.accruedInterest).toBe('0');
    expect(toFinanceDecimal(result.dirtyPrice).minus(1000).abs().lt('1e-24')).toBe(true);
    expect(toFinanceDecimal(result.cleanPrice).minus(1000).abs().lt('1e-24')).toBe(true);
    expect(result.totalFutureCoupons).toBe('120');
    expect(result.redemptionAmount).toBe('1000');
    expect(result.cashFlows).toHaveLength(4);
    expect(result.discountFactors).toHaveLength(4);
    expect(result.precision).toEqual({
      precisionDigits: 28,
      roundingMode: 'ROUND_HALF_EVEN',
      intermediateRounding: false,
      outputRounding: 'FULL_PRECISION',
      compoundingConvention: 'PERIODIC_NOMINAL',
    });
  });

  it('matches independent closed-form annuity reference calculation for discount bond', () => {
    // Independent closed-form textbook formula for 4 semiannual periods at y=8% (r=0.04):
    // P = C * (1 - (1+r)^(-4)) / r + F * (1+r)^(-4)
    const r = new FinanceDecimal('0.04');
    const df4 = new FinanceDecimal('1').plus(r).pow(-4);
    const closedFormPrice = new FinanceDecimal('30')
      .times(new FinanceDecimal('1').minus(df4).div(r))
      .plus(new FinanceDecimal('1000').times(df4));

    // Closed-form = 963.701047757431...
    expect(closedFormPrice.toFixed(6)).toBe('963.701048');

    const result = priceBond({
      bondId: 'CORP-DISC-2Y',
      faceValue: '1000',
      couponRate: '0.06',
      yieldToMaturity: '0.08',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(toFinanceDecimal(result.dirtyPrice).minus(closedFormPrice).abs().lt('1e-24')).toBe(true);
    expect(result.cleanPrice).toBe(result.dirtyPrice);
  });

  it('matches independent accrued interest and dirty/clean split between coupon dates', () => {
    // Halfway through first semiannual period (2025-01-15 -> 2025-04-15 = 90/360 = 0.25y):
    // Accrued = 1000 * 0.06 * 0.25 = 15
    // P_dirty = 1.04^0.5 * P_on_coupon_date
    const r = new FinanceDecimal('0.04');
    const df4 = new FinanceDecimal('1').plus(r).pow(-4);
    const couponDatePrice = new FinanceDecimal('30')
      .times(new FinanceDecimal('1').minus(df4).div(r))
      .plus(new FinanceDecimal('1000').times(df4));
    const expectedDirty = couponDatePrice.times(new FinanceDecimal('1.04').sqrt());
    const expectedClean = expectedDirty.minus(15);

    const result = priceBond({
      bondId: 'CORP-MID-2Y',
      faceValue: '1000',
      couponRate: '0.06',
      yieldToMaturity: '0.08',
      issueDate: '2025-01-15',
      settlementDate: '2025-04-15',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(result.accruedInterest).toBe('15');
    expect(toFinanceDecimal(result.dirtyPrice).minus(expectedDirty).abs().lt('1e-23')).toBe(true);
    expect(toFinanceDecimal(result.cleanPrice).minus(expectedClean).abs().lt('1e-23')).toBe(true);
  });

  it('prices zero-coupon bonds with no intermediate coupons and zero accrued interest', () => {
    // 1000 / (1 + 0.05/2)^(2 * 2) = 1000 / 1.025^4 = 905.950644429621...
    const expected = new FinanceDecimal('1000').div(new FinanceDecimal('1.025').pow(4));

    const result = priceBond({
      bondId: 'ZCB-2Y',
      faceValue: '1000',
      couponRate: '0',
      yieldToMaturity: '0.05',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(result.isZeroCoupon).toBe(true);
    expect(result.accruedInterest).toBe('0');
    expect(result.totalFutureCoupons).toBe('0');
    expect(result.cashFlows).toHaveLength(1);
    expect(result.cashFlows[0]?.type).toBe('PRINCIPAL');
    expect(toFinanceDecimal(result.dirtyPrice).minus(expected).abs().lt('1e-24')).toBe(true);
    expect(result.cleanPrice).toBe(result.dirtyPrice);
  });

  it('supports non-par redemption values and priceBondInstrument wrapper', () => {
    // 1-year semiannual 4% coupon on 1000 face, 1050 redemption, y = 4%
    // 20 / 1.02 + 1070 / 1.02^2 = 1048.058439061899...
    const expected = new FinanceDecimal('20')
      .div('1.02')
      .plus(new FinanceDecimal('1070').div(new FinanceDecimal('1.02').pow(2)));

    const result = priceBondInstrument(
      {
        bondId: 'PREM-REDEMP-1Y',
        faceValue: '1000',
        couponRate: '0.04',
        yieldToMaturity: '0.04',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency: 2,
        dayCount: '30/360_US',
        redemptionValue: '1050',
        currency: 'EUR',
        businessDayConvention: 'UNADJUSTED',
      },
      6,
    );

    expect(result.dirtyPrice).toBe(expected.toFixed(6));
    expect(result.redemptionAmount).toBe('1050.000000');
    expect(result.precision.outputRounding).toBe('FIXED_SCALE');
    expect(result.precision.outputDecimalPlaces).toBe(6);
  });

  it('handles settlement on an intermediate coupon date, near-maturity, and zero yield', () => {
    const onCoupon = priceBond({
      bondId: 'ON-COUPON',
      faceValue: '1000',
      couponRate: '0.05',
      yieldToMaturity: '0.05',
      issueDate: '2024-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(onCoupon.accruedInterest).toBe('0');
    expect(onCoupon.cleanPrice).toBe(onCoupon.dirtyPrice);

    // Near-maturity (15 days remaining) with 0% yield:
    const nearMaturityZeroYield = priceBond({
      bondId: 'NEAR-MAT-0Y',
      faceValue: '1000',
      couponRate: '0.06',
      yieldToMaturity: '0',
      issueDate: '2025-01-15',
      settlementDate: '2025-07-01',
      maturityDate: '2025-07-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    // At y = 0, DF = 1, P_dirty = 30 + 1000 = 1030
    expect(nearMaturityZeroYield.dirtyPrice).toBe('1030');
    expect(nearMaturityZeroYield.discountFactors).toEqual(['1']);
  });

  it('handles very small, very large, and valid negative yields while rejecting invalid denominators', () => {
    const tinyYield = priceBond({
      bondId: 'TINY-YIELD',
      faceValue: '1000',
      couponRate: '0.05',
      yieldToMaturity: '0.000000001',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(toFinanceDecimal(tinyYield.dirtyPrice).lt('1050')).toBe(true);
    expect(toFinanceDecimal(tinyYield.dirtyPrice).gt('1049.99')).toBe(true);

    const hugeYield = priceBond({
      bondId: 'HUGE-YIELD',
      faceValue: '1000',
      couponRate: '0.05',
      yieldToMaturity: '2.5',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(toFinanceDecimal(hugeYield.dirtyPrice).gt(0)).toBe(true);
    expect(toFinanceDecimal(hugeYield.dirtyPrice).lt(300)).toBe(true);

    const smallNegativeYield = priceBond({
      bondId: 'NEG-YIELD-VALID',
      faceValue: '1000',
      couponRate: '0.02',
      yieldToMaturity: '-0.01',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'EUR',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(toFinanceDecimal(smallNegativeYield.dirtyPrice).gt('1020')).toBe(true);

    // Invalid denominators: y = -2 (1 + y/2 = 0) and y = -3 (1 + y/2 = -0.5)
    expect(() =>
      priceBond({
        bondId: 'ZERO-DENOM',
        faceValue: '1000',
        couponRate: '0.05',
        yieldToMaturity: '-2',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency: 2,
        dayCount: '30/360_US',
        redemptionValue: '1000',
        currency: 'USD',
        businessDayConvention: 'UNADJUSTED',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      priceBond({
        bondId: 'NEG-DENOM',
        faceValue: '1000',
        couponRate: '0.05',
        yieldToMaturity: '-3',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency: 2,
        dayCount: '30/360_US',
        redemptionValue: '1000',
        currency: 'USD',
        businessDayConvention: 'UNADJUSTED',
      }),
    ).toThrowError(FinanceDomainError);
  });

  it('rejects invalid bondId, currency, and outputDecimalPlaces', () => {
    expect(() =>
      priceBond({
        bondId: '   ',
        faceValue: '1000',
        couponRate: '0.05',
        yieldToMaturity: '0.05',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency: 2,
        dayCount: 'ACT/365F',
        redemptionValue: '1000',
        currency: 'USD',
        businessDayConvention: 'FOLLOWING',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      priceBond({
        bondId: 'BAD-CCY',
        faceValue: '1000',
        couponRate: '0.05',
        yieldToMaturity: '0.05',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency: 2,
        dayCount: 'ACT/365F',
        redemptionValue: '1000',
        currency: 'CHF' as never,
        businessDayConvention: 'FOLLOWING',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      priceBond({
        bondId: 'BAD-SCALE',
        faceValue: '1000',
        couponRate: '0.05',
        yieldToMaturity: '0.05',
        issueDate: '2025-01-15',
        settlementDate: '2025-01-15',
        maturityDate: '2026-01-15',
        frequency: 2,
        dayCount: 'ACT/365F',
        redemptionValue: '1000',
        currency: 'USD',
        businessDayConvention: 'FOLLOWING',
        outputDecimalPlaces: 25,
      }),
    ).toThrowError(FinanceDomainError);
  });

  it(
    'verifies clean/dirty identity, yield monotonicity, determinism, and positive discounting via property tests',
    { timeout: 15_000 },
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom(1, 2, 4, 12) as fc.Arbitrary<CompoundingFrequency>,
          fc.constantFrom(
            'ACT/ACT_ISDA',
            'ACT/360',
            'ACT/365F',
            '30/360_US',
            '30E/360',
          ) as fc.Arbitrary<DayCountConvention>,
          fc.integer({ min: 0, max: 1200 }),
          fc.integer({ min: 0, max: 1500 }),
          fc.integer({ min: 1, max: 500 }),
          fc.integer({ min: 0, max: 150 }),
          (frequency, dayCount, couponBps, yieldBps, yieldDeltaBps, settleOffsetDays) => {
            const couponRate = toFinanceDecimal(couponBps).div(10_000).toString();
            const y1 = toFinanceDecimal(yieldBps).div(10_000).toString();
            const y2 = toFinanceDecimal(yieldBps + yieldDeltaBps)
              .div(10_000)
              .toString();

            const settleDay = 1 + (settleOffsetDays % 28);
            const settleMonth = 1 + Math.floor(settleOffsetDays / 28);
            const settlementDate = `2025-${String(settleMonth).padStart(2, '0')}-${String(settleDay).padStart(2, '0')}`;

            const baseInput = {
              bondId: 'PROP-BOND',
              faceValue: '1000',
              couponRate,
              issueDate: '2025-01-01',
              settlementDate,
              maturityDate: '2028-01-01',
              frequency,
              dayCount,
              redemptionValue: '1000',
              currency: 'USD' as const,
              businessDayConvention: 'MODIFIED_FOLLOWING' as const,
            };

            const res1 = priceBond({ ...baseInput, yieldToMaturity: y1 });
            const res1Repeat = priceBond({ ...baseInput, yieldToMaturity: y1 });
            const res2 = priceBond({ ...baseInput, yieldToMaturity: y2 });

            // Determinism
            expect(res1Repeat).toEqual(res1);

            // Dirty = Clean + Accrued (full precision)
            const diff = toFinanceDecimal(res1.dirtyPrice)
              .minus(toFinanceDecimal(res1.cleanPrice).plus(res1.accruedInterest))
              .abs();
            expect(diff.lt('1e-24')).toBe(true);

            // Fixed-scale rounding also preserves Dirty = Clean + Accrued exactly
            const rounded = priceBond({
              ...baseInput,
              yieldToMaturity: y1,
              outputDecimalPlaces: 6,
            });
            expect(
              toFinanceDecimal(rounded.dirtyPrice).equals(
                toFinanceDecimal(rounded.cleanPrice).plus(rounded.accruedInterest),
              ),
            ).toBe(true);

            // Positive discounting & strictly lower price for strictly higher yield
            for (const df of res1.discountFactors) {
              const dfDec = toFinanceDecimal(df);
              expect(dfDec.gt(0)).toBe(true);
              expect(dfDec.lte(1)).toBe(true);
            }
            expect(toFinanceDecimal(res2.dirtyPrice).lt(res1.dirtyPrice)).toBe(true);

            // Single principal redemption
            const principals = res1.cashFlows.filter(
              (cf) => cf.type === 'PRINCIPAL' || cf.type === 'COUPON_AND_PRINCIPAL',
            );
            expect(principals).toHaveLength(1);
          },
        ),
        { numRuns: 30 },
      );
    },
  );
});
