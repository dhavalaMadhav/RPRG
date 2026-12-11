import { Plus, Trash2 } from 'lucide-react';
import { Input, Select } from '../ui/FormControls.jsx';
import { CurrencyInput } from '../ui/CurrencyInput.jsx';
import { Button } from '../ui/Button.jsx';
import { formatINR } from '../../utils/format.js';

export function LoanDetailsTable({ loans = [], banks = [], onChange }) {
  const addLoan = () => {
    onChange([
      ...loans,
      {
        loanCategory: 'EXISTING_OBLIGATION',
        loanNature: '',
        loanAmount: '',
        emi: '',
        emiStatus: 'TO_BE_CONFIRMED_BY_LENDER',
        bankId: null,
        bankName: '',
        remarks: '',
      },
    ]);
  };

  const updateRow = (idx, patch) => {
    onChange(loans.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const removeRow = (idx) => {
    onChange(loans.filter((_, i) => i !== idx));
  };

  const totalAmount = loans.reduce((sum, l) => sum + (Number(l.loanAmount) || 0), 0);
  const totalEmi = loans.reduce((sum, l) => sum + (Number(l.emi) || 0), 0);

  return (
    <div className="space-y-4">
      {loans.length === 0 ? (
        <p className="text-sm text-ink-secondary">
          No existing loan entries added. Click &ldquo;Add Loan&rdquo; to record existing obligations or
          proposed facilities.
        </p>
      ) : (
        <div className="space-y-3">
          {loans.map((row, idx) => (
            <div key={idx} className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-secondary uppercase">
                  Loan Row #{idx + 1}
                </span>
                <Button variant="ghost" size="sm" onClick={() => removeRow(idx)}>
                  <Trash2 className="w-3.5 h-3.5 text-danger" />
                  Remove Loan
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Select
                  label="Context"
                  value={row.loanCategory || 'EXISTING_OBLIGATION'}
                  onChange={(e) => updateRow(idx, { loanCategory: e.target.value })}
                  options={[
                    { value: 'EXISTING_OBLIGATION', label: 'Existing Loan Obligation' },
                    { value: 'PROPOSED_FACILITY', label: 'Proposed Facility Reference' },
                  ]}
                />
                <Input
                  label="Nature of Loan"
                  value={row.loanNature || ''}
                  onChange={(e) => updateRow(idx, { loanNature: e.target.value })}
                  placeholder="e.g. Working Capital CC / Term Loan"
                />
                <Select
                  label="Bank / Financial Institution"
                  placeholder="Select or enter below"
                  value={row.bankId || ''}
                  onChange={(e) => {
                    const found = banks.find((b) => b._id === e.target.value);
                    updateRow(idx, {
                      bankId: e.target.value || null,
                      bankName: found ? found.label : row.bankName,
                    });
                  }}
                  options={banks.map((b) => ({ value: b._id, label: b.label }))}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <CurrencyInput
                  label="Loan Amount"
                  value={row.loanAmount ?? ''}
                  onChange={(val) => updateRow(idx, { loanAmount: val })}
                />
                <div>
                  <CurrencyInput
                    label="EMI (Leave blank if unknown)"
                    value={row.emi ?? ''}
                    onChange={(val) =>
                      updateRow(idx, {
                        emi: val,
                        emiStatus: val ? 'KNOWN' : 'TO_BE_CONFIRMED_BY_LENDER',
                      })
                    }
                    placeholder="To be confirmed by lender"
                  />
                  {!row.emi && (
                    <p className="text-[12px] text-warning mt-1">
                      Status: To be confirmed by lender (not set to ₹0)
                    </p>
                  )}
                </div>
                <Input
                  label="Remarks"
                  value={row.remarks || ''}
                  onChange={(e) => updateRow(idx, { remarks: e.target.value })}
                  placeholder="Status, conditions, or follow-up notes"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Button variant="secondary" size="sm" onClick={addLoan}>
          <Plus className="w-4 h-4" />
          Add Loan
        </Button>

        {loans.length > 0 && (
          <div className="flex flex-wrap gap-4 text-xs text-ink-secondary tabular-nums">
            <span>
              Sum of Recorded Loan Amounts:{' '}
              <strong className="text-ink-primary">{formatINR(totalAmount)}</strong>
            </span>
            <span>
              Sum of Known EMIs:{' '}
              <strong className="text-ink-primary">{totalEmi > 0 ? formatINR(totalEmi) : 'To be confirmed'}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
