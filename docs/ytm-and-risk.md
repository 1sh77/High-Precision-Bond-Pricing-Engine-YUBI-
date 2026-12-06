# YTM Solver & Bond Risk Analytics (`@yubi/finance-core`)

This document specifies the Phase 4 yield-to-maturity solvers, duration, DV01, convexity, and yield sensitivity shock modules (`src/solver/ytmSolver.ts` and `src/risk/bondRisk.ts`).

---

## 1. Reusable Immutable Context (`prepareBondPricingContext`)

To avoid repeated date validation, calendar adjustment, and day-count calculations across iterative root-finding, finite-difference bumps, and shock scenarios, `prepareBondPricingContext` builds an immutable `PreparedBondContext` once per bond. All evaluations reuse this context without shared mutable state.

---

## 2. Yield-to-Maturity (YTM) Solver (`solveYieldToMaturity`)

### Objective Function

Given a target clean price $P_{\text{target,clean}}$ or target dirty price $P_{\text{target,dirty}}$, the solver converts clean targets to dirty targets via $P_{\text{target,dirty}} = P_{\text{target,clean}} + \text{AI}$ and finds $y \in (-m, +\infty)$ such that:

$$f(y) = P_{\text{dirty}}(y) - P_{\text{target,dirty}} = 0$$

With exact periodic-compounding derivative:

$$f'(y) = -\frac{1}{1 + \frac{y}{m}} \sum_{i=1}^{N} t_i \cdot PV_i(y)$$

### Solver Methods

1. **Bisection (`BISECTION`)**: Halves a validated bracket $[y_{\text{low}}, y_{\text{high}}]$ where $f(y_{\text{low}}) \cdot f(y_{\text{high}}) \le 0$ until $|f(y_{\text{mid}})| \le \text{tolerance}$.
2. **Safeguarded Newton-Raphson (`NEWTON_RAPHSON`, default)**: Maintains a proven bracket $[y_{\text{low}}, y_{\text{high}}]$ at every step, uses $y_{k+1} = y_k - f(y_k)/f'(y_k)$ when the iterate remains strictly inside $(y_{\text{low}}, y_{\text{high}})$ and $|f'(y_k)| > 10^{-30}$, and falls back to bisection whenever Newton would overshoot or step toward an invalid denominator ($1 + y/m \le 0$).

### Failure Conditions & Limits

- Invalid explicit brackets ($y_{\text{low}} \ge y_{\text{high}}$, $1 + y_{\text{low}}/m \le 0$, or same-sign objective values at endpoints) raise `FinanceDomainError`.
- Failure to reach $|f(y)| \le \text{tolerance}$ within `maxIterations` (default `100`) raises `FinanceDomainError` with the last yield iterate and residual pricing error.
- Every converged solution is verified by repricing the bond (`repricedDirtyPrice`, `repricedCleanPrice`, and `finalPricingError`).

---

## 3. Duration, DV01, and Convexity (`analyzeBondRisk`)

All risk measures use the same periodic nominal compounding convention $P_{\text{dirty}}(y) = \sum_i CF_i (1 + y/m)^{-m t_i}$:

- **Macaulay Duration** (years):

  $$D_{\text{Mac}} = \frac{1}{P_{\text{dirty}}} \sum_{i=1}^{N} t_i \cdot PV_i$$

- **Modified Duration** ($\text{years}$):

  $$D_{\text{Mod}} = -\frac{1}{P_{\text{dirty}}} \frac{dP_{\text{dirty}}}{dy} = \frac{D_{\text{Mac}}}{1 + \frac{y}{m}}$$

- **Bond Convexity** ($\text{years}^2$):

  $$C = \frac{1}{P_{\text{dirty}}} \frac{d^2 P_{\text{dirty}}}{dy^2} = \frac{1}{P_{\text{dirty}} \left(1 + \frac{y}{m}\right)^2} \sum_{i=1}^{N} t_i \left(t_i + \frac{1}{m}\right) PV_i$$

- **DV01 (Dollar Value of an 01)**:
  Computed via central finite-difference repricing at $\Delta y = 1\text{ bp} = 0.0001$:

  $$\text{DV01} = \frac{P_{\text{dirty}}(y - 0.0001) - P_{\text{dirty}}(y + 0.0001)}{2}$$

  **Sign convention**: `dv01` represents the **positive dollar price drop** for a `+1 bp` (`+0.0001`) yield increase (while `priceChangeForPlus1Bp` reports the signed change $P(y + 0.0001) - P(y)$). If $y - 0.0001 \le -m$, DV01 falls back to forward repricing $P(y) - P(y + 0.0001)$.

---

## 4. Parallel Yield Sensitivity Shocks

Evaluates repriced dirty and clean values across `[-100, -50, -25, +25, +50, +100]` basis points (relative to $y$). Any shock producing an invalid compounding denominator ($1 + (y + \Delta y)/m \le 0$) is rejected with `FinanceDomainError`.
