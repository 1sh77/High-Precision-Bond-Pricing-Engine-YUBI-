# Deterministic Bond Pricing Methodology (`@yubi/finance-core`)

This document describes the Phase 3 bond pricing model, mathematical conventions, precision guarantees, and rounding policy implemented in `src/pricing/bondPricing.ts`.

---

## 1. Pricing Formula & Compounding Assumptions

YubiBond Engine prices fixed-rate bullet and zero-coupon bonds using **periodic nominal yield compounding** matching the instrument's coupon frequency $m$:

$$P_{\text{dirty}} = \sum_{i=1}^{N} \frac{CF_i}{\left(1 + \frac{y}{m}\right)^{m \cdot t_i}}$$

Where:

- $CF_i$: Future cash flow at payment date $d_i > d_{\text{settle}}$ (`couponAmount` for intermediate coupons, `redemptionValue` for zero-coupon maturity, or `couponAmount + redemptionValue` for coupon-bearing maturity).
- $y$: Annual nominal yield to maturity (expressed as a decimal rate, e.g., `0.06` for 6.00%).
- $m$: Coupon frequency per year (`1`, `2`, `4`, or `12`).
- $t_i$: Exact year fraction from `settlementDate` to the business-day-adjusted `paymentDate` $d_i$, computed under the instrument's selected `dayCount` convention.
- $\text{DF}_i = \left(1 + \frac{y}{m}\right)^{-m \cdot t_i}$: Discount factor for cash flow $i$.

### Periodic Denominator Guard

The compounding base $1 + \frac{y}{m}$ must be strictly positive ($y > -m$). Negative yields above $-m$ (e.g., $-1\%$ semiannual where $1 - 0.005 = 0.995$) are supported; yields at or below $-m$ are rejected with `FinanceDomainError` to avoid division by zero or complex fractional powers.

---

## 2. Accrued Interest & Clean vs. Dirty Price

- **Zero-coupon bonds** (`couponRate = 0`): Accrued interest is `0`, so $P_{\text{clean}} = P_{\text{dirty}}$.
- **Coupon-bearing bonds** (`couponRate > 0`):
  When `settlementDate` falls inside the current unadjusted accrual period $[d_{\text{start}}, d_{\text{end}})$:

  $$\text{AI} = \text{faceValue} \times \text{couponRate} \times \text{DCF}(d_{\text{start}}, d_{\text{settle}})$$

  When `settlementDate` falls on an unadjusted coupon date ($d_{\text{settle}} = d_{\text{start}}$), $\text{DCF}(d_{\text{start}}, d_{\text{settle}}) = 0$, so $\text{AI} = 0$.

- **Clean Price**:

  $$P_{\text{clean}} = P_{\text{dirty}} - \text{AI}$$

  The accounting identity $P_{\text{dirty}} = P_{\text{clean}} + \text{AI}$ holds across both full-precision and fixed-scale outputs.

---

## 3. Precision & Rounding Policy

- **Precision Context**: Isolated `Decimal.clone({ precision: 28, rounding: ROUND_HALF_EVEN })` (`FinanceDecimal`).
- **Intermediate Rounding**: **None.** Accrual fractions, coupon amounts, year fractions $t_i$, discount factors, and present values are summed at full 28-digit precision.
- **Output Rounding**:
  - By default (`outputDecimalPlaces` omitted), all output values are returned as full-precision `DecimalString`s (`FULL_PRECISION`).
  - When `outputDecimalPlaces` ($0 \le s \le 18$) is specified (`FIXED_SCALE`), `dirtyPrice` and `accruedInterest` are rounded with `ROUND_HALF_EVEN` to $s$ decimal places, and `cleanPrice` is computed as `round(dirtyPrice) - round(accruedInterest)` so the clean/dirty/accrued identity remains exact to the last printed decimal place.

---

## 4. Supported and Unsupported Instruments

- **Supported**:
  - Fixed-rate bullet bonds (`faceValue > 0`, `couponRate > 0`, `redemptionValue > 0`).
  - Zero-coupon bonds (`couponRate = 0`).
  - Annual, semiannual, quarterly, and monthly frequencies.
  - `ACT/ACT_ISDA`, `ACT/360`, `ACT/365F`, `30/360_US`, and `30E/360`.
  - `FOLLOWING`, `MODIFIED_FOLLOWING`, `PRECEDING`, and `UNADJUSTED` business-day conventions with optional holiday calendars.
- **Unsupported (Deferred / Rejected)**:
  - Floating-rate notes, step-up coupons, inflation-linked bonds, and amortizing/sinking schedules.
  - Embedded options (callable/putable OAS pricing).
  - Continuous compounding or cross-frequency yield basis translation (yield $y$ is always interpreted in the bond's nominal compounding frequency $m$).
