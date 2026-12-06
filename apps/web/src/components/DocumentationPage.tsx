import { BookOpen } from 'lucide-react';

const DOC_SECTIONS = [
  {
    title: '1. Project Overview & Architecture',
    body: 'YubiBond Engine separates arbitrary-precision fixed-income calculations (@yubi/finance-core) from canonical types/errors (@yubi/shared), the stateless Express REST gateway (@yubi/api), and the React analytics workstation (@yubi/web).',
  },
  {
    title: '2. Pricing Methodology & Compounding Assumptions',
    body: 'Bonds are priced using periodic nominal yield compounding matching the coupon frequency m: P_dirty = sum_i [ CF_i / (1 + y/m)^(m * t_i) ], where t_i is the exact year fraction from settlementDate to the adjusted paymentDate under the chosen day-count convention. Clean price equals dirty price minus accrued interest.',
  },
  {
    title: '3. Day-Count & Business-Day Conventions',
    body: 'Supports ACT/ACT_ISDA (year-boundary weighted), ACT/360, ACT/365F, 30/360_US (SIA/US bond basis with February EOM rules), and 30E/360 (Eurobond basis). Payment dates adjust via FOLLOWING, MODIFIED_FOLLOWING, PRECEDING, or UNADJUSTED while accrual boundaries remain unadjusted.',
  },
  {
    title: '4. Numerical YTM Solvers',
    body: 'Supports Bisection and safeguarded Newton-Raphson root finding on f(y) = P_dirty(y) - targetDirtyPrice = 0, maintaining a proven bracket at every iteration and falling back to bisection whenever Newton steps outside the bracket. Converged roots are verified by repricing.',
  },
  {
    title: '5. Risk & Sensitivity Formulas',
    body: 'Macaulay duration is the PV-weighted average time to cash flows; Modified duration is D_mac / (1 + y/m); Convexity is the exact second derivative divided by P_dirty; DV01 uses central finite-difference repricing across +/- 1 bp; Scenarios compare exact repricing with 1st-order and 2nd-order Taylor approximations.',
  },
  {
    title: '6. Decimal Precision & Rounding Policy',
    body: 'All calculations use an isolated Decimal.clone({ precision: 28, rounding: ROUND_HALF_EVEN }) context with zero intermediate rounding. JSON boundaries pass decimal-encoded strings to prevent IEEE-754 binary drift.',
  },
  {
    title: '7. REST API Endpoints',
    body: 'GET /api/health, POST /api/bonds, POST /api/bonds/cashflows, POST /api/bonds/price, POST /api/bonds/yield, POST /api/bonds/risk, POST /api/bonds/scenarios, POST /api/demand/elasticity, and GET /api/benchmark.',
  },
  {
    title: '8. Known Limitations',
    body: 'Supports fixed-rate bullet and zero-coupon bonds only (floating-rate, amortizing, inflation-linked, and callable OAS instruments are unsupported). ACT/ACT ICMA and continuous compounding are deferred. Demand elasticity is a standalone theoretical model and never alters bond valuation.',
  },
] as const;

export function DocumentationPage() {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-5 w-5 text-indigo-400" />
          <div>
            <h2 className="text-lg font-semibold text-white">
              YubiBond Engine Technical Documentation
            </h2>
            <p className="text-xs text-slate-400">
              Mathematical specifications, conventions, API contract, and scope boundaries.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DOC_SECTIONS.map((sec) => (
          <section
            key={sec.title}
            className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-2"
          >
            <h3 className="text-sm font-semibold text-indigo-300">{sec.title}</h3>
            <p className="text-xs text-slate-300 leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
