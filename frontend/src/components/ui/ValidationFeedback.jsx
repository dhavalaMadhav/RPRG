import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { clsx } from 'clsx';

/**
 * Renders subtle, understated inline validation feedback (green check, amber warning, red error).
 */
export function ValidationFeedback({ severity = 'none', message = '', className = '' }) {
  if (!message || severity === 'none') return null;

  const config = {
    success: {
      icon: CheckCircle2,
      textClass: 'text-success',
    },
    warning: {
      icon: AlertTriangle,
      textClass: 'text-warning',
    },
    error: {
      icon: AlertCircle,
      textClass: 'text-danger',
    },
  }[severity];

  if (!config) return null;
  const Icon = config.icon;

  return (
    <p className={clsx('mt-1 flex items-start gap-1.5 text-[12px] leading-[1.35]', config.textClass, className)}>
      <Icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <span>{message}</span>
    </p>
  );
}
