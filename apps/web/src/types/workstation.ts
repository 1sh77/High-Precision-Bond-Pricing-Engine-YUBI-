import type {
  BusinessDayConvention,
  CompoundingFrequency,
  CurrencyCode,
  DayCountConvention,
} from '@yubi/shared';

export type NavSectionId =
  | 'overview'
  | 'bond-pricer'
  | 'cash-flows'
  | 'yield-curve'
  | 'risk-analytics'
  | 'demand-elasticity'
  | 'benchmarking'
  | 'documentation';

export interface BondFormState {
  bondId: string;
  faceValue: string;
  couponRate: string;
  yieldToMaturity: string;
  issueDate: string;
  settlementDate: string;
  maturityDate: string;
  frequency: CompoundingFrequency;
  dayCount: DayCountConvention;
  redemptionValue: string;
  currency: CurrencyCode;
  businessDayConvention: BusinessDayConvention;
}

export const DEFAULT_BOND_FORM: BondFormState = {
  bondId: 'SYNTH-UST-5Y-5PCT',
  faceValue: '1000',
  couponRate: '0.05',
  yieldToMaturity: '0.055',
  issueDate: '2025-01-15',
  settlementDate: '2025-04-15',
  maturityDate: '2030-01-15',
  frequency: 2,
  dayCount: '30/360_US',
  redemptionValue: '1000',
  currency: 'USD',
  businessDayConvention: 'MODIFIED_FOLLOWING',
};

export interface SessionCalculationEntry {
  id: string;
  timestamp: string;
  kind: 'Pricing' | 'Cash Flows' | 'Yield Solver' | 'Risk & Scenarios' | 'Demand Model';
  bondId: string;
  summary: string;
}
