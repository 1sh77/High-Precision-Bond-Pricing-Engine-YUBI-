import { describe, expect, it } from 'vitest';
import {
  DEMAND_MODEL_DISCLAIMER,
  FinanceDecimal,
  FinanceDomainError,
  calculateDemandElasticity,
  toFinanceDecimal,
} from '../index.js';

describe('Constant-elasticity demand model', () => {
  it('computes Q(P) = Q0 * (P / P0)^(-epsilon) with model estimate labeling', () => {
    const result = calculateDemandElasticity({
      baselineDemand: '1000',
      baselinePrice: '100',
      scenarioPrice: '110',
      elasticity: '1.5',
    });

    const expected = new FinanceDecimal('1000').times(new FinanceDecimal('1.1').pow('-1.5'));
    expect(result.isModelEstimate).toBe(true);
    expect(result.modelType).toBe('CONSTANT_ELASTICITY_DEMAND');
    expect(result.disclaimer).toBe(DEMAND_MODEL_DISCLAIMER);
    expect(toFinanceDecimal(result.estimatedDemand).minus(expected).abs().lt('1e-22')).toBe(true);
    expect(toFinanceDecimal(result.demandChange).lt(0)).toBe(true);
    expect(result.percentagePriceChange).toBe('10');
  });

  it('keeps demand unchanged when elasticity is zero or scenarioPrice equals baselinePrice', () => {
    const zeroElast = calculateDemandElasticity({
      baselineDemand: '500',
      baselinePrice: '98.5',
      scenarioPrice: '104.25',
      elasticity: '0',
    });
    expect(zeroElast.estimatedDemand).toBe('500');
    expect(zeroElast.demandChange).toBe('0');

    const samePrice = calculateDemandElasticity({
      baselineDemand: '500',
      baselinePrice: '100',
      scenarioPrice: '100',
      elasticity: '2',
    });
    expect(samePrice.estimatedDemand).toBe('500');
    expect(samePrice.percentagePriceChange).toBe('0');
    expect(samePrice.percentageDemandChange).toBe('0');
  });

  it('rejects non-positive demand/prices and negative elasticity', () => {
    expect(() =>
      calculateDemandElasticity({
        baselineDemand: '0',
        baselinePrice: '100',
        scenarioPrice: '105',
        elasticity: '1',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      calculateDemandElasticity({
        baselineDemand: '1000',
        baselinePrice: '100',
        scenarioPrice: '-10',
        elasticity: '1',
      }),
    ).toThrowError(FinanceDomainError);

    expect(() =>
      calculateDemandElasticity({
        baselineDemand: '1000',
        baselinePrice: '100',
        scenarioPrice: '105',
        elasticity: '-0.5',
      }),
    ).toThrowError(FinanceDomainError);
  });
});
