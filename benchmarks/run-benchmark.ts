import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type BondPricingInput,
  analyzeBondRisk,
  computePercentile,
  generateCashFlowSchedule,
  priceBond,
  solveYieldToMaturity,
} from '@yubi/finance-core';
import {
  COMPOUNDING_FREQUENCIES,
  DAY_COUNT_CONVENTIONS,
  type CompoundingFrequency,
  type DayCountConvention,
} from '@yubi/shared';

interface SyntheticBenchmarkItem {
  bond: BondPricingInput;
  targetCleanPrice: string;
}

interface WorkloadBenchmarkRow {
  workload: 'Cash-Flow Generation' | 'Bond Pricing' | 'YTM Solving' | 'Risk Analytics';
  datasetSize: number;
  totalMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  throughputPerSec: number;
  heapDeltaMb: number;
  peakHeapMb: number;
  errorCount: number;
}

const SEED = 20261206;
const DATASET_SIZES = [1_000, 10_000, 50_000] as const;

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function buildSeededDataset(count: number, seed: number): SyntheticBenchmarkItem[] {
  const rng = createMulberry32(seed);
  const items: SyntheticBenchmarkItem[] = new Array(count);

  for (let i = 0; i < count; i += 1) {
    const frequency: CompoundingFrequency =
      COMPOUNDING_FREQUENCIES[Math.floor(rng() * COMPOUNDING_FREQUENCIES.length)] ?? 2;
    const dayCount: DayCountConvention =
      DAY_COUNT_CONVENTIONS[Math.floor(rng() * DAY_COUNT_CONVENTIONS.length)] ?? '30/360_US';
    const years = 1 + Math.floor(rng() * 8);
    const couponPct = Math.floor(rng() * 10); // includes 0% zero-coupon bonds
    const yieldPct = 1 + Math.floor(rng() * 10);
    const notional = 1000 + Math.floor(rng() * 9) * 500;

    const bond: BondPricingInput = {
      bondId: `SYNTH-BM-${i}`,
      faceValue: String(notional),
      couponRate: (couponPct / 100).toFixed(4),
      yieldToMaturity: (yieldPct / 100).toFixed(4),
      issueDate: '2025-01-15',
      settlementDate: '2025-04-15',
      maturityDate: `${2025 + years}-01-15`,
      frequency,
      dayCount,
      redemptionValue: String(notional),
      currency: 'USD',
      businessDayConvention: 'MODIFIED_FOLLOWING',
    };

    items[i] = { bond, targetCleanPrice: '' };
  }

  return items;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function bytesToMb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 100) / 100;
}

function runWorkload(
  workload: WorkloadBenchmarkRow['workload'],
  dataset: readonly SyntheticBenchmarkItem[],
  fn: (item: SyntheticBenchmarkItem) => void,
): WorkloadBenchmarkRow {
  const latenciesMs: number[] = new Array(dataset.length);
  let errorCount = 0;
  const heapBefore = process.memoryUsage().heapUsed;
  let peakHeap = heapBefore;

  const totalStart = performance.now();
  for (let i = 0; i < dataset.length; i += 1) {
    const item = dataset[i];
    if (!item) continue;
    const opStart = performance.now();
    try {
      fn(item);
    } catch {
      errorCount += 1;
    }
    latenciesMs[i] = performance.now() - opStart;
    if (i % 500 === 0) {
      const currentHeap = process.memoryUsage().heapUsed;
      if (currentHeap > peakHeap) {
        peakHeap = currentHeap;
      }
    }
  }
  const totalMs = Math.max(performance.now() - totalStart, 0.001);
  const heapAfter = process.memoryUsage().heapUsed;
  if (heapAfter > peakHeap) {
    peakHeap = heapAfter;
  }

  latenciesMs.sort((a, b) => a - b);
  const sumLatencies = latenciesMs.reduce((acc, v) => acc + v, 0);

  return {
    workload,
    datasetSize: dataset.length,
    totalMs: round3(totalMs),
    avgMs: round3(sumLatencies / dataset.length),
    p50Ms: round3(computePercentile(latenciesMs, 50)),
    p95Ms: round3(computePercentile(latenciesMs, 95)),
    p99Ms: round3(computePercentile(latenciesMs, 99)),
    throughputPerSec: Math.round((dataset.length / (totalMs / 1000)) * 100) / 100,
    heapDeltaMb: bytesToMb(heapAfter - heapBefore),
    peakHeapMb: bytesToMb(peakHeap),
    errorCount,
  };
}

function main(): void {
  const timestamp = new Date().toISOString();
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model ?? 'Unknown CPU';
  const cpuCount = cpus.length;
  const totalRamGb = Math.round((os.totalmem() / (1024 * 1024 * 1024)) * 100) / 100;

  // Warmup pass so V8 JIT compiles hot Decimal.js paths before measurement.
  const warmup = buildSeededDataset(50, SEED);
  for (const item of warmup) {
    generateCashFlowSchedule(item.bond);
    const priced = priceBond(item.bond);
    item.targetCleanPrice = priced.cleanPrice;
    analyzeBondRisk(item.bond);
    const { yieldToMaturity: _unused, ...core } = item.bond;
    solveYieldToMaturity({
      ...core,
      targetPrice: item.targetCleanPrice,
      priceType: 'CLEAN',
      method: 'NEWTON_RAPHSON',
      tolerance: '1e-10',
    });
  }

  const allRows: WorkloadBenchmarkRow[] = [];
  const PRACTICAL_TIER_THRESHOLD_MS = 20_000;
  let runNextPricing = true;
  let runNextYtm = true;
  let runNextRisk = true;

  for (const size of DATASET_SIZES) {
    console.info(`Generating seeded synthetic dataset of ${size} bonds (seed=${SEED})...`);
    const dataset = buildSeededDataset(size, SEED + size);

    const cfRow = runWorkload('Cash-Flow Generation', dataset, (item) => {
      generateCashFlowSchedule(item.bond);
    });
    allRows.push(cfRow);
    console.info(`  [Cash-Flow Generation @ ${size}] ${cfRow.totalMs}ms (${cfRow.throughputPerSec} ops/s)`);

    if (runNextPricing) {
      const priceRow = runWorkload('Bond Pricing', dataset, (item) => {
        const priced = priceBond(item.bond);
        item.targetCleanPrice = priced.cleanPrice;
      });
      allRows.push(priceRow);
      console.info(`  [Bond Pricing @ ${size}] ${priceRow.totalMs}ms (${priceRow.throughputPerSec} ops/s)`);
      if (priceRow.totalMs > PRACTICAL_TIER_THRESHOLD_MS) {
        runNextPricing = false;
      }
    }

    if (runNextYtm && dataset[0]?.targetCleanPrice) {
      const ytmRow = runWorkload('YTM Solving', dataset, (item) => {
        const { yieldToMaturity: _unused, ...core } = item.bond;
        solveYieldToMaturity({
          ...core,
          targetPrice: item.targetCleanPrice,
          priceType: 'CLEAN',
          method: 'NEWTON_RAPHSON',
          tolerance: '1e-10',
        });
      });
      allRows.push(ytmRow);
      console.info(`  [YTM Solving @ ${size}] ${ytmRow.totalMs}ms (${ytmRow.throughputPerSec} ops/s)`);
      if (ytmRow.totalMs > PRACTICAL_TIER_THRESHOLD_MS) {
        runNextYtm = false;
      }
    }

    if (runNextRisk) {
      const riskRow = runWorkload('Risk Analytics', dataset, (item) => {
        analyzeBondRisk(item.bond);
      });
      allRows.push(riskRow);
      console.info(`  [Risk Analytics @ ${size}] ${riskRow.totalMs}ms (${riskRow.throughputPerSec} ops/s)`);
      if (riskRow.totalMs > PRACTICAL_TIER_THRESHOLD_MS) {
        runNextRisk = false;
      }
    }
  }

  const tableLines = [
    '| Workload | Dataset Size | Total (ms) | Avg (ms) | P50 (ms) | P95 (ms) | P99 (ms) | Throughput (ops/s) | Heap Delta (MB) | Peak Heap (MB) | Errors |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...allRows.map(
      (r) =>
        `| ${r.workload} | ${r.datasetSize.toLocaleString('en-US')} | ${r.totalMs} | ${r.avgMs} | ${r.p50Ms} | ${r.p95Ms} | ${r.p99Ms} | ${r.throughputPerSec.toLocaleString('en-US')} | ${r.heapDeltaMb} | ${r.peakHeapMb} | ${r.errorCount} |`,
    ),
  ].join('\n');

  const report = `# YubiBond Engine — Benchmark Report

Measured directly on this machine using \`npm run benchmark\` (\`benchmarks/run-benchmark.ts\`).

---

## Execution Environment

- **Timestamp**: \`${timestamp}\`
- **Node.js**: \`${process.version}\`
- **OS**: \`${os.platform()} ${os.release()} (${os.arch()})\`
- **CPU**: ${cpuModel} (${cpuCount} logical cores)
- **System Memory**: ${totalRamGb} GB
- **Precision Configuration**: 28 significant digits, \`ROUND_HALF_EVEN\`, zero intermediate rounding
- **Dataset Configuration**: Deterministic Mulberry32 PRNG (base seed \`${SEED}\`), mixed frequencies (\`1x/2x/4x/12x\`), all 5 day-count conventions, maturities 1–8 years, including zero-coupon bonds
- **YTM Solver Configuration**: Safeguarded \`NEWTON_RAPHSON\`, clean price target, tolerance \`1e-10\`

---

## Measured Results

${tableLines}

---

## Observations & Limitations

- Calculations execute single-threaded inside Node.js using 28-digit arbitrary-precision \`Decimal.js\` arithmetic (prioritizing exact financial determinism over IEEE-754 hardware float speed).
- YTM solving and 2nd-order risk calculations invoke non-integer \`Decimal.pow\` across cash flows; throughput scales linearly with average coupon count per bond.
- All figures above reflect direct in-process measurements from the run timestamped above without synthetic extrapolation.
`;

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const reportPath = resolve(currentDir, '../docs/benchmark-report.md');
  writeFileSync(reportPath, report, 'utf8');

  console.info('\nBenchmark complete. Report written to docs/benchmark-report.md\n');
  console.info(tableLines);
}

main();
