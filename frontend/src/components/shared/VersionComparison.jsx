import { useState } from 'react';
import { History, GitCompare } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { Dialog } from '../ui/Dialog.jsx';
import { EmptyState } from '../ui/FeedbackStates.jsx';
import { formatDate, formatRole } from '../../utils/format.js';

export function VersionComparison({ versions = [] }) {
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [compareTarget, setCompareTarget] = useState(null);

  if (versions.length === 0) {
    return <EmptyState icon={History} title="No version history recorded yet" />;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-line rounded-[8px] bg-surface">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-divider text-[12px] font-medium text-ink-muted">
              <th className="px-4 py-3">Version</th>
              <th className="px-4 py-3">Modified By</th>
              <th className="px-4 py-3">Modified Date</th>
              <th className="px-4 py-3">Change Summary</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider text-[14px]">
            {versions.map((v, idx) => (
              <tr key={v._id || v.version} className="hover:bg-surface-hover/50 transition-colors duration-[150ms]">
                <td className="px-4 py-3 font-medium tabular-nums">v{v.version}</td>
                <td className="px-4 py-3 text-ink-secondary">{v.modifiedBy?.fullName || 'System'}</td>
                <td className="px-4 py-3 text-[12px] text-ink-muted tabular-nums">
                  {formatDate(v.modifiedAt, { includeTime: true })}
                </td>
                <td className="px-4 py-3 text-ink-primary">{v.changeSummary}</td>
                <td className="px-4 py-3 text-right space-x-2">
                  <Button size="sm" variant="ghost" onClick={() => setSelectedVersion(v)}>
                    View Snapshot
                  </Button>
                  {idx < versions.length - 1 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setCompareTarget({ newer: v, older: versions[idx + 1] })}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      Compare
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog
        open={Boolean(selectedVersion)}
        onClose={() => setSelectedVersion(null)}
        title={`Snapshot v${selectedVersion?.version} (Redacted)`}
        maxWidth="max-w-3xl"
      >
        <pre className="p-4 rounded-xl bg-surface-secondary border border-line text-xs overflow-auto max-h-96">
          {JSON.stringify(selectedVersion?.snapshot || {}, null, 2)}
        </pre>
      </Dialog>

      <Dialog
        open={Boolean(compareTarget)}
        onClose={() => setCompareTarget(null)}
        title={`Changes: v${compareTarget?.older?.version} → v${compareTarget?.newer?.version}`}
        maxWidth="max-w-4xl"
      >
        {compareTarget && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto">
            {compareTarget.newer.diff?.updated?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase text-ink-secondary mb-2">
                  Updated Fields
                </h4>
                <div className="space-y-2">
                  {compareTarget.newer.diff.updated.map((u, i) => (
                    <div key={i} className="grid grid-cols-1 md:grid-cols-3 gap-2 p-3 rounded-lg border border-line text-xs">
                      <div className="font-mono font-medium text-ink-primary">{u.path}</div>
                      <div className="bg-danger-bg border border-danger/20 p-2 rounded text-danger break-all">
                        - {JSON.stringify(u.from)}
                      </div>
                      <div className="bg-success-bg border border-success/20 p-2 rounded text-success break-all">
                        + {JSON.stringify(u.to)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {compareTarget.newer.diff?.added?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase text-success mb-2">Added</h4>
                {compareTarget.newer.diff.added.map((a, i) => (
                  <div key={i} className="p-2 rounded bg-success-bg border border-success/20 text-xs text-success mb-1">
                    <strong>{a.path}:</strong> {JSON.stringify(a.value)}
                  </div>
                ))}
              </div>
            )}

            {compareTarget.newer.diff?.removed?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase text-danger mb-2">Removed</h4>
                {compareTarget.newer.diff.removed.map((r, i) => (
                  <div key={i} className="p-2 rounded bg-danger-bg border border-danger/20 text-xs text-danger mb-1">
                    <strong>{r.path}:</strong> {JSON.stringify(r.value)}
                  </div>
                ))}
              </div>
            )}

            {!compareTarget.newer.diff?.updated?.length &&
              !compareTarget.newer.diff?.added?.length &&
              !compareTarget.newer.diff?.removed?.length && (
                <p className="text-sm text-ink-secondary">No structural differences recorded.</p>
              )}
          </div>
        )}
      </Dialog>
    </div>
  );
}

export function AuditTimeline({ events = [] }) {
  if (events.length === 0) {
    return <EmptyState title="No activity events recorded" />;
  }

  return (
    <div className="space-y-3">
      {events.map((ev) => (
        <div key={ev._id || ev.id} className="p-4 rounded-xl bg-surface border border-line flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-[4px] bg-surface-secondary border border-line text-[12px] font-bold text-ink-primary">
                {ev.action}
              </span>
                <span className="text-xs font-medium text-ink-secondary">
                  {ev.actorName || ev.actorId?.fullName || 'System'} ({formatRole(ev.actorRole)})
                </span>
            </div>
            <p className="text-sm text-ink-primary">{ev.description}</p>
          </div>
          <span className="text-xs text-ink-muted whitespace-nowrap tabular-nums">
            {formatDate(ev.timestamp, { includeTime: true })}
          </span>
        </div>
      ))}
    </div>
  );
}
