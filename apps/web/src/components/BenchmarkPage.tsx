import type { BenchmarkResponse } from '@yubi/shared';
import { Gauge, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchBenchmark } from '../services/apiClient';
import { ErrorBanner } from './ErrorBanner';

export function BenchmarkPage() {
  const [iterations, setIterations] = useState(50);
  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    void (async () => {
      try {
        const meta = await fetchBenchmark();
        setBenchmark(meta);
      } catch (err) {
        setError(err);
      }
    })();
  }, []);

  const handleRun = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchBenchmark({ run: true, iterations });
      setBenchmark(result);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const run = benchmark?.lastRun ?? null;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Gauge className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-lg font-semibold text-white">Performance Benchmarking</h2>
              <p className="text-xs text-slate-400">
                Executes a bounded in-process synthetic pricing + YTM round-trip workload on{' '}
                <code className="font-mono">GET /api/benchmark</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="bench-iters" className="text-xs font-medium text-slate-300">
              Dataset Size
            </label>
            <select
              id="bench-iters"
              value={iterations}
              disabled={isLoading}
              onChange={(e) => setIterations(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100"
            >
              {[10, 25, 50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  {n} runs
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleRun()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors"
            >
              <Play className="h-4 w-4" />
              <span>{isLoading ? 'Running…' : 'Run Benchmark'}</span>
            </button>
          </div>
        </div>
      </section>

      <ErrorBanner error={error} title="Benchmark request failed" />

      {!run ? (
        <section className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Click <span className="text-slate-200 font-medium">Run Benchmark</span> to execute a live
          backend timing run. For large offline stress runs (1,000 / 10,000 / 50,000 bonds), run{' '}
          <code className="font-mono text-indigo-300">npm run benchmark</code> in the repository.
        </section>
      ) : (
        <div className="space-y-4">
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Dataset Size</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
                {run.datasetSize}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Throughput</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
                {run.operationsPerSecond} ops/s
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Average Latency</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-sky-300 tabular-nums">
                {run.averageLatencyMs} ms
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Error Count</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
                {run.errorCount}
              </p>
            </div>
          </section>

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">P50 Latency</p>
              <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
                {run.p50LatencyMs} ms
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">P95 Latency</p>
              <p className="mt-1.5 font-mono text-xl font-bold text-amber-300 tabular-nums">
                {run.p95LatencyMs} ms
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">P99 Latency</p>
              <p className="mt-1.5 font-mono text-xl font-bold text-amber-300 tabular-nums">
                {run.p99LatencyMs} ms
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <p className="text-xs font-medium text-slate-400">Total Elapsed</p>
              <p className="mt-1.5 font-mono text-xl font-bold text-slate-200 tabular-nums">
                {run.elapsedMs} ms
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
