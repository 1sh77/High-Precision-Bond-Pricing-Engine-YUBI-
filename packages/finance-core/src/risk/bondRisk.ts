import type {
  BondRiskAnalyticsResult,
  BondScenarioAnalysisResult,
  BondScenarioComparisonItem,
  YieldShockScenario,
} from '@yubi/shared';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import { type FinanceDecimalInstance, toFinanceDecimal } from '../precision/decimalContext.js';
import {
  type BondPricingInput,
  type PreparedBondContext,
  buildPrecisionMetadata,
  evaluatePreparedBond,
  formatOutputDecimal,
  prepareBondPricingContext,
} from '../pricing/bondPricing.js';
import { assertFiniteDecimal } from '../validation/numericGuards.js';

export const DEFAULT_YIELD_SHOCK_BPS = [-100, -50, -25, 25, 50, 100] as const;

const ONE_BASIS_POINT = toFinanceDecimal('0.0001');

export interface BondRiskInput extends BondPricingInput {
  shockBpsList?: readonly number[];
}

function computeRiskFromEvaluated(
  context: PreparedBondContext,
  yieldDecimal: FinanceDecimalInstance,
): {
  readonly dirtyPrice: FinanceDecimalInstance;
  readonly cleanPrice: FinanceDecimalInstance;
  readonly macaulayDuration: FinanceDecimalInstance;
  readonly modifiedDuration: FinanceDecimalInstance;
  readonly convexity: FinanceDecimalInstance;
  readonly dv01: FinanceDecimalInstance;
  readonly priceChangeForPlus1Bp: FinanceDecimalInstance;
} {
  const base = evaluatePreparedBond(context, yieldDecimal);

  if (base.dirtyPrice.lte(0)) {
    throw new FinanceDomainError('Bond dirty price must be strictly positive for risk analytics', {
      dirtyPrice: base.dirtyPrice.toString(),
    });
  }

  const macaulayDuration = base.weightedTimePvSum.div(base.dirtyPrice);
  const modifiedDuration = macaulayDuration.div(base.compoundingBase);
  const convexity = base.secondMomentPvSum.div(base.dirtyPrice.times(base.compoundingBase.pow(2)));

  // DV01 via finite-difference yield bump and repricing:
  // Uses central difference (P(y - 1bp) - P(y + 1bp)) / 2 when y - 1bp remains valid;
  // falls back to forward difference P(y) - P(y + 1bp) if y - 1bp hits (1 + y/m) <= 0.
  const yieldUp = yieldDecimal.plus(ONE_BASIS_POINT);
  const yieldDown = yieldDecimal.minus(ONE_BASIS_POINT);

  const upEval = evaluatePreparedBond(context, yieldUp);
  const priceChangeForPlus1Bp = upEval.dirtyPrice.minus(base.dirtyPrice);

  let dv01: FinanceDecimalInstance;
  if (toFinanceDecimal(1).plus(yieldDown.div(context.frequency)).gt(0)) {
    const downEval = evaluatePreparedBond(context, yieldDown);
    dv01 = downEval.dirtyPrice.minus(upEval.dirtyPrice).div(2);
  } else {
    dv01 = base.dirtyPrice.minus(upEval.dirtyPrice);
  }

  return {
    dirtyPrice: base.dirtyPrice,
    cleanPrice: base.cleanPrice,
    macaulayDuration,
    modifiedDuration,
    convexity,
    dv01,
    priceChangeForPlus1Bp,
  };
}

function computeShockScenarios(
  context: PreparedBondContext,
  baseYield: FinanceDecimalInstance,
  baseDirtyPrice: FinanceDecimalInstance,
  baseCleanPrice: FinanceDecimalInstance,
  shockBpsList: readonly number[],
): YieldShockScenario[] {
  const decimalPlaces = context.outputDecimalPlaces;
  const formattedOrigDirty = formatOutputDecimal(baseDirtyPrice, decimalPlaces);
  const formattedOrigAccrued = formatOutputDecimal(context.accruedInterest, decimalPlaces);
  const formattedOrigClean =
    decimalPlaces !== undefined
      ? toFinanceDecimal(formattedOrigDirty).minus(formattedOrigAccrued).toFixed(decimalPlaces)
      : baseCleanPrice.toString();

  return shockBpsList.map((shockBps) => {
    if (!Number.isFinite(shockBps)) {
      throw new FinanceDomainError(`Yield shock must be a finite number in basis points`, {
        shockBps,
      });
    }

    const shockedYield = baseYield.plus(toFinanceDecimal(shockBps).div(10_000));
    const shocked = evaluatePreparedBond(context, shockedYield);

    const absDirtyChange = shocked.dirtyPrice.minus(baseDirtyPrice);
    const absCleanChange = shocked.cleanPrice.minus(baseCleanPrice);
    const pctDirtyChange = absDirtyChange.div(baseDirtyPrice).times(100);

    const formattedRepricedDirty = formatOutputDecimal(shocked.dirtyPrice, decimalPlaces);
    const formattedRepricedClean =
      decimalPlaces !== undefined
        ? toFinanceDecimal(formattedRepricedDirty)
            .minus(formattedOrigAccrued)
            .toFixed(decimalPlaces)
        : shocked.cleanPrice.toString();

    return {
      shockBps,
      originalDirtyPrice: formattedOrigDirty,
      originalCleanPrice: formattedOrigClean,
      originalYield: baseYield.toString(),
      shockedYield: shockedYield.toString(),
      repricedDirtyPrice: formattedRepricedDirty,
      repricedCleanPrice: formattedRepricedClean,
      absoluteDirtyPriceChange: formatOutputDecimal(absDirtyChange, decimalPlaces),
      absoluteCleanPriceChange: formatOutputDecimal(absCleanChange, decimalPlaces),
      percentageDirtyPriceChange: formatOutputDecimal(pctDirtyChange, decimalPlaces),
    };
  });
}

/**
 * Computes deterministic fixed-income risk analytics (Macaulay & Modified duration,
 * convexity, finite-difference DV01, and parallel yield-shock scenarios) in a single
 * schedule preparation pass without shared mutable state.
 */
export function analyzeBondRisk(input: BondRiskInput): BondRiskAnalyticsResult {
  const context = prepareBondPricingContext(input);
  const baseYield = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  const risk = computeRiskFromEvaluated(context, baseYield);
  const shocks = input.shockBpsList ?? DEFAULT_YIELD_SHOCK_BPS;
  const sensitivityShocks = computeShockScenarios(
    context,
    baseYield,
    risk.dirtyPrice,
    risk.cleanPrice,
    shocks,
  );

  const decimalPlaces = context.outputDecimalPlaces;
  const outDirty = formatOutputDecimal(risk.dirtyPrice, decimalPlaces);
  const outAccrued = formatOutputDecimal(context.accruedInterest, decimalPlaces);
  const outClean =
    decimalPlaces !== undefined
      ? toFinanceDecimal(outDirty).minus(outAccrued).toFixed(decimalPlaces)
      : risk.cleanPrice.toString();

  return {
    bondId: context.bondId,
    currency: context.currency,
    settlementDate: context.settlementDate,
    yieldToMaturity: baseYield.toString(),
    dirtyPrice: outDirty,
    cleanPrice: outClean,
    accruedInterest: outAccrued,
    macaulayDuration: formatOutputDecimal(risk.macaulayDuration, decimalPlaces),
    modifiedDuration: formatOutputDecimal(risk.modifiedDuration, decimalPlaces),
    convexity: formatOutputDecimal(risk.convexity, decimalPlaces),
    dv01: formatOutputDecimal(risk.dv01, decimalPlaces),
    priceChangeForPlus1Bp: formatOutputDecimal(risk.priceChangeForPlus1Bp, decimalPlaces),
    sensitivityShocks,
    precision: buildPrecisionMetadata(decimalPlaces),
  };
}

export function calculateMacaulayDuration(input: BondPricingInput): FinanceDecimalInstance {
  const context = prepareBondPricingContext(input);
  const y = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  return computeRiskFromEvaluated(context, y).macaulayDuration;
}

export function calculateModifiedDuration(input: BondPricingInput): FinanceDecimalInstance {
  const context = prepareBondPricingContext(input);
  const y = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  return computeRiskFromEvaluated(context, y).modifiedDuration;
}

export function calculateConvexity(input: BondPricingInput): FinanceDecimalInstance {
  const context = prepareBondPricingContext(input);
  const y = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  return computeRiskFromEvaluated(context, y).convexity;
}

export function calculateDv01(input: BondPricingInput): FinanceDecimalInstance {
  const context = prepareBondPricingContext(input);
  const y = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  return computeRiskFromEvaluated(context, y).dv01;
}

export function calculateYieldSensitivity(
  input: BondPricingInput,
  shockBpsList: readonly number[] = DEFAULT_YIELD_SHOCK_BPS,
): readonly YieldShockScenario[] {
  const context = prepareBondPricingContext(input);
  const y = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  const base = evaluatePreparedBond(context, y);
  return computeShockScenarios(context, y, base.dirtyPrice, base.cleanPrice, shockBpsList);
}

/**
 * Computes both exact repriced values and 1st-order (Duration) / 2nd-order (Duration + Convexity)
 * Taylor approximations across parallel yield shocks.
 */
export function calculateBondScenarios(input: BondRiskInput): BondScenarioAnalysisResult {
  const context = prepareBondPricingContext(input);
  const baseYield = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  const risk = computeRiskFromEvaluated(context, baseYield);
  const shocks = input.shockBpsList ?? DEFAULT_YIELD_SHOCK_BPS;
  const exactShocks = computeShockScenarios(
    context,
    baseYield,
    risk.dirtyPrice,
    risk.cleanPrice,
    shocks,
  );

  const decimalPlaces = context.outputDecimalPlaces;
  const half = toFinanceDecimal('0.5');

  const scenarios: BondScenarioComparisonItem[] = exactShocks.map((exact) => {
    const dy = toFinanceDecimal(exact.shockBps).div(10_000);
    const firstOrderDelta = risk.dirtyPrice.times(risk.modifiedDuration).neg().times(dy);
    const convexityDelta = half.times(risk.dirtyPrice).times(risk.convexity).times(dy.pow(2));
    const secondOrderDelta = firstOrderDelta.plus(convexityDelta);

    const firstOrderDirty = risk.dirtyPrice.plus(firstOrderDelta);
    const secondOrderDirty = risk.dirtyPrice.plus(secondOrderDelta);
    const approxError = toFinanceDecimal(exact.repricedDirtyPrice).minus(secondOrderDirty);

    return {
      ...exact,
      firstOrderApproxPriceChange: formatOutputDecimal(firstOrderDelta, decimalPlaces),
      firstOrderApproxDirtyPrice: formatOutputDecimal(firstOrderDirty, decimalPlaces),
      secondOrderApproxPriceChange: formatOutputDecimal(secondOrderDelta, decimalPlaces),
      secondOrderApproxDirtyPrice: formatOutputDecimal(secondOrderDirty, decimalPlaces),
      secondOrderApproximationError: formatOutputDecimal(approxError, decimalPlaces),
    };
  });

  const outDirty = formatOutputDecimal(risk.dirtyPrice, decimalPlaces);
  const outAccrued = formatOutputDecimal(context.accruedInterest, decimalPlaces);
  const outClean =
    decimalPlaces !== undefined
      ? toFinanceDecimal(outDirty).minus(outAccrued).toFixed(decimalPlaces)
      : risk.cleanPrice.toString();

  return {
    bondId: context.bondId,
    currency: context.currency,
    settlementDate: context.settlementDate,
    yieldToMaturity: baseYield.toString(),
    originalDirtyPrice: outDirty,
    originalCleanPrice: outClean,
    modifiedDuration: formatOutputDecimal(risk.modifiedDuration, decimalPlaces),
    convexity: formatOutputDecimal(risk.convexity, decimalPlaces),
    scenarios,
    precision: buildPrecisionMetadata(decimalPlaces),
  };
}
