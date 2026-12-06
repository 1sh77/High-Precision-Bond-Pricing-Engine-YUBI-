import {
  FinanceDecimal,
  FinanceDomainError,
  analyzeBondRisk,
  calculateDayCountFraction,
  generateCashFlowSchedule,
  priceBond,
  solveYieldToMaturity,
  toFinanceDecimal,
} from '@yubi/finance-core';
import { describe, expect, it } from 'vitest';

describe('Phase 7A — Financial invariant verification suite', () => {
  const baseCouponBond = {
    bondId: 'INV-CORP-5Y',
    faceValue: '1000',
    couponRate: '0.06',
    yieldToMaturity: '0.07',
    issueDate: '2025-01-15',
    settlementDate: '2025-04-15',
    maturityDate: '2030-01-15',
    frequency: 2 as const,
    dayCount: 'ACT/365F' as const,
    redemptionValue: '1000',
    currency: 'USD' as const,
    businessDayConvention: 'MODIFIED_FOLLOWING' as const,
  };

  it('enforces zero-coupon isolation, single principal redemption, chronological unique dates, and dirty=clean+AI', () => {
    const zcb = priceBond({ ...baseCouponBond, couponRate: '0' });
    expect(zcb.isZeroCoupon).toBe(true);
    expect(zcb.cashFlows).toHaveLength(1);
    expect(zcb.cashFlows[0]?.type).toBe('PRINCIPAL');
    expect(zcb.accruedInterest).toBe('0');
    expect(zcb.dirtyPrice).toBe(zcb.cleanPrice);

    const couponPriced = priceBond(baseCouponBond);
    const principals = couponPriced.cashFlows.filter(
      (cf) => cf.type === 'PRINCIPAL' || cf.type === 'COUPON_AND_PRINCIPAL',
    );
    expect(principals).toHaveLength(1);

    const dates = couponPriced.cashFlows.map((cf) => cf.paymentDate);
    expect(new Set(dates).size).toBe(dates.length);
    for (let i = 1; i < dates.length; i += 1) {
      const prev = dates[i - 1];
      const curr = dates[i];
      if (prev && curr) {
        expect(curr > prev).toBe(true);
      }
    }

    const identityDiff = toFinanceDecimal(couponPriced.dirtyPrice)
      .minus(toFinanceDecimal(couponPriced.cleanPrice).plus(couponPriced.accruedInterest))
      .abs();
    expect(identityDiff.lt('1e-24')).toBe(true);
  });

  it('verifies YTM repricing within tolerance, price-yield inverse monotonicity, nonnegative duration, determinism, and precision policy', () => {
    const pLowYield = priceBond({ ...baseCouponBond, yieldToMaturity: '0.04' });
    const pHighYield = priceBond({ ...baseCouponBond, yieldToMaturity: '0.09' });
    expect(toFinanceDecimal(pHighYield.dirtyPrice).lt(pLowYield.dirtyPrice)).toBe(true);

    const risk = analyzeBondRisk(baseCouponBond);
    expect(toFinanceDecimal(risk.macaulayDuration).gte(0)).toBe(true);
    expect(toFinanceDecimal(risk.modifiedDuration).gte(0)).toBe(true);
    expect(risk.precision.precisionDigits).toBe(28);
    expect(risk.precision.roundingMode).toBe('ROUND_HALF_EVEN');
    expect(risk.precision.intermediateRounding).toBe(false);

    const solved = solveYieldToMaturity({
      bondId: baseCouponBond.bondId,
      faceValue: baseCouponBond.faceValue,
      couponRate: baseCouponBond.couponRate,
      issueDate: baseCouponBond.issueDate,
      settlementDate: baseCouponBond.settlementDate,
      maturityDate: baseCouponBond.maturityDate,
      frequency: baseCouponBond.frequency,
      dayCount: baseCouponBond.dayCount,
      redemptionValue: baseCouponBond.redemptionValue,
      currency: baseCouponBond.currency,
      businessDayConvention: baseCouponBond.businessDayConvention,
      targetPrice: pHighYield.cleanPrice,
      priceType: 'CLEAN',
      method: 'NEWTON_RAPHSON',
      tolerance: '1e-12',
    });

    expect(solved.converged).toBe(true);
    expect(toFinanceDecimal(solved.finalPricingError).abs().lte('1e-12')).toBe(true);

    // Determinism
    expect(priceBond(baseCouponBond)).toEqual(priceBond(baseCouponBond));
    expect(analyzeBondRisk(baseCouponBond)).toEqual(analyzeBondRisk(baseCouponBond));
  });

  it('rejects invalid dates, frequencies, unsupported conventions, and reports solver non-convergence explicitly', () => {
    expect(() => priceBond({ ...baseCouponBond, settlementDate: '2024-02-30' })).toThrowError(
      FinanceDomainError,
    );

    expect(() => priceBond({ ...baseCouponBond, frequency: 6 as never })).toThrowError(
      FinanceDomainError,
    );

    expect(() => priceBond({ ...baseCouponBond, dayCount: 'ACT/ACT_ICMA' as never })).toThrowError(
      FinanceDomainError,
    );

    expect(() =>
      solveYieldToMaturity({
        bondId: baseCouponBond.bondId,
        faceValue: baseCouponBond.faceValue,
        couponRate: baseCouponBond.couponRate,
        issueDate: baseCouponBond.issueDate,
        settlementDate: baseCouponBond.settlementDate,
        maturityDate: baseCouponBond.maturityDate,
        frequency: baseCouponBond.frequency,
        dayCount: baseCouponBond.dayCount,
        redemptionValue: baseCouponBond.redemptionValue,
        currency: baseCouponBond.currency,
        businessDayConvention: baseCouponBond.businessDayConvention,
        targetPrice: '950',
        priceType: 'CLEAN',
        method: 'BISECTION',
        tolerance: '1e-14',
        maxIterations: 1,
      }),
    ).toThrowError(/failed to converge/i);
  });
});

describe('Phase 7B — Comprehensive fixed-income edge cases', () => {
  it('handles leap years, month-end dates, stub periods, and settlement on vs. between coupon dates', () => {
    // Leap-day issue with EOM preservation across 2024-02-29 -> 2028-02-29
    const leapSchedule = generateCashFlowSchedule({
      faceValue: '1000',
      couponRate: '0.04',
      issueDate: '2024-02-29',
      settlementDate: '2024-02-29',
      maturityDate: '2028-02-29',
      frequency: 2,
      dayCount: 'ACT/ACT_ISDA',
      businessDayConvention: 'UNADJUSTED',
      endOfMonth: true,
    });
    expect(leapSchedule.cashFlows).toHaveLength(8);
    expect(leapSchedule.cashFlows[0]?.paymentDate).toBe('2024-08-31');
    expect(leapSchedule.cashFlows[1]?.paymentDate).toBe('2025-02-28');
    expect(leapSchedule.cashFlows[7]?.paymentDate).toBe('2028-02-29');

    // Short first stub + settlement on coupon date (0 accrued) vs between coupon dates (> 0 accrued)
    const onCoupon = priceBond({
      bondId: 'EDGE-ON-COUPON',
      faceValue: '1000',
      couponRate: '0.05',
      yieldToMaturity: '0.05',
      issueDate: '2025-03-01',
      settlementDate: '2025-07-15',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
      stubConvention: 'SHORT_FIRST',
    });
    expect(onCoupon.accruedInterest).toBe('0');

    const midCoupon = priceBond({
      bondId: 'EDGE-MID-COUPON',
      faceValue: '1000',
      couponRate: '0.05',
      yieldToMaturity: '0.05',
      issueDate: '2025-03-01',
      settlementDate: '2025-05-01',
      maturityDate: '2027-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
      stubConvention: 'SHORT_FIRST',
    });
    expect(toFinanceDecimal(midCoupon.accruedInterest).gt(0)).toBe(true);
  });

  it('handles very short maturities (1 day), long maturities (30Y), high coupons, extreme valid yields, and large face values', () => {
    // 1-day maturity
    const oneDay = priceBond({
      bondId: 'EDGE-1D',
      faceValue: '1000',
      couponRate: '0.05',
      yieldToMaturity: '0.05',
      issueDate: '2025-01-15',
      settlementDate: '2025-07-14',
      maturityDate: '2025-07-15',
      frequency: 2,
      dayCount: 'ACT/365F',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(oneDay.cashFlows).toHaveLength(1);
    expect(toFinanceDecimal(oneDay.dirtyPrice).gt('1024')).toBe(true);

    // 30-year monthly bond with high coupon (25%) and large institutional notional ($1B)
    const longHighNotional = priceBond({
      bondId: 'EDGE-30Y-1B',
      faceValue: '1000000000',
      couponRate: '0.25',
      yieldToMaturity: '0.18',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2055-01-15',
      frequency: 12,
      dayCount: '30/360_US',
      redemptionValue: '1000000000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(longHighNotional.cashFlows).toHaveLength(360);
    expect(toFinanceDecimal(longHighNotional.dirtyPrice).gt('1000000000')).toBe(true);

    // Extreme low (1e-10) and high (3.0 = 300%) valid yields
    const lowY = priceBond({
      bondId: 'EDGE-LOW-Y',
      faceValue: '1000',
      couponRate: '0.04',
      yieldToMaturity: '1e-10',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: 'ACT/360',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    const highY = priceBond({
      bondId: 'EDGE-HIGH-Y',
      faceValue: '1000',
      couponRate: '0.04',
      yieldToMaturity: '3.0',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2026-01-15',
      frequency: 2,
      dayCount: 'ACT/360',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });
    expect(toFinanceDecimal(lowY.dirtyPrice).gt(highY.dirtyPrice)).toBe(true);
    expect(
      new FinanceDecimal(calculateDayCountFraction('2024-12-31', '2025-01-01', 'ACT/ACT_ISDA')).gt(
        0,
      ),
    ).toBe(true);
  });

  it('rejects invalid numeric strings cleanly', () => {
    expect(() =>
      priceBond({
        bondId: 'EDGE-BAD-NUM',
        faceValue: '1,000.00',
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
  });
});
