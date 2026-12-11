import { clsx } from 'clsx';
import { CheckCircle2, XCircle, Clock, MinusCircle, ShieldAlert } from 'lucide-react';

const STATUS_CONFIG = {
  YES: {
    label: 'Yes',
    classes: 'bg-success-bg text-success border-success/25',
    Icon: CheckCircle2,
  },
  NO: {
    label: 'No',
    classes: 'bg-danger-bg text-danger border-danger/25',
    Icon: XCircle,
  },
  PENDING: {
    label: 'Pending',
    classes: 'bg-warning-bg text-warning border-warning/25',
    Icon: Clock,
  },
  NOT_PROVIDED: {
    label: 'Not provided',
    classes: 'bg-surface-secondary text-ink-secondary border-line-strong',
    Icon: MinusCircle,
  },
  CLEAN: {
    label: 'Clean',
    classes: 'bg-success-bg text-success border-success/25',
    Icon: CheckCircle2,
  },
  READY: {
    label: 'Ready',
    classes: 'bg-success-bg text-success border-success/25',
    Icon: CheckCircle2,
  },
  INFECTED: {
    label: 'Quarantined',
    classes: 'bg-danger-bg text-danger border-danger/25',
    Icon: ShieldAlert,
  },
  FAILED: {
    label: 'Failed',
    classes: 'bg-danger-bg text-danger border-danger/25',
    Icon: XCircle,
  },
  SCANNING: {
    label: 'Scanning',
    classes: 'bg-warning-bg text-warning border-warning/25',
    Icon: Clock,
  },
  PROCESSING: {
    label: 'Processing',
    classes: 'bg-warning-bg text-warning border-warning/25',
    Icon: Clock,
  },
  UPLOADED: {
    label: 'Queued for scan',
    classes: 'bg-warning-bg text-warning border-warning/25',
    Icon: Clock,
  },
  DRAFT: {
    label: 'Draft',
    classes: 'bg-surface-secondary text-ink-secondary border-line-strong',
    Icon: MinusCircle,
  },
  ACTIVE: {
    label: 'Active',
    classes: 'bg-accent-subtle text-accent border-accent/25',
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
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] border text-[12px] font-normal whitespace-nowrap leading-[1.4]',
        cfg.classes,
        className
      )}
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
