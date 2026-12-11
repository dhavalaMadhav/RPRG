import { Select } from '../ui/FormControls.jsx';
import { INFORMATION_STATUS_OPTIONS, APPLICABILITY_OPTIONS } from '../../constants/index.js';

export function DocumentStatusSelector({
  label,
  value = 'NOT_PROVIDED',
  onChange,
  applicability = null,
  onApplicabilityChange = null,
  disabled = false,
}) {
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <div className="flex-1">
        <Select
          label={label}
          value={value || 'NOT_PROVIDED'}
          onChange={(e) => onChange(e.target.value)}
          options={INFORMATION_STATUS_OPTIONS}
          disabled={disabled}
        />
      </div>
      {onApplicabilityChange && (
        <div className="sm:w-44">
          <Select
            label="Applicability"
            value={applicability || 'NOT_CONFIRMED'}
            onChange={(e) => onApplicabilityChange(e.target.value)}
            options={APPLICABILITY_OPTIONS}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}
