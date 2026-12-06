import {
  BUSINESS_DAY_CONVENTIONS,
  COMPOUNDING_FREQUENCIES,
  DAY_COUNT_CONVENTIONS,
  STUB_CONVENTIONS,
  type EngineCapabilities,
} from '@yubi/shared';
import { FINANCE_PRECISION_DIGITS, FINANCE_ROUNDING_LABEL } from '../precision/decimalContext.js';

/**
 * Runtime capabilities exposed by the finance-core package.
 * Used by API health diagnostics and UI system telemetry.
 */
export const ENGINE_CAPABILITIES: EngineCapabilities = {
  name: 'yubi-finance-core',
  version: '0.4.0',
  precisionDigits: FINANCE_PRECISION_DIGITS,
  roundingMode: FINANCE_ROUNDING_LABEL,
  supportedDayCounts: DAY_COUNT_CONVENTIONS,
  supportedBusinessDayConventions: BUSINESS_DAY_CONVENTIONS,
  supportedStubConventions: STUB_CONVENTIONS,
  supportedFrequencies: COMPOUNDING_FREQUENCIES,
};
