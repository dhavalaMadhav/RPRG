import { clsx } from 'clsx';

const VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hover border-transparent',
  secondary: 'bg-surface text-ink-primary border-line-strong hover:bg-surface-secondary',
  ghost: 'bg-transparent text-ink-secondary border-transparent hover:bg-surface-secondary hover:text-ink-primary',
  danger: 'bg-danger text-white border-transparent hover:opacity-90',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs rounded-lg',
  md: 'h-10 px-4 text-sm rounded-[9px]',
  lg: 'h-11 px-5 text-sm rounded-[10px]',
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
        'inline-flex items-center justify-center gap-2 font-medium border transition-colors duration-150 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed',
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
        'inline-flex items-center justify-center w-9 h-9 rounded-lg border border-transparent text-ink-secondary hover:text-ink-primary hover:bg-surface-secondary transition-colors duration-150 disabled:opacity-40',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
