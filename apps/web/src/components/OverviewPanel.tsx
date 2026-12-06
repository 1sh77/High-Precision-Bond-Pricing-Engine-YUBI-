import type {
  BondPricingResult,
  BondRiskAnalyticsResult,
  HealthStatusResponse,
  YtmSolveResult,
} from '@yubi/shared';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Cpu,
  Play,
  Server,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { NavSectionId, SessionCalculationEntry } from '../types/workstation';
import { formatDisplayDecimal } from '../utils/formatters';

interface OverviewPanelProps {
  health: HealthStatusResponse | null;
  status: 'loading' | 'healthy' | 'error';
  errorMessage: string | null;
  onRetry: () => void;
  sessionHistory: readonly SessionCalculationEntry[];
  latestPricing: BondPricingResult | null;
  latestYield: YtmSolveResult | null;
  latestRisk: BondRiskAnalyticsResult | null;
  isRunningSuite: boolean;
  onRunCurrentBondSuite: () => void;
  onNavigate: (section: NavSectionId) => void;
}

export function OverviewPanel({
  health,
  status,
  errorMessage,
  onRetry,
  sessionHistory,
  latestPricing,
  latestYield,
  latestRisk,
  isRunningSuite,
  onRunCurrentBondSuite,
  onNavigate,
}: OverviewPanelProps) {
  const uniqueBondsAnalyzed = new Set(sessionHistory.map((item) => item.bondId)).size;

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-md bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-300 border border-indigo-500/30">
              Deterministic Engine Active
            </span>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
              YubiBond Session Overview
            </h2>
            <p className="mt-1 text-sm text-slate-400 max-w-2xl">
              Live analytical summary across your current session. All values below are computed
              directly by <code className="font-mono text-indigo-300">@yubi/finance-core</code> via
              the Express API with zero frontend math or fabricated figures.
            </p>
          </div>
          <button
            type="button"
            disabled={isRunningSuite}
            onClick={onRunCurrentBondSuite}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors shrink-0"
          >
            <Play className="h-4 w-4" />
            <span>{isRunningSuite ? 'Running Backend Suite…' : 'Run Full Analysis on Bond'}</span>
          </button>
        </div>
      </section>

      {/* Session KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Bonds Analyzed (Session)</span>
            <Activity className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {uniqueBondsAnalyzed}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {sessionHistory.length} total backend calculation
            {sessionHistory.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Latest Pricing</span>
            <Calculator className="h-4 w-4 text-emerald-400" />
          </div>
          {latestPricing ? (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                {formatDisplayDecimal(latestPricing.cleanPrice, 4)} {latestPricing.currency}
              </p>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                Dirty {formatDisplayDecimal(latestPricing.dirtyPrice, 4)} · AI{' '}
                {formatDisplayDecimal(latestPricing.accruedInterest, 4)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-500">—</p>
              <p className="mt-1 text-xs text-slate-500">Run Bond Pricing to populate</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Latest Yield Solver</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>
          {latestYield ? (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-sky-300 tabular-nums">
                {(Number(latestYield.solvedYieldToMaturity) * 100).toFixed(4)}%
              </p>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                {latestYield.method} · {latestYield.iterations} iter
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-500">—</p>
              <p className="mt-1 text-xs text-slate-500">Run Yield Analytics to populate</p>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Latest Risk Metrics</span>
            <ShieldCheck className="h-4 w-4 text-amber-400" />
          </div>
          {latestRisk ? (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                {formatDisplayDecimal(latestRisk.modifiedDuration, 4)}y
              </p>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                DV01 {formatDisplayDecimal(latestRisk.dv01, 4)} · Conv{' '}
                {formatDisplayDecimal(latestRisk.convexity, 2)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-500">—</p>
              <p className="mt-1 text-xs text-slate-500">Run Risk Analytics to populate</p>
            </>
          )}
        </div>
      </section>

      {/* Quick Navigation */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Quick Navigation
        </h3>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {(
            [
              ['bond-pricer', 'Bond Pricing'],
              ['cash-flows', 'Cash Flows'],
              ['yield-curve', 'Yield Solver'],
              ['risk-analytics', 'Risk & Shocks'],
              ['demand-elasticity', 'Demand Model'],
              ['benchmarking', 'Benchmarking'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className="flex items-center justify-between rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-indigo-500/60 hover:text-white transition-colors"
            >
              <span>{label}</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
          ))}
        </div>
      </section>

      {/* Recent Calculations */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Recent Session Calculations
        </h3>
        {sessionHistory.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No calculations executed in this session yet. Click{' '}
            <span className="text-slate-200 font-medium">Run Full Analysis on Bond</span> or open
            any analytical module to query the backend.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Time</th>
                  <th className="py-2 pr-4 font-medium">Module</th>
                  <th className="py-2 pr-4 font-medium">Bond ID</th>
                  <th className="py-2 font-medium">Result Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {sessionHistory.slice(0, 10).map((entry) => (
                  <tr key={entry.id} className="text-slate-200">
                    <td className="py-2 pr-4 text-slate-400 whitespace-nowrap">
                      {entry.timestamp}
                    </td>
                    <td className="py-2 pr-4 text-indigo-300 whitespace-nowrap">{entry.kind}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{entry.bondId}</td>
                    <td className="py-2 text-slate-300">{entry.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Live Backend & Engine Telemetry */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-indigo-400" />
            <h3 className="text-base font-semibold text-white">
              Live Backend &amp; Finance Core Diagnostics
            </h3>
          </div>
          <code className="text-xs font-mono text-slate-400">GET /api/health</code>
        </div>

        {status === 'loading' && (
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm text-slate-300">
            Querying API health endpoint…
          </div>
        )}

        {status === 'error' && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-rose-200">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-400" />
              <div>
                <p className="font-medium text-rose-100">Unable to reach Express API server</p>
                <p className="text-rose-300 text-xs mt-0.5">
                  {errorMessage ?? 'Ensure the API server is running on port 4000.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="self-start sm:self-center rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
            >
              Retry Connection
            </button>
          </div>
        )}

        {status === 'healthy' && health !== null && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>API Service</span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-semibold text-white">
                {health.service} v{health.version}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Env: <span className="font-mono">{health.environment}</span> · Uptime:{' '}
                {health.uptimeSeconds}s
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <Cpu className="h-4 w-4 text-indigo-400" />
                <span>Precision Context</span>
              </div>
              <p className="mt-1.5 font-mono text-sm font-semibold text-white">
                {health.engine.precisionDigits} digits · {health.engine.roundingMode}
              </p>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                Core: {health.engine.name} v{health.engine.version}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <span>Supported Conventions</span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-slate-200 leading-relaxed">
                {health.engine.supportedDayCounts.join(', ')}
              </p>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                Freq: {health.engine.supportedFrequencies.join('/')}x
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
