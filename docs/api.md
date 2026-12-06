# REST API Specification (`@yubi/api`)

All API endpoints validate inputs strictly with Zod (`400 VALIDATION_ERROR`), delegate all financial math to `@yubi/finance-core` (`422 FINANCE_DOMAIN_ERROR` on invalid financial invariants), attach an `X-Request-Id` header, emit structured JSON logs, and remain completely stateless across requests.

---

## Response Envelopes

- **`GET /api/health`**: Returns `HealthStatusResponse` directly.
- **All analytics endpoints**: Return `{ data, meta: { requestId, timestamp } }` on success, or `{ error: { code, message, details?, requestId?, timestamp } }` on failure (no stack traces are ever emitted in HTTP responses).

---

## Endpoints

| Method | Path                     | Description                                                                                   |
| ------ | ------------------------ | --------------------------------------------------------------------------------------------- |
| `GET`  | `/api/health`            | Service health, uptime, environment, and `@yubi/finance-core` capabilities                    |
| `POST` | `/api/bonds`             | Validates and returns a normalized bond instrument + schedule summary (`201`)                 |
| `POST` | `/api/bonds/cashflows`   | Generates chronological coupon and principal cash-flow schedules                              |
| `POST` | `/api/bonds/price`       | Computes dirty price, clean price, accrued interest, discount factors, and precision metadata |
| `POST` | `/api/bonds/yield`       | Solves YTM via `NEWTON_RAPHSON` or `BISECTION` from clean/dirty price and verifies repricing  |
| `POST` | `/api/bonds/risk`        | Computes Macaulay duration, Modified duration, finite-difference DV01, and convexity          |
| `POST` | `/api/bonds/scenarios`   | Computes exact repricing and 1st/2nd-order Taylor approximations across yield shocks          |
| `POST` | `/api/demand/elasticity` | Separate model estimate $Q(P) = Q_0 (P/P_0)^{-\varepsilon}$ (does not alter bond valuation)   |
| `GET`  | `/api/benchmark`         | Exposes synthetic benchmark metadata (`?run=true&iterations=N`, capped at `200`)              |

---

## Strict Numeric Validation Policy

Financial numeric fields (`faceValue`, `couponRate`, `yieldToMaturity`, `targetPrice`, `redemptionValue`, `baselineDemand`, `baselinePrice`, `scenarioPrice`, `elasticity`) accept strict decimal strings (e.g., `"1000.00"`, `"0.065"`) or finite JSON numbers. Empty strings, booleans, `NaN`, `Infinity`, commas, currency symbols, and trailing text are rejected with `400 VALIDATION_ERROR` without silent coercion.
