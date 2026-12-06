import { analyzeBondRisk, priceBond, solveYieldToMaturity } from '@yubi/finance-core';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../apps/api/src/app.js';
import { parseApiEnv } from '../apps/api/src/config/env.js';

describe('Phase 7C — Concurrent stateless execution & isolation tests', () => {
  const app = createApp(
    parseApiEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'error',
    }),
  );

  it('produces identical deterministic outputs across 40 simultaneous finance-core computations without mutable state leakage', async () => {
    const specs = Array.from({ length: 40 }, (_, index) => {
      const coupon = ((index % 9) + 1) * 0.01;
      const yieldVal = ((index % 7) + 2) * 0.01;
      const years = (index % 5) + 1;
      return {
        bondId: `CONC-${index}`,
        faceValue: String(1000 + index * 100),
        couponRate: coupon.toFixed(4),
        yieldToMaturity: yieldVal.toFixed(4),
        issueDate: '2025-01-15',
        settlementDate: '2025-04-15',
        maturityDate: `${2025 + years}-01-15`,
        frequency: ([1, 2, 4, 12] as const)[index % 4] ?? 2,
        dayCount:
          (['ACT/ACT_ISDA', 'ACT/360', 'ACT/365F', '30/360_US', '30E/360'] as const)[index % 5] ??
          '30/360_US',
        redemptionValue: String(1000 + index * 100),
        currency: 'USD' as const,
        businessDayConvention: 'MODIFIED_FOLLOWING' as const,
      };
    });

    const sequentialResults = specs.map((spec) => ({
      pricing: priceBond(spec),
      risk: analyzeBondRisk(spec),
    }));

    const concurrentResults = await Promise.all(
      specs.map((spec) =>
        Promise.resolve().then(() => {
          const pricing = priceBond(spec);
          const risk = analyzeBondRisk(spec);
          const { yieldToMaturity: _unused, ...core } = spec;
          const solved = solveYieldToMaturity({
            ...core,
            targetPrice: pricing.cleanPrice,
            priceType: 'CLEAN',
            method: 'NEWTON_RAPHSON',
            tolerance: '1e-11',
          });
          return { pricing, risk, solved };
        }),
      ),
    );

    concurrentResults.forEach((res, idx) => {
      const seq = sequentialResults[idx];
      expect(seq).toBeDefined();
      expect(res.pricing).toEqual(seq?.pricing);
      expect(res.risk).toEqual(seq?.risk);
      expect(res.solved.bondId).toBe(`CONC-${idx}`);
      expect(res.solved.converged).toBe(true);
    });
  });

  it('handles 30 simultaneous HTTP requests without cross-request leakage or failures', async () => {
    const requests = Array.from({ length: 30 }, (_, index) => {
      const bondId = `HTTP-CONC-${index}`;
      const faceValue = String(1000 + index * 50);
      const expected = priceBond({
        bondId,
        faceValue,
        couponRate: '0.05',
        yieldToMaturity: '0.06',
        issueDate: '2025-01-15',
        settlementDate: '2025-04-15',
        maturityDate: '2028-01-15',
        frequency: 2,
        dayCount: '30/360_US',
        redemptionValue: faceValue,
        currency: 'USD',
        businessDayConvention: 'MODIFIED_FOLLOWING',
      });

      return request(app)
        .post('/api/bonds/price')
        .set('x-request-id', `trace-conc-${index}`)
        .send({
          bondId,
          faceValue,
          couponRate: '0.05',
          yieldToMaturity: '0.06',
          issueDate: '2025-01-15',
          settlementDate: '2025-04-15',
          maturityDate: '2028-01-15',
          frequency: 2,
          dayCount: '30/360_US',
          redemptionValue: faceValue,
          currency: 'USD',
          businessDayConvention: 'MODIFIED_FOLLOWING',
        })
        .then((res) => ({ res, expected, index }));
    });

    const responses = await Promise.all(requests);
    for (const { res, expected, index } of responses) {
      expect(res.status).toBe(200);
      expect(res.headers['x-request-id']).toBe(`trace-conc-${index}`);
      expect(res.body.data.bondId).toBe(`HTTP-CONC-${index}`);
      expect(res.body.data.dirtyPrice).toBe(expected.dirtyPrice);
      expect(res.body.data.cleanPrice).toBe(expected.cleanPrice);
    }
  });
});
