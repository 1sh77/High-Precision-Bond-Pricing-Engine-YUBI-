import { CalendarRange } from 'lucide-react';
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
import type { CashFlowScheduleApiPayload } from '../services/apiClient';
import type { BondFormState } from '../types/workstation';
import { formatDisplayDecimal, validateBondFormInputs } from '../utils/formatters';
import { BondFormFields } from './BondFormFields';
import { ErrorBanner } from './ErrorBanner';

interface CashFlowPageProps {
  form: BondFormState;
  onChangeForm: (next: BondFormState) => void;
  result: CashFlowScheduleApiPayload | null;
  onGenerateCashFlows: () => Promise<void>;
  isSubmitting: boolean;
  error: unknown;
}

export function CashFlowPage({
  form,
  onChangeForm,
  result,
  onGenerateCashFlows,
  isSubmitting,
  error,
}: CashFlowPageProps) {
  const [clientError, setClientError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    const msg = validateBondFormInputs(form, { requireYield: false });
    if (msg) {
      setClientError(msg);
      return;
    }
    setClientError(null);
    void onGenerateCashFlows();
  };

  const chartData =
    result?.cashFlows.map((cf) => ({
      paymentDate: cf.paymentDate,
      coupon: Number(cf.couponAmount),
      principal: Number(cf.principalAmount),
    })) ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <CalendarRange className="h-5 w-5 text-indigo-400" />
          <div>
            <h2 className="text-lg font-semibold text-white">Cash Flow Schedule Analysis</h2>
            <p className="text-xs text-slate-400">
              Generates unadjusted accrual boundaries and business-day adjusted cash flows via{' '}
              <code className="font-mono">POST /api/bonds/cashflows</code>.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <BondFormFields
            form={form}
            onChange={onChangeForm}
            disabled={isSubmitting}
            includeYield={false}
            idPrefix="cf"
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
              {isSubmitting ? 'Generating Schedule…' : 'Generate Cash Flows'}
            </button>
          </div>
        </form>
      </section>

      <ErrorBanner error={error} title="Cash-flow generation failed" />

      {!result ? (
        <section className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Generate a schedule above to inspect coupon dates, principal repayment, and cash-flow
          distribution.
        </section>
      ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Coupon vs. Principal Cash Flows ({result.currency})
              </h3>
              <span className="text-xs font-mono text-slate-400">
                Stub: {result.stubType} · Adjusted Maturity: {result.adjustedMaturityDate}
              </span>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="paymentDate" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      color: '#f8fafc',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="coupon" name="Coupon" stackId="cf" fill="#38bdf8" />
                  <Bar dataKey="principal" name="Principal" stackId="cf" fill="#6366f1" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-3">
              Chronological Cash-Flow Schedule ({result.cashFlows.length} flows)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Accrual Start</th>
                    <th className="py-2 pr-3 font-medium">Accrual End</th>
                    <th className="py-2 pr-3 font-medium">Unadjusted</th>
                    <th className="py-2 pr-3 font-medium">Payment Date</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 font-medium text-right">Coupon</th>
                    <th className="py-2 pr-3 font-medium text-right">Principal</th>
                    <th className="py-2 pr-3 font-medium text-right">Total</th>
                    <th className="py-2 font-medium text-right">DCF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {result.cashFlows.map((cf) => (
                    <tr key={cf.period} className="text-slate-200">
                      <td className="py-2 pr-3 text-slate-400">{cf.period}</td>
                      <td className="py-2 pr-3">{cf.accrualStartDate}</td>
                      <td className="py-2 pr-3">{cf.accrualEndDate}</td>
                      <td className="py-2 pr-3 text-slate-400">{cf.unadjustedPaymentDate}</td>
                      <td className="py-2 pr-3 text-emerald-300">{cf.paymentDate}</td>
                      <td className="py-2 pr-3 text-indigo-300">{cf.type}</td>
                      <td className="py-2 pr-3 text-right">
                        {formatDisplayDecimal(cf.couponAmount, 4)}
                      </td>
                      <td className="py-2 pr-3 text-right">
                        {formatDisplayDecimal(cf.principalAmount, 4)}
                      </td>
                      <td className="py-2 pr-3 text-right font-semibold text-white">
                        {formatDisplayDecimal(cf.amount, 4)}
                      </td>
                      <td className="py-2 text-right text-slate-400">
                        {formatDisplayDecimal(cf.accrualFraction, 6)}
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
