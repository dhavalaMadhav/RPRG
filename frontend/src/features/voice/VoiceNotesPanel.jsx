import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clipboard,
  Download,
  Edit3,
  FileCheck,
  NotebookPen,
  Plus,
  RefreshCw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Select, Textarea } from '../../components/ui/FormControls.jsx';
import { VOICE_NOTE_CATEGORIES } from '../../constants/index.js';

function formatNoteRef(note) {
  const parts = [];
  if (note.documentName) parts.push(note.documentName);
  if (note.pageNumber != null) parts.push(`p.${note.pageNumber}`);
  if (note.sectionRef) parts.push(note.sectionRef);
  if (note.timestampSeconds != null) {
    const mins = Math.floor(note.timestampSeconds / 60);
    const secs = String(Math.floor(note.timestampSeconds % 60)).padStart(2, '0');
    parts.push(`${mins}:${secs}`);
  }
  return parts.join(' · ');
}

export function VoiceNotesPanel({
  notes = [],
  canEdit = true,
  generatingNotes = false,
  narrationBusyKey = '',
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onRegenerateNotes,
  onDownloadPdf,
  onNarrateNotes,
  onCopySuccess,
}) {
  const [addingOpen, setAddingOpen] = useState(false);
  const [newCategory, setNewCategory] = useState(VOICE_NOTE_CATEGORIES[0]);
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editContent, setEditContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const groupedNotes = useMemo(() => {
    const groups = [];
    for (const cat of VOICE_NOTE_CATEGORIES) {
      const items = notes.filter((n) => n.category === cat);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [notes]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    setSaving(true);
    try {
      await onAddNote({ category: newCategory, content: newContent.trim() });
      setNewContent('');
      setAddingOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (noteId) => {
    if (!editContent.trim()) return;
    setSaving(true);
    try {
      await onUpdateNote(noteId, {
        category: editCategory,
        content: editContent.trim(),
      });
      setEditingId('');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyAll = async () => {
    if (!notes.length) return;
    const text = groupedNotes
      .map(
        (g) =>
          `${g.category.toUpperCase()}\n${g.items
            .map((n, i) => `${i + 1}. [${n.sourceType === 'MANUAL' ? 'Manual' : n.isApproved ? 'Approved' : 'AI Draft'}] ${n.content}`)
            .join('\n')}`
      )
      .join('\n\n');
    await navigator.clipboard.writeText(text);
    onCopySuccess?.('Structured legal notes copied to clipboard.');
  };

  const handlePdf = async () => {
    setDownloadingPdf(true);
    try {
      await onDownloadPdf();
    } finally {
      setDownloadingPdf(false);
    }
  };

  const unapprovedCount = notes.filter((n) => n.isAiDraft && !n.isApproved).length;

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface dark:bg-[#0F0F0F] border border-line rounded-[10px] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-divider flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <NotebookPen className="w-4 h-4 text-ink-secondary shrink-0" strokeWidth={1.75} />
          <h2 className="text-[14px] font-medium text-ink-primary truncate">Structured Legal Notes</h2>
          <span className="text-[12px] text-ink-muted tabular-nums">({notes.length})</span>
        </div>

        <div className="flex items-center gap-1.5">
          {canEdit && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setAddingOpen((prev) => !prev)}
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </Button>
          )}
        </div>
      </div>

      {/* Action Bar */}
      <div className="px-3 py-2 border-b border-divider bg-surface-secondary/45 dark:bg-[#121212] flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              loading={generatingNotes}
              onClick={onRegenerateNotes}
              title="Regenerate unapproved AI draft notes from documents & transcript"
            >
              <RefreshCw className="w-3 h-3" />
              Regenerate
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={notes.length === 0 || Boolean(narrationBusyKey)}
            loading={narrationBusyKey === 'NOTES:NOTES'}
            onClick={onNarrateNotes}
            title="Read structured notes aloud using Gemini TTS"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Read Notes
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!notes.length}
            onClick={handleCopyAll}
            title="Copy all notes"
            className="p-1.5 rounded-[6px] border border-line text-ink-secondary hover:text-ink-primary hover:bg-surface-hover disabled:opacity-40"
          >
            <Clipboard className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handlePdf}
            title="Download Legal Notes as PDF"
            className="px-2 py-1 rounded-[6px] border border-line text-[12px] text-ink-secondary hover:text-ink-primary hover:bg-surface-hover inline-flex items-center gap-1 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {/* Review reminder */}
      {unapprovedCount > 0 && (
        <div className="mx-3 mt-2.5 px-2.5 py-1.5 rounded-[6px] bg-warning-bg text-warning text-[12px] flex items-center gap-1.5">
          <FileCheck className="w-3.5 h-3.5 shrink-0" />
          <span>
            {unapprovedCount} AI draft note{unapprovedCount > 1 ? 's' : ''} pending authorized review.
          </span>
        </div>
      )}

      {/* Manual Note Form */}
      {addingOpen && canEdit && (
        <form
          onSubmit={handleCreate}
          className="m-3 p-3 rounded-[8px] border border-line bg-surface-secondary/70 dark:bg-[#141414] space-y-2.5"
        >
          <Select
            label="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            options={VOICE_NOTE_CATEGORIES.map((c) => ({ value: c, label: c }))}
          />
          <Textarea
            label="Legal Note"
            rows={3}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Enter verified legal observation, discrepancy, or recommendation..."
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAddingOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" loading={saving}>
              Save Manual Note
            </Button>
          </div>
        </form>
      )}

      {/* Notes Categories */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
        {groupedNotes.length === 0 ? (
          <div className="text-center py-10 px-4 text-ink-muted">
            <NotebookPen className="w-7 h-7 mx-auto mb-2 opacity-40" strokeWidth={1.5} />
            <p className="text-[13.5px] text-ink-secondary">No legal notes captured yet</p>
            <p className="text-[12px] mt-1">
              Notes are extracted during dictation and from documents, or can be added manually.
            </p>
          </div>
        ) : (
          groupedNotes.map(({ category, items }) => (
            <div key={category} className="space-y-1.5">
              <div className="text-[11.5px] uppercase tracking-wider font-medium text-ink-muted px-0.5">
                {category}
              </div>

              {items.map((note) => {
                const isEditing = editingId === note.id;
                const refText = formatNoteRef(note);

                return (
                  <div
                    key={note.id}
                    className="p-2.5 rounded-[8px] border border-line bg-surface-secondary/40 dark:bg-[#131313] space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <Select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          options={VOICE_NOTE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                        />
                        <Textarea
                          rows={3}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                        />
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="ghost" onClick={() => setEditingId('')}>
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            loading={saving}
                            onClick={() => handleSaveEdit(note.id)}
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {note.sourceType === 'MANUAL' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-info-bg text-info font-medium">
                                Manual
                              </span>
                            ) : note.isApproved ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-success-bg text-success font-medium">
                                <CheckCircle2 className="w-3 h-3" />
                                AI Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-warning-bg text-warning font-medium">
                                AI Draft
                              </span>
                            )}

                            {refText && (
                              <span className="text-[11px] text-ink-muted">{refText}</span>
                            )}
                          </div>

                          {canEdit && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              {note.isAiDraft && !note.isApproved && (
                                <button
                                  type="button"
                                  title="Approve AI note"
                                  onClick={() => onUpdateNote(note.id, { isApproved: true })}
                                  className="p-1 rounded text-success hover:bg-success-bg transition-colors"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Edit note"
                                onClick={() => {
                                  setEditingId(note.id);
                                  setEditCategory(note.category);
                                  setEditContent(note.content);
                                }}
                                className="p-1 rounded text-ink-muted hover:text-ink-primary hover:bg-surface-hover transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete note"
                                onClick={() => onDeleteNote(note.id)}
                                className="p-1 rounded text-ink-muted hover:text-danger hover:bg-danger-bg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <p className="text-[13px] text-ink-primary leading-relaxed whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
