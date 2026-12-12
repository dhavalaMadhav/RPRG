import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Select, Input } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';
import {
  INFORMATION_STATUS_OPTIONS,
  YEAR_CLASSIFICATION_OPTIONS,
} from '../../constants/index.js';

export function ITRMatrix({ records = [], onChange, readOnly = false, compact = false }) {
  const [newYear, setNewYear] = useState('');

  const years = [...new Set(records.map((r) => r.yearLabel))];
  const parties = [];
  const seenParties = new Set();
  for (const r of records) {
    const key = `${r.partyRole}::${r.partyLabel}`;
    if (!seenParties.has(key)) {
      seenParties.add(key);
      parties.push({ partyRole: r.partyRole, partyLabel: r.partyLabel });
    }
  }

  const getCell = (partyRole, partyLabel, yearLabel) =>
    records.find(
      (r) => r.partyRole === partyRole && r.partyLabel === partyLabel && r.yearLabel === yearLabel
    );

  const updateCell = (partyRole, partyLabel, yearLabel, patch) => {
    const idx = records.findIndex(
      (r) => r.partyRole === partyRole && r.partyLabel === partyLabel && r.yearLabel === yearLabel
    );
    if (idx >= 0) {
      onChange(records.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
    } else {
      onChange([
        ...records,
        {
          partyRole,
          partyLabel,
          yearLabel,
          yearClassification: 'NOT_CONFIRMED',
          status: 'NOT_PROVIDED',
          applicability: 'APPLICABLE',
          remarks: '',
          ...patch,
        },
      ]);
    }
  };

  const addYearColumn = () => {
    const clean = newYear.trim();
    if (!clean || years.includes(clean)) return;
    const additions = parties.map((p) => ({
      partyRole: p.partyRole,
      partyLabel: p.partyLabel,
      yearLabel: clean,
      yearClassification: 'NOT_CONFIRMED',
      status: 'NOT_PROVIDED',
      applicability: 'APPLICABLE',
      remarks: '',
    }));
    onChange([...records, ...additions]);
    setNewYear('');
  };

  const removeYearColumn = (yearLabel) => {
    onChange(records.filter((r) => r.yearLabel !== yearLabel));
  };

  const classification = records[0]?.yearClassification || 'NOT_CONFIRMED';
  const setAllYearClassification = (val) => {
    onChange(records.map((r) => ({ ...r, yearClassification: val })));
  };

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="sm:w-72">
            <Select
              label="Year Label Classification"
              value={classification}
              disabled={readOnly}
              onChange={(e) => setAllYearClassification(e.target.value)}
              options={YEAR_CLASSIFICATION_OPTIONS}
              hint="Confirm with lender whether year labels are Financial Year or Assessment Year."
            />
          </div>
          {!readOnly && (
            <div className="flex items-end gap-2">
              <Input
                label="Add ITR Year"
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
                placeholder="e.g. 2023-24"
              />
              <Button variant="secondary" onClick={addYearColumn} disabled={!newYear.trim()}>
                <Plus className="w-4 h-4" />
                Add Year
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto border border-line rounded-[8px] bg-surface">
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-divider text-[12px] font-medium text-ink-muted">
              <th className="p-3 w-14">S.NO.</th>
              <th className="p-3">ITR</th>
              {years.map((y) => (
                <th key={y} className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums">{y}</span>
                    {!compact && !readOnly && years.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeYearColumn(y)}
                        aria-label={`Remove ${y}`}
                        className="text-ink-muted hover:text-danger"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-divider text-[14px]">
            {parties.map((p, pIdx) => (
              <tr key={`${p.partyRole}::${p.partyLabel}`}>
                <td className="p-3 text-ink-secondary align-top tabular-nums">{pIdx + 1}.</td>
                <td className="p-3 font-medium text-ink-primary align-top">
                  {p.partyLabel || p.partyRole}
                </td>
                {years.map((y) => {
                  const cell = getCell(p.partyRole, p.partyLabel, y) || {
                    status: 'NOT_PROVIDED',
                    remarks: '',
                  };
                  return (
                    <td key={y} className="p-3 align-top space-y-1.5">
                      <Select
                        disabled={readOnly}
                        value={cell.status || 'NOT_PROVIDED'}
                        onChange={(e) =>
                          updateCell(p.partyRole, p.partyLabel, y, { status: e.target.value })
                        }
                        options={INFORMATION_STATUS_OPTIONS}
                      />
                      {!compact &&
                        (!readOnly ? (
                          <Input
                            value={cell.remarks || ''}
                            onChange={(e) =>
                              updateCell(p.partyRole, p.partyLabel, y, { remarks: e.target.value })
                            }
                            placeholder="Remarks"
                          />
                        ) : (
                          cell.remarks && <p className="text-xs text-ink-secondary">{cell.remarks}</p>
                        ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
