import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button.jsx';

export function Pagination({ page, totalPages, total, limit, onPageChange }) {
  if (!total || total <= 0) return null;
  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4">
      <p className="text-[13px] text-ink-secondary tabular-nums">
        Showing <span className="font-bold text-ink-primary">{start}</span> to{' '}
        <span className="font-bold text-ink-primary">{end}</span> of{' '}
        <span className="font-bold text-ink-primary">{total}</span> records
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
          Previous
        </Button>
        <span className="text-[13px] text-ink-secondary px-2 tabular-nums">
          Page {page} of {Math.max(1, totalPages)}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  );
}
