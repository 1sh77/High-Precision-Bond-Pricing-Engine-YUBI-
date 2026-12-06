import {
  CURRENCY_CODES,
  type BondInstrument,
  type BondPricingResult,
  type BusinessDayConvention,
  type CashFlowItem,
  type CompoundingFrequency,
  type CurrencyCode,
  type DayCountConvention,
  type PricedCashFlowItem,
  type PricingPrecisionMetadata,
  type StubConvention,
} from '@yubi/shared';
import { parseIsoDate } from '../dates/isoDate.js';
import { calculateDayCountFraction } from '../dayCount/dayCount.js';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import {
  FINANCE_PRECISION_DIGITS,
  FINANCE_ROUNDING_LABEL,
  type FinanceDecimalInstance,
  type FinanceDecimalValue,
  toFinanceDecimal,
} from '../precision/decimalContext.js';
import { generateCashFlowSchedule } from '../schedule/cashFlowSchedule.js';
import { assertFiniteDecimal, assertPositiveDecimal } from '../validation/numericGuards.js';

export interface BondCoreInput {
  bondId: string;
  faceValue: FinanceDecimalValue;
  couponRate: FinanceDecimalValue;
  issueDate: string;
  settlementDate: string;
  maturityDate: string;
  frequency: CompoundingFrequency;
  dayCount: DayCountConvention;
  redemptionValue: FinanceDecimalValue;
  currency: CurrencyCode;
  businessDayConvention: BusinessDayConvention;
  stubConvention?: StubConvention;
  endOfMonth?: boolean;
  holidays?: readonly string[];
  outputDecimalPlaces?: number;
}

export interface BondPricingInput extends BondCoreInput {
  yieldToMaturity: FinanceDecimalValue;
}

export interface PreparedCashFlow {
  readonly item: CashFlowItem;
  readonly amount: FinanceDecimalInstance;
  readonly timeToPaymentYears: FinanceDecimalInstance;
}

/**
 * Immutable precomputed cash-flow and timing schedule for a bond.
 * Safely reused across YTM iterations, DV01 bumps, and sensitivity shocks
 * without recalculating calendar dates or day-count fractions.
 */
export interface PreparedBondContext {
  readonly bondId: string;
  readonly currency: CurrencyCode;
  readonly frequency: CompoundingFrequency;
  readonly isZeroCoupon: boolean;
  readonly settlementDate: string;
  readonly faceValue: FinanceDecimalInstance;
  readonly couponRate: FinanceDecimalInstance;
  readonly accruedInterest: FinanceDecimalInstance;
  readonly totalFutureCoupons: FinanceDecimalInstance;
  readonly redemptionAmount: FinanceDecimalInstance;
  readonly cashFlows: readonly PreparedCashFlow[];
  readonly outputDecimalPlaces: number | undefined;
}

export interface EvaluatedPreparedBond {
  readonly yieldToMaturity: FinanceDecimalInstance;
  readonly compoundingBase: FinanceDecimalInstance;
  readonly dirtyPrice: FinanceDecimalInstance;
  readonly cleanPrice: FinanceDecimalInstance;
  readonly firstDerivativeWrtYield: FinanceDecimalInstance;
  readonly weightedTimePvSum: FinanceDecimalInstance;
  readonly secondMomentPvSum: FinanceDecimalInstance;
  readonly discountFactors: readonly FinanceDecimalInstance[];
  readonly presentValues: readonly FinanceDecimalInstance[];
}

export function assertValidCurrency(currency: string): asserts currency is CurrencyCode {
  if (!CURRENCY_CODES.includes(currency as CurrencyCode)) {
    throw new FinanceDomainError(`Unsupported currency code: "${currency}"`, {
      currency,
      supported: CURRENCY_CODES,
    });
  }
}

export function assertValidCompoundingBase(
  yieldDecimal: FinanceDecimalInstance,
  frequency: CompoundingFrequency,
): FinanceDecimalInstance {
  const periodicYield = yieldDecimal.div(frequency);
  const compoundingBase = toFinanceDecimal(1).plus(periodicYield);
  if (!compoundingBase.isFinite() || compoundingBase.lte(0)) {
    throw new FinanceDomainError(
      'Invalid yieldToMaturity: periodic compounding factor (1 + y/m) must be strictly positive',
      {
        yieldToMaturity: yieldDecimal.toString(),
        frequency,
        compoundingBase: compoundingBase.toString(),
      },
    );
  }
  return compoundingBase;
}

export function validateBondCoreInput(input: BondCoreInput): {
  readonly bondId: string;
  readonly redemptionValue: FinanceDecimalInstance;
  readonly outputDecimalPlaces: number | undefined;
} {
  if (typeof input.bondId !== 'string' || input.bondId.trim().length === 0) {
    throw new FinanceDomainError('bondId must be a non-empty string', {
      received: input.bondId,
    });
  }

  assertValidCurrency(input.currency);
  const redemptionValue = assertPositiveDecimal(input.redemptionValue, 'redemptionValue');

  if (input.outputDecimalPlaces !== undefined) {
    if (
      !Number.isInteger(input.outputDecimalPlaces) ||
      input.outputDecimalPlaces < 0 ||
      input.outputDecimalPlaces > 18
    ) {
      throw new FinanceDomainError('outputDecimalPlaces must be an integer between 0 and 18', {
        outputDecimalPlaces: input.outputDecimalPlaces,
      });
    }
  }

  return {
    bondId: input.bondId.trim(),
    redemptionValue,
    outputDecimalPlaces: input.outputDecimalPlaces,
  };
}

export function validateBondInstrument(input: BondPricingInput): {
  readonly bondId: string;
  readonly yieldToMaturity: FinanceDecimalInstance;
  readonly compoundingBase: FinanceDecimalInstance;
  readonly redemptionValue: FinanceDecimalInstance;
  readonly outputDecimalPlaces: number | undefined;
} {
  const core = validateBondCoreInput(input);
  const yieldToMaturity = assertFiniteDecimal(input.yieldToMaturity, 'yieldToMaturity');
  const compoundingBase = assertValidCompoundingBase(yieldToMaturity, input.frequency);

  return {
    ...core,
    yieldToMaturity,
    compoundingBase,
  };
}

/**
 * Prepares an immutable schedule, accrued-interest, and year-fraction context once per bond.
 */
export function prepareBondPricingContext(input: BondCoreInput): PreparedBondContext {
  const { bondId, redemptionValue, outputDecimalPlaces } = validateBondCoreInput(input);

  const schedule = generateCashFlowSchedule({
    faceValue: input.faceValue,
    couponRate: input.couponRate,
    redemptionValue,
    issueDate: input.issueDate,
    settlementDate: input.settlementDate,
    maturityDate: input.maturityDate,
    frequency: input.frequency,
    dayCount: input.dayCount,
    businessDayConvention: input.businessDayConvention,
    ...(input.stubConvention !== undefined ? { stubConvention: input.stubConvention } : {}),
    ...(input.endOfMonth !== undefined ? { endOfMonth: input.endOfMonth } : {}),
    ...(input.holidays !== undefined ? { holidays: input.holidays } : {}),
  });

  const faceValue = toFinanceDecimal(input.faceValue);
  const couponRate = toFinanceDecimal(input.couponRate);
  const settlementCalDate = parseIsoDate(schedule.settlementDate, 'settlementDate');

  let accruedInterest = toFinanceDecimal(0);
  if (!schedule.isZeroCoupon && schedule.currentAccrualPeriod !== null) {
    const accruedFraction = calculateDayCountFraction(
      schedule.currentAccrualPeriod.accrualStartDate,
      settlementCalDate,
      input.dayCount,
    );
    accruedInterest = faceValue.times(couponRate).times(accruedFraction);
  }

  let totalFutureCoupons = toFinanceDecimal(0);
  const cashFlows: PreparedCashFlow[] = schedule.cashFlows.map((item) => {
    const timeToPaymentYears = calculateDayCountFraction(
      settlementCalDate,
      item.paymentDate,
      input.dayCount,
    );
    totalFutureCoupons = totalFutureCoupons.plus(item.couponAmount);
    return {
      item,
      amount: toFinanceDecimal(item.amount),
      timeToPaymentYears,
    };
  });

  return {
    bondId,
    currency: input.currency,
    frequency: input.frequency,
    isZeroCoupon: schedule.isZeroCoupon,
    settlementDate: schedule.settlementDate,
    faceValue,
    couponRate,
    accruedInterest,
    totalFutureCoupons,
    redemptionAmount: redemptionValue,
    cashFlows,
    outputDecimalPlaces,
  };
}

/**
 * Evaluates dirty/clean price, first derivative wrt yield, and duration/convexity moments
 * in a single pass over an immutable PreparedBondContext.
 */
export function evaluatePreparedBond(
  context: PreparedBondContext,
  yieldValue: FinanceDecimalValue,
): EvaluatedPreparedBond {
  const yieldToMaturity = assertFiniteDecimal(yieldValue, 'yieldToMaturity');
  const compoundingBase = assertValidCompoundingBase(yieldToMaturity, context.frequency);
  const periodYears = toFinanceDecimal(1).div(context.frequency);
  // Precompute ln(1 + y/m) and decompose each exponent e = k + f (integer k, fractional f in [0, 1))
  // with a per-call cache for (1 + y/m)^f so repeated fractional offsets (e.g. 30/360) avoid redundant exp() calls.
  const lnCompoundingBase = compoundingBase.eq(1) ? null : compoundingBase.ln();
  const fracPowerCache = new Map<string, FinanceDecimalInstance>();
  let prevIntPart: number | null = null;
  let prevIntPower: FinanceDecimalInstance | null = null;

  let dirtyPrice = toFinanceDecimal(0);
  let weightedTimePvSum = toFinanceDecimal(0);
  let secondMomentPvSum = toFinanceDecimal(0);
  const discountFactors: FinanceDecimalInstance[] = [];
  const presentValues: FinanceDecimalInstance[] = [];

  for (const cf of context.cashFlows) {
    let poweredDenominator: FinanceDecimalInstance;
    if (lnCompoundingBase === null) {
      poweredDenominator = toFinanceDecimal(1);
    } else {
      const exponent = toFinanceDecimal(context.frequency).times(cf.timeToPaymentYears);
      if (exponent.isInteger()) {
        const expNum = exponent.toNumber();
        if (prevIntPart !== null && prevIntPower !== null && expNum === prevIntPart + 1) {
          poweredDenominator = prevIntPower.times(compoundingBase);
        } else {
          poweredDenominator = compoundingBase.pow(exponent);
        }
        prevIntPart = expNum;
        prevIntPower = poweredDenominator;
      } else {
        const intPartDec = exponent.floor();
        const intPartNum = intPartDec.toNumber();
        const fracPart = exponent.minus(intPartDec);

        let intPower: FinanceDecimalInstance;
        if (prevIntPart !== null && prevIntPower !== null && intPartNum === prevIntPart + 1) {
          intPower = prevIntPower.times(compoundingBase);
        } else if (prevIntPart !== null && prevIntPower !== null && intPartNum === prevIntPart) {
          intPower = prevIntPower;
        } else {
          intPower = intPartDec.isZero() ? toFinanceDecimal(1) : compoundingBase.pow(intPartDec);
        }
        prevIntPart = intPartNum;
        prevIntPower = intPower;

        const fracKey = fracPart.toString();
        let fracPower = fracPowerCache.get(fracKey);
        if (fracPower === undefined) {
          fracPower = lnCompoundingBase.times(fracPart).exp();
          fracPowerCache.set(fracKey, fracPower);
        }
        poweredDenominator = intPower.times(fracPower);
      }
    }

    if (!poweredDenominator.isFinite() || poweredDenominator.lte(0)) {
      throw new FinanceDomainError(
        'Discount denominator overflowed or became non-positive during pricing',
        {
          paymentDate: cf.item.paymentDate,
          timeToPaymentYears: cf.timeToPaymentYears.toString(),
          compoundingBase: compoundingBase.toString(),
        },
      );
    }

    const discountFactor = toFinanceDecimal(1).div(poweredDenominator);
    const presentValue = cf.amount.times(discountFactor);

    dirtyPrice = dirtyPrice.plus(presentValue);
    weightedTimePvSum = weightedTimePvSum.plus(cf.timeToPaymentYears.times(presentValue));
    secondMomentPvSum = secondMomentPvSum.plus(
      cf.timeToPaymentYears.times(cf.timeToPaymentYears.plus(periodYears)).times(presentValue),
    );

    discountFactors.push(discountFactor);
    presentValues.push(presentValue);
  }

  const cleanPrice = dirtyPrice.minus(context.accruedInterest);
  const firstDerivativeWrtYield = weightedTimePvSum.neg().div(compoundingBase);

  return {
    yieldToMaturity,
    compoundingBase,
    dirtyPrice,
    cleanPrice,
    firstDerivativeWrtYield,
    weightedTimePvSum,
    secondMomentPvSum,
    discountFactors,
    presentValues,
  };
}

export function formatOutputDecimal(value: FinanceDecimalInstance, decimalPlaces?: number): string {
  return decimalPlaces !== undefined ? value.toFixed(decimalPlaces) : value.toString();
}

export function buildPrecisionMetadata(outputDecimalPlaces?: number): PricingPrecisionMetadata {
  return {
    precisionDigits: FINANCE_PRECISION_DIGITS,
    roundingMode: FINANCE_ROUNDING_LABEL,
    intermediateRounding: false,
    outputRounding: outputDecimalPlaces !== undefined ? 'FIXED_SCALE' : 'FULL_PRECISION',
    ...(outputDecimalPlaces !== undefined ? { outputDecimalPlaces } : {}),
    compoundingConvention: 'PERIODIC_NOMINAL',
  };
}

/**
 * Normalizes a BondInstrument (with DecimalString fields) into BondPricingInput.
 */
export function priceBondInstrument(
  instrument: BondInstrument,
  outputDecimalPlaces?: number,
): BondPricingResult {
  return priceBond({
    ...instrument,
    ...(outputDecimalPlaces !== undefined ? { outputDecimalPlaces } : {}),
  });
}

/**
 * Deterministic fixed-income bond pricing engine using periodic nominal compounding:
 *   P_dirty = sum_i [ CF_i / (1 + y / m)^(m * t_i) ]
 *
 * All intermediate calculations use 28-digit Decimal.js arithmetic with ROUND_HALF_EVEN
 * and no intermediate rounding.
 */
export function priceBond(input: BondPricingInput): BondPricingResult {
  const context = prepareBondPricingContext(input);
  const evaluation = evaluatePreparedBond(context, input.yieldToMaturity);
  const decimalPlaces = context.outputDecimalPlaces;

  const discountFactors = evaluation.discountFactors.map((df) =>
    formatOutputDecimal(df, decimalPlaces),
  );
  const cashFlows: PricedCashFlowItem[] = context.cashFlows.map((cf, index) => {
    const df = discountFactors[index];
    const pv = evaluation.presentValues[index];
    if (df === undefined || pv === undefined) {
      throw new FinanceDomainError('Unexpected mismatch between cash flows and discount factors');
    }
    return {
      ...cf.item,
      timeToPaymentYears: cf.timeToPaymentYears.toString(),
      discountFactor: df,
      presentValue: formatOutputDecimal(pv, decimalPlaces),
    };
  });

  // Under fixed-scale output rounding, derive cleanPrice from rounded dirtyPrice - rounded accruedInterest
  // so the accounting identity dirtyPrice = cleanPrice + accruedInterest holds exactly at the output scale.
  const outDirty = formatOutputDecimal(evaluation.dirtyPrice, decimalPlaces);
  const outAccrued = formatOutputDecimal(context.accruedInterest, decimalPlaces);
  const outClean =
    decimalPlaces !== undefined
      ? toFinanceDecimal(outDirty).minus(outAccrued).toFixed(decimalPlaces)
      : evaluation.cleanPrice.toString();

  return {
    bondId: context.bondId,
    currency: context.currency,
    isZeroCoupon: context.isZeroCoupon,
    settlementDate: context.settlementDate,
    dirtyPrice: outDirty,
    cleanPrice: outClean,
    accruedInterest: outAccrued,
    totalFutureCoupons: formatOutputDecimal(context.totalFutureCoupons, decimalPlaces),
    redemptionAmount: formatOutputDecimal(context.redemptionAmount, decimalPlaces),
    cashFlows,
    discountFactors,
    precision: buildPrecisionMetadata(decimalPlaces),
  };
}
