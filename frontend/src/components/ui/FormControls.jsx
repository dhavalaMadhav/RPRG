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
        <label htmlFor={id} className="block text-[14px] font-bold text-ink-primary mb-2 leading-[1.4]">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <input
        ref={ref}
        id={id}
        className={clsx(
          'w-full h-[44px] px-3.5 rounded-[6px] bg-surface border text-[15px] text-ink-primary placeholder:text-ink-muted transition-colors duration-[180ms] ease-swiss-out',
          error ? 'border-danger focus:border-danger' : 'border-line-strong focus:border-accent',
          'disabled:bg-surface-secondary disabled:text-ink-disabled',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-[13px] text-danger">{error}</p>}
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
        <label htmlFor={id} className="block text-[14px] font-bold text-ink-primary mb-2 leading-[1.4]">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        className={clsx(
          'w-full px-3.5 py-2.5 rounded-[6px] bg-surface border text-[15px] text-ink-primary placeholder:text-ink-muted transition-colors duration-[180ms] ease-swiss-out',
          error ? 'border-danger focus:border-danger' : 'border-line-strong focus:border-accent',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-[13px] text-danger">{error}</p>}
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
        <label htmlFor={id} className="block text-[14px] font-bold text-ink-primary mb-2 leading-[1.4]">
          {label}
          {required && <span className="text-danger ml-0.5">*</span>}
        </label>
      )}
      <select
        ref={ref}
        id={id}
        className={clsx(
          'w-full h-[44px] px-3.5 rounded-[6px] bg-surface border text-[15px] text-ink-primary transition-colors duration-[180ms] ease-swiss-out',
          error ? 'border-danger focus:border-danger' : 'border-line-strong focus:border-accent',
          'disabled:bg-surface-secondary disabled:text-ink-disabled',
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
      {hint && !error && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-[13px] text-danger">{error}</p>}
    </div>
  );
});
