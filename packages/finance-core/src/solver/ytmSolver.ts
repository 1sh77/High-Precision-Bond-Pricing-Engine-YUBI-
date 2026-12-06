import {
  TARGET_PRICE_TYPES,
  YTM_SOLVER_METHODS,
  type TargetPriceType,
  type YtmSolveResult,
  type YtmSolverMethod,
} from '@yubi/shared';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import {
  type FinanceDecimalInstance,
  type FinanceDecimalValue,
  toFinanceDecimal,
} from '../precision/decimalContext.js';
import {
  type BondCoreInput,
  type PreparedBondContext,
  assertValidCompoundingBase,
  evaluatePreparedBond,
  formatOutputDecimal,
  prepareBondPricingContext,
} from '../pricing/bondPricing.js';
import { assertFiniteDecimal, assertPositiveDecimal } from '../validation/numericGuards.js';

export interface YtmSolveInput extends BondCoreInput {
  targetPrice: FinanceDecimalValue;
  priceType?: TargetPriceType;
  method?: YtmSolverMethod;
  tolerance?: FinanceDecimalValue;
  maxIterations?: number;
  lowerBound?: FinanceDecimalValue;
  upperBound?: FinanceDecimalValue;
  initialGuess?: FinanceDecimalValue;
}

const DEFAULT_TOLERANCE = '1e-12';
const DEFAULT_MAX_ITERATIONS = 100;

function assertValidSolverMethod(method: string): asserts method is YtmSolverMethod {
  if (!YTM_SOLVER_METHODS.includes(method as YtmSolverMethod)) {
    throw new FinanceDomainError(`Unsupported YTM solver method: "${method}"`, {
      method,
      supported: YTM_SOLVER_METHODS,
    });
  }
}

function assertValidPriceType(priceType: string): asserts priceType is TargetPriceType {
  if (!TARGET_PRICE_TYPES.includes(priceType as TargetPriceType)) {
    throw new FinanceDomainError(`Unsupported target priceType: "${priceType}"`, {
      priceType,
      supported: TARGET_PRICE_TYPES,
    });
  }
}

function resolveYieldBracket(
  context: PreparedBondContext,
  targetDirtyPrice: FinanceDecimalInstance,
  explicitLow?: FinanceDecimalValue,
  explicitHigh?: FinanceDecimalValue,
): {
  low: FinanceDecimalInstance;
  high: FinanceDecimalInstance;
  fLow: FinanceDecimalInstance;
  fHigh: FinanceDecimalInstance;
} {
  const minYieldExclusive = toFinanceDecimal(-context.frequency);

  if (explicitLow !== undefined && explicitHigh !== undefined) {
    const low = assertFiniteDecimal(explicitLow, 'lowerBound');
    const high = assertFiniteDecimal(explicitHigh, 'upperBound');
    if (low.gte(high)) {
      throw new FinanceDomainError('YTM lowerBound must be strictly less than upperBound', {
        lowerBound: low.toString(),
        upperBound: high.toString(),
      });
    }
    assertValidCompoundingBase(low, context.frequency);
    assertValidCompoundingBase(high, context.frequency);

    const fLow = evaluatePreparedBond(context, low).dirtyPrice.minus(targetDirtyPrice);
    const fHigh = evaluatePreparedBond(context, high).dirtyPrice.minus(targetDirtyPrice);

    if (fLow.times(fHigh).gt(0)) {
      throw new FinanceDomainError(
        'Invalid YTM bracket: target price is not bracketed between lowerBound and upperBound',
        {
          lowerBound: low.toString(),
          upperBound: high.toString(),
          targetDirtyPrice: targetDirtyPrice.toString(),
          fLow: fLow.toString(),
          fHigh: fHigh.toString(),
        },
      );
    }

    return { low, high, fLow, fHigh };
  }

  let low =
    explicitLow !== undefined
      ? assertFiniteDecimal(explicitLow, 'lowerBound')
      : FinanceDecimalMax(minYieldExclusive.plus('0.05'), toFinanceDecimal('-0.5'));
  assertValidCompoundingBase(low, context.frequency);

  let high =
    explicitHigh !== undefined
      ? assertFiniteDecimal(explicitHigh, 'upperBound')
      : toFinanceDecimal('1.0');
  assertValidCompoundingBase(high, context.frequency);

  if (low.gte(high)) {
    throw new FinanceDomainError('YTM lowerBound must be strictly less than upperBound', {
      lowerBound: low.toString(),
      upperBound: high.toString(),
    });
  }

  let fLow = evaluatePreparedBond(context, low).dirtyPrice.minus(targetDirtyPrice);
  if (explicitLow === undefined) {
    for (let step = 0; step < 32 && fLow.lt(0); step += 1) {
      low = minYieldExclusive.plus(low).div(2);
      assertValidCompoundingBase(low, context.frequency);
      fLow = evaluatePreparedBond(context, low).dirtyPrice.minus(targetDirtyPrice);
    }
  }

  let fHigh = evaluatePreparedBond(context, high).dirtyPrice.minus(targetDirtyPrice);
  if (explicitHigh === undefined) {
    for (let step = 0; step < 12 && fHigh.gt(0); step += 1) {
      high = high.times(2);
      fHigh = evaluatePreparedBond(context, high).dirtyPrice.minus(targetDirtyPrice);
    }
  }

  if (fLow.times(fHigh).gt(0)) {
    throw new FinanceDomainError(
      'Unable to establish a valid yield bracket for the target bond price',
      {
        lowerBound: low.toString(),
        upperBound: high.toString(),
        targetDirtyPrice: targetDirtyPrice.toString(),
        fLow: fLow.toString(),
        fHigh: fHigh.toString(),
      },
    );
  }

  return { low, high, fLow, fHigh };
}

function FinanceDecimalMax(
  a: FinanceDecimalInstance,
  b: FinanceDecimalInstance,
): FinanceDecimalInstance {
  return a.gte(b) ? a : b;
}

function estimateInitialGuess(
  context: PreparedBondContext,
  targetDirtyPrice: FinanceDecimalInstance,
  low: FinanceDecimalInstance,
  high: FinanceDecimalInstance,
  explicitGuess?: FinanceDecimalValue,
): FinanceDecimalInstance {
  if (explicitGuess !== undefined) {
    const guess = assertFiniteDecimal(explicitGuess, 'initialGuess');
    assertValidCompoundingBase(guess, context.frequency);
    if (guess.gt(low) && guess.lt(high)) {
      return guess;
    }
    return low.plus(high).div(2);
  }

  const lastCashFlow = context.cashFlows[context.cashFlows.length - 1];
  const yearsToMaturity =
    lastCashFlow !== undefined && lastCashFlow.timeToPaymentYears.gt(0)
      ? lastCashFlow.timeToPaymentYears
      : toFinanceDecimal(1);

  const annualCoupon = context.faceValue.times(context.couponRate);
  const capitalGainPerYear = context.redemptionAmount.minus(targetDirtyPrice).div(yearsToMaturity);
  const avgPrice = context.redemptionAmount.plus(targetDirtyPrice).div(2);
  const approxYield = annualCoupon.plus(capitalGainPerYear).div(avgPrice);

  if (approxYield.isFinite() && approxYield.gt(low) && approxYield.lt(high)) {
    return approxYield;
  }

  return low.plus(high).div(2);
}

/**
 * Solves for Yield to Maturity (annual nominal rate compounded at the bond's frequency)
 * by finding the root of f(y) = P_dirty(y) - targetDirtyPrice = 0.
 *
 * Supports Bisection and safeguarded Newton-Raphson, and verifies the root by repricing.
 */
export function solveYieldToMaturity(input: YtmSolveInput): YtmSolveResult {
  const method = input.method ?? 'NEWTON_RAPHSON';
  assertValidSolverMethod(method);

  const priceType = input.priceType ?? 'CLEAN';
  assertValidPriceType(priceType);

  const targetPrice = assertPositiveDecimal(input.targetPrice, 'targetPrice');
  const tolerance = assertPositiveDecimal(input.tolerance ?? DEFAULT_TOLERANCE, 'tolerance');

  const maxIterations = input.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 10_000) {
    throw new FinanceDomainError('maxIterations must be an integer between 1 and 10000', {
      maxIterations,
    });
  }

  const context = prepareBondPricingContext(input);
  const targetDirtyPrice =
    priceType === 'CLEAN' ? targetPrice.plus(context.accruedInterest) : targetPrice;

  if (targetDirtyPrice.lte(0)) {
    throw new FinanceDomainError('Target dirty price must be strictly positive', {
      targetDirtyPrice: targetDirtyPrice.toString(),
    });
  }

  const bracket = resolveYieldBracket(
    context,
    targetDirtyPrice,
    input.lowerBound,
    input.upperBound,
  );
  let low = bracket.low;
  let high = bracket.high;
  let fLow = bracket.fLow;
  const fHigh = bracket.fHigh;

  let solvedYield: FinanceDecimalInstance | null = null;
  let iterations = 0;
  let lastPricingError = toFinanceDecimal(0);
  let currentYield = low.plus(high).div(2);

  if (fLow.abs().lte(tolerance)) {
    solvedYield = low;
    lastPricingError = fLow;
  } else if (fHigh.abs().lte(tolerance)) {
    solvedYield = high;
    lastPricingError = fHigh;
  } else if (method === 'BISECTION') {
    for (let iter = 1; iter <= maxIterations; iter += 1) {
      iterations = iter;
      const mid = low.plus(high).div(2);
      currentYield = mid;
      const evalMid = evaluatePreparedBond(context, mid);
      const fMid = evalMid.dirtyPrice.minus(targetDirtyPrice);

      if (!fMid.isFinite()) {
        throw new FinanceDomainError('YTM bisection encountered a non-finite pricing error', {
          iteration: iter,
          yieldCandidate: mid.toString(),
        });
      }

      lastPricingError = fMid;
      if (fMid.abs().lte(tolerance)) {
        solvedYield = mid;
        break;
      }

      if (fLow.times(fMid).lte(0)) {
        high = mid;
      } else {
        low = mid;
        fLow = fMid;
      }
    }
  } else {
    currentYield = estimateInitialGuess(context, targetDirtyPrice, low, high, input.initialGuess);

    for (let iter = 1; iter <= maxIterations; iter += 1) {
      iterations = iter;
      const evaluated = evaluatePreparedBond(context, currentYield);
      const fVal = evaluated.dirtyPrice.minus(targetDirtyPrice);
      const deriv = evaluated.firstDerivativeWrtYield;

      if (!fVal.isFinite() || !deriv.isFinite()) {
        throw new FinanceDomainError(
          'Safeguarded Newton-Raphson encountered non-finite objective or derivative values',
          {
            iteration: iter,
            yieldCandidate: currentYield.toString(),
          },
        );
      }

      lastPricingError = fVal;
      if (fVal.abs().lte(tolerance)) {
        solvedYield = currentYield;
        break;
      }

      if (fLow.times(fVal).lte(0)) {
        high = currentYield;
      } else {
        low = currentYield;
        fLow = fVal;
      }

      let nextYield: FinanceDecimalInstance | null = null;
      if (deriv.abs().gt('1e-30')) {
        const newtonStep = currentYield.minus(fVal.div(deriv));
        if (newtonStep.isFinite() && newtonStep.gt(low) && newtonStep.lt(high)) {
          nextYield = newtonStep;
        }
      }

      // Safeguard: fall back to bisection whenever Newton steps outside the proven bracket.
      currentYield = nextYield ?? low.plus(high).div(2);
    }
  }

  if (solvedYield === null) {
    throw new FinanceDomainError(
      `YTM solver (${method}) failed to converge within ${maxIterations} iterations`,
      {
        method,
        iterations,
        lastYield: currentYield.toString(),
        lastPricingError: lastPricingError.toString(),
        tolerance: tolerance.toString(),
      },
    );
  }

  const repriced = evaluatePreparedBond(context, solvedYield);
  const finalPricingError = repriced.dirtyPrice.minus(targetDirtyPrice);
  const decimalPlaces = context.outputDecimalPlaces;

  const repricedDirty = formatOutputDecimal(repriced.dirtyPrice, decimalPlaces);
  const outAccrued = formatOutputDecimal(context.accruedInterest, decimalPlaces);
  const repricedClean =
    decimalPlaces !== undefined
      ? toFinanceDecimal(repricedDirty).minus(outAccrued).toFixed(decimalPlaces)
      : repriced.cleanPrice.toString();

  return {
    bondId: context.bondId,
    method,
    priceType,
    targetPrice: targetPrice.toString(),
    targetDirtyPrice: targetDirtyPrice.toString(),
    solvedYieldToMaturity: solvedYield.toString(),
    iterations,
    converged: true,
    finalPricingError: finalPricingError.toString(),
    repricedDirtyPrice: repricedDirty,
    repricedCleanPrice: repricedClean,
    accruedInterest: outAccrued,
    tolerance: tolerance.toString(),
    bracketUsed: {
      lowerBound: bracket.low.toString(),
      upperBound: bracket.high.toString(),
    },
  };
}
