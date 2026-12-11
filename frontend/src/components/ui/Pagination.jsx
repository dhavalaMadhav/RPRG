import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button.jsx';

export function Pagination({ page, totalPages, total, limit, onPageChange }) {
  if (!total || total <= 0) return null;
  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3">
      <p className="text-[13px] text-ink-muted tabular-nums">
        Showing <span className="font-medium text-ink-secondary">{start}</span>–
        <span className="font-medium text-ink-secondary">{end}</span> of{' '}
        <span className="font-medium text-ink-secondary">{total}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          className="border border-line"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
          Previous
        </Button>
        <span className="text-[13px] text-ink-muted px-2.5 tabular-nums">
          {page} / {Math.max(1, totalPages)}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="border border-line"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  );
}
