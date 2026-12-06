export {
  FINANCE_PRECISION_DIGITS,
  FINANCE_ROUNDING_LABEL,
  FINANCE_ROUNDING_MODE,
  FinanceDecimal,
  formatFixedDecimal,
  toFinanceDecimal,
  type FinanceDecimalInstance,
  type FinanceDecimalValue,
} from './precision/decimalContext.js';

export { FinanceDomainError } from './errors/FinanceDomainError.js';

export {
  assertFiniteDecimal,
  assertNonNegativeDecimal,
  assertPositiveDecimal,
} from './validation/numericGuards.js';

export { ENGINE_CAPABILITIES } from './engine/metadata.js';

export {
  addDays,
  addMonthsWithAnchor,
  compareDates,
  dayOfWeek,
  daysInMonth,
  daysInYear,
  diffDays,
  fromEpochDays,
  isEndOfMonth,
  isLeapYear,
  makeCalendarDate,
  parseIsoDate,
  toEpochDays,
  type CalendarDate,
} from './dates/isoDate.js';

export {
  adjustBusinessDay,
  createHolidayCalendar,
  isBusinessDay,
  isHoliday,
  isWeekend,
  type HolidayCalendar,
} from './dates/businessCalendar.js';

export { assertValidDayCountConvention, calculateDayCountFraction } from './dayCount/dayCount.js';

export {
  assertValidBusinessDayConvention,
  assertValidFrequency,
  assertValidStubConvention,
  validateBondParameters,
  type BondScheduleInput,
  type ValidatedBondParameters,
} from './schedule/bondValidation.js';

export {
  generateCouponSchedule,
  generateCouponScheduleFromValidated,
  type CouponPeriod,
  type CouponScheduleResult,
} from './schedule/couponSchedule.js';

export {
  generateCashFlowSchedule,
  type CashFlowScheduleResult,
} from './schedule/cashFlowSchedule.js';

export {
  assertValidCompoundingBase,
  assertValidCurrency,
  buildPrecisionMetadata,
  evaluatePreparedBond,
  formatOutputDecimal,
  prepareBondPricingContext,
  priceBond,
  priceBondInstrument,
  validateBondCoreInput,
  validateBondInstrument,
  type BondCoreInput,
  type BondPricingInput,
  type EvaluatedPreparedBond,
  type PreparedBondContext,
  type PreparedCashFlow,
} from './pricing/bondPricing.js';

export { solveYieldToMaturity, type YtmSolveInput } from './solver/ytmSolver.js';

export {
  DEFAULT_YIELD_SHOCK_BPS,
  analyzeBondRisk,
  calculateBondScenarios,
  calculateConvexity,
  calculateDv01,
  calculateMacaulayDuration,
  calculateModifiedDuration,
  calculateYieldSensitivity,
  type BondRiskInput,
} from './risk/bondRisk.js';

export {
  DEMAND_MODEL_DISCLAIMER,
  calculateDemandElasticity,
  type DemandElasticityInput,
} from './demand/demandElasticity.js';

export {
  MAX_BENCHMARK_ITERATIONS,
  computePercentile,
  getBenchmarkMetadata,
  runSafeBenchmark,
} from './benchmark/engineBenchmark.js';
