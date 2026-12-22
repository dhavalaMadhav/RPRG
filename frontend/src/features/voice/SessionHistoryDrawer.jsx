import { useState } from 'react';
import { FolderOpen, Plus, Search, Trash2, CheckCircle2 } from 'lucide-react';
import { Dialog, ConfirmationDialog } from '../../components/ui/Dialog.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { formatDate } from '../../utils/format.js';

export function SessionHistoryDrawer({
  open,
  onClose,
  sessions = [],
  activeSessionId = '',
  loading = false,
  canEdit = true,
  search = '',
  statusFilter = '',
  onSearchChange,
  onStatusFilterChange,
  onSelectSession,
  onCreateNewSession,
  onDeleteSession,
}) {
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteSession(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Legal Voice Sessions"
        description="Search, resume, or organize saved legal documentation sessions."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[200px] relative">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-3" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search by session title or code..."
                className="pl-9"
              />
            </div>
            <div className="w-40">
              <Select
                value={statusFilter}
                onChange={(e) => onStatusFilterChange(e.target.value)}
                options={[
                  { value: '', label: 'All statuses' },
                  { value: 'DRAFT', label: 'Draft' },
                  { value: 'IN_PROGRESS', label: 'In Progress' },
                  { value: 'REVIEWED', label: 'Reviewed' },
                  { value: 'COMPLETED', label: 'Completed' },
                ]}
              />
            </div>
            {canEdit && (
              <Button
                onClick={() => {
                  onCreateNewSession();
                  onClose();
                }}
              >
                <Plus className="w-4 h-4" />
                New Session
              </Button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
            {loading ? (
              <div className="py-10 text-center text-[13px] text-ink-muted">Loading sessions...</div>
            ) : sessions.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-ink-muted">
                No matching legal voice sessions found.
              </div>
            ) : (
              sessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    onClick={() => {
                      onSelectSession(s.id);
                      onClose();
                    }}
                    className={`cursor-pointer p-3 rounded-[8px] border flex items-center justify-between gap-3 transition-colors ${
                      isActive
                        ? 'bg-surface-selected dark:bg-[#191919] border-line-strong'
                        : 'bg-surface-secondary/50 dark:bg-[#131313] border-line hover:bg-surface-hover'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-ink-secondary shrink-0" />
                        <span className="text-[14px] font-medium text-ink-primary truncate">
                          {s.title}
                        </span>
                        <span className="text-[11px] font-mono text-ink-muted">
                          {s.sessionCode}
                        </span>
                        {(s.status === 'REVIEWED' || s.status === 'COMPLETED') && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-bg text-success text-[11px]">
                            <CheckCircle2 className="w-3 h-3" />
                            {s.status}
                          </span>
                        )}
                      </div>

                      <div className="text-[12px] text-ink-muted flex flex-wrap items-center gap-2">
                        <span>{s.counts?.documents || 0} docs</span>
                        <span>·</span>
                        <span>{s.counts?.recordings || 0} recordings</span>
                        <span>·</span>
                        <span>{s.counts?.notes || 0} notes</span>
                        {s.linkedProperty && (
                          <>
                            <span>·</span>
                            <span>Property: {s.linkedProperty.propertyCode}</span>
                          </>
                        )}
                        {s.linkedProposal && (
                          <>
                            <span>·</span>
                            <span>Proposal: {s.linkedProposal.proposalNumber}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>Updated {formatDate(s.updatedAt)}</span>
                      </div>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        title="Delete session and files"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(s);
                        }}
                        className="p-1.5 rounded-[6px] text-ink-muted hover:text-danger hover:bg-danger-bg shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Legal Voice Session"
        message={`Delete "${deleteTarget?.title}" (${deleteTarget?.sessionCode})? All uploaded documents, original audio recordings, generated narrations, and notes in this session will be permanently removed.`}
        confirmLabel="Delete Session"
        danger
        loading={deleting}
      />
    </>
  );
}
