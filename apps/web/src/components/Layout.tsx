import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  CalendarRange,
  Gauge,
  Menu,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { NavSectionId } from '../types/workstation';

interface NavItem {
  id: NavSectionId;
  label: string;
  tag: string;
  icon: typeof Activity;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', label: 'Overview', tag: 'Session', icon: Activity },
  { id: 'bond-pricer', label: 'Bond Pricing', tag: 'PV / AI', icon: Calculator },
  { id: 'cash-flows', label: 'Cash Flow Analysis', tag: 'Schedule', icon: CalendarRange },
  { id: 'yield-curve', label: 'Yield Analytics', tag: 'YTM', icon: TrendingUp },
  { id: 'risk-analytics', label: 'Risk Analytics', tag: 'DV01 / C', icon: ShieldCheck },
  { id: 'demand-elasticity', label: 'Demand Elasticity', tag: 'Model', icon: BarChart3 },
  { id: 'benchmarking', label: 'Benchmarking', tag: 'Perf', icon: Gauge },
  { id: 'documentation', label: 'Documentation', tag: 'Specs', icon: BookOpen },
];

interface AppLayoutProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  apiStatus: 'loading' | 'healthy' | 'error';
  onRefreshHealth: () => void;
  children: ReactNode;
}

export function AppLayout({
  activeSection,
  onSelectSection,
  apiStatus,
  onRefreshHealth,
  children,
}: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const statusBadge = {
    loading: {
      dot: 'bg-amber-400',
      text: 'Checking API…',
      border: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    },
    healthy: {
      dot: 'bg-emerald-400',
      text: 'API & Core Online',
      border: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    },
    error: {
      dot: 'bg-rose-400',
      text: 'API Unreachable',
      border: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    },
  }[apiStatus];

  const handleSelect = (id: NavSectionId) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-slate-900/95 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 font-mono text-sm font-bold text-white shadow-sm">
              YB
            </span>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">YubiBond Engine</h1>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Fixed-Income Desk
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close sidebar"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                    isActive ? 'bg-indigo-500/30 text-indigo-200' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {item.tag}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-1">
          <p className="font-medium text-slate-200">28-Digit Decimal.js Core</p>
          <p>All pricing, YTM, and risk calculations execute exclusively on the Express backend.</p>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-semibold text-white">
                YubiBond Engine — Deterministic Fixed-Income Pricing &amp; Risk Analytics
              </p>
              <p className="text-xs text-slate-400">
                Institutional valuation, yield solver, duration/convexity, and scenario workbench
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${statusBadge.border}`}
            >
              <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
              <span>{statusBadge.text}</span>
            </div>
            <button
              type="button"
              onClick={onRefreshHealth}
              aria-label="Refresh API health"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
