import type {
  BondPricingResult,
  BondRiskAnalyticsResult,
  BondScenarioAnalysisResult,
  DemandElasticityResult,
  HealthStatusResponse,
  YtmSolveResult,
} from '@yubi/shared';
import { useCallback, useEffect, useState } from 'react';
import { BenchmarkPage } from './components/BenchmarkPage';
import { BondPricingPage } from './components/BondPricingPage';
import { CashFlowPage } from './components/CashFlowPage';
import { DemandElasticityPage } from './components/DemandElasticityPage';
import { DocumentationPage } from './components/DocumentationPage';
import { AppLayout } from './components/Layout';
import { OverviewPanel } from './components/OverviewPanel';
import { RiskAnalyticsPage } from './components/RiskAnalyticsPage';
import { YieldAnalyticsPage } from './components/YieldAnalyticsPage';
import {
  type CashFlowScheduleApiPayload,
  type SolveYieldApiInput,
  fetchApiHealth,
  postBondCashFlows,
  postBondPrice,
  postBondRisk,
  postBondScenarios,
  postSolveYield,
} from './services/apiClient';
import {
  type BondFormState,
  DEFAULT_BOND_FORM,
  type NavSectionId,
  type SessionCalculationEntry,
} from './types/workstation';
import { formatDisplayDecimal } from './utils/formatters';

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [health, setHealth] = useState<HealthStatusResponse | null>(null);
  const [apiStatus, setApiStatus] = useState<'loading' | 'healthy' | 'error'>('loading');
  const [healthError, setHealthError] = useState<string | null>(null);

  const [bondForm, setBondForm] = useState<BondFormState>(DEFAULT_BOND_FORM);
  const [sessionHistory, setSessionHistory] = useState<SessionCalculationEntry[]>([]);

  const [latestPricing, setLatestPricing] = useState<BondPricingResult | null>(null);
  const [latestCashFlows, setLatestCashFlows] = useState<CashFlowScheduleApiPayload | null>(null);
  const [latestYield, setLatestYield] = useState<YtmSolveResult | null>(null);
  const [yieldScenarios, setYieldScenarios] = useState<BondScenarioAnalysisResult | null>(null);
  const [latestRisk, setLatestRisk] = useState<BondRiskAnalyticsResult | null>(null);
  const [latestScenarios, setLatestScenarios] = useState<BondScenarioAnalysisResult | null>(null);
  const [latestDemand, setLatestDemand] = useState<DemandElasticityResult | null>(null);

  const [isPricingBusy, setIsPricingBusy] = useState(false);
  const [pricingError, setPricingError] = useState<unknown>(null);

  const [isCashFlowBusy, setIsCashFlowBusy] = useState(false);
  const [cashFlowError, setCashFlowError] = useState<unknown>(null);

  const [isYieldBusy, setIsYieldBusy] = useState(false);
  const [yieldError, setYieldError] = useState<unknown>(null);

  const [isRiskBusy, setIsRiskBusy] = useState(false);
  const [riskError, setRiskError] = useState<unknown>(null);

  const [isSuiteBusy, setIsSuiteBusy] = useState(false);

  const appendHistory = useCallback(
    (kind: SessionCalculationEntry['kind'], bondId: string, summary: string) => {
      const entry: SessionCalculationEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toLocaleTimeString(),
        kind,
        bondId,
        summary,
      };
      setSessionHistory((prev) => [entry, ...prev].slice(0, 30));
    },
    [],
  );

  const loadHealth = useCallback(async (signal?: AbortSignal) => {
    setApiStatus('loading');
    setHealthError(null);
    try {
      const data = await fetchApiHealth(signal);
      setHealth(data);
      setApiStatus('healthy');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setHealth(null);
      setApiStatus('error');
      setHealthError(error instanceof Error ? error.message : 'Unexpected network error');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadHealth(controller.signal);
    return () => controller.abort();
  }, [loadHealth]);

  const handleRefreshHealth = useCallback(() => {
    void loadHealth();
  }, [loadHealth]);

  const handlePriceBond = useCallback(async () => {
    if (isPricingBusy) return;
    setIsPricingBusy(true);
    setPricingError(null);
    try {
      const priced = await postBondPrice(bondForm);
      setLatestPricing(priced);
      appendHistory(
        'Pricing',
        priced.bondId,
        `Clean ${formatDisplayDecimal(priced.cleanPrice, 4)} / Dirty ${formatDisplayDecimal(priced.dirtyPrice, 4)} ${priced.currency}`,
      );
    } catch (error) {
      setPricingError(error);
    } finally {
      setIsPricingBusy(false);
    }
  }, [appendHistory, bondForm, isPricingBusy]);

  const handleGenerateCashFlows = useCallback(async () => {
    if (isCashFlowBusy) return;
    setIsCashFlowBusy(true);
    setCashFlowError(null);
    try {
      const schedule = await postBondCashFlows(bondForm);
      setLatestCashFlows(schedule);
      appendHistory(
        'Cash Flows',
        schedule.bondId,
        `${schedule.cashFlows.length} future flows (Stub: ${schedule.stubType})`,
      );
    } catch (error) {
      setCashFlowError(error);
    } finally {
      setIsCashFlowBusy(false);
    }
  }, [appendHistory, bondForm, isCashFlowBusy]);

  const handleSolveYield = useCallback(
    async (input: SolveYieldApiInput) => {
      if (isYieldBusy) return;
      setIsYieldBusy(true);
      setYieldError(null);
      try {
        const solved = await postSolveYield(input);
        setLatestYield(solved);
        appendHistory(
          'Yield Solver',
          solved.bondId,
          `YTM ${(Number(solved.solvedYieldToMaturity) * 100).toFixed(4)}% (${solved.method}, ${solved.iterations} iter)`,
        );

        const scenarioCurve = await postBondScenarios({
          ...bondForm,
          yieldToMaturity: solved.solvedYieldToMaturity,
        });
        setYieldScenarios(scenarioCurve);
      } catch (error) {
        setYieldError(error);
      } finally {
        setIsYieldBusy(false);
      }
    },
    [appendHistory, bondForm, isYieldBusy],
  );

  const handleAnalyzeRisk = useCallback(async () => {
    if (isRiskBusy) return;
    setIsRiskBusy(true);
    setRiskError(null);
    try {
      const [risk, scenarios] = await Promise.all([
        postBondRisk(bondForm),
        postBondScenarios(bondForm),
      ]);
      setLatestRisk(risk);
      setLatestScenarios(scenarios);
      appendHistory(
        'Risk & Scenarios',
        risk.bondId,
        `ModDur ${formatDisplayDecimal(risk.modifiedDuration, 4)}y · DV01 ${formatDisplayDecimal(risk.dv01, 4)} · Conv ${formatDisplayDecimal(risk.convexity, 2)}`,
      );
    } catch (error) {
      setRiskError(error);
    } finally {
      setIsRiskBusy(false);
    }
  }, [appendHistory, bondForm, isRiskBusy]);

  const handleRunCurrentBondSuite = useCallback(async () => {
    if (isSuiteBusy) return;
    setIsSuiteBusy(true);
    try {
      const [priced, schedule, risk, scenarios] = await Promise.all([
        postBondPrice(bondForm),
        postBondCashFlows(bondForm),
        postBondRisk(bondForm),
        postBondScenarios(bondForm),
      ]);
      setLatestPricing(priced);
      setLatestCashFlows(schedule);
      setLatestRisk(risk);
      setLatestScenarios(scenarios);

      const solved = await postSolveYield({
        bondId: bondForm.bondId,
        faceValue: bondForm.faceValue,
        couponRate: bondForm.couponRate,
        issueDate: bondForm.issueDate,
        settlementDate: bondForm.settlementDate,
        maturityDate: bondForm.maturityDate,
        frequency: bondForm.frequency,
        dayCount: bondForm.dayCount,
        redemptionValue: bondForm.redemptionValue,
        currency: bondForm.currency,
        businessDayConvention: bondForm.businessDayConvention,
        targetPrice: priced.cleanPrice,
        priceType: 'CLEAN',
        method: 'NEWTON_RAPHSON',
        tolerance: '1e-12',
        maxIterations: 100,
      });
      setLatestYield(solved);
      setYieldScenarios(scenarios);

      appendHistory(
        'Pricing',
        priced.bondId,
        `Clean ${formatDisplayDecimal(priced.cleanPrice, 4)} ${priced.currency}`,
      );
      appendHistory(
        'Yield Solver',
        solved.bondId,
        `YTM ${(Number(solved.solvedYieldToMaturity) * 100).toFixed(4)}%`,
      );
      appendHistory(
        'Risk & Scenarios',
        risk.bondId,
        `ModDur ${formatDisplayDecimal(risk.modifiedDuration, 4)}y · DV01 ${formatDisplayDecimal(risk.dv01, 4)}`,
      );
    } catch (error) {
      setPricingError(error);
    } finally {
      setIsSuiteBusy(false);
    }
  }, [appendHistory, bondForm, isSuiteBusy]);

  const handleDemandResult = useCallback(
    (result: DemandElasticityResult) => {
      setLatestDemand(result);
      appendHistory(
        'Demand Model',
        'DEMAND-MODEL',
        `Est. Q(P) ${formatDisplayDecimal(result.estimatedDemand, 2)} at P=${result.scenarioPrice}`,
      );
    },
    [appendHistory],
  );

  return (
    <AppLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      apiStatus={apiStatus}
      onRefreshHealth={handleRefreshHealth}
    >
      {activeSection === 'overview' && (
        <OverviewPanel
          health={health}
          status={apiStatus}
          errorMessage={healthError}
          onRetry={handleRefreshHealth}
          sessionHistory={sessionHistory}
          latestPricing={latestPricing}
          latestYield={latestYield}
          latestRisk={latestRisk}
          isRunningSuite={isSuiteBusy}
          onRunCurrentBondSuite={() => void handleRunCurrentBondSuite()}
          onNavigate={setActiveSection}
        />
      )}

      {activeSection === 'bond-pricer' && (
        <BondPricingPage
          form={bondForm}
          onChangeForm={setBondForm}
          result={latestPricing}
          onPriceBond={handlePriceBond}
          isSubmitting={isPricingBusy}
          error={pricingError}
        />
      )}

      {activeSection === 'cash-flows' && (
        <CashFlowPage
          form={bondForm}
          onChangeForm={setBondForm}
          result={latestCashFlows}
          onGenerateCashFlows={handleGenerateCashFlows}
          isSubmitting={isCashFlowBusy}
          error={cashFlowError}
        />
      )}

      {activeSection === 'yield-curve' && (
        <YieldAnalyticsPage
          form={bondForm}
          onChangeForm={setBondForm}
          latestPricing={latestPricing}
          result={latestYield}
          scenarios={yieldScenarios}
          onSolveYield={handleSolveYield}
          isSubmitting={isYieldBusy}
          error={yieldError}
        />
      )}

      {activeSection === 'risk-analytics' && (
        <RiskAnalyticsPage
          form={bondForm}
          onChangeForm={setBondForm}
          risk={latestRisk}
          scenarios={latestScenarios}
          onAnalyzeRisk={handleAnalyzeRisk}
          isSubmitting={isRiskBusy}
          error={riskError}
        />
      )}

      {activeSection === 'demand-elasticity' && (
        <DemandElasticityPage latestResult={latestDemand} onResult={handleDemandResult} />
      )}

      {activeSection === 'benchmarking' && <BenchmarkPage />}

      {activeSection === 'documentation' && <DocumentationPage />}
    </AppLayout>
  );
}

export default App;
