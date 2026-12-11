import { forwardRef, useId } from 'react';
import { clsx } from 'clsx';

export const Input = forwardRef(function Input(
  { label, error, hint, required, className = '', id: idProp, ...props },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink-secondary mb-1.5">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <input
        ref={ref}
        id={id}
        className={clsx(
          'w-full h-10 px-3 rounded-[9px] bg-surface border text-[15px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150',
          error ? 'border-danger focus:border-danger' : 'border-line-strong focus:border-accent',
          'disabled:bg-surface-secondary disabled:opacity-60',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, error, hint, required, rows = 3, className = '', id: idProp, ...props },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink-secondary mb-1.5">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        className={clsx(
          'w-full px-3 py-2.5 rounded-[9px] bg-surface border text-[15px] text-ink-primary placeholder:text-ink-muted transition-colors duration-150',
          error ? 'border-danger focus:border-danger' : 'border-line-strong focus:border-accent',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
});

export const Select = forwardRef(function Select(
  { label, error, hint, required, children, options = null, placeholder = '', className = '', id: idProp, ...props },
  ref
) {
  const autoId = useId();
  const id = idProp || autoId;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink-secondary mb-1.5">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <select
        ref={ref}
        id={id}
        className={clsx(
          'w-full h-10 px-3 rounded-[9px] bg-surface border text-[15px] text-ink-primary transition-colors duration-150',
          error ? 'border-danger focus:border-danger' : 'border-line-strong focus:border-accent',
          className
        )}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {hint && !error && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
});
