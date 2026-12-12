import { AlertCircle, Check, Loader2 } from 'lucide-react';

/**
 * Displays subtle live draft persistence status ("Saving...", "Draft saved", or retryable error).
 */
export function DraftStatusIndicator({ saveState, saveError = '', onRetry }) {
  if (saveState === 'idle') return null;

  if (saveState === 'saving') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted tabular-nums">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-ink-secondary" />
        <span>Saving...</span>
      </span>
    );
  }

  if (saveState === 'saved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted tabular-nums">
        <Check className="w-3.5 h-3.5 text-success" />
        <span>Draft saved</span>
      </span>
    );
  }

  if (saveState === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-danger">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate max-w-[220px]" title={saveError}>
          Auto-save failed
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="underline hover:no-underline font-medium"
          >
            Retry
          </button>
        )}
      </span>
    );
  }

  return null;
}
