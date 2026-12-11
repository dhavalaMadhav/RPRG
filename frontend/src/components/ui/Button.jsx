import { clsx } from 'clsx';

const VARIANTS = {
  primary:
    'bg-primary-btn text-primary-btn-text hover:bg-primary-btn-hover border-transparent active:opacity-90',
  secondary:
    'bg-surface dark:bg-white/[0.05] text-ink-primary border-line hover:bg-surface-hover dark:hover:bg-white/[0.09] active:bg-surface-active',
  outline:
    'bg-transparent text-ink-primary border-line hover:bg-surface-hover active:bg-surface-active',
  ghost:
    'bg-transparent text-ink-secondary border-transparent hover:bg-surface-hover hover:text-ink-primary active:bg-surface-active',
  text:
    'bg-transparent text-ink-secondary hover:text-ink-primary border-transparent hover:underline px-1',
  danger:
    'bg-danger dark:bg-[#DC2626] text-white border-transparent hover:opacity-90 dark:hover:bg-[#EF4444]',
};

const SIZES = {
  sm: 'h-8 px-3 text-[13px] rounded-[6px]',
  md: 'h-9 px-3.5 text-[14px] rounded-[6px]',
  lg: 'h-10 px-4 text-[14px] rounded-[8px]',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 font-normal border transition-all duration-[160ms] ease-swiss-out whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {loading && (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}

export function IconButton({ children, label, className = '', ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        'inline-flex items-center justify-center w-8 h-8 rounded-[6px] border border-transparent text-ink-muted hover:text-ink-primary hover:bg-surface-hover transition-colors duration-[150ms] ease-swiss-out disabled:opacity-40',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
