import { AlertCircle, FolderOpen } from 'lucide-react';
import { Button } from './Button.jsx';

export function EmptyState({ icon: Icon = FolderOpen, title, description, action = null }) {
  return (
    <div className="bg-surface border border-line rounded-[8px] p-10 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 rounded-[8px] bg-surface-secondary border border-line flex items-center justify-center text-ink-muted mb-3">
        <Icon className="w-5 h-5" strokeWidth={1.75} />
      </div>
      <h3 className="text-[17px] font-bold text-ink-primary">{title}</h3>
      {description && (
        <p className="text-[14px] text-ink-secondary max-w-md mt-1.5">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Unable to load records', message, onRetry = null }) {
  return (
    <div className="bg-surface border border-danger/30 rounded-[8px] p-8 text-center flex flex-col items-center">
      <AlertCircle className="w-7 h-7 text-danger mb-2" strokeWidth={1.75} />
      <h3 className="text-[17px] font-bold text-ink-primary">{title}</h3>
      {message && <p className="text-[14px] text-ink-secondary mt-1.5 max-w-md">{message}</p>}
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
    <div className="bg-surface border border-line rounded-[8px] p-4 space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 bg-surface-secondary rounded-[6px] w-full" />
      ))}
    </div>
  );
}
