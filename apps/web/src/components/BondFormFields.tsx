import {
  BUSINESS_DAY_CONVENTIONS,
  COMPOUNDING_FREQUENCIES,
  CURRENCY_CODES,
  DAY_COUNT_CONVENTIONS,
  type BusinessDayConvention,
  type CompoundingFrequency,
  type CurrencyCode,
  type DayCountConvention,
} from '@yubi/shared';
import type { BondFormState } from '../types/workstation';

interface BondFormFieldsProps {
  form: BondFormState;
  onChange: (next: BondFormState) => void;
  disabled?: boolean;
  includeYield?: boolean;
  idPrefix: string;
}

const FREQUENCY_LABELS: Record<CompoundingFrequency, string> = {
  1: 'Annual (1x)',
  2: 'Semiannual (2x)',
  4: 'Quarterly (4x)',
  12: 'Monthly (12x)',
};

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60';

export function BondFormFields({
  form,
  onChange,
  disabled = false,
  includeYield = true,
  idPrefix,
}: BondFormFieldsProps) {
  const update = <K extends keyof BondFormState>(key: K, value: BondFormState[K]) => {
    onChange({ ...form, [key]: value });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div>
        <label htmlFor={`${idPrefix}-bondId`} className="block text-xs font-medium text-slate-300">
          Bond ID
        </label>
        <input
          id={`${idPrefix}-bondId`}
          type="text"
          value={form.bondId}
          disabled={disabled}
          onChange={(e) => update('bondId', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-faceValue`}
          className="block text-xs font-medium text-slate-300"
        >
          Face Value
        </label>
        <input
          id={`${idPrefix}-faceValue`}
          type="text"
          inputMode="decimal"
          value={form.faceValue}
          disabled={disabled}
          onChange={(e) => update('faceValue', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-couponRate`}
          className="block text-xs font-medium text-slate-300"
        >
          Coupon Rate (decimal, 0.05 = 5%)
        </label>
        <input
          id={`${idPrefix}-couponRate`}
          type="text"
          inputMode="decimal"
          value={form.couponRate}
          disabled={disabled}
          onChange={(e) => update('couponRate', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      {includeYield && (
        <div>
          <label htmlFor={`${idPrefix}-ytm`} className="block text-xs font-medium text-slate-300">
            Yield to Maturity (decimal)
          </label>
          <input
            id={`${idPrefix}-ytm`}
            type="text"
            inputMode="decimal"
            value={form.yieldToMaturity}
            disabled={disabled}
            onChange={(e) => update('yieldToMaturity', e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      )}

      <div>
        <label
          htmlFor={`${idPrefix}-issueDate`}
          className="block text-xs font-medium text-slate-300"
        >
          Issue Date
        </label>
        <input
          id={`${idPrefix}-issueDate`}
          type="date"
          value={form.issueDate}
          disabled={disabled}
          onChange={(e) => update('issueDate', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-settlementDate`}
          className="block text-xs font-medium text-slate-300"
        >
          Settlement Date
        </label>
        <input
          id={`${idPrefix}-settlementDate`}
          type="date"
          value={form.settlementDate}
          disabled={disabled}
          onChange={(e) => update('settlementDate', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-maturityDate`}
          className="block text-xs font-medium text-slate-300"
        >
          Maturity Date
        </label>
        <input
          id={`${idPrefix}-maturityDate`}
          type="date"
          value={form.maturityDate}
          disabled={disabled}
          onChange={(e) => update('maturityDate', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-redemptionValue`}
          className="block text-xs font-medium text-slate-300"
        >
          Redemption Value
        </label>
        <input
          id={`${idPrefix}-redemptionValue`}
          type="text"
          inputMode="decimal"
          value={form.redemptionValue}
          disabled={disabled}
          onChange={(e) => update('redemptionValue', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-frequency`}
          className="block text-xs font-medium text-slate-300"
        >
          Coupon Frequency
        </label>
        <select
          id={`${idPrefix}-frequency`}
          value={form.frequency}
          disabled={disabled}
          onChange={(e) => update('frequency', Number(e.target.value) as CompoundingFrequency)}
          className={INPUT_CLASS}
        >
          {COMPOUNDING_FREQUENCIES.map((freq) => (
            <option key={freq} value={freq}>
              {FREQUENCY_LABELS[freq]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-dayCount`}
          className="block text-xs font-medium text-slate-300"
        >
          Day-Count Convention
        </label>
        <select
          id={`${idPrefix}-dayCount`}
          value={form.dayCount}
          disabled={disabled}
          onChange={(e) => update('dayCount', e.target.value as DayCountConvention)}
          className={INPUT_CLASS}
        >
          {DAY_COUNT_CONVENTIONS.map((dc) => (
            <option key={dc} value={dc}>
              {dc}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-currency`}
          className="block text-xs font-medium text-slate-300"
        >
          Currency
        </label>
        <select
          id={`${idPrefix}-currency`}
          value={form.currency}
          disabled={disabled}
          onChange={(e) => update('currency', e.target.value as CurrencyCode)}
          className={INPUT_CLASS}
        >
          {CURRENCY_CODES.map((ccy) => (
            <option key={ccy} value={ccy}>
              {ccy}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-bdc`} className="block text-xs font-medium text-slate-300">
          Business-Day Convention
        </label>
        <select
          id={`${idPrefix}-bdc`}
          value={form.businessDayConvention}
          disabled={disabled}
          onChange={(e) => update('businessDayConvention', e.target.value as BusinessDayConvention)}
          className={INPUT_CLASS}
        >
          {BUSINESS_DAY_CONVENTIONS.map((bdc) => (
            <option key={bdc} value={bdc}>
              {bdc}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
