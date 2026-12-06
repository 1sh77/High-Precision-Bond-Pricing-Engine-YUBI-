# YubiBond Engine — Benchmark Report

Measured directly on this machine using `npm run benchmark` (`benchmarks/run-benchmark.ts`).

---

## Execution Environment

- **Timestamp**: `2026-12-06T05:46:02.247Z`
- **Node.js**: `v26.14.0`
- **OS**: `win32 10.0.26300 (x64)`
- **CPU**: Intel(R) Core(TM) i3-10110U CPU @ 2.10GHz (4 logical cores)
- **System Memory**: 7.81 GB
- **Precision Configuration**: 28 significant digits, `ROUND_HALF_EVEN`, zero intermediate rounding
- **Dataset Configuration**: Deterministic Mulberry32 PRNG (base seed `20261206`), mixed frequencies (`1x/2x/4x/12x`), all 5 day-count conventions, maturities 1–8 years, including zero-coupon bonds
- **YTM Solver Configuration**: Safeguarded `NEWTON_RAPHSON`, clean price target, tolerance `1e-10`

---

## Measured Results

| Workload | Dataset Size | Total (ms) | Avg (ms) | P50 (ms) | P95 (ms) | P99 (ms) | Throughput (ops/s) | Heap Delta (MB) | Peak Heap (MB) | Errors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cash-Flow Generation | 1,000 | 877.137 | 0.874 | 0.142 | 1.341 | 18.573 | 1,140.07 | 5.72 | 19.61 | 0 |
| Bond Pricing | 1,000 | 4864.055 | 4.855 | 2.007 | 18.417 | 43.502 | 205.59 | 1.97 | 21.83 | 0 |
| YTM Solving | 1,000 | 21625.797 | 21.612 | 12.558 | 74.036 | 138.116 | 46.24 | 6.98 | 31.47 | 0 |
| Risk Analytics | 1,000 | 25443.245 | 25.436 | 14.666 | 85.384 | 145.008 | 39.3 | -15.63 | 34.04 | 0 |
| Cash-Flow Generation | 10,000 | 2656.792 | 0.263 | 0.087 | 0.709 | 2.217 | 3,763.94 | -1.34 | 43.62 | 0 |
| Bond Pricing | 10,000 | 34472.694 | 3.446 | 1.577 | 12.909 | 24.753 | 290.08 | -2.1 | 42.67 | 0 |
| Cash-Flow Generation | 50,000 | 16180.233 | 0.323 | 0.119 | 0.997 | 2.977 | 3,090.19 | -9.67 | 63.58 | 0 |

---

## Observations & Limitations

- Calculations execute single-threaded inside Node.js using 28-digit arbitrary-precision `Decimal.js` arithmetic (prioritizing exact financial determinism over IEEE-754 hardware float speed).
- YTM solving and 2nd-order risk calculations invoke non-integer `Decimal.pow` across cash flows; throughput scales linearly with average coupon count per bond.
- All figures above reflect direct in-process measurements from the run timestamped above without synthetic extrapolation.
