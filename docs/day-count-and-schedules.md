# Financial Date, Day-Count, and Schedule Engine (`@yubi/finance-core`)

This document specifies the exact mathematical definitions, calendar rules, and edge-case constraints implemented in Phase 2.

---

## 1. Timezone-Free Civil Calendar (`src/dates/isoDate.ts`)

JavaScript `Date` objects depend on host timezones, DST transitions, and perform silent date rollovers (e.g., `2025-02-29` silently rolling to `2025-03-01`). To guarantee deterministic behavior across all runtimes, `finance-core` uses an integer civil-date representation (`CalendarDate`) backed by Howard Hinnant's proleptic Gregorian `toEpochDays` / `fromEpochDays` algorithms:

- Inputs must match `YYYY-MM-DD` strictly (`parseIsoDate`).
- Leap years follow full Gregorian rules: divisible by 4, excluding centuries not divisible by 400.
- Month shifting (`addMonthsWithAnchor`) always steps from the anchor date (`maturityDate` for backward schedules, `issueDate` for forward schedules) by `-k * monthsPerPeriod` rather than chaining month-by-month, preserving the anchor day (e.g., 31st) after shorter months like February.

---

## 2. Day-Count Conventions (`src/dayCount/dayCount.ts`)

All day-count fractions are computed using 28-digit `FinanceDecimal` (`ROUND_HALF_EVEN`) over `[startDate, endDate)`. Inverted ranges (`endDate < startDate`) are rejected with `FinanceDomainError`.

### `ACT/ACT_ISDA`

Splits `[startDate, endDate)` across calendar year boundaries and weights each segment by the actual number of days in that calendar year (`365` or `366`):

$$\text{DCF} = \frac{\text{Days in } y_{\text{start}}}{\text{DaysInYear}(y_{\text{start}})} + (y_{\text{end}} - y_{\text{start}} - 1) + \frac{\text{Days in } y_{\text{end}}}{\text{DaysInYear}(y_{\text{end}})}$$

When `startDate` and `endDate` fall in the same year $y$, $\text{DCF} = \frac{\text{ActualDays}}{\text{DaysInYear}(y)}$.

### `ACT/360`

$$\text{DCF} = \frac{\text{ActualDays}(\text{start}, \text{end})}{360}$$

### `ACT/365F` (Actual/365 Fixed)

$$\text{DCF} = \frac{\text{ActualDays}(\text{start}, \text{end})}{365}$$

Denominator is always `365`, regardless of leap years.

### `30/360_US` (US / SIA Bond Basis)

Let $(Y_1, M_1, D_1)$ and $(Y_2, M_2, D_2)$ be the start and end calendar coordinates:

1. If $D_1$ is the last day of February and $D_2$ is the last day of February, set $D_2 = 30$.
2. If $D_1$ is the last day of February, set $D_1 = 30$.
3. If $D_2 = 31$ and $D_1 \in \{30, 31\}$, set $D_2 = 30$.
4. If $D_1 = 31$, set $D_1 = 30$.

$$\text{DCF} = \frac{360(Y_2 - Y_1) + 30(M_2 - M_1) + (D_2 - D_1)}{360}$$

### `30E/360` (Eurobond Basis)

1. If $D_1 = 31$, set $D_1 = 30$.
2. If $D_2 = 31$, set $D_2 = 30$.

$$\text{DCF} = \frac{360(Y_2 - Y_1) + 30(M_2 - M_1) + (D_2 - D_1)}{360}$$

---

## 3. Business-Day Adjustment & Holiday Calendars (`src/dates/businessCalendar.ts`)

Weekends (Saturday and Sunday) and optional ISO holiday dates (`holidays?: string[]`) are treated as non-business days:

- **`FOLLOWING`**: Advances forward 1 day at a time to the next business day.
- **`PRECEDING`**: Steps backward 1 day at a time to the preceding business day.
- **`MODIFIED_FOLLOWING`**: Uses `FOLLOWING`, unless doing so crosses into a different calendar month, in which case it falls back to `PRECEDING`.
- **`UNADJUSTED`**: Leaves the schedule date untouched.

Accrual boundaries (`accrualStartDate`, `accrualEndDate`) remain **unadjusted** schedule dates, while `paymentDate` reflects the **adjusted** cash settlement date.

---

## 4. Coupon & Cash-Flow Schedules (`src/schedule/`)

- **Frequencies**: Annual (`1`), Semiannual (`2`), Quarterly (`4`), Monthly (`12`).
- **End-of-Month (EOM)**: Defaults to `true` when the anchor date is the last calendar day of its month (overrideable via `endOfMonth`).
- **Stub Conventions**:
  - `SHORT_FIRST` (default): Backward generation from `maturityDate`; any remainder at `issueDate` forms a short first period.
  - `LONG_FIRST`: Backward generation merging a short remainder into the first full period.
  - `SHORT_LAST` / `LONG_LAST`: Forward generation from `issueDate`.
  - `NONE`: Rejects schedules whose `issueDate` and `maturityDate` do not align cleanly on coupon boundaries.
- **Cash-Flow Invariants**:
  - Strictly chronological future payment dates (`paymentDate > settlementDate`).
  - Duplicate or out-of-order payment dates caused by business-day adjustment collisions are rejected explicitly.
  - Zero-coupon bonds (`couponRate === 0`) emit no intermediate coupon rows and have a single `PRINCIPAL` redemption at maturity.
  - Coupon-bearing bonds combine the final coupon and principal redemption into a single `COUPON_AND_PRINCIPAL` row on maturity so principal redemption occurs exactly once.

---

## 5. Known Limitations & Unsupported Cases

- **ACT/ACT ICMA**: Period-referenced ICMA day-count (which requires reference coupon period parameters outside `[start, end)`) is deferred to a future phase; `ACT/ACT_ISDA` is implemented in Phase 2.
- **Amortizing / Sinking / Floating-Rate Schedules**: Only fixed-rate bullet redemption and zero-coupon structures are supported.
- **Degenerate Holiday Calendars**: Calendars blocking >366 consecutive days are rejected to prevent unbounded date searches.
- **Maturity Adjusted On/Before Settlement**: If `PRECEDING` shifts the maturity payment date onto or before `settlementDate`, schedule generation rejects the configuration because zero future cash flows remain.
