import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  BenchmarkResponse,
  BondPricingResult,
  BondRiskAnalyticsResult,
  BondScenarioAnalysisResult,
  CashFlowItem,
  DemandElasticityResult,
  HealthStatusResponse,
  StubConvention,
  TargetPriceType,
  YtmSolveResult,
  YtmSolverMethod,
} from '@yubi/shared';
import { getWebEnv } from '../config/env';
import type { BondFormState } from '../types/workstation';

export interface CashFlowScheduleApiPayload {
  bondId: string;
  currency: string;
  issueDate: string;
  settlementDate: string;
  maturityDate: string;
  adjustedMaturityDate: string;
  isZeroCoupon: boolean;
  stubType: StubConvention;
  cashFlows: readonly CashFlowItem[];
}

export interface DemandElasticityApiInput {
  baselineDemand: string;
  baselinePrice: string;
  scenarioPrice: string;
  elasticity: string;
}

export interface SolveYieldApiInput extends Omit<BondFormState, 'yieldToMaturity'> {
  targetPrice: string;
  priceType: TargetPriceType;
  method: YtmSolverMethod;
  tolerance: string;
  maxIterations: number;
}

export class ApiClientError extends Error {
  public readonly statusCode: number | undefined;
  public readonly code: string | undefined;
  public readonly issues: readonly { path: string; message: string }[];

  public constructor(
    message: string,
    statusCode?: number,
    code?: string,
    issues: readonly { path: string; message: string }[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.issues = issues;
  }
}

async function requestJson<TResponse>(path: string, options: RequestInit = {}): Promise<TResponse> {
  const { apiBaseUrl } = getWebEnv();
  const endpoint = `${apiBaseUrl}${path}`;

  const response = await fetch(endpoint, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = `API request failed with status ${response.status}`;
    let code: string | undefined;
    let issues: { path: string; message: string }[] = [];

    try {
      const errBody = (await response.json()) as Partial<ApiErrorResponse>;
      if (errBody.error) {
        message = errBody.error.message ?? message;
        code = errBody.error.code;
        const rawIssues = errBody.error.details?.['issues'];
        if (Array.isArray(rawIssues)) {
          issues = rawIssues
            .filter(
              (item): item is { path: string; message: string } =>
                typeof item === 'object' &&
                item !== null &&
                typeof (item as { path?: unknown }).path === 'string' &&
                typeof (item as { message?: unknown }).message === 'string',
            )
            .map((item) => ({ path: item.path, message: item.message }));
        }
      }
    } catch {
      // Fall back to HTTP status error when response is non-JSON.
    }

    throw new ApiClientError(message, response.status, code, issues);
  }

  return (await response.json()) as TResponse;
}

export async function fetchApiHealth(signal?: AbortSignal): Promise<HealthStatusResponse> {
  return requestJson<HealthStatusResponse>('/api/health', {
    method: 'GET',
    ...(signal !== undefined ? { signal } : {}),
  });
}

export async function postBondCashFlows(form: BondFormState): Promise<CashFlowScheduleApiPayload> {
  const { yieldToMaturity: _unused, ...payload } = form;
  const res = await requestJson<ApiSuccessResponse<CashFlowScheduleApiPayload>>(
    '/api/bonds/cashflows',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function postBondPrice(form: BondFormState): Promise<BondPricingResult> {
  const res = await requestJson<ApiSuccessResponse<BondPricingResult>>('/api/bonds/price', {
    method: 'POST',
    body: JSON.stringify(form),
  });
  return res.data;
}

export async function postSolveYield(input: SolveYieldApiInput): Promise<YtmSolveResult> {
  const res = await requestJson<ApiSuccessResponse<YtmSolveResult>>('/api/bonds/yield', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.data;
}

export async function postBondRisk(form: BondFormState): Promise<BondRiskAnalyticsResult> {
  const res = await requestJson<ApiSuccessResponse<BondRiskAnalyticsResult>>('/api/bonds/risk', {
    method: 'POST',
    body: JSON.stringify(form),
  });
  return res.data;
}

export async function postBondScenarios(form: BondFormState): Promise<BondScenarioAnalysisResult> {
  const res = await requestJson<ApiSuccessResponse<BondScenarioAnalysisResult>>(
    '/api/bonds/scenarios',
    {
      method: 'POST',
      body: JSON.stringify(form),
    },
  );
  return res.data;
}

export async function postDemandElasticity(
  input: DemandElasticityApiInput,
): Promise<DemandElasticityResult> {
  const res = await requestJson<ApiSuccessResponse<DemandElasticityResult>>(
    '/api/demand/elasticity',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.data;
}

export async function fetchBenchmark(
  options: { run?: boolean; iterations?: number } = {},
): Promise<BenchmarkResponse> {
  const params = new URLSearchParams();
  if (options.run) {
    params.set('run', 'true');
    if (options.iterations !== undefined) {
      params.set('iterations', String(options.iterations));
    }
  }
  const query = params.toString();
  const path = query.length > 0 ? `/api/benchmark?${query}` : '/api/benchmark';
  const res = await requestJson<ApiSuccessResponse<BenchmarkResponse>>(path, {
    method: 'GET',
  });
  return res.data;
}
