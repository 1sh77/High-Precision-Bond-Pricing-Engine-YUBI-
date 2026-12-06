import {
  TARGET_PRICE_TYPES,
  YTM_SOLVER_METHODS,
  type BondPricingResult,
  type BondScenarioAnalysisResult,
  type TargetPriceType,
  type YtmSolveResult,
  type YtmSolverMethod,
} from '@yubi/shared';
import { TrendingUp } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SolveYieldApiInput } from '../services/apiClient';
import type { BondFormState } from '../types/workstation';
import { formatDisplayDecimal, validateBondFormInputs } from '../utils/formatters';
import { BondFormFields } from './BondFormFields';
import { ErrorBanner } from './ErrorBanner';

interface YieldAnalyticsPageProps {
  form: BondFormState;
  onChangeForm: (next: BondFormState) => void;
  latestPricing: BondPricingResult | null;
  result: YtmSolveResult | null;
  scenarios: BondScenarioAnalysisResult | null;
  onSolveYield: (input: SolveYieldApiInput) => Promise<void>;
  isSubmitting: boolean;
  error: unknown;
}

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60';

export function YieldAnalyticsPage({
  form,
  onChangeForm,
  latestPricing,
  result,
  scenarios,
  onSolveYield,
  isSubmitting,
  error,
}: YieldAnalyticsPageProps) {
  const [targetPrice, setTargetPrice] = useState('985.00');
  const [priceType, setPriceType] = useState<TargetPriceType>('CLEAN');
  const [method, setMethod] = useState<YtmSolverMethod>('NEWTON_RAPHSON');
  const [tolerance, setTolerance] = useState('1e-12');
  const [maxIterations, setMaxIterations] = useState('100');
  const [clientError, setClientError] = useState<string | null>(null);

  const handleUseLatestPrice = () => {
    if (!latestPricing) return;
    setTargetPrice(priceType === 'CLEAN' ? latestPricing.cleanPrice : latestPricing.dirtyPrice);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const bondErr = validateBondFormInputs(form, { requireYield: false });
    if (bondErr) {
      setClientError(bondErr);
      return;
    }

    const parsedMaxIter = Number(maxIterations);
    if (!Number.isInteger(parsedMaxIter) || parsedMaxIter < 1 || parsedMaxIter > 10_000) {
      setClientError('Max iterations must be an integer between 1 and 10000.');
      return;
    }

    if (targetPrice.trim().length === 0 || Number.isNaN(Number(targetPrice))) {
      setClientError('Target price must be a valid decimal number.');
      return;
    }

    setClientError(null);
    const { yieldToMaturity: _unused, ...core } = form;
    void onSolveYield({
      ...core,
      targetPrice: targetPrice.trim(),
      priceType,
      method,
      tolerance: tolerance.trim(),
      maxIterations: parsedMaxIter,
    });
  };

  const chartData =
    scenarios?.scenarios.map((s) => ({
      yieldPct: Number((Number(s.shockedYield) * 100).toFixed(4)),
      dirtyPrice: Number(s.repricedDirtyPrice),
      cleanPrice: Number(s.repricedCleanPrice),
    })) ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-lg font-semibold text-white">Yield-to-Maturity Solver</h2>
              <p className="text-xs text-slate-400">
                Solves YTM via <code className="font-mono">POST /api/bonds/yield</code> and plots
                price-yield sensitivity from <code className="font-mono">/api/bonds/scenarios</code>
                .
              </p>
            </div>
          </div>

          {latestPricing && (
            <button
              type="button"
              onClick={handleUseLatestPrice}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:border-indigo-500/60"
            >
              Use Latest {priceType === 'CLEAN' ? 'Clean' : 'Dirty'} Price
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <BondFormFields
            form={form}
            onChange={onChangeForm}
            disabled={isSubmitting}
            includeYield={false}
            idPrefix="ytm"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-3 border-t border-slate-800">
            <div>
              <label
                htmlFor="ytm-target-price"
                className="block text-xs font-medium text-slate-300"
              >
                Target Price
              </label>
              <input
                id="ytm-target-price"
                type="text"
                inputMode="decimal"
                value={targetPrice}
                disabled={isSubmitting}
                onChange={(e) => setTargetPrice(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="ytm-price-type" className="block text-xs font-medium text-slate-300">
                Target Price Type
              </label>
              <select
                id="ytm-price-type"
                value={priceType}
                disabled={isSubmitting}
                onChange={(e) => setPriceType(e.target.value as TargetPriceType)}
                className={INPUT_CLASS}
              >
                {TARGET_PRICE_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ytm-method" className="block text-xs font-medium text-slate-300">
                Solver Method
              </label>
              <select
                id="ytm-method"
                value={method}
                disabled={isSubmitting}
                onChange={(e) => setMethod(e.target.value as YtmSolverMethod)}
                className={INPUT_CLASS}
              >
                {YTM_SOLVER_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ytm-tolerance" className="block text-xs font-medium text-slate-300">
                Tolerance
              </label>
              <input
                id="ytm-tolerance"
                type="text"
                value={tolerance}
                disabled={isSubmitting}
                onChange={(e) => setTolerance(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="ytm-max-iter" className="block text-xs font-medium text-slate-300">
                Max Iterations
              </label>
              <input
                id="ytm-max-iter"
                type="number"
                min={1}
                max={10000}
                value={maxIterations}
                disabled={isSubmitting}
                onChange={(e) => setMaxIterations(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {clientError && (
            <p role="alert" className="text-xs text-rose-300 font-medium">
              {clientError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Solving YTM…' : 'Solve Yield to Maturity'}
            </button>
          </div>
        </form>
      </section>

      <ErrorBanner error={error} title="YTM solver failed" />

      {!result ? (
        <section className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Enter a target price and run the YTM solver to inspect convergence and price-yield
          sensitivity.
        </section>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Solved YTM</p>
              <p
                title={result.solvedYieldToMaturity}
                className="mt-1.5 font-mono text-2xl font-bold text-sky-300 tabular-nums"
              >
                {(Number(result.solvedYieldToMaturity) * 100).toFixed(6)}%
              </p>
              <p className="mt-1 text-xs font-mono text-slate-400">
                {formatDisplayDecimal(result.solvedYieldToMaturity, 10)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Solver &amp; Iterations</p>
              <p className="mt-1.5 font-mono text-lg font-bold text-white">
                {result.method} · {result.iterations} iter
              </p>
              <p className="mt-1 text-xs font-mono text-emerald-300">
                Converged: {result.converged ? 'YES' : 'NO'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Final Repricing Error</p>
              <p
                title={result.finalPricingError}
                className="mt-1.5 font-mono text-lg font-bold text-emerald-300 tabular-nums"
              >
                {result.finalPricingError}
              </p>
              <p className="mt-1 text-xs font-mono text-slate-400">Tolerance: {result.tolerance}</p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Repriced Verification</p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-white tabular-nums">
                Clean: {formatDisplayDecimal(result.repricedCleanPrice, 6)}
              </p>
              <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
                Dirty: {formatDisplayDecimal(result.repricedDirtyPrice, 6)} · Bracket [
                {result.bracketUsed.lowerBound}, {result.bracketUsed.upperBound}]
              </p>
            </div>
          </section>

          {chartData.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-4">
                Yield Sensitivity Curve Around Solved YTM
              </h3>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="yieldPct" stroke="#94a3b8" tick={{ fontSize: 11 }} unit="%" />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        color: '#f8fafc',
                      }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="dirtyPrice"
                      name="Dirty Price"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="cleanPrice"
                      name="Clean Price"
                      stroke="#34d399"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
