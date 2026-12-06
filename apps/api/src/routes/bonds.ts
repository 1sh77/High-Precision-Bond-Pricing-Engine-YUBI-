import {
  type BondCoreInput,
  analyzeBondRisk,
  calculateBondScenarios,
  generateCashFlowSchedule,
  priceBond,
  solveYieldToMaturity,
  validateBondCoreInput,
  validateBondInstrument,
} from '@yubi/finance-core';
import { type BondSpecification, parseWithSchema } from '@yubi/shared';
import { Router } from 'express';
import { sendSuccess } from '../utils/response.js';
import {
  cashFlowsRequestSchema,
  createBondSchema,
  priceBondRequestSchema,
  riskBondRequestSchema,
  solveYieldRequestSchema,
} from '../validation/schemas.js';

interface ParsedBondCoreFields {
  bondId: string;
  faceValue: string;
  couponRate: string;
  issueDate: string;
  settlementDate: string;
  maturityDate: string;
  frequency: 1 | 2 | 4 | 12;
  dayCount: 'ACT/ACT_ISDA' | 'ACT/360' | 'ACT/365F' | '30/360_US' | '30E/360';
  redemptionValue?: string | undefined;
  currency: 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY';
  businessDayConvention: 'FOLLOWING' | 'MODIFIED_FOLLOWING' | 'PRECEDING' | 'UNADJUSTED';
  stubConvention?: 'NONE' | 'SHORT_FIRST' | 'LONG_FIRST' | 'SHORT_LAST' | 'LONG_LAST' | undefined;
  endOfMonth?: boolean | undefined;
  holidays?: string[] | undefined;
  outputDecimalPlaces?: number | undefined;
}

function toBondCoreInput(parsed: ParsedBondCoreFields): BondCoreInput {
  return {
    bondId: parsed.bondId,
    faceValue: parsed.faceValue,
    couponRate: parsed.couponRate,
    issueDate: parsed.issueDate,
    settlementDate: parsed.settlementDate,
    maturityDate: parsed.maturityDate,
    frequency: parsed.frequency,
    dayCount: parsed.dayCount,
    redemptionValue: parsed.redemptionValue ?? parsed.faceValue,
    currency: parsed.currency,
    businessDayConvention: parsed.businessDayConvention,
    ...(parsed.stubConvention !== undefined ? { stubConvention: parsed.stubConvention } : {}),
    ...(parsed.endOfMonth !== undefined ? { endOfMonth: parsed.endOfMonth } : {}),
    ...(parsed.holidays !== undefined ? { holidays: parsed.holidays } : {}),
    ...(parsed.outputDecimalPlaces !== undefined
      ? { outputDecimalPlaces: parsed.outputDecimalPlaces }
      : {}),
  };
}

export function createBondsRouter(): Router {
  const router = Router();

  router.post('/', (req, res) => {
    const parsed = parseWithSchema(createBondSchema, req.body, 'Invalid bond creation payload');
    const core = toBondCoreInput(parsed);

    if (parsed.yieldToMaturity !== undefined) {
      validateBondInstrument({
        ...core,
        yieldToMaturity: parsed.yieldToMaturity,
      });
    } else {
      validateBondCoreInput(core);
    }

    const schedule = generateCashFlowSchedule(core);

    const instrument: BondSpecification & { yieldToMaturity?: string } = {
      bondId: core.bondId,
      faceValue: String(core.faceValue),
      couponRate: String(core.couponRate),
      issueDate: core.issueDate,
      settlementDate: core.settlementDate,
      maturityDate: core.maturityDate,
      frequency: core.frequency,
      dayCount: core.dayCount,
      redemptionValue: String(core.redemptionValue),
      currency: core.currency,
      businessDayConvention: core.businessDayConvention,
      ...(core.stubConvention !== undefined ? { stubConvention: core.stubConvention } : {}),
      ...(core.endOfMonth !== undefined ? { endOfMonth: core.endOfMonth } : {}),
      ...(core.holidays !== undefined ? { holidays: core.holidays } : {}),
      ...(parsed.yieldToMaturity !== undefined ? { yieldToMaturity: parsed.yieldToMaturity } : {}),
    };

    sendSuccess(req, res, 201, {
      instrument,
      scheduleSummary: {
        isZeroCoupon: schedule.isZeroCoupon,
        stubType: schedule.stubType,
        adjustedMaturityDate: schedule.adjustedMaturityDate,
        futureCashFlowCount: schedule.cashFlows.length,
      },
    });
  });

  router.post('/cashflows', (req, res) => {
    const parsed = parseWithSchema(
      cashFlowsRequestSchema,
      req.body,
      'Invalid cash-flow schedule payload',
    );
    const core = toBondCoreInput(parsed);
    validateBondCoreInput(core);
    const schedule = generateCashFlowSchedule(core);

    sendSuccess(req, res, 200, {
      bondId: core.bondId,
      currency: core.currency,
      ...schedule,
    });
  });

  router.post('/price', (req, res) => {
    const parsed = parseWithSchema(
      priceBondRequestSchema,
      req.body,
      'Invalid bond pricing payload',
    );
    const core = toBondCoreInput(parsed);
    const result = priceBond({
      ...core,
      yieldToMaturity: parsed.yieldToMaturity,
    });

    sendSuccess(req, res, 200, result);
  });

  router.post('/yield', (req, res) => {
    const parsed = parseWithSchema(solveYieldRequestSchema, req.body, 'Invalid YTM solver payload');
    const core = toBondCoreInput(parsed);
    const result = solveYieldToMaturity({
      ...core,
      targetPrice: parsed.targetPrice,
      priceType: parsed.priceType,
      method: parsed.method,
      ...(parsed.tolerance !== undefined ? { tolerance: parsed.tolerance } : {}),
      ...(parsed.maxIterations !== undefined ? { maxIterations: parsed.maxIterations } : {}),
      ...(parsed.lowerBound !== undefined ? { lowerBound: parsed.lowerBound } : {}),
      ...(parsed.upperBound !== undefined ? { upperBound: parsed.upperBound } : {}),
      ...(parsed.initialGuess !== undefined ? { initialGuess: parsed.initialGuess } : {}),
    });

    sendSuccess(req, res, 200, result);
  });

  router.post('/risk', (req, res) => {
    const parsed = parseWithSchema(
      riskBondRequestSchema,
      req.body,
      'Invalid bond risk analytics payload',
    );
    const core = toBondCoreInput(parsed);
    const result = analyzeBondRisk({
      ...core,
      yieldToMaturity: parsed.yieldToMaturity,
      ...(parsed.shockBpsList !== undefined ? { shockBpsList: parsed.shockBpsList } : {}),
    });

    sendSuccess(req, res, 200, result);
  });

  router.post('/scenarios', (req, res) => {
    const parsed = parseWithSchema(
      riskBondRequestSchema,
      req.body,
      'Invalid bond scenario analysis payload',
    );
    const core = toBondCoreInput(parsed);
    const result = calculateBondScenarios({
      ...core,
      yieldToMaturity: parsed.yieldToMaturity,
      ...(parsed.shockBpsList !== undefined ? { shockBpsList: parsed.shockBpsList } : {}),
    });

    sendSuccess(req, res, 200, result);
  });

  return router;
}
