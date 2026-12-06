import {
  BUSINESS_DAY_CONVENTIONS,
  CURRENCY_CODES,
  DAY_COUNT_CONVENTIONS,
  STUB_CONVENTIONS,
  TARGET_PRICE_TYPES,
  YTM_SOLVER_METHODS,
} from '@yubi/shared';
import { z } from 'zod';

const STRICT_DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const ISO_DATE_FORMAT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates decimal strings or finite numbers without silent coercion
 * (rejects empty strings, booleans, NaN, Infinity, commas, or trailing text).
 */
export function strictDecimalSchema(fieldLabel: string) {
  return z
    .union([z.string(), z.number()])
    .superRefine((value, ctx) => {
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${fieldLabel} must be a finite numeric value`,
          });
        }
        return;
      }

      const trimmed = value.trim();
      if (trimmed.length === 0 || !STRICT_DECIMAL_PATTERN.test(trimmed)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${fieldLabel} must be a valid decimal numeric string`,
        });
      }
    })
    .transform((value) => (typeof value === 'number' ? String(value) : value.trim()));
}

const isoDateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_FORMAT_PATTERN, 'Date must be formatted as YYYY-MM-DD');

const frequencySchema = z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(12)]);

const dayCountSchema = z.enum(DAY_COUNT_CONVENTIONS);
const businessDayConventionSchema = z.enum(BUSINESS_DAY_CONVENTIONS);
const stubConventionSchema = z.enum(STUB_CONVENTIONS);
const currencySchema = z.enum(CURRENCY_CODES);

const baseBondCoreFields = {
  faceValue: strictDecimalSchema('faceValue'),
  couponRate: strictDecimalSchema('couponRate'),
  issueDate: isoDateStringSchema,
  settlementDate: isoDateStringSchema,
  maturityDate: isoDateStringSchema,
  frequency: frequencySchema,
  dayCount: dayCountSchema,
  redemptionValue: strictDecimalSchema('redemptionValue').optional(),
  currency: currencySchema.default('USD'),
  businessDayConvention: businessDayConventionSchema.default('FOLLOWING'),
  stubConvention: stubConventionSchema.optional(),
  endOfMonth: z.boolean().optional(),
  holidays: z.array(isoDateStringSchema).max(500).optional(),
  outputDecimalPlaces: z.number().int().min(0).max(18).optional(),
};

export const createBondSchema = z
  .object({
    bondId: z.string().trim().min(1, 'bondId is required').max(128),
    ...baseBondCoreFields,
    yieldToMaturity: strictDecimalSchema('yieldToMaturity').optional(),
  })
  .strict();

export const cashFlowsRequestSchema = z
  .object({
    bondId: z.string().trim().min(1).max(128).default('BOND-CASHFLOW'),
    ...baseBondCoreFields,
  })
  .strict();

export const priceBondRequestSchema = z
  .object({
    bondId: z.string().trim().min(1).max(128).default('BOND-PRICE'),
    ...baseBondCoreFields,
    yieldToMaturity: strictDecimalSchema('yieldToMaturity'),
  })
  .strict();

export const solveYieldRequestSchema = z
  .object({
    bondId: z.string().trim().min(1).max(128).default('BOND-YTM'),
    ...baseBondCoreFields,
    targetPrice: strictDecimalSchema('targetPrice'),
    priceType: z.enum(TARGET_PRICE_TYPES).default('CLEAN'),
    method: z.enum(YTM_SOLVER_METHODS).default('NEWTON_RAPHSON'),
    tolerance: strictDecimalSchema('tolerance').optional(),
    maxIterations: z.number().int().min(1).max(10_000).optional(),
    lowerBound: strictDecimalSchema('lowerBound').optional(),
    upperBound: strictDecimalSchema('upperBound').optional(),
    initialGuess: strictDecimalSchema('initialGuess').optional(),
  })
  .strict();

export const riskBondRequestSchema = z
  .object({
    bondId: z.string().trim().min(1).max(128).default('BOND-RISK'),
    ...baseBondCoreFields,
    yieldToMaturity: strictDecimalSchema('yieldToMaturity'),
    shockBpsList: z.array(z.number().finite().min(-5000).max(5000)).min(1).max(25).optional(),
  })
  .strict();

export const demandElasticityRequestSchema = z
  .object({
    baselineDemand: strictDecimalSchema('baselineDemand'),
    baselinePrice: strictDecimalSchema('baselinePrice'),
    scenarioPrice: strictDecimalSchema('scenarioPrice'),
    elasticity: strictDecimalSchema('elasticity'),
  })
  .strict();

export const benchmarkQuerySchema = z
  .object({
    run: z.enum(['true', 'false']).optional(),
    iterations: z
      .string()
      .trim()
      .regex(/^\d+$/, 'iterations must be a positive integer')
      .transform((val) => Number(val))
      .refine((val) => Number.isInteger(val) && val >= 1 && val <= 200, {
        message: 'iterations must be an integer between 1 and 200',
      })
      .optional(),
  })
  .strict();
