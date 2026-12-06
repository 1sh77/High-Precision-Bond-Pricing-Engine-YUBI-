import type { CashFlowItem, StubConvention } from '@yubi/shared';
import { compareDates } from '../dates/isoDate.js';
import { calculateDayCountFraction } from '../dayCount/dayCount.js';
import { FinanceDomainError } from '../errors/FinanceDomainError.js';
import { toFinanceDecimal } from '../precision/decimalContext.js';
import { type BondScheduleInput, validateBondParameters } from './bondValidation.js';
import { type CouponPeriod, generateCouponScheduleFromValidated } from './couponSchedule.js';

export interface CashFlowScheduleResult {
  readonly issueDate: string;
  readonly settlementDate: string;
  readonly maturityDate: string;
  readonly adjustedMaturityDate: string;
  readonly isZeroCoupon: boolean;
  readonly stubType: StubConvention;
  readonly currentAccrualPeriod: CouponPeriod | null;
  readonly cashFlows: readonly CashFlowItem[];
}

function assertCashFlowInvariants(cashFlows: readonly CashFlowItem[]): void {
  if (cashFlows.length === 0) {
    throw new FinanceDomainError('Cash-flow schedule must contain at least one cash flow');
  }

  let principalRedemptions = 0;
  for (let i = 0; i < cashFlows.length; i += 1) {
    const item = cashFlows[i];
    if (item === undefined) {
      continue;
    }
    if (i > 0) {
      const prev = cashFlows[i - 1];
      if (prev !== undefined && prev.paymentDate >= item.paymentDate) {
        throw new FinanceDomainError(
          `Cash-flow schedule contains duplicate or out-of-order payment date: ${item.paymentDate}`,
          { previousDate: prev.paymentDate, currentDate: item.paymentDate },
        );
      }
    }
    if (item.type === 'PRINCIPAL' || item.type === 'COUPON_AND_PRINCIPAL') {
      principalRedemptions += 1;
    }
  }

  if (principalRedemptions !== 1) {
    throw new FinanceDomainError(
      `Principal redemption must occur exactly once (found ${principalRedemptions})`,
      { principalRedemptions },
    );
  }
}

/**
 * Generates chronological future cash flows (strictly after settlementDate),
 * ensuring no duplicate payment dates, zero-coupon isolation, and single principal redemption.
 */
export function generateCashFlowSchedule(input: BondScheduleInput): CashFlowScheduleResult {
  const params = validateBondParameters(input);
  const schedule = generateCouponScheduleFromValidated(params);
  const isZeroCoupon = params.couponRate.isZero();

  const maturityPeriod = schedule.periods[schedule.periods.length - 1];
  if (maturityPeriod === undefined) {
    throw new FinanceDomainError('Coupon schedule produced no periods');
  }

  if (compareDates(maturityPeriod.paymentDate, params.settlementDate) <= 0) {
    throw new FinanceDomainError(
      'Adjusted maturity payment date falls on or before settlementDate; no future cash flows remain',
      {
        settlementDate: params.settlementDate.iso,
        adjustedMaturityDate: maturityPeriod.paymentDate.iso,
      },
    );
  }

  const currentAccrualPeriod =
    schedule.periods.find(
      (period) =>
        compareDates(period.accrualStartDate, params.settlementDate) <= 0 &&
        compareDates(params.settlementDate, period.accrualEndDate) < 0,
    ) ?? null;

  if (isZeroCoupon) {
    const accrualFraction = calculateDayCountFraction(
      params.issueDate,
      params.maturityDate,
      params.dayCount,
    );
    const cashFlows: CashFlowItem[] = [
      {
        period: 1,
        accrualStartDate: params.issueDate.iso,
        accrualEndDate: params.maturityDate.iso,
        unadjustedPaymentDate: params.maturityDate.iso,
        paymentDate: maturityPeriod.paymentDate.iso,
        type: 'PRINCIPAL',
        couponAmount: '0',
        principalAmount: params.redemptionValue.toString(),
        amount: params.redemptionValue.toString(),
        accrualFraction: accrualFraction.toString(),
      },
    ];

    assertCashFlowInvariants(cashFlows);

    return {
      issueDate: params.issueDate.iso,
      settlementDate: params.settlementDate.iso,
      maturityDate: params.maturityDate.iso,
      adjustedMaturityDate: maturityPeriod.paymentDate.iso,
      isZeroCoupon: true,
      stubType: schedule.stubType,
      currentAccrualPeriod,
      cashFlows,
    };
  }

  const futurePeriods = schedule.periods.filter(
    (period) => compareDates(period.paymentDate, params.settlementDate) > 0,
  );

  const cashFlows: CashFlowItem[] = futurePeriods.map((period, index) => {
    const isMaturity = index === futurePeriods.length - 1;
    const couponAmt = params.faceValue.times(params.couponRate).times(period.accrualFraction);
    const principalAmt = isMaturity ? params.redemptionValue : toFinanceDecimal(0);
    const totalAmt = couponAmt.plus(principalAmt);

    return {
      period: index + 1,
      accrualStartDate: period.accrualStartDate.iso,
      accrualEndDate: period.accrualEndDate.iso,
      unadjustedPaymentDate: period.unadjustedPaymentDate.iso,
      paymentDate: period.paymentDate.iso,
      type: isMaturity ? 'COUPON_AND_PRINCIPAL' : 'COUPON',
      couponAmount: couponAmt.toString(),
      principalAmount: principalAmt.toString(),
      amount: totalAmt.toString(),
      accrualFraction: period.accrualFraction.toString(),
    };
  });

  assertCashFlowInvariants(cashFlows);

  return {
    issueDate: params.issueDate.iso,
    settlementDate: params.settlementDate.iso,
    maturityDate: params.maturityDate.iso,
    adjustedMaturityDate: maturityPeriod.paymentDate.iso,
    isZeroCoupon: false,
    stubType: schedule.stubType,
    currentAccrualPeriod,
    cashFlows,
  };
}
