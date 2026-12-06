import type { DemandElasticityResult } from '@yubi/shared';
import { BarChart3, Info } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { postDemandElasticity, type DemandElasticityApiInput } from '../services/apiClient';
import { formatDisplayDecimal } from '../utils/formatters';
import { ErrorBanner } from './ErrorBanner';

interface DemandElasticityPageProps {
  latestResult: DemandElasticityResult | null;
  onResult: (result: DemandElasticityResult) => void;
}

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60';

export function DemandElasticityPage({ latestResult, onResult }: DemandElasticityPageProps) {
  const [baselineDemand, setBaselineDemand] = useState('1000');
  const [baselinePrice, setBaselinePrice] = useState('100');
  const [scenarioPrice, setScenarioPrice] = useState('105');
  const [elasticity, setElasticity] = useState('1.5');
  const [curvePoints, setCurvePoints] = useState<readonly DemandElasticityResult[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const p0Num = Number(baselinePrice);
    if (!Number.isFinite(p0Num) || p0Num <= 0) {
      setClientError('Baseline price must be a strictly positive number.');
      return;
    }

    setClientError(null);
    setError(null);
    setIsSubmitting(true);

    try {
      const baseInput: DemandElasticityApiInput = {
        baselineDemand: baselineDemand.trim(),
        baselinePrice: baselinePrice.trim(),
        scenarioPrice: scenarioPrice.trim(),
        elasticity: elasticity.trim(),
      };

      const multipliers = [0.9, 0.95, 1.0, 1.05, 1.1];
      const [primary, ...curve] = await Promise.all([
        postDemandElasticity(baseInput),
        ...multipliers.map((mult) =>
          postDemandElasticity({
            ...baseInput,
            scenarioPrice: (p0Num * mult).toFixed(4),
          }),
        ),
      ]);

      onResult(primary);
      setCurvePoints(curve);
    } catch (err) {
      setError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const chartData = curvePoints.map((pt) => ({
    price: Number(formatDisplayDecimal(pt.scenarioPrice, 2)),
    estimatedDemand: Number(formatDisplayDecimal(pt.estimatedDemand, 2)),
  }));

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
        <Info className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
        <div>
          <p className="font-semibold text-amber-100">
            Theoretical Demand Model Estimate — Not Observed Market Demand
          </p>
          <p className="mt-0.5 text-amber-200/90">
            Computes <code className="font-mono">Q(P) = Q0 × (P / P0)^(-ε)</code> strictly as a
            standalone theoretical elasticity sensitivity model via{' '}
            <code className="font-mono">POST /api/demand/elasticity</code>. It does not alter
            fundamental bond valuation.
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <BarChart3 className="h-5 w-5 text-indigo-400" />
          <h2 className="text-lg font-semibold text-white">Demand Elasticity Estimator</h2>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="dem-q0" className="block text-xs font-medium text-slate-300">
                Baseline Demand (Q0)
              </label>
              <input
                id="dem-q0"
                type="text"
                inputMode="decimal"
                value={baselineDemand}
                disabled={isSubmitting}
                onChange={(e) => setBaselineDemand(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="dem-p0" className="block text-xs font-medium text-slate-300">
                Baseline Price (P0)
              </label>
              <input
                id="dem-p0"
                type="text"
                inputMode="decimal"
                value={baselinePrice}
                disabled={isSubmitting}
                onChange={(e) => setBaselinePrice(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="dem-p" className="block text-xs font-medium text-slate-300">
                Scenario Price (P)
              </label>
              <input
                id="dem-p"
                type="text"
                inputMode="decimal"
                value={scenarioPrice}
                disabled={isSubmitting}
                onChange={(e) => setScenarioPrice(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="dem-eps" className="block text-xs font-medium text-slate-300">
                Elasticity (ε ≥ 0)
              </label>
              <input
                id="dem-eps"
                type="text"
                inputMode="decimal"
                value={elasticity}
                disabled={isSubmitting}
                onChange={(e) => setElasticity(e.target.value)}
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
              {isSubmitting ? 'Estimating Demand…' : 'Estimate Demand Sensitivity'}
            </button>
          </div>
        </form>
      </section>

      <ErrorBanner error={error} title="Demand elasticity calculation failed" />

      {!latestResult ? (
        <section className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Submit baseline and scenario inputs to compute theoretical demand sensitivity.
        </section>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Estimated Demand Q(P)</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-indigo-300 tabular-nums">
                {formatDisplayDecimal(latestResult.estimatedDemand, 4)}
              </p>
              <p className="mt-1 text-xs text-amber-300">Model Estimate Only</p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Demand Change</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
                {formatDisplayDecimal(latestResult.demandChange, 4)} (
                {formatDisplayDecimal(latestResult.percentageDemandChange, 2)}%)
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Price Change</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-sky-300 tabular-nums">
                {formatDisplayDecimal(latestResult.percentagePriceChange, 2)}%
              </p>
              <p className="mt-1 text-xs font-mono text-slate-400">
                P/P0 = {formatDisplayDecimal(latestResult.priceRatio, 6)}
              </p>
            </div>
          </section>

          {chartData.length > 0 && (
            <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-4">
                Theoretical Demand Sensitivity Curve (±10% around P0)
              </h3>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="price" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        color: '#f8fafc',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="estimatedDemand"
                      name="Model Demand Q(P)"
                      stroke="#818cf8"
                      strokeWidth={2}
                      dot={{ r: 4 }}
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
