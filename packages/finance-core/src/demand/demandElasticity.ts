import type { DemandElasticityResult } from '@yubi/shared';
import { type FinanceDecimalValue, toFinanceDecimal } from '../precision/decimalContext.js';
import { assertNonNegativeDecimal, assertPositiveDecimal } from '../validation/numericGuards.js';

export interface DemandElasticityInput {
  baselineDemand: FinanceDecimalValue;
  baselinePrice: FinanceDecimalValue;
  scenarioPrice: FinanceDecimalValue;
  elasticity: FinanceDecimalValue;
}

export const DEMAND_MODEL_DISCLAIMER =
  'Model estimate only — not observed market demand. Demand elasticity does not alter fundamental bond valuation.';

/**
 * Constant-elasticity demand sensitivity estimate:
 *   Q(P) = Q0 * (P / P0)^(-epsilon)
 *
 * Strictly decoupled from fundamental fixed-income bond pricing.
 */
export function calculateDemandElasticity(input: DemandElasticityInput): DemandElasticityResult {
  const q0 = assertPositiveDecimal(input.baselineDemand, 'baselineDemand');
  const p0 = assertPositiveDecimal(input.baselinePrice, 'baselinePrice');
  const p = assertPositiveDecimal(input.scenarioPrice, 'scenarioPrice');
  const epsilon = assertNonNegativeDecimal(input.elasticity, 'elasticity');

  const priceRatio = p.div(p0);
  const estimatedDemand = q0.times(priceRatio.pow(epsilon.neg()));
  const demandChange = estimatedDemand.minus(q0);
  const pctPriceChange = p.minus(p0).div(p0).times(100);
  const pctDemandChange = demandChange.div(q0).times(100);
  const zero = toFinanceDecimal(0);

  return {
    isModelEstimate: true,
    modelType: 'CONSTANT_ELASTICITY_DEMAND',
    disclaimer: DEMAND_MODEL_DISCLAIMER,
    formula: 'Q(P) = Q0 * (P / P0)^(-epsilon)',
    baselineDemand: q0.toString(),
    baselinePrice: p0.toString(),
    scenarioPrice: p.toString(),
    elasticity: epsilon.toString(),
    priceRatio: priceRatio.toString(),
    estimatedDemand: estimatedDemand.toString(),
    demandChange: demandChange.toString(),
    percentagePriceChange: pctPriceChange.eq(zero) ? '0' : pctPriceChange.toString(),
    percentageDemandChange: pctDemandChange.eq(zero) ? '0' : pctDemandChange.toString(),
  };
}
