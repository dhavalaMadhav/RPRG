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
        <div className="flex items-center justify-between gap-2 mb-2">
          <label htmlFor={id} className="block text-[14px] font-bold text-ink-primary leading-[1.4]">
            {label}
            {required && <span className="text-danger ml-0.5">*</span>}
          </label>
          {formattedPreview && formattedPreview !== 'Not provided' && (
            <span className="text-[13px] font-bold text-accent tabular-nums">{formattedPreview}</span>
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
          className="w-full h-[44px] pl-8 pr-3.5 rounded-[6px] bg-surface border border-line-strong focus:border-accent text-[15px] text-ink-primary tabular-nums placeholder:text-ink-muted transition-colors duration-[180ms] ease-swiss-out"
        />
      </div>
      {tooltip && <p className="mt-1.5 text-[13px] text-ink-muted">{tooltip}</p>}
      {hint && !error && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
      {error && <p className="mt-1.5 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
