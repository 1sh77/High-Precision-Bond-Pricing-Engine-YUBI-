import type { BondRiskAnalyticsResult, BondScenarioAnalysisResult } from '@yubi/shared';
import { ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BondFormState } from '../types/workstation';
import { formatDisplayDecimal, validateBondFormInputs } from '../utils/formatters';
import { BondFormFields } from './BondFormFields';
import { ErrorBanner } from './ErrorBanner';

interface RiskAnalyticsPageProps {
  form: BondFormState;
  onChangeForm: (next: BondFormState) => void;
  risk: BondRiskAnalyticsResult | null;
  scenarios: BondScenarioAnalysisResult | null;
  onAnalyzeRisk: () => Promise<void>;
  isSubmitting: boolean;
  error: unknown;
}

export function RiskAnalyticsPage({
  form,
  onChangeForm,
  risk,
  scenarios,
  onAnalyzeRisk,
  isSubmitting,
  error,
}: RiskAnalyticsPageProps) {
  const [clientError, setClientError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    const msg = validateBondFormInputs(form, { requireYield: true });
    if (msg) {
      setClientError(msg);
      return;
    }
    setClientError(null);
    void onAnalyzeRisk();
  };

  const chartData =
    scenarios?.scenarios.map((s) => ({
      shock: `${s.shockBps > 0 ? '+' : ''}${s.shockBps} bps`,
      exactChange: Number(s.absoluteDirtyPriceChange),
      firstOrderApprox: Number(s.firstOrderApproxPriceChange),
      secondOrderApprox: Number(s.secondOrderApproxPriceChange),
    })) ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <ShieldCheck className="h-5 w-5 text-amber-400" />
          <div>
            <h2 className="text-lg font-semibold text-white">Risk &amp; Scenario Analytics</h2>
            <p className="text-xs text-slate-400">
              Computes Macaulay/Modified duration, finite-difference DV01, convexity, and exact vs.
              Taylor shock approximations via <code className="font-mono">/api/bonds/risk</code> and{' '}
              <code className="font-mono">/api/bonds/scenarios</code>.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <BondFormFields
            form={form}
            onChange={onChangeForm}
            disabled={isSubmitting}
            includeYield
            idPrefix="risk"
          />

          {clientError && (
            <p role="alert" className="text-xs text-rose-300 font-medium">
              {clientError}
            </p>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Analyzing Risk…' : 'Compute Risk & Scenarios'}
            </button>
          </div>
        </form>
      </section>

      <ErrorBanner error={error} title="Risk analytics failed" />

      {!risk || !scenarios ? (
        <section className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Run risk analytics above to view duration, DV01, convexity, and shock-scenario
          comparisons.
        </section>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Macaulay Duration</p>
              <p
                title={risk.macaulayDuration}
                className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums"
              >
                {formatDisplayDecimal(risk.macaulayDuration, 6)} yrs
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Modified Duration</p>
              <p
                title={risk.modifiedDuration}
                className="mt-1.5 font-mono text-2xl font-bold text-amber-300 tabular-nums"
              >
                {formatDisplayDecimal(risk.modifiedDuration, 6)} yrs
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">DV01 (+1 bp drop)</p>
              <p
                title={risk.dv01}
                className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums"
              >
                {formatDisplayDecimal(risk.dv01, 6)} {risk.currency}
              </p>
              <p className="mt-1 text-xs font-mono text-slate-400">
                Signed +1bp: {formatDisplayDecimal(risk.priceChangeForPlus1Bp, 6)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Convexity</p>
              <p
                title={risk.convexity}
                className="mt-1.5 font-mono text-2xl font-bold text-sky-300 tabular-nums"
              >
                {formatDisplayDecimal(risk.convexity, 6)}
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-4">
              Exact Repricing vs. Duration &amp; Convexity Approximations
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="shock" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      color: '#f8fafc',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="exactChange" name="Exact Price Δ" fill="#34d399" />
                  <Bar dataKey="firstOrderApprox" name="1st-Order (Dur)" fill="#f59e0b" />
                  <Bar dataKey="secondOrderApprox" name="2nd-Order (Dur+Conv)" fill="#38bdf8" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-3">
              Yield Shock Scenario Matrix
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Shock</th>
                    <th className="py-2 pr-3 font-medium text-right">Shocked YTM</th>
                    <th className="py-2 pr-3 font-medium text-right">Exact Dirty</th>
                    <th className="py-2 pr-3 font-medium text-right">Exact Δ</th>
                    <th className="py-2 pr-3 font-medium text-right">Exact Δ%</th>
                    <th className="py-2 pr-3 font-medium text-right">1st-Order Δ</th>
                    <th className="py-2 pr-3 font-medium text-right">2nd-Order Δ</th>
                    <th className="py-2 font-medium text-right">2nd-Order Err</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {scenarios.scenarios.map((s) => (
                    <tr key={s.shockBps} className="text-slate-200">
                      <td className="py-2 pr-3 font-semibold">
                        {s.shockBps > 0 ? `+${s.shockBps}` : s.shockBps} bps
                      </td>
                      <td className="py-2 pr-3 text-right">
                        {(Number(s.shockedYield) * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 pr-3 text-right">
                        {formatDisplayDecimal(s.repricedDirtyPrice, 4)}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right ${
                          Number(s.absoluteDirtyPriceChange) >= 0
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {formatDisplayDecimal(s.absoluteDirtyPriceChange, 4)}
                      </td>
                      <td className="py-2 pr-3 text-right">
                        {formatDisplayDecimal(s.percentageDirtyPriceChange, 4)}%
                      </td>
                      <td className="py-2 pr-3 text-right text-amber-300">
                        {formatDisplayDecimal(s.firstOrderApproxPriceChange, 4)}
                      </td>
                      <td className="py-2 pr-3 text-right text-sky-300">
                        {formatDisplayDecimal(s.secondOrderApproxPriceChange, 4)}
                      </td>
                      <td className="py-2 text-right text-slate-400">
                        {formatDisplayDecimal(s.secondOrderApproximationError, 6)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
