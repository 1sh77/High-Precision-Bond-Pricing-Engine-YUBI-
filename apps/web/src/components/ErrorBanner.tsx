import { AlertCircle } from 'lucide-react';
import { ApiClientError } from '../services/apiClient';

interface ErrorBannerProps {
  error: unknown;
  title?: string;
}

export function ErrorBanner({ error, title = 'Request failed' }: ErrorBannerProps) {
  if (!error) {
    return null;
  }

  const message = error instanceof Error ? error.message : 'An unexpected error occurred';
  const code = error instanceof ApiClientError ? error.code : undefined;
  const issues = error instanceof ApiClientError ? error.issues : [];

  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-4 text-sm text-rose-200"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-rose-100">
            {title}
            {code ? <span className="ml-2 font-mono text-xs text-rose-300">[{code}]</span> : null}
          </p>
          <p className="text-rose-200/90">{message}</p>
          {issues.length > 0 && (
            <ul className="mt-1.5 list-disc list-inside text-xs text-rose-300 space-y-0.5">
              {issues.map((issue) => (
                <li key={`${issue.path}-${issue.message}`}>
                  <code className="font-mono">{issue.path}</code>: {issue.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
