# Benchmarks

This directory holds performance and numerical-convergence benchmarks for `@yubi/finance-core` (introduced alongside cash-flow schedule generation, pricing kernels, and YTM root-finding solvers in Phases 2 and 3).

Benchmarks will measure:

- Batch bond pricing throughput (bonds/sec) under 28-digit `Decimal.js` arithmetic.
- YTM solver iteration counts and convergence latency across extreme coupon/maturity regimes.
