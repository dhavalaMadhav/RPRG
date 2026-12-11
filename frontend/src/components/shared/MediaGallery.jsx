import { useState } from 'react';
import { Download, Trash2, Video, Image as ImageIcon, Maximize2 } from 'lucide-react';
import { mediaApi } from '../../services/masters.api.js';
import { StatusBadge } from '../ui/StatusBadge.jsx';
import { Button } from '../ui/Button.jsx';
import { Dialog, ConfirmationDialog } from '../ui/Dialog.jsx';
import { EmptyState } from '../ui/FeedbackStates.jsx';
import { formatDate, formatFileSize } from '../../utils/format.js';

export function MediaGallery({ items = [], canArchive = false, onArchive }) {
  const [viewerItem, setViewerItem] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const imageCount = items.filter((i) => i.mediaType === 'IMAGE').length;
  const videoCount = items.filter((i) => i.mediaType === 'VIDEO').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary tabular-nums">
        <span>
          Images: <strong className="text-ink-primary">{imageCount}</strong> / 50
          <span className="mx-2">|</span>
          Videos: <strong className="text-ink-primary">{videoCount}</strong> / 10
        </span>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="No media uploaded yet"
          description="Upload property photographs (up to 50) and videos (up to 10, max 500 MB each)."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const isClean = item.status === 'CLEAN';
            return (
              <div
                key={item.id}
                className="bg-surface border border-line rounded-xl overflow-hidden flex flex-col"
              >
                <div className="h-44 bg-surface-secondary flex items-center justify-center relative">
                  {isClean && item.mediaType === 'IMAGE' ? (
                    <img
                      src={mediaApi.mediaAccessUrl(item.id, 'thumbnail')}
                      alt={item.caption || item.originalFileName}
                      className="w-full h-full object-cover"
                    />
                  ) : isClean && item.mediaType === 'VIDEO' && item.thumbnailKey ? (
                    <img
                      src={mediaApi.mediaAccessUrl(item.id, 'thumbnail')}
                      alt={item.caption || item.originalFileName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4">
                      {item.mediaType === 'VIDEO' ? (
                        <Video className="w-8 h-8 text-ink-muted mx-auto mb-1" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-ink-muted mx-auto mb-1" />
                      )}
                      <p className="text-xs text-ink-muted">
                        {item.failureReason || `Status: ${item.status}`}
                      </p>
                    </div>
                  )}
                  <div className="absolute top-2 right-2">
                    <StatusBadge status={item.status} />
                  </div>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ink-primary truncate">
                      {item.caption || item.originalFileName}
                    </p>
                    <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                      {formatFileSize(item.sizeBytes)} · {formatDate(item.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-line">
                    <div className="flex items-center gap-1.5">
                      {isClean && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setViewerItem(item)}
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            View
                          </Button>
                          <a
                            href={mediaApi.mediaAccessUrl(item.id, 'original')}
                            download={item.originalFileName}
                            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline px-2 py-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </a>
                        </>
                      )}
                    </div>
                    {canArchive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setArchiveTarget(item)}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-danger" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(viewerItem)}
        onClose={() => setViewerItem(null)}
        title={viewerItem?.caption || viewerItem?.originalFileName || 'Media Preview'}
        maxWidth="max-w-4xl"
      >
        {viewerItem && (
          <div className="space-y-3">
            {viewerItem.mediaType === 'IMAGE' ? (
              <img
                src={mediaApi.mediaAccessUrl(viewerItem.id, 'preview')}
                alt={viewerItem.caption || viewerItem.originalFileName}
                className="w-full max-h-[70vh] object-contain rounded-lg bg-surface-secondary"
              />
            ) : (
              <video
                controls
                src={mediaApi.mediaAccessUrl(viewerItem.id, 'original')}
                className="w-full max-h-[70vh] rounded-lg bg-black"
              />
            )}
            {viewerItem.description && (
              <p className="text-sm text-ink-secondary">{viewerItem.description}</p>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={async () => {
          await onArchive?.(archiveTarget.id);
          setArchiveTarget(null);
        }}
        title="Archive Media File"
        message={`Archive "${archiveTarget?.originalFileName}"? It will be removed from active galleries.`}
        confirmLabel="Archive"
      />
    </div>
  );
}

export function DocumentTable({ items = [], canArchive = false, onArchive }) {
  const [archiveTarget, setArchiveTarget] = useState(null);

  if (items.length === 0) {
    return (
      <EmptyState
        title="No supporting documents uploaded"
        description="Upload PDFs, Word documents, or scanned copies using the uploader above."
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto border border-line rounded-[8px] bg-surface">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-divider text-[12px] font-medium text-ink-muted">
              <th className="px-4 py-3">File Name</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3">Scan Status</th>
              <th className="px-4 py-3">Uploaded</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider text-[14px]">
            {items.map((doc) => (
              <tr key={doc.id} className="hover:bg-surface-hover/50 transition-colors duration-[150ms]">
                <td className="px-4 py-3 text-ink-primary">{doc.originalFileName}</td>
                <td className="px-4 py-3 text-ink-secondary">{doc.categoryLabel}</td>
                <td className="px-4 py-3 text-ink-secondary tabular-nums">{formatFileSize(doc.sizeBytes)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={doc.status} />
                  {doc.failureReason && (
                    <p className="text-[12px] text-danger mt-0.5">{doc.failureReason}</p>
                  )}
                </td>
                <td className="px-4 py-3 text-[12px] text-ink-muted tabular-nums">{formatDate(doc.createdAt)}</td>
                <td className="px-4 py-3 text-right space-x-2">
                  {doc.status === 'CLEAN' && (
                    <a
                      href={mediaApi.documentAccessUrl(doc.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                  )}
                  {canArchive && (
                    <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(doc)}>
                      <Trash2 className="w-3.5 h-3.5 text-danger" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={async () => {
          await onArchive?.(archiveTarget.id);
          setArchiveTarget(null);
        }}
        title="Archive Supporting Document"
        message={`Archive "${archiveTarget?.originalFileName}"?`}
        confirmLabel="Archive"
      />
    </>
  );
}
