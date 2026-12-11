import { useId } from 'react';
import { formatINR } from '../../utils/format.js';

export function CurrencyInput({
  label,
  value,
  onChange,
  placeholder = 'Amount in INR (leave blank if unknown)',
  hint = '',
  tooltip = '',
  error = '',
  required = false,
  disabled = false,
}) {
  const id = useId();
  const formattedPreview =
    value !== '' && value !== null && value !== undefined ? formatINR(value) : '';

  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label htmlFor={id} className="block text-[13px] font-medium text-ink-secondary leading-[1.4]">
            {label}
            {required && <span className="text-danger ml-0.5">*</span>}
          </label>
          {formattedPreview && formattedPreview !== 'Not provided' && (
            <span className="text-[12px] font-medium text-ink-secondary tabular-nums">{formattedPreview}</span>
          )}
        </div>
      )}
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] text-ink-muted select-none">
          ₹
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={value ?? ''}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9.]/g, '');
            onChange(raw);
          }}
          placeholder={placeholder}
          className="w-full h-10 pl-8 pr-3 rounded-[6px] bg-input-bg border border-input-border focus:border-line-strong dark:focus:border-[#404040] focus:outline-none text-[14px] text-ink-primary tabular-nums placeholder:text-input-placeholder disabled:bg-surface-secondary disabled:text-ink-disabled disabled:border-line transition-colors duration-[160ms] ease-swiss-out"
        />
      </div>
      {tooltip && <p className="mt-1.5 text-[13px] text-ink-muted">{tooltip}</p>}
      {hint && !error && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
