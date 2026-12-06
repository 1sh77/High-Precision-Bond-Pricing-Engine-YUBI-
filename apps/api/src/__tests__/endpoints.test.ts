import { priceBond, toFinanceDecimal } from '@yubi/finance-core';
import { ErrorCode } from '@yubi/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseApiEnv } from '../config/env.js';

describe('@yubi/api Phase 5 REST integration suite', () => {
  const testEnv = parseApiEnv({
    NODE_ENV: 'test',
    PORT: '4000',
    HOST: '127.0.0.1',
    CORS_ORIGIN: 'http://localhost:5173',
    LOG_LEVEL: 'error',
  });
  const app = createApp(testEnv);

  const syntheticBond = {
    bondId: 'SYNTH-API-2Y-6PCT',
    faceValue: '1000',
    couponRate: '0.06',
    yieldToMaturity: '0.0725',
    issueDate: '2025-01-15',
    settlementDate: '2025-04-15',
    maturityDate: '2027-01-15',
    frequency: 2 as const,
    dayCount: '30/360_US' as const,
    redemptionValue: '1000',
    currency: 'USD' as const,
    businessDayConvention: 'UNADJUSTED' as const,
  };

  it('POST /api/bonds validates and returns a normalized bond instrument statelessly', async () => {
    const res = await request(app).post('/api/bonds').send(syntheticBond);

    expect(res.status).toBe(201);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.data.instrument).toMatchObject({
      bondId: 'SYNTH-API-2Y-6PCT',
      faceValue: '1000',
      couponRate: '0.06',
      currency: 'USD',
    });
    expect(res.body.data.scheduleSummary).toMatchObject({
      isZeroCoupon: false,
      futureCashFlowCount: 4,
    });
  });

  it('POST /api/bonds/cashflows returns chronological cash-flow schedules', async () => {
    const { yieldToMaturity: _unused, ...scheduleInput } = syntheticBond;
    const res = await request(app).post('/api/bonds/cashflows').send(scheduleInput);

    expect(res.status).toBe(200);
    expect(res.body.data.isZeroCoupon).toBe(false);
    expect(res.body.data.cashFlows).toHaveLength(4);
    expect(res.body.data.cashFlows[3].type).toBe('COUPON_AND_PRINCIPAL');

    // Zero-coupon verification
    const zcbRes = await request(app)
      .post('/api/bonds/cashflows')
      .send({ ...scheduleInput, couponRate: '0' });
    expect(zcbRes.status).toBe(200);
    expect(zcbRes.body.data.isZeroCoupon).toBe(true);
    expect(zcbRes.body.data.cashFlows).toHaveLength(1);
    expect(zcbRes.body.data.cashFlows[0].type).toBe('PRINCIPAL');
  });

  it('POST /api/bonds/price matches finance-core outputs directly', async () => {
    const expected = priceBond(syntheticBond);
    const res = await request(app).post('/api/bonds/price').send(syntheticBond);

    expect(res.status).toBe(200);
    expect(res.body.data.dirtyPrice).toBe(expected.dirtyPrice);
    expect(res.body.data.cleanPrice).toBe(expected.cleanPrice);
    expect(res.body.data.accruedInterest).toBe(expected.accruedInterest);
    expect(res.body.data.currency).toBe('USD');
    expect(res.body.data.precision.precisionDigits).toBe(28);
  });

  it('POST /api/bonds/yield solves YTM from priced clean price via Newton-Raphson and Bisection', async () => {
    const priceRes = await request(app).post('/api/bonds/price').send(syntheticBond);
    expect(priceRes.status).toBe(200);
    const targetCleanPrice = priceRes.body.data.cleanPrice as string;

    const { yieldToMaturity: _unused, ...baseBond } = syntheticBond;

    const newtonRes = await request(app)
      .post('/api/bonds/yield')
      .send({
        ...baseBond,
        targetPrice: targetCleanPrice,
        priceType: 'CLEAN',
        method: 'NEWTON_RAPHSON',
        tolerance: '1e-12',
      });

    expect(newtonRes.status).toBe(200);
    expect(newtonRes.body.data.converged).toBe(true);
    expect(newtonRes.body.data.method).toBe('NEWTON_RAPHSON');
    expect(
      toFinanceDecimal(newtonRes.body.data.solvedYieldToMaturity).minus('0.0725').abs().lt('1e-12'),
    ).toBe(true);
    expect(toFinanceDecimal(newtonRes.body.data.finalPricingError).abs().lte('1e-12')).toBe(true);

    const bisectionRes = await request(app)
      .post('/api/bonds/yield')
      .send({
        ...baseBond,
        targetPrice: targetCleanPrice,
        priceType: 'CLEAN',
        method: 'BISECTION',
        tolerance: '1e-10',
      });

    expect(bisectionRes.status).toBe(200);
    expect(bisectionRes.body.data.converged).toBe(true);
    expect(bisectionRes.body.data.method).toBe('BISECTION');
  });

  it('POST /api/bonds/risk returns Macaulay duration, Modified duration, DV01, and convexity', async () => {
    const res = await request(app).post('/api/bonds/risk').send(syntheticBond);

    expect(res.status).toBe(200);
    expect(toFinanceDecimal(res.body.data.macaulayDuration).gt(1)).toBe(true);
    expect(toFinanceDecimal(res.body.data.modifiedDuration).gt(1)).toBe(true);
    expect(toFinanceDecimal(res.body.data.dv01).gt(0)).toBe(true);
    expect(toFinanceDecimal(res.body.data.convexity).gt(0)).toBe(true);
  });

  it('POST /api/bonds/scenarios returns exact and Taylor-approximate repricing across shocks', async () => {
    const res = await request(app).post('/api/bonds/scenarios').send(syntheticBond);

    expect(res.status).toBe(200);
    expect(res.body.data.scenarios).toHaveLength(6);
    expect(res.body.data.scenarios.map((s: { shockBps: number }) => s.shockBps)).toEqual([
      -100, -50, -25, 25, 50, 100,
    ]);

    for (const scenario of res.body.data.scenarios) {
      expect(scenario).toHaveProperty('repricedDirtyPrice');
      expect(scenario).toHaveProperty('firstOrderApproxDirtyPrice');
      expect(scenario).toHaveProperty('secondOrderApproxDirtyPrice');
      expect(scenario).toHaveProperty('secondOrderApproximationError');
    }
  });

  it('POST /api/demand/elasticity computes constant-elasticity model estimate with disclaimer', async () => {
    const res = await request(app).post('/api/demand/elasticity').send({
      baselineDemand: '1000',
      baselinePrice: '100',
      scenarioPrice: '110',
      elasticity: '1.5',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.isModelEstimate).toBe(true);
    expect(res.body.data.modelType).toBe('CONSTANT_ELASTICITY_DEMAND');
    expect(res.body.data.disclaimer).toContain('not observed market demand');
    expect(toFinanceDecimal(res.body.data.estimatedDemand).lt('1000')).toBe(true);
  });

  it('GET /api/benchmark returns metadata by default and executes bounded benchmark when run=true', async () => {
    const metaRes = await request(app).get('/api/benchmark');
    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.syntheticOnly).toBe(true);
    expect(metaRes.body.data.lastRun).toBeNull();

    const runRes = await request(app).get('/api/benchmark?run=true&iterations=5');
    expect(runRes.status).toBe(200);
    expect(runRes.body.data.lastRun.iterations).toBe(5);
    expect(runRes.body.data.lastRun.datasetSize).toBe(5);
    expect(runRes.body.data.lastRun.errorCount).toBe(0);
    expect(runRes.body.data.lastRun.elapsedMs).toBeGreaterThan(0);
    expect(runRes.body.data.lastRun.averageLatencyMs).toBeGreaterThanOrEqual(0);
    expect(runRes.body.data.lastRun.p50LatencyMs).toBeGreaterThanOrEqual(0);
    expect(runRes.body.data.lastRun.p95LatencyMs).toBeGreaterThanOrEqual(0);
    expect(runRes.body.data.lastRun.p99LatencyMs).toBeGreaterThanOrEqual(0);
    expect(runRes.body.data.lastRun.operationsPerSecond).toBeGreaterThan(0);

    const invalidRunRes = await request(app).get('/api/benchmark?run=true&iterations=999');
    expect(invalidRunRes.status).toBe(400);
    expect(invalidRunRes.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
  });

  it('rejects invalid numeric strings, silent coercion attempts, bad dates, and domain errors', async () => {
    // Non-numeric string
    const badDecimal = await request(app)
      .post('/api/bonds/price')
      .send({ ...syntheticBond, faceValue: '1000abc' });
    expect(badDecimal.status).toBe(400);
    expect(badDecimal.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);

    // Empty string / boolean coercion attempt
    const emptyDecimal = await request(app)
      .post('/api/bonds/price')
      .send({ ...syntheticBond, couponRate: '' });
    expect(emptyDecimal.status).toBe(400);

    const boolDecimal = await request(app)
      .post('/api/bonds/price')
      .send({ ...syntheticBond, couponRate: true });
    expect(boolDecimal.status).toBe(400);

    // Nonexistent calendar date -> 422 FINANCE_DOMAIN_ERROR
    const badDate = await request(app)
      .post('/api/bonds/price')
      .send({ ...syntheticBond, issueDate: '2025-02-29' });
    expect(badDate.status).toBe(422);
    expect(badDate.body.error.code).toBe(ErrorCode.FINANCE_DOMAIN_ERROR);

    // Invalid compounding denominator (1 + y/m <= 0) -> 422
    const badYield = await request(app)
      .post('/api/bonds/price')
      .send({ ...syntheticBond, yieldToMaturity: '-2' });
    expect(badYield.status).toBe(422);
    expect(badYield.body.error.code).toBe(ErrorCode.FINANCE_DOMAIN_ERROR);

    // Shock pushing denominator <= 0 -> 422
    const badShock = await request(app)
      .post('/api/bonds/scenarios')
      .send({ ...syntheticBond, yieldToMaturity: '-1.995' });
    expect(badShock.status).toBe(422);

    // Negative demand elasticity -> 422
    const badElasticity = await request(app).post('/api/demand/elasticity').send({
      baselineDemand: '1000',
      baselinePrice: '100',
      scenarioPrice: '105',
      elasticity: '-1',
    });
    expect(badElasticity.status).toBe(422);
  });

  it('handles malformed JSON safely and omits stack traces in production mode', async () => {
    const prodApp = createApp(
      parseApiEnv({
        NODE_ENV: 'production',
        LOG_LEVEL: 'error',
      }),
    );

    const malformedRes = await request(prodApp)
      .post('/api/bonds/price')
      .set('Content-Type', 'application/json')
      .send('{ "faceValue": ');

    expect(malformedRes.status).toBe(400);
    expect(malformedRes.body.error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(malformedRes.body.error).not.toHaveProperty('stack');
  });
});
