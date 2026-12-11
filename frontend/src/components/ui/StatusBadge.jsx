import { clsx } from 'clsx';
import { CheckCircle2, XCircle, Clock, MinusCircle, ShieldAlert } from 'lucide-react';

const STATUS_CONFIG = {
  YES: {
    label: 'Yes',
    classes: 'bg-emerald-50 text-success border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  NO: {
    label: 'No',
    classes: 'bg-red-50 text-danger border-red-200 dark:bg-red-950/40 dark:border-red-800',
    Icon: XCircle,
  },
  PENDING: {
    label: 'Pending',
    classes: 'bg-amber-50 text-warning border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
    Icon: Clock,
  },
  NOT_PROVIDED: {
    label: 'Not provided',
    classes: 'bg-surface-secondary text-ink-secondary border-line-strong',
    Icon: MinusCircle,
  },
  CLEAN: {
    label: 'Clean',
    classes: 'bg-emerald-50 text-success border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  READY: {
    label: 'Ready',
    classes: 'bg-emerald-50 text-success border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  INFECTED: {
    label: 'Quarantined',
    classes: 'bg-red-50 text-danger border-red-200 dark:bg-red-950/40 dark:border-red-800',
    Icon: ShieldAlert,
  },
  FAILED: {
    label: 'Failed',
    classes: 'bg-red-50 text-danger border-red-200 dark:bg-red-950/40 dark:border-red-800',
    Icon: XCircle,
  },
  SCANNING: {
    label: 'Scanning',
    classes: 'bg-amber-50 text-warning border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
    Icon: Clock,
  },
  PROCESSING: {
    label: 'Processing',
    classes: 'bg-amber-50 text-warning border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
    Icon: Clock,
  },
  UPLOADED: {
    label: 'Queued for scan',
    classes: 'bg-amber-50 text-warning border-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
    Icon: Clock,
  },
  DRAFT: {
    label: 'Draft',
    classes: 'bg-surface-secondary text-ink-secondary border-line-strong',
    Icon: MinusCircle,
  },
  ACTIVE: {
    label: 'Active',
    classes: 'bg-blue-50 text-accent border-blue-200 dark:bg-blue-950/40 dark:border-blue-800',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status, labelOverride = '', className = '' }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status || 'Unknown',
    classes: 'bg-surface-secondary text-ink-secondary border-line-strong',
    Icon: null,
  };
  const Icon = cfg.Icon;

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap',
        cfg.classes,
        className
      )}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
