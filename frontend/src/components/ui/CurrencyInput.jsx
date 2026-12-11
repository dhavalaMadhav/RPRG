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
  const formattedPreview = value !== '' && value !== null && value !== undefined ? formatINR(value) : '';

  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label htmlFor={id} className="block text-xs font-medium text-ink-secondary">
            {label}
            {required && <span className="text-danger ml-0.5">*</span>}
          </label>
          {formattedPreview && formattedPreview !== 'Not provided' && (
            <span className="text-xs font-medium text-accent tabular-nums">{formattedPreview}</span>
          )}
        </div>
      )}
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted select-none">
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
          className="w-full h-10 pl-7 pr-3 rounded-[9px] bg-surface border border-line-strong focus:border-accent text-[15px] text-ink-primary tabular-nums placeholder:text-ink-muted"
        />
      </div>
      {tooltip && <p className="mt-1 text-xs text-ink-muted">{tooltip}</p>}
      {hint && !error && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
