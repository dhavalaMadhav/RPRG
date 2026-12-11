import { clsx } from 'clsx';

const VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hover border-transparent',
  secondary:
    'bg-surface text-ink-primary border-line-strong hover:bg-surface-hover',
  outline:
    'bg-transparent text-ink-primary border-line-strong hover:bg-surface-hover',
  ghost:
    'bg-transparent text-ink-secondary border-transparent hover:bg-surface-hover hover:text-ink-primary',
  text:
    'bg-transparent text-accent border-transparent hover:underline px-1',
  danger: 'bg-danger text-white border-transparent hover:opacity-90',
};

const SIZES = {
  sm: 'h-9 px-3.5 text-[13px] rounded-[6px]',
  md: 'h-[42px] px-4 text-[14px] rounded-[6px]',
  lg: 'h-11 px-5 text-[15px] rounded-[8px]',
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
        'inline-flex items-center justify-center gap-2 font-normal border transition-all duration-[180ms] ease-swiss-out whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed',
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
        'inline-flex items-center justify-center w-9 h-9 rounded-[6px] border border-transparent text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors duration-[180ms] ease-swiss-out disabled:opacity-40',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
