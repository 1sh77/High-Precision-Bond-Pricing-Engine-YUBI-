/**
 * Supported fixed-income day-count conventions.
 * Defined at the shared boundary so UI, API, and finance-core agree on exact identifiers.
 */
export const DAY_COUNT_CONVENTIONS = [
  'ACT/ACT_ISDA',
  'ACT/360',
  'ACT/365F',
  '30/360_US',
  '30E/360',
] as const;

export type DayCountConvention = (typeof DAY_COUNT_CONVENTIONS)[number];

/**
 * Supported business-day adjustment rules for non-business coupon and maturity dates.
 */
export const BUSINESS_DAY_CONVENTIONS = [
  'FOLLOWING',
  'MODIFIED_FOLLOWING',
  'PRECEDING',
  'UNADJUSTED',
] as const;

export type BusinessDayConvention = (typeof BUSINESS_DAY_CONVENTIONS)[number];

/**
 * Supported stub period handling strategies when issue-to-maturity is not an exact
 * integer multiple of the coupon period.
 */
export const STUB_CONVENTIONS = [
  'NONE',
  'SHORT_FIRST',
  'LONG_FIRST',
  'SHORT_LAST',
  'LONG_LAST',
] as const;

export type StubConvention = (typeof STUB_CONVENTIONS)[number];

/**
 * Coupon payments per year.
 * Restricted to standard institutional compounding frequencies.
 */
export const COMPOUNDING_FREQUENCIES = [1, 2, 4, 12] as const;

export type CompoundingFrequency = (typeof COMPOUNDING_FREQUENCIES)[number];

export const CURRENCY_CODES = ['USD', 'EUR', 'GBP', 'INR', 'JPY'] as const;

export type CurrencyCode = (typeof CURRENCY_CODES)[number];

/**
 * Decimal-encoded string used across API/UI boundaries to prevent IEEE-754
 * floating-point representation drift during JSON serialization.
 */
export type DecimalString = string;

/**
 * Canonical fixed-rate bond contract used across schedule, pricing, and risk modules.
 */
export interface BondSpecification {
  bondId?: string;
  faceValue: DecimalString;
  couponRate: DecimalString;
  issueDate: string;
  maturityDate: string;
  settlementDate: string;
  frequency: CompoundingFrequency;
  dayCount: DayCountConvention;
  redemptionValue?: DecimalString;
  currency: CurrencyCode;
  businessDayConvention?: BusinessDayConvention;
  stubConvention?: StubConvention;
  endOfMonth?: boolean;
  holidays?: readonly string[];
}

export interface BondInstrument {
  bondId: string;
  faceValue: DecimalString;
  couponRate: DecimalString;
  yieldToMaturity: DecimalString;
  issueDate: string;
  settlementDate: string;
  maturityDate: string;
  frequency: CompoundingFrequency;
  dayCount: DayCountConvention;
  redemptionValue: DecimalString;
  currency: CurrencyCode;
  businessDayConvention: BusinessDayConvention;
  stubConvention?: StubConvention;
  endOfMonth?: boolean;
  holidays?: readonly string[];
}

export type CashFlowType = 'COUPON' | 'PRINCIPAL' | 'COUPON_AND_PRINCIPAL';

export interface CashFlowItem {
  period: number;
  accrualStartDate: string;
  accrualEndDate: string;
  unadjustedPaymentDate: string;
  paymentDate: string;
  type: CashFlowType;
  couponAmount: DecimalString;
  principalAmount: DecimalString;
  amount: DecimalString;
  accrualFraction: DecimalString;
}

export interface PricedCashFlowItem extends CashFlowItem {
  timeToPaymentYears: DecimalString;
  discountFactor: DecimalString;
  presentValue: DecimalString;
}

export interface PricingPrecisionMetadata {
  precisionDigits: number;
  roundingMode: string;
  intermediateRounding: false;
  outputRounding: 'FULL_PRECISION' | 'FIXED_SCALE';
  outputDecimalPlaces?: number;
  compoundingConvention: 'PERIODIC_NOMINAL';
}

export interface BondPricingResult {
  bondId: string;
  currency: CurrencyCode;
  isZeroCoupon: boolean;
  settlementDate: string;
  dirtyPrice: DecimalString;
  cleanPrice: DecimalString;
  accruedInterest: DecimalString;
  totalFutureCoupons: DecimalString;
  redemptionAmount: DecimalString;
  cashFlows: readonly PricedCashFlowItem[];
  discountFactors: readonly DecimalString[];
  precision: PricingPrecisionMetadata;
}

export const YTM_SOLVER_METHODS = ['BISECTION', 'NEWTON_RAPHSON'] as const;

export type YtmSolverMethod = (typeof YTM_SOLVER_METHODS)[number];

export const TARGET_PRICE_TYPES = ['CLEAN', 'DIRTY'] as const;

export type TargetPriceType = (typeof TARGET_PRICE_TYPES)[number];

export interface YtmSolveResult {
  bondId: string;
  method: YtmSolverMethod;
  priceType: TargetPriceType;
  targetPrice: DecimalString;
  targetDirtyPrice: DecimalString;
  solvedYieldToMaturity: DecimalString;
  iterations: number;
  converged: boolean;
  finalPricingError: DecimalString;
  repricedDirtyPrice: DecimalString;
  repricedCleanPrice: DecimalString;
  accruedInterest: DecimalString;
  tolerance: DecimalString;
  bracketUsed: {
    lowerBound: DecimalString;
    upperBound: DecimalString;
  };
}

export interface YieldShockScenario {
  shockBps: number;
  originalDirtyPrice: DecimalString;
  originalCleanPrice: DecimalString;
  originalYield: DecimalString;
  shockedYield: DecimalString;
  repricedDirtyPrice: DecimalString;
  repricedCleanPrice: DecimalString;
  absoluteDirtyPriceChange: DecimalString;
  absoluteCleanPriceChange: DecimalString;
  percentageDirtyPriceChange: DecimalString;
}

export interface BondRiskAnalyticsResult {
  bondId: string;
  currency: CurrencyCode;
  settlementDate: string;
  yieldToMaturity: DecimalString;
  dirtyPrice: DecimalString;
  cleanPrice: DecimalString;
  accruedInterest: DecimalString;
  macaulayDuration: DecimalString;
  modifiedDuration: DecimalString;
  convexity: DecimalString;
  /**
   * Positive dollar price drop for a +1 basis point (+0.0001) yield increase,
   * computed via central finite-difference repricing: (P(y - 1bp) - P(y + 1bp)) / 2.
   */
  dv01: DecimalString;
  /**
   * Signed dirty price change for a +1 basis point (+0.0001) yield increase: P(y + 1bp) - P(y).
   */
  priceChangeForPlus1Bp: DecimalString;
  sensitivityShocks: readonly YieldShockScenario[];
  precision: PricingPrecisionMetadata;
}

export interface BondScenarioComparisonItem extends YieldShockScenario {
  firstOrderApproxPriceChange: DecimalString;
  firstOrderApproxDirtyPrice: DecimalString;
  secondOrderApproxPriceChange: DecimalString;
  secondOrderApproxDirtyPrice: DecimalString;
  secondOrderApproximationError: DecimalString;
}

export interface BondScenarioAnalysisResult {
  bondId: string;
  currency: CurrencyCode;
  settlementDate: string;
  yieldToMaturity: DecimalString;
  originalDirtyPrice: DecimalString;
  originalCleanPrice: DecimalString;
  modifiedDuration: DecimalString;
  convexity: DecimalString;
  scenarios: readonly BondScenarioComparisonItem[];
  precision: PricingPrecisionMetadata;
}

export interface DemandElasticityResult {
  isModelEstimate: true;
  modelType: 'CONSTANT_ELASTICITY_DEMAND';
  disclaimer: string;
  formula: 'Q(P) = Q0 * (P / P0)^(-epsilon)';
  baselineDemand: DecimalString;
  baselinePrice: DecimalString;
  scenarioPrice: DecimalString;
  elasticity: DecimalString;
  priceRatio: DecimalString;
  estimatedDemand: DecimalString;
  demandChange: DecimalString;
  percentagePriceChange: DecimalString;
  percentageDemandChange: DecimalString;
}

export interface BenchmarkRunMetrics {
  datasetSize: number;
  iterations: number;
  syntheticBondId: string;
  elapsedMs: number;
  averageLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  operationsPerSecond: number;
  errorCount: number;
  sampleDirtyPrice: DecimalString;
  sampleSolvedYtm: DecimalString;
}

export interface BenchmarkResponse {
  engine: EngineCapabilities;
  syntheticOnly: true;
  maxAllowedIterations: number;
  availableSuites: readonly string[];
  disclaimer: string;
  lastRun: BenchmarkRunMetrics | null;
}

export interface ApiResponseMeta {
  requestId?: string;
  timestamp: string;
}

export interface ApiSuccessResponse<TData> {
  data: TData;
  meta: ApiResponseMeta;
}

export interface EngineCapabilities {
  name: string;
  version: string;
  precisionDigits: number;
  roundingMode: string;
  supportedDayCounts: readonly DayCountConvention[];
  supportedBusinessDayConventions: readonly BusinessDayConvention[];
  supportedStubConventions: readonly StubConvention[];
  supportedFrequencies: readonly CompoundingFrequency[];
}

export interface HealthStatusResponse {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  engine: EngineCapabilities;
}
