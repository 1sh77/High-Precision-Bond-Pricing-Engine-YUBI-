// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

describe('@yubi/web Phase 6 institutional dashboard', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const mockHealth = {
    status: 'ok',
    service: 'yubi-bond-api',
    version: '0.1.0',
    environment: 'test',
    uptimeSeconds: 12.34,
    timestamp: '2026-12-06T00:00:00.000Z',
    engine: {
      name: 'yubi-finance-core',
      version: '0.4.0',
      precisionDigits: 28,
      roundingMode: 'ROUND_HALF_EVEN',
      supportedDayCounts: ['ACT/ACT_ISDA', 'ACT/360', 'ACT/365F', '30/360_US', '30E/360'],
      supportedBusinessDayConventions: [
        'FOLLOWING',
        'MODIFIED_FOLLOWING',
        'PRECEDING',
        'UNADJUSTED',
      ],
      supportedStubConventions: ['NONE', 'SHORT_FIRST', 'LONG_FIRST', 'SHORT_LAST', 'LONG_LAST'],
      supportedFrequencies: [1, 2, 4, 12],
    },
  };

  it('renders Overview, checks /api/health, and calculates a bond through the Bond Pricing page', async () => {
    const mockPriceResponse = {
      data: {
        bondId: 'SYNTH-UST-5Y-5PCT',
        currency: 'USD',
        isZeroCoupon: false,
        settlementDate: '2025-04-15',
        dirtyPrice: '991.500000',
        cleanPrice: '979.000000',
        accruedInterest: '12.500000',
        totalFutureCoupons: '250',
        redemptionAmount: '1000',
        cashFlows: [
          {
            period: 1,
            accrualStartDate: '2025-01-15',
            accrualEndDate: '2025-07-15',
            unadjustedPaymentDate: '2025-07-15',
            paymentDate: '2025-07-15',
            type: 'COUPON',
            couponAmount: '25',
            principalAmount: '0',
            amount: '25',
            accrualFraction: '0.5',
            timeToPaymentYears: '0.25',
            discountFactor: '0.9865',
            presentValue: '24.6625',
          },
        ],
        discountFactors: ['0.9865'],
        precision: {
          precisionDigits: 28,
          roundingMode: 'ROUND_HALF_EVEN',
          intermediateRounding: false,
          outputRounding: 'FULL_PRECISION',
          compoundingConvention: 'PERIODIC_NOMINAL',
        },
      },
      meta: { requestId: 'req-1', timestamp: '2026-12-06T00:00:00.000Z' },
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/health')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockHealth), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.endsWith('/api/bonds/price')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockPriceResponse), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
    });

    render(<App />);

    expect(screen.getByRole('heading', { name: /YubiBond Engine/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/API & Core Online/i)).toBeInTheDocument();
    });

    // Navigate to Bond Pricing via primary navigation
    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    fireEvent.click(within(nav).getByRole('button', { name: /Bond Pricing/i }));
    expect(screen.getByRole('heading', { name: /Bond Pricing Valuation/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Calculate Bond Price/i }));

    await waitFor(() => {
      expect(screen.getByText(/979\.000000 USD/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/991\.500000 USD/i)).toBeInTheDocument();
    expect(screen.getByText(/12\.500000 USD/i)).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/bonds/price',
      expect.objectContaining({ method: 'POST' }),
    );

    // Navigate to Documentation
    fireEvent.click(screen.getByRole('button', { name: /Documentation/i }));
    expect(
      screen.getByRole('heading', { name: /YubiBond Engine Technical Documentation/i }),
    ).toBeInTheDocument();
  });

  it('displays error banner when API health endpoint is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Unable to reach Express API server/i)).toBeInTheDocument();
    });
  });
});
