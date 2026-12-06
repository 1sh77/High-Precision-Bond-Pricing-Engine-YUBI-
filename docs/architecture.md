# Architecture Overview — YubiBond Engine

## Dependency Direction

```text
apps/web ──────────▶ packages/shared ◀────────── packages/finance-core
                                                          ▲
apps/api ─────────────────────────────────────────────────┘
```

### Key Architectural Decisions

1. **Isolated `Decimal.clone` Context (`packages/finance-core`)**
   Instead of mutating the global `Decimal` constructor settings, `@yubi/finance-core` creates a dedicated `FinanceDecimal` instance with 28 significant digits and `ROUND_HALF_EVEN` (banker's rounding). This prevents third-party libraries from altering rounding semantics mid-execution.

2. **Decimal-Encoded Strings Across JSON Boundaries (`packages/shared`)**
   Monetary amounts, coupon rates, and yields cross the HTTP/JSON boundary as decimal strings (`DecimalString`) rather than IEEE-754 numbers, avoiding `0.1 + 0.2` representation loss during serialization.

3. **Separate App Factory & Process Entrypoint (`apps/api`)**
   `createApp(env)` constructs the Express instance without calling `app.listen(...)`, allowing `supertest` integration tests to exercise middleware, routing, and error serialization without opening TCP sockets.

4. **Fail-Fast Environment Validation**
   `parseApiEnv` validates environment variables using Zod at process startup and raises an explicit `ENV_CONFIG_ERROR` (`AppError`) before any listener starts.
