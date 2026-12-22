import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  Languages,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Select } from '../../components/ui/FormControls.jsx';
import { VOICE_SUPPORTED_LANGUAGES } from '../../constants/index.js';
import { voiceApi } from '../../services/voice.api.js';
import { extractApiError } from '../../services/apiClient.js';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|doc|docx|txt|jpg|jpeg|png|webp|tif|tiff)$/i;

export function VoiceDocumentPanel({
  sessionId,
  documents = [],
  canEdit = true,
  narrationLanguage = 'en-IN',
  narrationBusyKey = '',
  onUploadFiles,
  onExtractDocument,
  onSummarizeDocument,
  onTranslateDocument,
  onDeleteDocument,
  onNarrateDocument,
}) {
  const fileInputRef = useRef(null);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [activeView, setActiveView] = useState('preview'); // preview | extracted | summary | translated
  const [translateLang, setTranslateLang] = useState(narrationLanguage || 'hi-IN');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [busyAction, setBusyAction] = useState('');

  // Preview state
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [textPreview, setTextPreview] = useState('');
  const [pdfPage, setPdfPage] = useState(1);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (documents.length === 0) {
      setSelectedDocId('');
      return;
    }
    if (!selectedDocId || !documents.some((d) => d.id === selectedDocId)) {
      setSelectedDocId(documents[0].id);
    }
  }, [documents, selectedDocId]);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) || null,
    [documents, selectedDocId]
  );
  const activeDocId = activeDoc?.id || '';
  const activeDocMime = activeDoc?.mimeType || '';

  // Load authenticated binary blob preview for active document
  useEffect(() => {
    let revoked = false;
    let currentObjUrl = '';

    setPreviewUrl('');
    setTextPreview('');
    setPreviewError('');
    setPdfPage(1);
    setZoom(1);

    if (!sessionId || !activeDocId) return undefined;
    if (activeView !== 'preview') return undefined;

    const isPdf = activeDocMime === 'application/pdf';
    const isImage = activeDocMime.startsWith('image/');
    const isTxt = activeDocMime === 'text/plain';

    if (!isPdf && !isImage && !isTxt) {
      return undefined;
    }

    setPreviewLoading(true);
    voiceApi
      .fetchDocumentBlob(sessionId, activeDocId)
      .then(async (blob) => {
        if (revoked) return;
        if (isTxt) {
          const text = await blob.text();
          if (!revoked) setTextPreview(text);
        } else {
          currentObjUrl = URL.createObjectURL(blob);
          setPreviewUrl(currentObjUrl);
        }
      })
      .catch((err) => {
        if (!revoked) {
          setPreviewError(extractApiError(err, 'Unable to load document preview.'));
        }
      })
      .finally(() => {
        if (!revoked) setPreviewLoading(false);
      });

    return () => {
      revoked = true;
      if (currentObjUrl) URL.revokeObjectURL(currentObjUrl);
    };
  }, [sessionId, activeDocId, activeDocMime, activeView]);

  const handleFiles = async (fileList) => {
    setUploadError('');
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const valid = [];
    for (const file of files) {
      if (!ALLOWED_EXT_RE.test(file.name)) {
        setUploadError(
          `Unsupported file "${file.name}". Allowed: PDF, DOC, DOCX, TXT, JPG, JPEG, PNG, WebP, TIFF.`
        );
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(`File "${file.name}" exceeds the 25 MB upload limit.`);
        return;
      }
      valid.push(file);
    }

    setUploadingCount(valid.length);
    setUploadPercent(0);
    try {
      const uploadedIds = await onUploadFiles(valid, setUploadPercent);
      if (uploadedIds?.length) {
        setSelectedDocId(uploadedIds[uploadedIds.length - 1]);
      }
    } catch (err) {
      setUploadError(extractApiError(err, 'Document upload failed.'));
    } finally {
      setUploadingCount(0);
      setUploadPercent(0);
    }
  };

  const runAction = async (key, fn) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction('');
    }
  };

  const activeTranslation = useMemo(() => {
    if (!activeDoc?.translations?.length) return null;
    return activeDoc.translations.find((t) => t.languageCode === translateLang) || null;
  }, [activeDoc, translateLang]);

  const maxPages = Math.max(1, activeDoc?.extractedText?.pageCount || activeDoc?.extractedText?.pages?.length || 1);

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface dark:bg-[#0F0F0F] border border-line rounded-[10px] overflow-hidden">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-divider flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-ink-secondary shrink-0" strokeWidth={1.75} />
          <h2 className="text-[14px] font-medium text-ink-primary truncate">Legal Documents</h2>
          <span className="text-[12px] text-ink-muted tabular-nums">({documents.length})</span>
        </div>
        {canEdit && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.webp,.tif,.tiff"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!sessionId || uploadingCount > 0}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadingCount > 0 ? `Uploading ${uploadPercent}%` : 'Upload'}
            </Button>
          </>
        )}
      </div>

      {/* Drop Zone / Empty or Compact Strip */}
      {canEdit && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`mx-3 mt-3 px-3 py-2.5 rounded-[8px] border border-dashed text-center transition-colors ${
            isDragging
              ? 'border-ink-primary bg-surface-hover'
              : 'border-line-strong bg-surface-secondary/60 dark:bg-[#131313]'
          }`}
        >
          <p className="text-[12.5px] text-ink-secondary">
            Drag &amp; drop legal PDFs, scans, Word docs or TXT here, or{' '}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-ink-primary underline underline-offset-2 font-medium"
            >
              browse files
            </button>
          </p>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Max 25 MB per file · PDF, DOC, DOCX, TXT, JPG, PNG, TIFF
          </p>
        </div>
      )}

      {uploadError && (
        <div className="mx-3 mt-2 px-3 py-2 rounded-[6px] bg-danger-bg text-danger text-[12.5px] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Document Tabs List */}
      {documents.length > 0 && (
        <div className="px-3 pt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1.5 border-b border-divider">
          {documents.map((doc) => {
            const selected = doc.id === activeDoc?.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDocId(doc.id)}
                className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-[12.5px] border transition-colors shrink-0 max-w-[190px] ${
                  selected
                    ? 'bg-surface-selected dark:bg-[#1C1C1C] border-line-strong text-ink-primary font-medium'
                    : 'bg-transparent border-transparent text-ink-secondary hover:bg-surface-hover'
                }`}
                title={doc.originalFileName}
              >
                {doc.extractionStatus === 'PROCESSING' || busyAction === `extract:${doc.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-info shrink-0" />
                ) : doc.extractionStatus === 'READY' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
                ) : doc.extractionStatus === 'FAILED' ? (
                  <XCircle className="w-3.5 h-3.5 text-danger shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                )}
                <span className="truncate">{doc.originalFileName}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Document Workspace */}
      {!activeDoc ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-ink-muted">
          <FileText className="w-8 h-8 mb-2 opacity-40" strokeWidth={1.5} />
          <p className="text-[13.5px] text-ink-secondary">No legal documents uploaded yet</p>
          <p className="text-[12px] mt-1 max-w-[240px]">
            Upload title deeds, EC reports, loan papers, or scanned pages to extract, translate, and listen.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Document Action Toolbar */}
          <div className="px-3 py-2 border-b border-divider flex flex-wrap items-center justify-between gap-2 bg-surface-secondary/50 dark:bg-[#121212]">
            <div className="flex items-center gap-1">
              {[
                { key: 'preview', label: 'Preview' },
                { key: 'extracted', label: 'Extracted Text' },
                { key: 'summary', label: 'Summary' },
                { key: 'translated', label: 'Translated' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveView(tab.key)}
                  className={`px-2.5 py-1 rounded-[5px] text-[12px] transition-colors ${
                    activeView === tab.key
                      ? 'bg-surface-active dark:bg-[#242424] text-ink-primary font-medium'
                      : 'text-ink-secondary hover:text-ink-primary hover:bg-surface-hover'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={activeDoc.extractionStatus !== 'READY' || Boolean(narrationBusyKey)}
                  loading={narrationBusyKey === `DOCUMENT_FULL:${activeDoc.id}`}
                  onClick={() => onNarrateDocument('DOCUMENT_FULL', activeDoc)}
                  title="Read full extracted document aloud"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Read Aloud
                </Button>
              )}
              {canEdit && (
                <button
                  type="button"
                  title="Remove document from session"
                  onClick={() => onDeleteDocument(activeDoc.id)}
                  className="p-1.5 rounded-[6px] text-ink-muted hover:text-danger hover:bg-danger-bg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Failed or Pending OCR banner */}
          {activeDoc.extractionStatus === 'FAILED' && (
            <div className="mx-3 mt-2.5 p-2.5 rounded-[6px] bg-danger-bg border border-danger/20 flex items-center justify-between gap-2 text-[12.5px] text-danger">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="truncate">{activeDoc.errorMessage || 'Document recognition failed.'}</span>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busyAction === `extract:${activeDoc.id}`}
                  onClick={() => runAction(`extract:${activeDoc.id}`, () => onExtractDocument(activeDoc.id))}
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </Button>
              )}
            </div>
          )}

          {activeDoc.extractionStatus === 'PENDING' && canEdit && (
            <div className="mx-3 mt-2.5 p-2.5 rounded-[6px] bg-surface-elevated border border-line flex items-center justify-between gap-2 text-[12.5px]">
              <span className="text-ink-secondary">Document uploaded. Run Gemini OCR &amp; parsing to unlock text, summary, and voice reading.</span>
              <Button
                size="sm"
                loading={busyAction === `extract:${activeDoc.id}`}
                onClick={() => runAction(`extract:${activeDoc.id}`, () => onExtractDocument(activeDoc.id))}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Extract Text
              </Button>
            </div>
          )}

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {activeView === 'preview' && (
              <div className="flex flex-col h-full min-h-[300px]">
                {/* Preview Controls */}
                {(activeDoc.mimeType === 'application/pdf' || activeDoc.mimeType?.startsWith('image/')) && (
                  <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-divider text-[12px]">
                    {activeDoc.mimeType === 'application/pdf' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                          disabled={pdfPage <= 1}
                          className="p-1 rounded border border-line hover:bg-surface-hover disabled:opacity-40"
                          aria-label="Previous PDF page"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-ink-secondary tabular-nums px-1">
                          Page {pdfPage} / {maxPages}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPdfPage((p) => Math.min(maxPages, p + 1))}
                          disabled={pdfPage >= maxPages}
                          className="p-1 rounded border border-line hover:bg-surface-hover disabled:opacity-40"
                          aria-label="Next PDF page"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-ink-secondary">Image Scan Preview</span>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                        className="p-1 rounded border border-line hover:bg-surface-hover"
                        aria-label="Zoom out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-11 text-center text-ink-secondary tabular-nums">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                        className="p-1 rounded border border-line hover:bg-surface-hover"
                        aria-label="Zoom in"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {previewLoading ? (
                  <div className="flex-1 flex items-center justify-center text-[13px] text-ink-muted gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading document preview...
                  </div>
                ) : previewError ? (
                  <div className="p-4 rounded-[8px] border border-danger/30 bg-danger-bg text-[13px] text-danger">
                    {previewError}
                  </div>
                ) : activeDoc.mimeType === 'application/pdf' && previewUrl ? (
                  <iframe
                    key={`${activeDoc.id}-${pdfPage}-${Math.round(zoom * 100)}`}
                    title={activeDoc.originalFileName}
                    src={`${previewUrl}#page=${pdfPage}&zoom=${Math.round(zoom * 100)}`}
                    className="w-full flex-1 min-h-[380px] rounded-[6px] border border-line bg-white"
                  />
                ) : activeDoc.mimeType?.startsWith('image/') && previewUrl ? (
                  <div className="flex-1 overflow-auto rounded-[6px] border border-line bg-surface-secondary p-3 flex items-start justify-center">
                    <img
                      src={previewUrl}
                      alt={activeDoc.originalFileName}
                      style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                      className="max-w-full rounded-[4px] transition-transform duration-150"
                    />
                  </div>
                ) : activeDoc.mimeType === 'text/plain' ? (
                  <pre className="p-3 rounded-[6px] border border-line bg-surface-secondary text-[12.5px] text-ink-primary whitespace-pre-wrap font-sans leading-relaxed">
                    {textPreview || activeDoc.extractedText?.fullText || ''}
                  </pre>
                ) : (
                  <div className="p-4 rounded-[8px] border border-line bg-surface-secondary text-[13px] text-ink-secondary space-y-2">
                    <p>
                      Binary Word file ({activeDoc.originalFileName}) stored safely. Use the{' '}
                      <strong>Extracted Text</strong> tab to review recognized clauses and content.
                    </p>
                    {activeDoc.extractedText?.fullText && (
                      <p className="text-[12.5px] text-ink-muted line-clamp-6 whitespace-pre-wrap">
                        {activeDoc.extractedText.fullText}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeView === 'extracted' && (
              <div className="space-y-3">
                {activeDoc.extractedText?.unreadableFlags?.length > 0 && (
                  <div className="p-2.5 rounded-[6px] bg-warning-bg border border-warning/30 text-[12.5px] text-warning space-y-1">
                    <div className="font-medium flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      Uncertain / Illegible Regions Flagged for Manual Verification
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5 text-[12px]">
                      {activeDoc.extractedText.unreadableFlags.map((flag, idx) => (
                        <li key={idx}>{flag}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeDoc.extractedText?.pages?.length > 0 ? (
                  activeDoc.extractedText.pages.map((p, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-[8px] border border-line bg-surface-secondary/50 dark:bg-[#131313] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[12px] text-ink-muted">
                        <span className="font-medium text-ink-secondary">
                          Page {p.pageNumber}
                          {p.sectionTitle ? ` — ${p.sectionTitle}` : ''}
                        </span>
                        {(p.unreadableFlags?.length > 0 || p.uncertainSections?.length > 0) && (
                          <span className="text-warning">Needs manual check</span>
                        )}
                      </div>
                      <p className="text-[13px] text-ink-primary whitespace-pre-wrap leading-relaxed">
                        {p.text || '[No legible text on this page]'}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-[13px] text-ink-muted">
                    No extracted text yet. Click &ldquo;Extract Text&rdquo; to recognize document content.
                  </div>
                )}
              </div>
            )}

            {activeView === 'summary' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-ink-muted">
                    AI-generated overview · Review against source document
                  </span>
                  <div className="flex items-center gap-1.5">
                    {activeDoc.summary?.overview && canEdit && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={narrationBusyKey === `DOCUMENT_SUMMARY:${activeDoc.id}`}
                        disabled={Boolean(narrationBusyKey)}
                        onClick={() => onNarrateDocument('DOCUMENT_SUMMARY', activeDoc)}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Listen
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={activeDoc.extractionStatus !== 'READY'}
                        loading={busyAction === `summary:${activeDoc.id}`}
                        onClick={() =>
                          runAction(`summary:${activeDoc.id}`, () =>
                            onSummarizeDocument(activeDoc.id, Boolean(activeDoc.summary?.overview))
                          )
                        }
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {activeDoc.summary?.overview ? 'Regenerate' : 'Summarize'}
                      </Button>
                    )}
                  </div>
                </div>

                {activeDoc.summary?.overview ? (
                  <div className="space-y-3 text-[13px]">
                    <div className="p-3 rounded-[8px] border border-line bg-surface-secondary/50 dark:bg-[#131313]">
                      <div className="text-[11.5px] uppercase tracking-wider text-ink-muted mb-1">
                        Overview
                      </div>
                      <p className="text-ink-primary leading-relaxed">{activeDoc.summary.overview}</p>
                    </div>
                    {activeDoc.summary.importantClauses?.length > 0 && (
                      <div className="p-3 rounded-[8px] border border-line bg-surface-secondary/50 dark:bg-[#131313]">
                        <div className="text-[11.5px] uppercase tracking-wider text-ink-muted mb-1.5">
                          Important Clauses
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-ink-primary">
                          {activeDoc.summary.importantClauses.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeDoc.summary.observations?.length > 0 && (
                      <div className="p-3 rounded-[8px] border border-line bg-surface-secondary/50 dark:bg-[#131313]">
                        <div className="text-[11.5px] uppercase tracking-wider text-ink-muted mb-1.5">
                          Observations
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-ink-primary">
                          {activeDoc.summary.observations.map((o, i) => (
                            <li key={i}>{o}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeDoc.summary.uncertaintyFlags?.length > 0 && (
                      <div className="p-2.5 rounded-[6px] bg-warning-bg text-warning text-[12.5px]">
                        <div className="font-medium mb-1">Uncertainties / Gaps</div>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {activeDoc.summary.uncertaintyFlags.map((u, i) => (
                            <li key={i}>{u}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-8 text-[13px] text-ink-muted">
                    Click &ldquo;Summarize&rdquo; to generate a structured AI brief of this document.
                  </div>
                )}
              </div>
            )}

            {activeView === 'translated' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-44">
                    <Select
                      value={translateLang}
                      onChange={(e) => setTranslateLang(e.target.value)}
                      options={VOICE_SUPPORTED_LANGUAGES.map((l) => ({
                        value: l.code,
                        label: l.label,
                      }))}
                    />
                  </div>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={activeDoc.extractionStatus !== 'READY'}
                      loading={busyAction === `translate:${activeDoc.id}:${translateLang}`}
                      onClick={() =>
                        runAction(`translate:${activeDoc.id}:${translateLang}`, () =>
                          onTranslateDocument(activeDoc.id, translateLang, Boolean(activeTranslation))
                        )
                      }
                    >
                      <Languages className="w-3.5 h-3.5" />
                      {activeTranslation ? 'Retranslate' : 'Translate'}
                    </Button>
                  )}
                  {activeTranslation && canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={
                        narrationBusyKey ===
                        `DOCUMENT_TRANSLATED:${activeDoc.id}:${translateLang}`
                      }
                      disabled={Boolean(narrationBusyKey)}
                      onClick={() =>
                        onNarrateDocument('DOCUMENT_TRANSLATED', activeDoc, translateLang)
                      }
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Listen in {activeTranslation.languageLabel || translateLang}
                    </Button>
                  )}
                </div>

                {activeTranslation ? (
                  <div className="space-y-2.5">
                    {(activeTranslation.segments?.length
                      ? activeTranslation.segments
                      : [
                          {
                            index: 0,
                            pageNumber: 1,
                            sectionTitle: 'Full Translation',
                            originalText: activeDoc.extractedText?.fullText || '',
                            translatedText: activeTranslation.translatedText,
                          },
                        ]
                    ).map((seg) => (
                      <div
                        key={seg.index}
                        className="grid grid-cols-1 md:grid-cols-2 gap-2.5 p-2.5 rounded-[8px] border border-line bg-surface-secondary/40 dark:bg-[#131313]"
                      >
                        <div className="text-[12.5px] text-ink-secondary whitespace-pre-wrap border-b md:border-b-0 md:border-r border-divider pb-2 md:pb-0 md:pr-2.5">
                          <div className="text-[11px] uppercase tracking-wider text-ink-muted mb-1">
                            Original · Page {seg.pageNumber}
                          </div>
                          {seg.originalText}
                        </div>
                        <div className="text-[13px] text-ink-primary whitespace-pre-wrap leading-relaxed">
                          <div className="text-[11px] uppercase tracking-wider text-ink-muted mb-1">
                            {activeTranslation.languageLabel || translateLang} · {seg.sectionTitle}
                          </div>
                          {seg.translatedText}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-[13px] text-ink-muted">
                    Choose a target language and click &ldquo;Translate&rdquo; to inspect side-by-side translation.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
