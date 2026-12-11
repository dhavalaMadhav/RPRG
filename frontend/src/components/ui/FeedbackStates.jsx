import { AlertCircle, FolderOpen } from 'lucide-react';
import { Button } from './Button.jsx';

export function EmptyState({ icon: Icon = FolderOpen, title, description, action = null }) {
  return (
    <div className="bg-surface border border-line rounded-xl p-10 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded-xl bg-surface-secondary border border-line flex items-center justify-center text-ink-muted mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
      {description && <p className="text-sm text-ink-secondary max-w-md mt-1">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Unable to load records', message, onRetry = null }) {
  return (
    <div className="bg-surface border border-danger/30 rounded-xl p-8 text-center flex flex-col items-center">
      <AlertCircle className="w-7 h-7 text-danger mb-2" />
      <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
      {message && <p className="text-sm text-ink-secondary mt-1 max-w-md">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 5 }) {
  return (
    <div className="bg-surface border border-line rounded-xl p-4 space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 bg-surface-secondary rounded-lg w-full" />
      ))}
    </div>
  );
}
