import type { BondPricingResult } from '@yubi/shared';
import { Calculator } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { BondFormState } from '../types/workstation';
import { formatDisplayDecimal, validateBondFormInputs } from '../utils/formatters';
import { BondFormFields } from './BondFormFields';
import { ErrorBanner } from './ErrorBanner';

interface BondPricingPageProps {
  form: BondFormState;
  onChangeForm: (next: BondFormState) => void;
  result: BondPricingResult | null;
  onPriceBond: () => Promise<void>;
  isSubmitting: boolean;
  error: unknown;
}

export function BondPricingPage({
  form,
  onChangeForm,
  result,
  onPriceBond,
  isSubmitting,
  error,
}: BondPricingPageProps) {
  const [clientError, setClientError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const validationMsg = validateBondFormInputs(form, { requireYield: true });
    if (validationMsg) {
      setClientError(validationMsg);
      return;
    }
    setClientError(null);
    void onPriceBond();
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <Calculator className="h-5 w-5 text-indigo-400" />
          <div>
            <h2 className="text-lg font-semibold text-white">Bond Pricing Valuation</h2>
            <p className="text-xs text-slate-400">
              Computes dirty price, clean price, accrued interest, discount factors, and cash-flow
              present values via <code className="font-mono">POST /api/bonds/price</code>.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <BondFormFields
            form={form}
            onChange={onChangeForm}
            disabled={isSubmitting}
            includeYield
            idPrefix="price"
          />

          {clientError && (
            <p role="alert" className="text-xs text-rose-300 font-medium">
              {clientError}
            </p>
          )}

          <div className="flex items-center justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Calculating Price…' : 'Calculate Bond Price'}
            </button>
          </div>
        </form>
      </section>

      <ErrorBanner error={error} title="Pricing calculation failed" />

      {!result ? (
        <section className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Submit the bond parameters above to price the instrument on the backend.
        </section>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Clean Price</p>
              <p
                title={result.cleanPrice}
                className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums"
              >
                {formatDisplayDecimal(result.cleanPrice, 6)} {result.currency}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Dirty Price</p>
              <p
                title={result.dirtyPrice}
                className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums"
              >
                {formatDisplayDecimal(result.dirtyPrice, 6)} {result.currency}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Accrued Interest</p>
              <p
                title={result.accruedInterest}
                className="mt-1.5 font-mono text-2xl font-bold text-sky-300 tabular-nums"
              >
                {formatDisplayDecimal(result.accruedInterest, 6)} {result.currency}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Precision Policy</p>
              <p className="mt-1.5 font-mono text-sm font-semibold text-indigo-300">
                {result.precision.precisionDigits} digits · {result.precision.roundingMode}
              </p>
              <p className="mt-1 text-xs text-slate-400 font-mono">
                {result.precision.compoundingConvention}
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-3">
              Discounted Cash-Flow Breakdown ({result.cashFlows.length} periods)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Payment Date</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 font-medium text-right">t (yrs)</th>
                    <th className="py-2 pr-3 font-medium text-right">Total CF</th>
                    <th className="py-2 pr-3 font-medium text-right">Discount Factor</th>
                    <th className="py-2 font-medium text-right">Present Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                  {result.cashFlows.map((cf) => (
                    <tr key={cf.period} className="text-slate-200">
                      <td className="py-2 pr-3 text-slate-400">{cf.period}</td>
                      <td className="py-2 pr-3">{cf.paymentDate}</td>
                      <td className="py-2 pr-3 text-indigo-300">{cf.type}</td>
                      <td className="py-2 pr-3 text-right">
                        {formatDisplayDecimal(cf.timeToPaymentYears, 6)}
                      </td>
                      <td className="py-2 pr-3 text-right">{formatDisplayDecimal(cf.amount, 4)}</td>
                      <td className="py-2 pr-3 text-right text-slate-400">
                        {formatDisplayDecimal(cf.discountFactor, 6)}
                      </td>
                      <td className="py-2 text-right text-emerald-300">
                        {formatDisplayDecimal(cf.presentValue, 6)}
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
