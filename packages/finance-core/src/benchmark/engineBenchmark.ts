import type { BenchmarkResponse, BenchmarkRunMetrics } from '@yubi/shared';
import { ENGINE_CAPABILITIES } from '../engine/metadata.js';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import { priceBond } from '../pricing/bondPricing.js';
import { solveYieldToMaturity } from '../solver/ytmSolver.js';

export const MAX_BENCHMARK_ITERATIONS = 200;

const SYNTHETIC_BENCHMARK_BOND = {
  bondId: 'SYNTH-BENCH-5Y-6PCT',
  faceValue: '1000',
  couponRate: '0.06',
  yieldToMaturity: '0.065',
  issueDate: '2025-01-15',
  settlementDate: '2025-04-15',
  maturityDate: '2030-01-15',
  frequency: 2 as const,
  dayCount: '30/360_US' as const,
  redemptionValue: '1000',
  currency: 'USD' as const,
  businessDayConvention: 'MODIFIED_FOLLOWING' as const,
};

export function computePercentile(sortedValues: readonly number[], percentile: number): number {
  if (sortedValues.length === 0) {
    return 0;
  }
  const index = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedValues.length) - 1),
  );
  return sortedValues[index] ?? 0;
}

function roundMetric(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function getBenchmarkMetadata(): BenchmarkResponse {
  return {
    engine: ENGINE_CAPABILITIES,
    syntheticOnly: true,
    maxAllowedIterations: MAX_BENCHMARK_ITERATIONS,
    availableSuites: ['synthetic-pricing-and-ytm-roundtrip'],
    disclaimer:
      'Synthetic deterministic benchmark workload for @yubi/finance-core throughput verification.',
    lastRun: null,
  };
}

/**
 * Executes a bounded synthetic pricing + YTM solver microbenchmark safely in-process,
 * capturing per-operation latency percentiles (P50, P95, P99), throughput, and error count.
 */
export function runSafeBenchmark(iterations = 25): BenchmarkResponse {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_BENCHMARK_ITERATIONS) {
    throw new FinanceDomainError(
      `Benchmark iterations must be an integer between 1 and ${MAX_BENCHMARK_ITERATIONS}`,
      { iterations, maxAllowedIterations: MAX_BENCHMARK_ITERATIONS },
    );
  }

  let sampleDirtyPrice = '0';
  let sampleSolvedYtm = '0';
  let errorCount = 0;
  const latenciesMs: number[] = [];

  const totalStartMs = performance.now();
  for (let i = 0; i < iterations; i += 1) {
    const iterStartMs = performance.now();
    try {
      const priced = priceBond(SYNTHETIC_BENCHMARK_BOND);
      const solved = solveYieldToMaturity({
        bondId: SYNTHETIC_BENCHMARK_BOND.bondId,
        faceValue: SYNTHETIC_BENCHMARK_BOND.faceValue,
        couponRate: SYNTHETIC_BENCHMARK_BOND.couponRate,
        issueDate: SYNTHETIC_BENCHMARK_BOND.issueDate,
        settlementDate: SYNTHETIC_BENCHMARK_BOND.settlementDate,
        maturityDate: SYNTHETIC_BENCHMARK_BOND.maturityDate,
        frequency: SYNTHETIC_BENCHMARK_BOND.frequency,
        dayCount: SYNTHETIC_BENCHMARK_BOND.dayCount,
        redemptionValue: SYNTHETIC_BENCHMARK_BOND.redemptionValue,
        currency: SYNTHETIC_BENCHMARK_BOND.currency,
        businessDayConvention: SYNTHETIC_BENCHMARK_BOND.businessDayConvention,
        targetPrice: priced.cleanPrice,
        priceType: 'CLEAN',
        method: 'NEWTON_RAPHSON',
        tolerance: '1e-10',
      });
      sampleDirtyPrice = priced.dirtyPrice;
      sampleSolvedYtm = solved.solvedYieldToMaturity;
    } catch {
      errorCount += 1;
    }
    latenciesMs.push(performance.now() - iterStartMs);
  }
  const elapsedMs = Math.max(performance.now() - totalStartMs, 0.001);
  const sortedLatencies = [...latenciesMs].sort((a, b) => a - b);
  const sumLatencies = sortedLatencies.reduce((acc, v) => acc + v, 0);
  const averageLatencyMs = sumLatencies / iterations;
  const operationsPerSecond = Math.round(((iterations * 2) / (elapsedMs / 1000)) * 100) / 100;

  const lastRun: BenchmarkRunMetrics = {
    datasetSize: iterations,
    iterations,
    syntheticBondId: SYNTHETIC_BENCHMARK_BOND.bondId,
    elapsedMs: roundMetric(elapsedMs),
    averageLatencyMs: roundMetric(averageLatencyMs),
    p50LatencyMs: roundMetric(computePercentile(sortedLatencies, 50)),
    p95LatencyMs: roundMetric(computePercentile(sortedLatencies, 95)),
    p99LatencyMs: roundMetric(computePercentile(sortedLatencies, 99)),
    operationsPerSecond,
    errorCount,
    sampleDirtyPrice,
    sampleSolvedYtm,
  };

  return {
    ...getBenchmarkMetadata(),
    lastRun,
  };
}
