import { useState, useRef } from 'react';
import { Upload, Pause, Play, X, RotateCcw } from 'lucide-react';
import { mediaApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { Button } from '../ui/Button.jsx';
import { Input, Select } from '../ui/FormControls.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatFileSize } from '../../utils/format.js';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB chunks for resumable upload

export function FileUploader({
  resourceType,
  resourceId,
  allowedKinds = ['IMAGE', 'VIDEO', 'DOCUMENT'],
  documentCategories = [],
  onComplete,
}) {
  const toast = useToast();
  const inputRef = useRef(null);

  const [kind, setKind] = useState(allowedKinds[0]);
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('Supporting Document');
  const [selectedFile, setSelectedFile] = useState(null);

  const [uploadState, setUploadState] = useState('IDLE'); // IDLE | UPLOADING | PAUSED | ERROR
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const sessionRef = useRef({ uploadId: null, totalParts: 0, nextPart: 1, paused: false, aborted: false });

  const handleSelectFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setProgress(0);
    setErrorMsg('');
    setUploadState('IDLE');
  };

  const runChunks = async (file, uploadId, totalParts, startPart) => {
    for (let part = startPart; part <= totalParts; part++) {
      if (sessionRef.current.aborted) return;
      if (sessionRef.current.paused) {
        sessionRef.current.nextPart = part;
        setUploadState('PAUSED');
        return;
      }

      const start = (part - 1) * CHUNK_SIZE;
      const end = Math.min(file.size, start + CHUNK_SIZE);
      const slice = file.slice(start, end);

      await mediaApi.uploadPart(uploadId, part, slice);
      setProgress(Math.round((part / totalParts) * 100));
    }

    await mediaApi.complete(uploadId);
    toast.success('File uploaded and queued for malware scanning.');
    setSelectedFile(null);
    setCaption('');
    setDescription('');
    setProgress(0);
    setUploadState('IDLE');
    if (inputRef.current) inputRef.current.value = '';
    onComplete?.();
  };

  const startUpload = async () => {
    if (!selectedFile) return;
    setErrorMsg('');
    setUploadState('UPLOADING');
    sessionRef.current.paused = false;
    sessionRef.current.aborted = false;

    try {
      const totalParts = Math.max(1, Math.ceil(selectedFile.size / CHUNK_SIZE));
      const init = await mediaApi.initiate({
        resourceType,
        resourceId,
        kind,
        originalFileName: selectedFile.name,
        mimeType: selectedFile.type || 'application/octet-stream',
        sizeBytes: selectedFile.size,
        totalParts,
        caption,
        description,
        categoryLabel,
      });

      sessionRef.current.uploadId = init.uploadId;
      sessionRef.current.totalParts = totalParts;
      sessionRef.current.nextPart = 1;

      await runChunks(selectedFile, init.uploadId, totalParts, 1);
    } catch (err) {
      setUploadState('ERROR');
      setErrorMsg(extractApiError(err, 'Upload failed.'));
    }
  };

  const pauseUpload = () => {
    sessionRef.current.paused = true;
  };

  const resumeUpload = async () => {
    if (!selectedFile || !sessionRef.current.uploadId) return;
    sessionRef.current.paused = false;
    setUploadState('UPLOADING');
    setErrorMsg('');
    try {
      await runChunks(
        selectedFile,
        sessionRef.current.uploadId,
        sessionRef.current.totalParts,
        sessionRef.current.nextPart
      );
    } catch (err) {
      setUploadState('ERROR');
      setErrorMsg(extractApiError(err, 'Resume failed.'));
    }
  };

  const cancelUpload = async () => {
    sessionRef.current.aborted = true;
    if (sessionRef.current.uploadId) {
      await mediaApi.abort(sessionRef.current.uploadId).catch(() => {});
    }
    sessionRef.current = { uploadId: null, totalParts: 0, nextPart: 1, paused: false, aborted: false };
    setSelectedFile(null);
    setProgress(0);
    setUploadState('IDLE');
  };

  const acceptMap = {
    IMAGE: 'image/jpeg,image/png,image/webp',
    VIDEO: 'video/mp4,video/quicktime,video/webm',
    DOCUMENT: '.pdf,.doc,.docx,image/jpeg,image/png',
  };

  return (
    <div className="p-4 rounded-xl border border-line bg-surface space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Select
          label="Upload Type"
          value={kind}
          disabled={uploadState === 'UPLOADING'}
          onChange={(e) => setKind(e.target.value)}
          options={allowedKinds.map((k) => ({
            value: k,
            label: k === 'IMAGE' ? 'Property Image' : k === 'VIDEO' ? 'Property Video (Max 500 MB)' : 'Supporting Document',
          }))}
        />
        {kind === 'DOCUMENT' && documentCategories.length > 0 ? (
          <Select
            label="Document Category"
            value={categoryLabel}
            onChange={(e) => setCategoryLabel(e.target.value)}
            options={documentCategories.map((c) => ({ value: c.label, label: c.label }))}
          />
        ) : (
          <Input
            label="Caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Short descriptive caption"
          />
        )}
        <Input
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional notes"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept={acceptMap[kind]}
          onChange={handleSelectFile}
          className="text-sm text-ink-secondary file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-line-strong file:bg-surface-secondary file:text-xs file:font-medium file:text-ink-primary"
        />

        {selectedFile && (
          <span className="text-xs text-ink-muted tabular-nums">
            {selectedFile.name} ({formatFileSize(selectedFile.size)})
          </span>
        )}
      </div>

      {uploadState !== 'IDLE' && (
        <div className="space-y-1.5">
          <div className="h-2 bg-surface-secondary rounded-full overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-ink-secondary tabular-nums">
            {uploadState === 'PAUSED'
              ? `Paused at ${progress}%`
              : uploadState === 'ERROR'
                ? errorMsg
                : `Uploading... ${progress}%`}
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {uploadState === 'IDLE' && (
          <Button size="sm" disabled={!selectedFile} onClick={startUpload}>
            <Upload className="w-4 h-4" />
            Upload File
          </Button>
        )}
        {uploadState === 'UPLOADING' && (
          <Button size="sm" variant="secondary" onClick={pauseUpload}>
            <Pause className="w-4 h-4" />
            Pause
          </Button>
        )}
        {uploadState === 'PAUSED' && (
          <Button size="sm" onClick={resumeUpload}>
            <Play className="w-4 h-4" />
            Resume
          </Button>
        )}
        {uploadState === 'ERROR' && (
          <Button size="sm" onClick={resumeUpload}>
            <RotateCcw className="w-4 h-4" />
            Retry
          </Button>
        )}
        {uploadState !== 'IDLE' && (
          <Button size="sm" variant="ghost" onClick={cancelUpload}>
            <X className="w-4 h-4" />
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
