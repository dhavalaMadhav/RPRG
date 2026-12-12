import { Plus, Trash2 } from 'lucide-react';
import { Input, Textarea } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';
import { ValidationFeedback } from '../ui/ValidationFeedback.jsx';
import { validateIndianMobile } from '../../utils/indianValidators.js';

export function PartyFields({
  title,
  value = {},
  onChange,
  showOwnershipShare = false,
  requiredName = false,
}) {
  const update = (field, val) => {
    onChange({
      ...value,
      [field]: val,
    });
  };

  const mobileValidation = validateIndianMobile(value.mobile || '');

  const handleMobileBlur = () => {
    if (value.mobile && mobileValidation.valid && mobileValidation.normalized) {
      if (mobileValidation.normalized !== value.mobile) {
        update('mobile', mobileValidation.normalized);
      }
    }
  };

  return (
    <div className="space-y-3">
      {title && <h4 className="text-sm font-semibold text-ink-primary">{title}</h4>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Input
          label="Name"
          required={requiredName}
          value={value.name || ''}
          onChange={(e) => update('name', e.target.value)}
          placeholder="Full name (English / Telugu / Hindi)"
        />
        <div>
          <Input
            label="Contact No."
            value={value.mobile || ''}
            onChange={(e) => update('mobile', e.target.value)}
            onBlur={handleMobileBlur}
            placeholder="10-digit mobile or +91 format"
            className={mobileValidation.severity === 'error' ? 'border-danger focus:border-danger tabular-nums' : 'tabular-nums'}
          />
          <ValidationFeedback
            severity={mobileValidation.severity}
            message={mobileValidation.message}
          />
        </div>
        <Input
          label="Email ID"
          type="email"
          value={value.email || ''}
          onChange={(e) => update('email', e.target.value)}
          placeholder="email@example.com"
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className={showOwnershipShare ? 'md:col-span-2' : 'md:col-span-3'}>
          <Textarea
            label="Address"
            rows={2}
            value={value.fullAddressText || ''}
            onChange={(e) => update('fullAddressText', e.target.value)}
            placeholder="Door/Plot no., Street, Village/City, District, State, PIN"
          />
        </div>
        {showOwnershipShare && (
          <Input
            label="Ownership Share (Additional Optional Field)"
            value={value.ownershipShare || ''}
            onChange={(e) => update('ownershipShare', e.target.value)}
            placeholder="e.g. 50% or Joint"
          />
        )}
      </div>
    </div>
  );
}

export function OwnerFields({ owners = [], onChange }) {
  const addOwner = () => {
    onChange([...owners, { name: '', mobile: '', email: '', fullAddressText: '', ownershipShare: '' }]);
  };

  const removeOwner = (idx) => {
    onChange(owners.filter((_, i) => i !== idx));
  };

  const updateOwner = (idx, next) => {
    onChange(owners.map((o, i) => (i === idx ? next : o)));
  };

  return (
    <div className="space-y-4">
      {owners.map((owner, idx) => (
        <div key={idx} className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-secondary uppercase tracking-wide">
              Owner #{idx + 1}
            </span>
            {owners.length > 1 && (
              <Button variant="ghost" size="sm" onClick={() => removeOwner(idx)}>
                <Trash2 className="w-3.5 h-3.5 text-danger" />
                Remove Owner
              </Button>
            )}
          </div>
          <PartyFields
            value={owner}
            onChange={(next) => updateOwner(idx, next)}
            requiredName={idx === 0}
          />
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={addOwner}>
        <Plus className="w-4 h-4" />
        Add Owner
      </Button>
    </div>
  );
}
