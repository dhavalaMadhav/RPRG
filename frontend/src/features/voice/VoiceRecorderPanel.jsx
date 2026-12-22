import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileAudio,
  Loader2,
  Mic,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  Square,
  Save,
  VolumeX,
} from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Select, Textarea } from '../../components/ui/FormControls.jsx';
import { VOICE_SUPPORTED_LANGUAGES } from '../../constants/index.js';
import { voiceApi } from '../../services/voice.api.js';

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function VoiceRecorderPanel({
  session,
  canEdit = true,
  recorder,
  isNarrationPlaying = false,
  onConfirmConsent,
  onChangeRecordingLanguage,
  onSaveFinishedRecording,
  onSaveEditedTranscript,
  onTranscribeRecording,
  onGenerateNotes,
  onPlayRecording,
  generatingNotes = false,
}) {
  const [selectedRecId, setSelectedRecId] = useState('');
  const [transcriptView, setTranscriptView] = useState('edited'); // edited | original
  const [editableDraft, setEditableDraft] = useState('');
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [savingRecording, setSavingRecording] = useState(false);
  const [transcribingRecId, setTranscribingRecId] = useState('');

  const recordings = useMemo(() => session?.recordings || [], [session?.recordings]);
  const activeRec = useMemo(
    () => recordings.find((r) => r.id === selectedRecId) || null,
    [recordings, selectedRecId]
  );

  useEffect(() => {
    if (recordings.length > 0 && !selectedRecId) {
      setSelectedRecId(recordings[recordings.length - 1].id);
    } else if (selectedRecId && !recordings.some((r) => r.id === selectedRecId)) {
      setSelectedRecId(recordings[0]?.id || '');
    }
  }, [recordings, selectedRecId]);

  const activeRecEdited = activeRec?.editedTranscript || '';
  const activeRecOriginal = activeRec?.originalTranscript || '';
  const hasActiveRec = Boolean(activeRec);
  const sessionLiveEdited = session?.liveEditedTranscript || '';
  const sessionLiveDraft = session?.liveDraftTranscript || '';

  // Keep editable draft synced to either selected saved recording or live session transcript
  useEffect(() => {
    if (hasActiveRec) {
      setEditableDraft(activeRecEdited || activeRecOriginal);
    } else {
      setEditableDraft(sessionLiveEdited || sessionLiveDraft);
    }
  }, [hasActiveRec, activeRecEdited, activeRecOriginal, sessionLiveEdited, sessionLiveDraft]);

  // Sync live final segments into editable draft during active dictation
  const liveTranscriptText = [
    ...recorder.finalSegments.map((s) => s.text),
    recorder.interimText,
  ]
    .filter(Boolean)
    .join(' ');

  const isRecordingActive =
    recorder.recordingState === 'recording' || recorder.recordingState === 'paused';

  const handleStopAndSave = async () => {
    const result = await recorder.stopRecording();
    if (!result?.blob) return;
    setSavingRecording(true);
    try {
      const saved = await onSaveFinishedRecording({
        blob: result.blob,
        durationSeconds: result.durationSeconds,
        usedFallback: result.usedFallback,
        finalSegments: recorder.finalSegments,
        detectedLanguage: recorder.detectedLanguage,
      });
      if (saved?.id) {
        setSelectedRecId(saved.id);
      }
    } finally {
      setSavingRecording(false);
    }
  };

  const handleSaveTranscriptEdits = async () => {
    setSavingTranscript(true);
    try {
      await onSaveEditedTranscript({
        recordingId: activeRec?.id || null,
        editedTranscript: editableDraft,
      });
    } finally {
      setSavingTranscript(false);
    }
  };

  const recordingLanguage = session?.languagePreferences?.recordingLanguage || 'auto';
  const consentGiven = Boolean(session?.consentConfirmedAt);

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface dark:bg-[#0F0F0F] border border-line rounded-[10px] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-divider flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mic className="w-4 h-4 text-ink-secondary" strokeWidth={1.75} />
          <h2 className="text-[14px] font-medium text-ink-primary">Dictation &amp; Live Transcript</h2>
          {isRecordingActive && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-danger-bg text-danger text-[11.5px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-danger animate-pulse" />
              {recorder.recordingState === 'paused' ? 'Paused' : 'Recording'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="w-40">
            <Select
              aria-label="Recording Language"
              value={recordingLanguage}
              disabled={isRecordingActive || !canEdit}
              onChange={(e) => onChangeRecordingLanguage(e.target.value)}
              options={[
                { value: 'auto', label: 'Auto-detect language' },
                ...VOICE_SUPPORTED_LANGUAGES.map((l) => ({
                  value: l.code,
                  label: l.label,
                })),
              ]}
            />
          </div>
          {recorder.detectedLanguage && (
            <span className="px-2 py-1 rounded-[6px] border border-line bg-surface-secondary text-[11.5px] text-ink-secondary">
              Detected: {recorder.detectedLanguage}
            </span>
          )}
        </div>
      </div>

      {/* Consent & Safeguards */}
      {!consentGiven && canEdit && (
        <div className="mx-4 mt-3 p-3 rounded-[8px] border border-line bg-surface-secondary/70 dark:bg-[#141414] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-[12.5px] text-ink-secondary max-w-md">
            <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <span>
              <strong>Confidential Legal Recording Consent:</strong> Confirm all participants consent to voice dictation before capturing audio.
            </span>
          </div>
          <Button size="sm" onClick={onConfirmConsent}>
            Confirm Recording Consent
          </Button>
        </div>
      )}

      {isNarrationPlaying && isRecordingActive && (
        <div className="mx-4 mt-2.5 px-3 py-2 rounded-[6px] bg-warning-bg text-warning text-[12.5px] flex items-center gap-2">
          <VolumeX className="w-4 h-4 shrink-0" />
          <span>
            Live microphone transcription paused during AI speaker playback to prevent acoustic feedback.
          </span>
        </div>
      )}

      {recorder.micError && (
        <div className="mx-4 mt-2.5 px-3 py-2 rounded-[6px] bg-danger-bg text-danger text-[12.5px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{recorder.micError}</span>
        </div>
      )}

      {/* Recorder Deck */}
      <div className="px-4 py-3.5 border-b border-divider bg-surface-secondary/35 dark:bg-[#111111]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {canEdit && recorder.recordingState !== 'recording' && recorder.recordingState !== 'paused' && (
              <Button
                disabled={!consentGiven || savingRecording}
                onClick={() => recorder.startRecording()}
              >
                <Mic className="w-4 h-4" />
                Start Recording
              </Button>
            )}

            {recorder.recordingState === 'recording' && (
              <Button variant="secondary" onClick={() => recorder.pauseRecording()}>
                <Pause className="w-4 h-4" />
                Pause
              </Button>
            )}

            {recorder.recordingState === 'paused' && (
              <Button onClick={() => recorder.resumeRecording()}>
                <Play className="w-4 h-4" />
                Resume
              </Button>
            )}

            {isRecordingActive && (
              <Button variant="danger" loading={savingRecording} onClick={handleStopAndSave}>
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop &amp; Save
              </Button>
            )}

            <span className="ml-1 font-mono text-[15px] text-ink-primary tabular-nums">
              {formatClock(recorder.durationSeconds)}
            </span>
          </div>

          <div className="text-[12px] text-ink-muted">
            {recorder.wsStatus === 'connected' && (
              <span className="text-success">Gemini Live Stream Connected</span>
            )}
            {recorder.wsStatus === 'connecting' && <span>Connecting live transcription...</span>}
            {recorder.wsStatus === 'fallback' && (
              <span className="text-warning">{recorder.wsMessage || 'Fallback audio capture'}</span>
            )}
          </div>
        </div>

        {/* Waveform Bars */}
        <div
          className="mt-3 h-10 flex items-center gap-1 px-2 rounded-[6px] border border-line bg-surface dark:bg-[#0B0B0B]"
          aria-hidden="true"
        >
          {recorder.waveformLevels.map((lvl, idx) => (
            <div
              key={idx}
              className={`flex-1 rounded-full transition-all duration-75 ${
                isRecordingActive && recorder.recordingState === 'recording'
                  ? 'bg-danger/75'
                  : 'bg-ink-muted/30'
              }`}
              style={{ height: `${Math.max(10, lvl)}%` }}
            />
          ))}
        </div>
      </div>

      {/* Live / Stored Transcript Workspace */}
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 space-y-4">
        {isRecordingActive && (
          <div className="p-3 rounded-[8px] border border-line bg-surface-secondary/50 dark:bg-[#141414] space-y-1.5">
            <div className="flex items-center justify-between text-[11.5px] uppercase tracking-wider text-ink-muted">
              <span>Live Transcription Stream (Silent Assistant)</span>
              <span>{recorder.finalSegments.length} finalized segments</span>
            </div>
            <p className="text-[14px] text-ink-primary leading-relaxed whitespace-pre-wrap min-h-[56px]">
              {recorder.finalSegments.map((s) => s.text).join(' ')}
              {recorder.interimText && (
                <span className="text-ink-muted italic"> {recorder.interimText}</span>
              )}
              {!liveTranscriptText && (
                <span className="text-ink-muted">Speak your legal observations clearly...</span>
              )}
            </p>
          </div>
        )}

        {/* Saved Recordings Selector */}
        {recordings.length > 0 && (
          <div className="space-y-2">
            <div className="text-[12px] font-medium text-ink-secondary">
              Saved Audio Recordings ({recordings.length})
            </div>
            <div className="space-y-1.5">
              {recordings.map((rec) => {
                const selected = rec.id === activeRec?.id;
                return (
                  <div
                    key={rec.id}
                    onClick={() => setSelectedRecId(rec.id)}
                    className={`cursor-pointer p-2.5 rounded-[8px] border flex flex-wrap items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-surface-selected dark:bg-[#181818] border-line-strong'
                        : 'bg-surface-secondary/40 dark:bg-[#121212] border-line hover:bg-surface-hover'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileAudio className="w-4 h-4 text-ink-secondary shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-ink-primary truncate">
                          {rec.title}
                        </div>
                        <div className="text-[11.5px] text-ink-muted">
                          {formatClock(rec.durationSeconds)} · {rec.detectedLanguage || rec.inputLanguage}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onPlayRecording(rec)}
                        title="Play original recording"
                      >
                        <Play className="w-3 h-3" />
                        Play
                      </Button>
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={transcribingRecId === rec.id}
                          onClick={async () => {
                            setTranscribingRecId(rec.id);
                            try {
                              await onTranscribeRecording(rec.id);
                            } finally {
                              setTranscribingRecId('');
                            }
                          }}
                        >
                          {rec.originalTranscript ? 'Re-transcribe' : 'Transcribe'}
                        </Button>
                      )}
                      <a
                        href={voiceApi.getRecordingAudioUrl(session.id, rec.id, { download: true })}
                        download={rec.originalFileName}
                        className="p-1.5 rounded-[6px] border border-line text-ink-secondary hover:text-ink-primary hover:bg-surface-hover"
                        title="Download original audio recording"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Separate Original vs Editable Transcript */}
        <div className="flex-1 flex flex-col space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-line bg-surface-secondary">
              <button
                type="button"
                onClick={() => setTranscriptView('edited')}
                className={`px-2.5 py-1 rounded-[5px] text-[12px] transition-colors ${
                  transcriptView === 'edited'
                    ? 'bg-surface dark:bg-[#222222] text-ink-primary font-medium'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Editable Legal Transcript
              </button>
              <button
                type="button"
                onClick={() => setTranscriptView('original')}
                className={`px-2.5 py-1 rounded-[5px] text-[12px] transition-colors ${
                  transcriptView === 'original'
                    ? 'bg-surface dark:bg-[#222222] text-ink-primary font-medium'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Original Verbatim Capture
              </button>
            </div>

            {canEdit && (
              <div className="flex items-center gap-1.5">
                {transcriptView === 'edited' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={savingTranscript}
                    onClick={handleSaveTranscriptEdits}
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Transcript
                  </Button>
                )}
                <Button
                  size="sm"
                  loading={generatingNotes}
                  onClick={() => onGenerateNotes({ transcriptOverride: editableDraft })}
                >
                  {generatingNotes ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Generate Structured Notes
                </Button>
              </div>
            )}
          </div>

          {transcriptView === 'edited' ? (
            <Textarea
              rows={8}
              disabled={!canEdit}
              value={editableDraft}
              onChange={(e) => setEditableDraft(e.target.value)}
              placeholder="Transcribed legal opinion text appears here and can be refined without altering the original verbatim capture..."
            />
          ) : (
            <div className="p-3 rounded-[8px] border border-line bg-surface-secondary/50 dark:bg-[#131313] min-h-[180px] text-[13.5px] text-ink-secondary whitespace-pre-wrap leading-relaxed">
              {activeRec?.originalTranscript ||
                session?.liveDraftTranscript ||
                'No verbatim original transcript saved yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
