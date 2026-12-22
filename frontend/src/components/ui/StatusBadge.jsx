import { clsx } from 'clsx';

const STATUS_CONFIG = {
  YES: {
    label: 'Yes',
    classes: 'bg-success-bg text-success',
    dot: 'bg-success',
  },
  NO: {
    label: 'No',
    classes: 'bg-danger-bg text-danger',
    dot: 'bg-danger',
  },
  PENDING: {
    label: 'Pending',
    classes: 'bg-warning-bg text-warning',
    dot: 'bg-warning',
  },
  NOT_PROVIDED: {
    label: 'Not provided',
    classes: 'bg-surface-hover dark:bg-white/[0.06] text-ink-secondary',
    dot: 'bg-ink-muted',
  },
  CLEAN: {
    label: 'Clean',
    classes: 'bg-success-bg text-success',
    dot: 'bg-success',
  },
  READY: {
    label: 'Ready',
    classes: 'bg-success-bg text-success',
    dot: 'bg-success',
  },
  INFECTED: {
    label: 'Quarantined',
    classes: 'bg-danger-bg text-danger',
    dot: 'bg-danger',
  },
  FAILED: {
    label: 'Failed',
    classes: 'bg-danger-bg text-danger',
    dot: 'bg-danger',
  },
  SCANNING: {
    label: 'Scanning',
    classes: 'bg-warning-bg text-warning',
    dot: 'bg-warning',
  },
  PROCESSING: {
    label: 'Processing',
    classes: 'bg-warning-bg text-warning',
    dot: 'bg-warning',
  },
  UPLOADED: {
    label: 'Queued for scan',
    classes: 'bg-warning-bg text-warning',
    dot: 'bg-warning',
  },
  DRAFT: {
    label: 'Draft',
    classes: 'bg-surface-hover dark:bg-white/[0.06] text-ink-secondary',
    dot: 'bg-ink-muted',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    classes: 'bg-info-bg text-info',
    dot: 'bg-info',
  },
  REVIEWED: {
    label: 'Reviewed',
    classes: 'bg-success-bg text-success',
    dot: 'bg-success',
  },
  COMPLETED: {
    label: 'Completed',
    classes: 'bg-success-bg text-success',
    dot: 'bg-success',
  },
  ACTIVE: {
    label: 'Active',
    classes: 'bg-success-bg text-success',
    dot: 'bg-success',
  },
};

export function StatusBadge({ status, labelOverride = '', className = '' }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status || 'Unknown',
    classes: 'bg-surface-hover dark:bg-white/[0.06] text-ink-secondary',
    dot: 'bg-ink-muted',
  };

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-normal whitespace-nowrap leading-[1.4]',
        cfg.classes,
        className
      )}
    >
      <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', cfg.dot)} aria-hidden="true" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}
