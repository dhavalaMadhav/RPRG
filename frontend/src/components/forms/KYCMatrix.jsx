import { useState } from 'react';
import { Eye, ShieldAlert } from 'lucide-react';
import { Select, Input } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';
import { Dialog } from '../ui/Dialog.jsx';
import { APPLICABILITY_OPTIONS, INFORMATION_STATUS_OPTIONS } from '../../constants/index.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useToast } from '../../context/ToastContext.jsx';

export function KYCMatrix({ records = [], onChange, readOnly = false, proposalId = null, canReveal = false }) {
  const toast = useToast();
  const [revealTarget, setRevealTarget] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [reason, setReason] = useState('');
  const [revealedValue, setRevealedValue] = useState('');
  const [revealing, setRevealing] = useState(false);

  const updateRow = (idx, patch) => {
    onChange(records.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleRevealSubmit = async (e) => {
    e.preventDefault();
    if (!revealTarget || !proposalId) return;
    setRevealing(true);
    try {
      if (mfaCode.trim()) {
        await authApi.stepUpMfa(mfaCode.trim());
      }
      const res = await proposalsApi.revealKyc(revealTarget.kycId, {
        proposalId,
        field: revealTarget.field,
        reason: reason.trim(),
      });
      setRevealedValue(res.value);
      toast.success('Sensitive identifier revealed and logged in audit trail.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to reveal KYC identifier.'));
    } finally {
      setRevealing(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-surface-secondary border border-line text-xs text-ink-secondary flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" />
        <span>
          KYC availability status does not constitute identity verification. PAN numbers are stored
          encrypted with AES-256-GCM and masked by default. Firm / Company entries do not carry Aadhaar.
        </span>
      </div>

      <div className="overflow-x-auto border border-line rounded-xl bg-surface">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-line bg-surface-secondary text-xs font-semibold text-ink-secondary">
              <th className="p-3">Party</th>
              <th className="p-3">PAN Status &amp; Applicability</th>
              <th className="p-3">PAN (Masked / Entry)</th>
              <th className="p-3">Aadhaar Status &amp; Applicability</th>
              <th className="p-3">Aadhaar (Last 4 / Masked)</th>
              <th className="p-3">Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-sm">
            {records.map((row, idx) => {
              const isFirm = row.partyRole === 'FIRM_COMPANY';
              return (
                <tr key={idx}>
                  <td className="p-3 align-top font-medium text-ink-primary">
                    {row.partyLabel || row.partyRole}
                  </td>
                  <td className="p-3 align-top space-y-2">
                    <Select
                      disabled={readOnly}
                      value={row.panStatus || 'NOT_PROVIDED'}
                      onChange={(e) => updateRow(idx, { panStatus: e.target.value })}
                      options={INFORMATION_STATUS_OPTIONS}
                    />
                    <Select
                      disabled={readOnly}
                      value={row.panApplicability || 'APPLICABLE'}
                      onChange={(e) => updateRow(idx, { panApplicability: e.target.value })}
                      options={APPLICABILITY_OPTIONS}
                    />
                  </td>
                  <td className="p-3 align-top space-y-2">
                    {readOnly ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs">{row.panMasked || 'Not stored'}</span>
                        {canReveal && row.hasStoredPan && proposalId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setRevealTarget({ kycId: row._id, field: 'PAN', label: row.partyLabel });
                              setRevealedValue('');
                              setReason('');
                              setMfaCode('');
                            }}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Reveal
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Input
                        value={row.panNumber ?? ''}
                        onChange={(e) => updateRow(idx, { panNumber: e.target.value.toUpperCase() })}
                        placeholder={row.panMasked ? `Stored: ${row.panMasked}` : 'Optional (ABCDE1234F)'}
                      />
                    )}
                  </td>
                  <td className="p-3 align-top space-y-2">
                    {isFirm ? (
                      <span className="text-xs text-ink-muted">Applicable to individuals only</span>
                    ) : (
                      <>
                        <Select
                          disabled={readOnly}
                          value={row.aadhaarStatus || 'NOT_PROVIDED'}
                          onChange={(e) => updateRow(idx, { aadhaarStatus: e.target.value })}
                          options={INFORMATION_STATUS_OPTIONS}
                        />
                        <Select
                          disabled={readOnly}
                          value={row.aadhaarApplicability || 'NOT_CONFIRMED'}
                          onChange={(e) => updateRow(idx, { aadhaarApplicability: e.target.value })}
                          options={APPLICABILITY_OPTIONS}
                        />
                      </>
                    )}
                  </td>
                  <td className="p-3 align-top">
                    {isFirm ? (
                      <span className="text-xs text-ink-muted">—</span>
                    ) : readOnly ? (
                      <span className="font-mono text-xs">{row.aadhaarMasked || 'Not stored'}</span>
                    ) : (
                      <Input
                        value={row.aadhaarNumber ?? ''}
                        onChange={(e) =>
                          updateRow(idx, { aadhaarNumber: e.target.value.replace(/\D/g, '').slice(0, 12) })
                        }
                        placeholder={row.aadhaarMasked || 'Last 4 digits (recommended)'}
                      />
                    )}
                  </td>
                  <td className="p-3 align-top">
                    {readOnly ? (
                      <span className="text-xs text-ink-secondary">
                        {[row.panRemarks, row.aadhaarRemarks].filter(Boolean).join('; ') || '—'}
                      </span>
                    ) : (
                      <Input
                        value={row.panRemarks || ''}
                        onChange={(e) => updateRow(idx, { panRemarks: e.target.value })}
                        placeholder="KYC notes / remarks"
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog
        open={Boolean(revealTarget)}
        onClose={() => setRevealTarget(null)}
        title={`Reveal ${revealTarget?.field} (${revealTarget?.label})`}
        description="Sensitive reveal requires recent MFA verification and a documented reason. This access is permanently audited."
      >
        {revealedValue ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-surface-secondary border border-line text-center">
              <p className="text-xs text-ink-muted mb-1">Decrypted {revealTarget?.field}</p>
              <p className="text-xl font-mono font-semibold tracking-wider text-ink-primary">
                {revealedValue}
              </p>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setRevealTarget(null)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRevealSubmit} className="space-y-4">
            <Input
              label="Current 6-digit MFA Code"
              required
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="123456"
            />
            <Input
              label="Reason for Reveal"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Preparing lender verification sheet"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRevealTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={revealing} disabled={reason.trim().length < 5}>
                Verify &amp; Reveal
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
