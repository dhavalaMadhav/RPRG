import { useState } from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { Dialog } from '../ui/Dialog.jsx';
import { Button } from '../ui/Button.jsx';
import { Textarea } from '../ui/FormControls.jsx';
import { formatINR } from '../../utils/format.js';

export function DuplicateDetectionDialog({
  open,
  onClose,
  candidates = [],
  onUseExisting,
  onContinueNew,
  allowUseExisting = false,
}) {
  const [reason, setReason] = useState('');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Potential Duplicate Property Detected"
      description="Survey numbers are not globally unique. Review candidate records below and choose how to proceed."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-800 text-xs text-warning">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            The system never merges or selects a duplicate automatically. Please verify the owner,
            village, extent, and survey number before deciding.
          </p>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-3">
          {candidates.map(({ property, matchReasons = [], linkedProposals = [] }) => (
            <div
              key={property.id}
              className="p-4 rounded-xl border border-line bg-surface-secondary space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-ink-primary">
                    {property.propertyNumber}
                  </span>
                  <span className="text-xs text-ink-secondary ml-2">
                    {property.description || 'Registered Property'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/properties/${property.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                  >
                    View Existing Property
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {allowUseExisting && onUseExisting && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onUseExisting(property)}
                    >
                      Use Existing Property
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-ink-secondary">
                <div>
                  <strong>Owners:</strong>{' '}
                  {(property.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ') || '—'}
                </div>
                <div>
                  <strong>Market Value:</strong>{' '}
                  {formatINR(property.valuations?.marketValue?.amount)}
                </div>
                <div className="sm:col-span-2">
                  <strong>Parcels:</strong>{' '}
                  {(property.parcels || [])
                    .map(
                      (p) =>
                        `Sy. ${p.surveyNumber || '-'} (${p.extent || '-'} ${p.extentUnit || ''}) — ${[
                          p.villageName,
                          p.mandalName,
                          p.districtName,
                        ]
                          .filter(Boolean)
                          .join(', ')}`
                    )
                    .join(' | ')}
                </div>
                {linkedProposals.length > 0 && (
                  <div className="sm:col-span-2">
                    <strong>Linked Proposals:</strong>{' '}
                    {linkedProposals.map((lp) => `${lp.proposalNumber} (${lp.status})`).join(', ')}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {matchReasons.map((r, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-[4px] bg-surface border border-line text-[12px] text-ink-secondary"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-line space-y-3">
          <Textarea
            label="Justification to Continue Registering New Property"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Distinct sub-division or separate ownership share..."
          />
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" onClick={onClose}>
              Go Back &amp; Edit
            </Button>
            <Button
              disabled={reason.trim().length < 3}
              onClick={() => onContinueNew(reason.trim())}
            >
              Continue Registering New Property
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
