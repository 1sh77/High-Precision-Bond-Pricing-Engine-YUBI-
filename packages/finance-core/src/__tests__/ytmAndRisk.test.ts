import type { CompoundingFrequency } from '@yubi/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_YIELD_SHOCK_BPS,
  FinanceDecimal,
  FinanceDomainError,
  analyzeBondRisk,
  calculateConvexity,
  calculateDv01,
  calculateMacaulayDuration,
  calculateModifiedDuration,
  calculateYieldSensitivity,
  priceBond,
  solveYieldToMaturity,
  toFinanceDecimal,
} from '../index.js';

describe('YTM solver and fixed-income risk analytics (synthetic bonds)', () => {
  // Synthetic 2-year 6% semiannual bond settling between coupon dates
  const syntheticMidPeriodBond = {
    bondId: 'SYNTH-CORP-2Y-6PCT',
    faceValue: '1000',
    couponRate: '0.06',
    issueDate: '2025-01-15',
    settlementDate: '2025-04-15',
    maturityDate: '2027-01-15',
    frequency: 2 as const,
    dayCount: '30/360_US' as const,
    redemptionValue: '1000',
    currency: 'USD' as const,
    businessDayConvention: 'UNADJUSTED' as const,
  };

  it('solves YTM from both clean and dirty prices using Newton-Raphson and Bisection and reprices within tolerance', () => {
    const trueYield = '0.0725';
    const priced = priceBond({
      ...syntheticMidPeriodBond,
      yieldToMaturity: trueYield,
    });

    const newtonFromClean = solveYieldToMaturity({
      ...syntheticMidPeriodBond,
      targetPrice: priced.cleanPrice,
      priceType: 'CLEAN',
      method: 'NEWTON_RAPHSON',
      tolerance: '1e-12',
    });

    expect(newtonFromClean.converged).toBe(true);
    expect(newtonFromClean.method).toBe('NEWTON_RAPHSON');
    expect(newtonFromClean.iterations).toBeLessThanOrEqual(15);
    expect(toFinanceDecimal(newtonFromClean.finalPricingError).abs().lte('1e-12')).toBe(true);
    expect(
      toFinanceDecimal(newtonFromClean.solvedYieldToMaturity).minus(trueYield).abs().lt('1e-12'),
    ).toBe(true);

    const repricedFromNewton = priceBond({
      ...syntheticMidPeriodBond,
      yieldToMaturity: newtonFromClean.solvedYieldToMaturity,
    });
    expect(
      toFinanceDecimal(repricedFromNewton.cleanPrice).minus(priced.cleanPrice).abs().lte('1e-12'),
    ).toBe(true);

    const bisectionFromDirty = solveYieldToMaturity({
      ...syntheticMidPeriodBond,
      targetPrice: priced.dirtyPrice,
      priceType: 'DIRTY',
      method: 'BISECTION',
      tolerance: '1e-10',
      maxIterations: 100,
    });

    expect(bisectionFromDirty.converged).toBe(true);
    expect(bisectionFromDirty.method).toBe('BISECTION');
    expect(toFinanceDecimal(bisectionFromDirty.finalPricingError).abs().lte('1e-10')).toBe(true);
    expect(
      toFinanceDecimal(bisectionFromDirty.solvedYieldToMaturity).minus(trueYield).abs().lt('1e-10'),
    ).toBe(true);
  });

  it('detects invalid brackets, non-convergent iteration limits, and bad solver inputs', () => {
    const priced = priceBond({
      ...syntheticMidPeriodBond,
      yieldToMaturity: '0.06',
    });

    // Both bounds above true yield -> same-sign bracket error
    expect(() =>
      solveYieldToMaturity({
        ...syntheticMidPeriodBond,
        targetPrice: priced.dirtyPrice,
        priceType: 'DIRTY',
        lowerBound: '0.10',
        upperBound: '0.20',
      }),
    ).toThrowError(FinanceDomainError);

    // Inverted bounds
    expect(() =>
      solveYieldToMaturity({
        ...syntheticMidPeriodBond,
        targetPrice: priced.dirtyPrice,
        priceType: 'DIRTY',
        lowerBound: '0.20',
        upperBound: '0.10',
      }),
    ).toThrowError(FinanceDomainError);

    // Insufficient iterations for Bisection at 1e-14 tolerance
    expect(() =>
      solveYieldToMaturity({
        ...syntheticMidPeriodBond,
        targetPrice: priced.dirtyPrice,
        priceType: 'DIRTY',
        method: 'BISECTION',
        tolerance: '1e-14',
        maxIterations: 2,
      }),
    ).toThrowError(FinanceDomainError);
  });

  it('matches zero-coupon Macaulay duration to remaining maturity and analytical par duration', () => {
    // Synthetic zero-coupon bond with exact 3.0 years to maturity
    const zcbRisk = analyzeBondRisk({
      bondId: 'SYNTH-ZCB-3Y',
      faceValue: '1000',
      couponRate: '0',
      yieldToMaturity: '0.05',
      issueDate: '2025-01-15',
      settlementDate: '2025-01-15',
      maturityDate: '2028-01-15',
      frequency: 2,
      dayCount: '30/360_US',
      redemptionValue: '1000',
      currency: 'USD',
      businessDayConvention: 'UNADJUSTED',
    });

    expect(zcbRisk.macaulayDuration).toBe('3');
    // Modified duration = 3 / (1 + 0.05 / 2) = 3 / 1.025
    const expectedModDur = new FinanceDecimal('3').div('1.025');
    expect(toFinanceDecimal(zcbRisk.modifiedDuration).minus(expectedModDur).abs().lt('1e-24')).toBe(
      true,
    );

    // Closed-form par bond Macaulay duration:
    // D_mac = ((1 + r) / (m * r)) * (1 - (1 + r)^(-n))
    // For 2-year 6% semiannual par bond (r = 0.03, m = 2, n = 4):
    const r = new FinanceDecimal('0.03');
    const expectedParMacDur = new FinanceDecimal('1')
      .plus(r)
      .div(new FinanceDecimal('2').times(r))
      .times(new FinanceDecimal('1').minus(new FinanceDecimal('1').plus(r).pow(-4)));

    const parMacDur = calculateMacaulayDuration({
      bondId: 'SYNTH-PAR-2Y',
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

    expect(parMacDur.minus(expectedParMacDur).abs().lt('1e-24')).toBe(true);
  });

  it('validates DV01 and convexity against finite-difference repricing approximations', () => {
    const bond = {
      ...syntheticMidPeriodBond,
      yieldToMaturity: '0.065',
    };

    const risk = analyzeBondRisk(bond);
    const dv01Helper = calculateDv01(bond);
    const convexityHelper = calculateConvexity(bond);
    const modDurHelper = calculateModifiedDuration(bond);

    expect(risk.dv01).toBe(dv01Helper.toString());
    expect(risk.convexity).toBe(convexityHelper.toString());
    expect(risk.modifiedDuration).toBe(modDurHelper.toString());

    // Independent finite-difference verification with h = 1 bp (0.0001)
    const h = new FinanceDecimal('0.0001');
    const p0 = toFinanceDecimal(priceBond(bond).dirtyPrice);
    const pUp = toFinanceDecimal(
      priceBond({ ...bond, yieldToMaturity: new FinanceDecimal('0.065').plus(h) }).dirtyPrice,
    );
    const pDown = toFinanceDecimal(
      priceBond({ ...bond, yieldToMaturity: new FinanceDecimal('0.065').minus(h) }).dirtyPrice,
    );

    const fdDv01 = pDown.minus(pUp).div(2);
    expect(toFinanceDecimal(risk.dv01).minus(fdDv01).abs().lt('1e-22')).toBe(true);
    // Analytical DV01 ~= P * D_mod * 0.0001
    const approxDv01 = p0.times(risk.modifiedDuration).times(h);
    expect(toFinanceDecimal(risk.dv01).minus(approxDv01).abs().lt('1e-6')).toBe(true);

    // Finite-difference second derivative: (P(y+h) + P(y-h) - 2*P(y)) / (P(y) * h^2)
    const fdConvexity = pUp
      .plus(pDown)
      .minus(p0.times(2))
      .div(p0.times(h.pow(2)));
    expect(toFinanceDecimal(risk.convexity).minus(fdConvexity).abs().lt('1e-6')).toBe(true);

    // Taylor 2nd-order approximation check at +100 bps shock:
    // dP/P ~= -D_mod * dy + 0.5 * C * dy^2
    const plus100 = risk.sensitivityShocks.find((s) => s.shockBps === 100);
    expect(plus100).toBeDefined();
    if (!plus100) {
      throw new Error('Expected +100 bps shock scenario');
    }
    const dy = new FinanceDecimal('0.01');
    const taylorPct = toFinanceDecimal(risk.modifiedDuration)
      .neg()
      .times(dy)
      .plus(toFinanceDecimal('0.5').times(risk.convexity).times(dy.pow(2)))
      .times(100);
    expect(
      toFinanceDecimal(plus100.percentageDirtyPriceChange).minus(taylorPct).abs().lt('0.01'),
    ).toBe(true);
  });

  it('computes all 6 default yield sensitivity shocks and rejects invalid shocked denominators', () => {
    const risk = analyzeBondRisk({
      ...syntheticMidPeriodBond,
      yieldToMaturity: '0.06',
    });

    expect(risk.sensitivityShocks.map((s) => s.shockBps)).toEqual([...DEFAULT_YIELD_SHOCK_BPS]);

    for (const shock of risk.sensitivityShocks) {
      const absChange = toFinanceDecimal(shock.absoluteDirtyPriceChange);
      if (shock.shockBps < 0) {
        expect(absChange.gt(0)).toBe(true);
      } else {
        expect(absChange.lt(0)).toBe(true);
      }
      const expectedShockedPrice = toFinanceDecimal(shock.originalDirtyPrice).plus(absChange);
      expect(expectedShockedPrice.minus(shock.repricedDirtyPrice).abs().lt('1e-23')).toBe(true);
    }

    // Extreme yield (-1.995, m=2) where -100 bps shock pushes y to -2.005 <= -2 (invalid denominator)
    expect(() =>
      calculateYieldSensitivity({
        ...syntheticMidPeriodBond,
        yieldToMaturity: '-1.995',
      }),
    ).toThrowError(FinanceDomainError);
  });

  it(
    'verifies determinism, non-negative duration, convexity, and YTM round-trip across property tests',
    { timeout: 15_000 },
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom(1, 2, 4, 12) as fc.Arbitrary<CompoundingFrequency>,
          fc.integer({ min: 0, max: 1000 }),
          fc.integer({ min: 10, max: 1200 }),
          fc.integer({ min: 1, max: 4 }),
          (frequency, couponBps, yieldBps, years) => {
            const input = {
              bondId: 'SYNTH-PROP',
              faceValue: '1000',
              couponRate: toFinanceDecimal(couponBps).div(10_000).toString(),
              issueDate: '2025-01-15',
              settlementDate: '2025-03-01',
              maturityDate: `${2025 + years}-01-15`,
              frequency,
              dayCount: 'ACT/365F' as const,
              redemptionValue: '1000',
              currency: 'USD' as const,
              businessDayConvention: 'MODIFIED_FOLLOWING' as const,
            };
            const y = toFinanceDecimal(yieldBps).div(10_000).toString();

            const priced = priceBond({ ...input, yieldToMaturity: y });
            const solved = solveYieldToMaturity({
              ...input,
              targetPrice: priced.cleanPrice,
              priceType: 'CLEAN',
              method: 'NEWTON_RAPHSON',
              tolerance: '1e-11',
            });

            expect(solved.converged).toBe(true);
            expect(toFinanceDecimal(solved.finalPricingError).abs().lte('1e-11')).toBe(true);
            expect(toFinanceDecimal(solved.solvedYieldToMaturity).minus(y).abs().lt('1e-10')).toBe(
              true,
            );

            const risk1 = analyzeBondRisk({ ...input, yieldToMaturity: y });
            const risk2 = analyzeBondRisk({ ...input, yieldToMaturity: y });
            expect(risk1).toEqual(risk2);
            expect(toFinanceDecimal(risk1.macaulayDuration).gte(0)).toBe(true);
            expect(toFinanceDecimal(risk1.modifiedDuration).gte(0)).toBe(true);
            expect(toFinanceDecimal(risk1.convexity).gt(0)).toBe(true);
            expect(toFinanceDecimal(risk1.dv01).gt(0)).toBe(true);
          },
        ),
        { numRuns: 20 },
      );
    },
  );
});
