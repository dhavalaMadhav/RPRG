import { useEffect, useRef, useState } from 'react';
import { Eye, FileImage, Loader2, ShieldAlert, Upload, X } from 'lucide-react';
import { Select, Input } from '../ui/FormControls.jsx';
import { Button } from '../ui/Button.jsx';
import { Dialog } from '../ui/Dialog.jsx';
import { ValidationFeedback } from '../ui/ValidationFeedback.jsx';
import { INFORMATION_STATUS_OPTIONS } from '../../constants/index.js';
import { proposalsApi } from '../../services/proposals.api.js';
// MFA step-up temporarily disabled:
// import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  normalizePan,
  validateAadhaarLast4,
  validatePan,
} from '../../utils/indianValidators.js';
import { extractPanNumberFromImage, validatePanImageFile } from '../../utils/panOcr.js';

export function KYCMatrix({ records = [], onChange, readOnly = false, proposalId = null, canReveal = false }) {
  const toast = useToast();
  const fileInputsRef = useRef({});

  const [revealTarget, setRevealTarget] = useState(null);
  // MFA step-up temporarily disabled:
  // const [mfaCode, setMfaCode] = useState('');
  const [reason, setReason] = useState('');
  const [revealedValue, setRevealedValue] = useState('');
  const [revealing, setRevealing] = useState(false);

  // Ephemeral in-memory metadata for row-selected PAN images (never stored in browser storage)
  const [selectedFiles, setSelectedFiles] = useState({});
  const [ocrModal, setOcrModal] = useState(null);

  useEffect(() => {
    return () => {
      if (ocrModal?.previewUrl) {
        URL.revokeObjectURL(ocrModal.previewUrl);
      }
    };
  }, [ocrModal?.previewUrl]);

  const updateRow = (idx, patch) => {
    onChange(records.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const closeOcrModal = () => {
    if (ocrModal?.previewUrl) {
      URL.revokeObjectURL(ocrModal.previewUrl);
    }
    setOcrModal(null);
  };

  const handlePanFileSelect = async (idx, row, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const fileCheck = await validatePanImageFile(file);
    if (!fileCheck.valid) {
      toast.error(fileCheck.message);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setSelectedFiles((prev) => ({
      ...prev,
      [idx]: { name: file.name, size: file.size },
    }));

    setOcrModal({
      rowIndex: idx,
      partyRole: row.partyRole,
      partyLabel: row.partyLabel || row.partyRole,
      fileName: file.name,
      previewUrl,
      extracting: true,
      extractedPan: row.panNumber || '',
      extractionFailed: false,
      statusMessage: 'Reading PAN number locally in your browser...',
    });

    try {
      const result = await extractPanNumberFromImage(file);
      const found = normalizePan(result.panNumber);
      setOcrModal((prev) => {
        if (!prev || prev.rowIndex !== idx) return prev;
        if (!found) {
          return {
            ...prev,
            extracting: false,
            extractionFailed: true,
            statusMessage: 'Could not extract the PAN automatically. Please enter the PAN manually below.',
          };
        }
        return {
          ...prev,
          extracting: false,
          extractionFailed: false,
          extractedPan: found,
          statusMessage: 'Review the extracted PAN number and correct it if needed before confirming.',
        };
      });
    } catch {
      setOcrModal((prev) => {
        if (!prev || prev.rowIndex !== idx) return prev;
        return {
          ...prev,
          extracting: false,
          extractionFailed: true,
          statusMessage: 'PAN extraction failed for this image. Please enter the PAN manually below.',
        };
      });
    }
  };

  const handleConfirmOcrPan = (e) => {
    e.preventDefault();
    if (!ocrModal) return;
    const normalized = normalizePan(ocrModal.extractedPan);
    const check = validatePan(normalized, ocrModal.partyRole);
    if (!normalized || !check.formatValid) {
      toast.error(check.message || 'Enter a valid 10-character PAN before confirming.');
      return;
    }
    updateRow(ocrModal.rowIndex, { panNumber: normalized });
    closeOcrModal();
  };

  const handleRevealSubmit = async (e) => {
    e.preventDefault();
    if (!revealTarget || !proposalId) return;
    setRevealing(true);
    try {
      /* MFA step-up temporarily disabled:
      if (mfaCode.trim()) {
        await authApi.stepUpMfa(mfaCode.trim());
      }
      */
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

  const modalValidation = ocrModal
    ? validatePan(ocrModal.extractedPan, ocrModal.partyRole)
    : null;

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-xl bg-surface-secondary border border-line text-xs text-ink-secondary flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" />
        <span>
          Format checks confirm pattern structure only and do not constitute official identity verification.
          PAN numbers are stored encrypted with AES-256-GCM and masked by default. Firm / Company entries do not carry Aadhaar.
        </span>
      </div>

      <div className="overflow-x-auto border border-line rounded-[8px] bg-surface">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-divider text-[12px] font-medium text-ink-muted">
              <th className="p-3 w-14">S.NO.</th>
              <th className="p-3 w-40">KYC</th>
              <th className="p-3">PAN Card</th>
              <th className="p-3">Aadhar Card</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider text-[14px]">
            {records.map((row, idx) => {
              const isFirm = row.partyRole === 'FIRM_COMPANY';
              const panValidation = validatePan(row.panNumber, row.partyRole);
              const aadhaarValidation = validateAadhaarLast4(row.aadhaarNumber);
              const selectedFile = selectedFiles[idx];

              return (
                <tr key={idx}>
                  <td className="p-3 align-top text-ink-secondary tabular-nums">{idx + 1}.</td>
                  <td className="p-3 align-top font-medium text-ink-primary">
                    {row.partyLabel || row.partyRole}
                  </td>
                  <td className="p-3 align-top space-y-2">
                    {readOnly ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-ink-primary">{row.panStatus || 'NOT_PROVIDED'}</span>
                        {row.panMasked && <span className="font-mono text-xs text-ink-secondary">({row.panMasked})</span>}
                        {canReveal && row.hasStoredPan && proposalId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setRevealTarget({ kycId: row._id, field: 'PAN', label: row.partyLabel });
                              setRevealedValue('');
                              setReason('');
                              // setMfaCode('');
                            }}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Reveal
                          </Button>
                        )}
                      </div>
                    ) : (
                      <>
                        <Select
                          value={row.panStatus || 'NOT_PROVIDED'}
                          onChange={(e) => updateRow(idx, { panStatus: e.target.value })}
                          options={INFORMATION_STATUS_OPTIONS}
                        />
                        <div>
                          <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <Input
                                value={row.panNumber ?? ''}
                                maxLength={10}
                                onChange={(e) =>
                                  updateRow(idx, {
                                    panNumber: normalizePan(e.target.value).slice(0, 10),
                                  })
                                }
                                placeholder={row.panMasked ? `Stored: ${row.panMasked}` : 'PAN (Optional, e.g. ABCDE1234F)'}
                                className={
                                  panValidation.severity === 'error'
                                    ? 'border-danger focus:border-danger uppercase font-mono'
                                    : 'uppercase font-mono'
                                }
                              />
                            </div>
                            <input
                              ref={(el) => {
                                fileInputsRef.current[idx] = el;
                              }}
                              type="file"
                              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                              className="hidden"
                              aria-label={`Upload PAN image for ${row.partyLabel || row.partyRole}`}
                              onChange={(e) => handlePanFileSelect(idx, row, e)}
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-10 shrink-0 px-3"
                              onClick={() => fileInputsRef.current[idx]?.click()}
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload
                            </Button>
                          </div>

                          <ValidationFeedback
                            severity={panValidation.severity}
                            message={panValidation.message}
                          />

                          {selectedFile && (
                            <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
                              <FileImage className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[200px]">{selectedFile.name}</span>
                              <button
                                type="button"
                                aria-label={`Clear selected image for ${row.partyLabel || row.partyRole}`}
                                onClick={() =>
                                  setSelectedFiles((prev) => {
                                    const next = { ...prev };
                                    delete next[idx];
                                    return next;
                                  })
                                }
                                className="text-ink-muted hover:text-ink-primary p-0.5 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="p-3 align-top space-y-2">
                    {isFirm ? (
                      <span className="text-xs text-ink-muted">Applicable to individuals only</span>
                    ) : readOnly ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-ink-primary">{row.aadhaarStatus || 'NOT_PROVIDED'}</span>
                        {row.aadhaarMasked && (
                          <span className="font-mono text-xs text-ink-secondary">({row.aadhaarMasked})</span>
                        )}
                      </div>
                    ) : (
                      <>
                        <Select
                          value={row.aadhaarStatus || 'NOT_PROVIDED'}
                          onChange={(e) => updateRow(idx, { aadhaarStatus: e.target.value })}
                          options={INFORMATION_STATUS_OPTIONS}
                        />
                        <div>
                          <Input
                            value={row.aadhaarNumber ?? ''}
                            maxLength={4}
                            inputMode="numeric"
                            onChange={(e) =>
                              updateRow(idx, {
                                aadhaarNumber: e.target.value.replace(/\D/g, '').slice(0, 4),
                              })
                            }
                            placeholder={row.aadhaarMasked || 'Last 4 digits (optional)'}
                            className={
                              aadhaarValidation.severity === 'error'
                                ? 'border-danger focus:border-danger font-mono tabular-nums'
                                : 'font-mono tabular-nums'
                            }
                          />
                          <ValidationFeedback
                            severity={aadhaarValidation.severity}
                            message={aadhaarValidation.message}
                          />
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* PAN OCR Preview & Confirmation Dialog */}
      <Dialog
        open={Boolean(ocrModal)}
        onClose={closeOcrModal}
        title={`PAN Card Scan — ${ocrModal?.partyLabel || ''}`}
        description="Processed locally in your browser. Images are not stored unless uploaded via the Documents tab."
        maxWidth="max-w-lg"
      >
        {ocrModal && (
          <form onSubmit={handleConfirmOcrPan} className="space-y-4">
            <div className="rounded-[8px] border border-line bg-surface-secondary overflow-hidden flex items-center justify-center max-h-60">
              <img
                src={ocrModal.previewUrl}
                alt={`Selected PAN card for ${ocrModal.partyLabel}`}
                className="max-h-60 w-auto object-contain"
              />
            </div>

            <div className="text-xs text-ink-secondary flex items-center gap-2">
              {ocrModal.extracting && <Loader2 className="w-3.5 h-3.5 animate-spin text-accent shrink-0" />}
              <span className={ocrModal.extractionFailed ? 'text-warning' : 'text-ink-secondary'}>
                {ocrModal.statusMessage}
              </span>
            </div>

            <div>
              <Input
                label="Extracted / Confirmed PAN Number"
                value={ocrModal.extractedPan}
                maxLength={10}
                disabled={ocrModal.extracting}
                onChange={(e) =>
                  setOcrModal((prev) => ({
                    ...prev,
                    extractedPan: normalizePan(e.target.value).slice(0, 10),
                  }))
                }
                placeholder="e.g. ABCDE1234F"
                className="uppercase font-mono"
              />
              {modalValidation && (
                <ValidationFeedback
                  severity={modalValidation.severity}
                  message={modalValidation.message}
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={closeOcrModal}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  ocrModal.extracting ||
                  !ocrModal.extractedPan ||
                  !modalValidation?.formatValid
                }
              >
                Confirm &amp; Fill PAN
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Authorized Reveal Dialog (MFA step-up temporarily disabled) */}
      <Dialog
        open={Boolean(revealTarget)}
        onClose={() => setRevealTarget(null)}
        title={`Reveal ${revealTarget?.field} (${revealTarget?.label})`}
        description="Sensitive reveal requires a documented reason. This access is permanently audited."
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
            {/* MFA step-up temporarily disabled:
            <Input
              label="Current 6-digit MFA Code"
              required
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="123456"
            />
            */}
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
