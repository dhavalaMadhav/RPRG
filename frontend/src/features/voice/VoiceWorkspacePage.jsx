import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Columns,
  Download,
  FolderOpen,
  History,
  Link2,
  Loader2,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  PERMISSIONS,
  VOICE_STUDIO_VOICES,
  VOICE_SUPPORTED_LANGUAGES,
} from '../../constants/index.js';
import { propertiesApi } from '../../services/properties.api.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { voiceApi } from '../../services/voice.api.js';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder.js';
import { Button } from '../../components/ui/Button.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { VoiceDocumentPanel } from './VoiceDocumentPanel.jsx';
import { VoiceRecorderPanel } from './VoiceRecorderPanel.jsx';
import { VoiceNotesPanel } from './VoiceNotesPanel.jsx';
import { VoicePlayerBar } from './VoicePlayerBar.jsx';
import { SessionHistoryDrawer } from './SessionHistoryDrawer.jsx';

function buildTrackPlaylistItems(sessionId, track, autoPlayFirst = false) {
  if (!track) return [];
  const badgeMap = {
    DOCUMENT_FULL: 'Doc Reading',
    DOCUMENT_SUMMARY: 'AI Summary',
    DOCUMENT_TRANSLATED: 'Translated Doc',
    NOTES: 'Legal Notes',
  };
  const planned = track.plannedSegments?.length
    ? track.plannedSegments
    : (track.segments || []).map((s) => ({ index: s.index, title: s.title, pageNumber: s.pageNumber }));

  return planned.map((p, idx) => {
    const generated = (track.segments || []).find((s) => s.index === p.index);
    return {
      id: `${track.id}:${p.index}`,
      title: `${track.sourceLabel} — ${p.title || `Part ${p.index + 1}`}`,
      sourceBadge: badgeMap[track.mode] || 'Narration',
      audioUrl: generated
        ? `/voice/sessions/${sessionId}/narrations/${track.id}/segments/${generated.id}/audio`
        : '',
      downloadName: `${track.sourceLabel}-part-${p.index + 1}.wav`,
      sessionId,
      trackId: track.id,
      plannedIndex: p.index,
      isGenerated: Boolean(generated),
      autoPlay: idx === 0 && autoPlayFirst,
    };
  });
}

export function VoiceWorkspacePage() {
  const { id: routeSessionId } = useParams();
  const navigate = useNavigate();
  const { user, hasAnyPermission } = useAuth();
  const toast = useToast();

  const canEdit = hasAnyPermission([
    PERMISSIONS.PROPOSALS_CREATE,
    PERMISSIONS.PROPERTIES_CREATE,
    PERMISSIONS.PROPOSALS_UPDATE,
    PERMISSIONS.PROPERTIES_UPDATE,
  ]);

  const storageKey = user?.id ? `rprg_voice_active_session:${user.id}` : '';

  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [saveState, setSaveState] = useState('saved'); // saved | saving | error
  const [titleDraft, setTitleDraft] = useState('');
  const [mobileTab, setMobileTab] = useState('recorder'); // docs | recorder | notes
  const [collapsedPanels, setCollapsedPanels] = useState({
    docs: false,
    recorder: false,
    notes: false,
  });

  // Modals & Drawers
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const [voiceSettingsOpen, setVoiceSettingsOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  // Async action indicators
  const [generatingNotes, setGeneratingNotes] = useState(false);
  const [narrationBusyKey, setNarrationBusyKey] = useState('');
  const [isNarrationPlaying, setIsNarrationPlaying] = useState(false);

  // Player state
  const [playlist, setPlaylist] = useState([]);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const autoCreatedOnceRef = useRef(false);

  const { data: voiceCatalogData } = useQuery({
    queryKey: ['voice-catalog'],
    queryFn: voiceApi.getVoices,
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: historyResp,
    isLoading: historyLoading,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['voice-sessions-history', historySearch, historyStatus],
    queryFn: () =>
      voiceApi.listSessions({
        limit: 30,
        search: historySearch || undefined,
        status: historyStatus || undefined,
      }),
    enabled: Boolean(user),
  });

  const { data: propertiesList } = useQuery({
    queryKey: ['voice-link-properties'],
    queryFn: () => propertiesApi.list({ limit: 50 }),
    enabled: linkDialogOpen,
  });

  const { data: proposalsList } = useQuery({
    queryKey: ['voice-link-proposals'],
    queryFn: () => proposalsApi.list({ limit: 50 }),
    enabled: linkDialogOpen,
  });

  const voiceProfiles = voiceCatalogData?.voices || VOICE_STUDIO_VOICES;

  const persistActiveSessionId = useCallback(
    (id) => {
      if (storageKey && id) {
        localStorage.setItem(storageKey, id);
      }
    },
    [storageKey]
  );

  const loadSessionById = useCallback(
    async (id) => {
      setLoadingSession(true);
      try {
        const data = await voiceApi.getSession(id);
        setSession(data);
        setTitleDraft(data.title || '');
        persistActiveSessionId(data.id);
        if (routeSessionId !== data.id) {
          navigate(`/voice/${data.id}`, { replace: true });
        }
      } catch (err) {
        toast.error(extractApiError(err, 'Unable to load legal voice session.'));
      } finally {
        setLoadingSession(false);
      }
    },
    [navigate, persistActiveSessionId, routeSessionId, toast]
  );

  const handleCreateNewSession = useCallback(async () => {
    setSaveState('saving');
    try {
      const created = await voiceApi.createSession({
        title: `Legal Opinion Session · ${new Date().toLocaleDateString('en-IN')}`,
      });
      setSession(created);
      setTitleDraft(created.title);
      setPlaylist([]);
      persistActiveSessionId(created.id);
      navigate(`/voice/${created.id}`, { replace: true });
      refetchHistory();
      setSaveState('saved');
      toast.success('New legal voice session created.');
    } catch (err) {
      setSaveState('error');
      toast.error(extractApiError(err, 'Failed to create voice session.'));
    }
  }, [navigate, persistActiveSessionId, refetchHistory, toast]);

  // Initial session hydration on mount / route change
  useEffect(() => {
    if (!user) return;
    let active = true;

    const bootstrap = async () => {
      setLoadingSession(true);
      try {
        if (routeSessionId) {
          const data = await voiceApi.getSession(routeSessionId);
          if (!active) return;
          setSession(data);
          setTitleDraft(data.title || '');
          persistActiveSessionId(data.id);
          return;
        }

        const storedId = storageKey ? localStorage.getItem(storageKey) : '';
        if (storedId) {
          try {
            const data = await voiceApi.getSession(storedId);
            if (!active) return;
            setSession(data);
            setTitleDraft(data.title || '');
            navigate(`/voice/${data.id}`, { replace: true });
            return;
          } catch {
            localStorage.removeItem(storageKey);
          }
        }

        const list = await voiceApi.listSessions({ limit: 1 });
        if (!active) return;
        if (list?.data?.length > 0) {
          const latest = await voiceApi.getSession(list.data[0].id);
          if (!active) return;
          setSession(latest);
          setTitleDraft(latest.title || '');
          persistActiveSessionId(latest.id);
          navigate(`/voice/${latest.id}`, { replace: true });
        } else if (canEdit && !autoCreatedOnceRef.current) {
          autoCreatedOnceRef.current = true;
          const created = await voiceApi.createSession({
            title: 'Legal Opinion Session',
          });
          if (!active) return;
          setSession(created);
          setTitleDraft(created.title);
          persistActiveSessionId(created.id);
          navigate(`/voice/${created.id}`, { replace: true });
          refetchHistory();
        }
      } catch (err) {
        if (active) {
          toast.error(extractApiError(err, 'Unable to initialize Voice Module workspace.'));
        }
      } finally {
        if (active) setLoadingSession(false);
      }
    };

    bootstrap();
    return () => {
      active = false;
    };
  }, [user, routeSessionId, canEdit, storageKey, navigate, persistActiveSessionId, refetchHistory, toast]);

  const patchSession = useCallback(
    async (payload) => {
      if (!session?.id) return null;
      setSaveState('saving');
      try {
        const updated = await voiceApi.updateSession(session.id, payload);
        setSession(updated);
        setTitleDraft(updated.title || '');
        setSaveState('saved');
        return updated;
      } catch (err) {
        setSaveState('error');
        toast.error(extractApiError(err, 'Failed to save session changes.'));
        return null;
      }
    },
    [session?.id, toast]
  );

  // Automatic incremental structured note capture while recording
  const handleIncrementalCapture = useCallback(
    async (chunkText) => {
      if (!session?.id || !chunkText) return;
      try {
        const mergedDraft = `${session.liveDraftTranscript || ''} ${chunkText}`.trim();
        await voiceApi.updateSession(session.id, { liveDraftTranscript: mergedDraft });
        const { notes } = await voiceApi.generateNotes(session.id, {
          incremental: true,
          transcriptOverride: mergedDraft,
        });
        setSession((prev) => (prev ? { ...prev, liveDraftTranscript: mergedDraft, notes } : prev));
      } catch {
        // Silent incremental capture shouldn't interrupt active dictation
      }
    },
    [session?.id, session?.liveDraftTranscript]
  );

  const recorder = useVoiceRecorder({
    sessionId: session?.id || '',
    language: session?.languagePreferences?.recordingLanguage || 'auto',
    suppressLiveCapture: isNarrationPlaying,
    onIncrementalCapture: handleIncrementalCapture,
  });

  // Document Handlers
  const handleUploadFiles = async (files, setPercent) => {
    if (!session?.id) return [];
    const uploadedIds = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const doc = await voiceApi.uploadDocument(session.id, file, setPercent);
      uploadedIds.push(doc.id);
      setSession((prev) =>
        prev ? { ...prev, documents: [...(prev.documents || []), doc] } : prev
      );
      // Automatically trigger OCR / text extraction immediately
      try {
        const extracted = await voiceApi.extractDocument(session.id, doc.id);
        setSession((prev) =>
          prev
            ? {
                ...prev,
                documents: prev.documents.map((d) => (d.id === extracted.id ? extracted : d)),
              }
            : prev
        );
      } catch (err) {
        const refreshed = await voiceApi.getSession(session.id).catch(() => null);
        if (refreshed) setSession(refreshed);
        toast.error(extractApiError(err, `Text extraction failed for "${file.name}".`));
      }
    }
    return uploadedIds;
  };

  const handleExtractDocument = async (docId) => {
    if (!session?.id) return;
    try {
      const doc = await voiceApi.extractDocument(session.id, docId);
      setSession((prev) =>
        prev
          ? { ...prev, documents: prev.documents.map((d) => (d.id === doc.id ? doc : d)) }
          : prev
      );
      toast.success('Document content extracted successfully.');
    } catch (err) {
      const refreshed = await voiceApi.getSession(session.id).catch(() => null);
      if (refreshed) setSession(refreshed);
      toast.error(extractApiError(err, 'Unable to extract document content.'));
    }
  };

  const handleSummarizeDocument = async (docId, force) => {
    if (!session?.id) return;
    try {
      const doc = await voiceApi.summarizeDocument(session.id, docId, force);
      setSession((prev) =>
        prev
          ? { ...prev, documents: prev.documents.map((d) => (d.id === doc.id ? doc : d)) }
          : prev
      );
      toast.success('Document summary generated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to summarize document.'));
    }
  };

  const handleTranslateDocument = async (docId, targetLanguageCode, force) => {
    if (!session?.id) return;
    try {
      const doc = await voiceApi.translateDocument(session.id, docId, targetLanguageCode, force);
      setSession((prev) =>
        prev
          ? { ...prev, documents: prev.documents.map((d) => (d.id === doc.id ? doc : d)) }
          : prev
      );
      toast.success('Document translation ready.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to translate document.'));
    }
  };

  const handleDeleteDocument = async (docId) => {
    if (!session?.id) return;
    try {
      await voiceApi.deleteDocument(session.id, docId);
      setSession((prev) =>
        prev ? { ...prev, documents: prev.documents.filter((d) => d.id !== docId) } : prev
      );
      toast.success('Document removed from session.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete document.'));
    }
  };

  // Recorder & Transcript Handlers
  const handleSaveFinishedRecording = async ({
    blob,
    durationSeconds,
    usedFallback,
    finalSegments,
    detectedLanguage,
  }) => {
    if (!session?.id) return null;
    try {
      let rec = await voiceApi.uploadRecording(session.id, blob, {
        title: `Legal Dictation #${(session.recordings?.length || 0) + 1}`,
        fileName: `dictation-${Date.now()}.webm`,
        durationSeconds,
        inputLanguage: session.languagePreferences?.recordingLanguage || 'auto',
        detectedLanguage,
      });

      const liveText = finalSegments.map((s) => s.text).join(' ').trim();
      if (liveText && !usedFallback) {
        rec = await voiceApi.updateRecording(session.id, rec.id, {
          originalTranscript: liveText,
          editedTranscript: liveText,
          detectedLanguage,
          transcriptSegments: finalSegments,
        });
      } else {
        // Run fallback server-side Gemini audio transcription when WS was unavailable
        try {
          rec = await voiceApi.transcribeRecording(
            session.id,
            rec.id,
            session.languagePreferences?.recordingLanguage
          );
        } catch (err) {
          toast.error(extractApiError(err, 'Recording saved, but automatic transcription failed.'));
        }
      }

      const refreshed = await voiceApi.getSession(session.id);
      setSession(refreshed);
      toast.success('Original audio recording preserved.');

      if ((rec.editedTranscript || rec.originalTranscript)?.trim()) {
        handleGenerateNotes({ transcriptOverride: rec.editedTranscript || rec.originalTranscript });
      }
      return rec;
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save audio recording.'));
      return null;
    }
  };

  const handleSaveEditedTranscript = async ({ recordingId, editedTranscript }) => {
    if (!session?.id) return;
    setSaveState('saving');
    try {
      if (recordingId) {
        const updatedRec = await voiceApi.updateRecording(session.id, recordingId, {
          editedTranscript,
        });
        setSession((prev) =>
          prev
            ? {
                ...prev,
                recordings: prev.recordings.map((r) => (r.id === updatedRec.id ? updatedRec : r)),
              }
            : prev
        );
      } else {
        await patchSession({ liveEditedTranscript: editedTranscript });
      }
      setSaveState('saved');
      toast.success('Transcript edits saved.');
    } catch (err) {
      setSaveState('error');
      toast.error(extractApiError(err, 'Unable to save transcript edits.'));
    }
  };

  const handleTranscribeRecording = async (recId) => {
    if (!session?.id) return;
    try {
      const updatedRec = await voiceApi.transcribeRecording(
        session.id,
        recId,
        session.languagePreferences?.recordingLanguage
      );
      setSession((prev) =>
        prev
          ? {
              ...prev,
              recordings: prev.recordings.map((r) => (r.id === updatedRec.id ? updatedRec : r)),
            }
          : prev
      );
      toast.success('Audio transcription updated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to transcribe audio recording.'));
    }
  };

  // Structured Notes Handlers
  const handleGenerateNotes = async (payload = {}) => {
    if (!session?.id) return;
    setGeneratingNotes(true);
    try {
      const { notes } = await voiceApi.generateNotes(session.id, payload);
      setSession((prev) => (prev ? { ...prev, notes } : prev));
      toast.success('Structured legal notes generated.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to generate structured notes.'));
    } finally {
      setGeneratingNotes(false);
    }
  };

  const handleAddManualNote = async (payload) => {
    if (!session?.id) return;
    try {
      const { notes } = await voiceApi.addManualNote(session.id, payload);
      setSession((prev) => (prev ? { ...prev, notes } : prev));
      toast.success('Manual legal note added.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to add note.'));
    }
  };

  const handleUpdateNote = async (noteId, payload) => {
    if (!session?.id) return;
    try {
      const { notes } = await voiceApi.updateNote(session.id, noteId, payload);
      setSession((prev) => (prev ? { ...prev, notes } : prev));
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to update note.'));
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!session?.id) return;
    try {
      const { notes } = await voiceApi.deleteNote(session.id, noteId);
      setSession((prev) => (prev ? { ...prev, notes } : prev));
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete note.'));
    }
  };

  // Narration & Unified Player Handlers
  const startNarration = async (mode, doc = null, languageOverride = null) => {
    if (!session?.id) return;
    const sourceId = mode === 'NOTES' ? 'NOTES' : doc?.id;
    const langCode = languageOverride || session.languagePreferences?.narrationLanguage || 'en-IN';
    const busyKey =
      mode === 'DOCUMENT_TRANSLATED' ? `${mode}:${sourceId}:${langCode}` : `${mode}:${sourceId}`;

    setNarrationBusyKey(busyKey);
    try {
      const track = await voiceApi.narrate(session.id, {
        mode,
        sourceId,
        languageCode: langCode,
        voiceName: session.voicePreferences?.voiceName || 'Kore',
        style: session.voicePreferences?.style || 'PROFESSIONAL',
        speakingSpeed: session.voicePreferences?.speakingSpeed || 1.0,
        tone: session.voicePreferences?.tone || 'Clear Legal',
      });

      setSession((prev) => {
        if (!prev) return prev;
        const exists = (prev.narrations || []).some((n) => n.id === track.id);
        return {
          ...prev,
          narrations: exists
            ? prev.narrations.map((n) => (n.id === track.id ? track : n))
            : [...(prev.narrations || []), track],
        };
      });

      const items = buildTrackPlaylistItems(session.id, track, true);
      if (items.length > 0) {
        setPlaylist(items);
        setActiveTrackIndex(0);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to generate AI voice narration.'));
    } finally {
      setNarrationBusyKey('');
    }
  };

  const handlePlayRecording = (rec) => {
    if (!session?.id || !rec) return;
    setPlaylist([
      {
        id: `rec:${rec.id}`,
        title: rec.title,
        sourceBadge: 'Original Recording',
        audioUrl: `/voice/sessions/${session.id}/recordings/${rec.id}/audio`,
        downloadName: rec.originalFileName || 'recording.webm',
        sessionId: session.id,
        isGenerated: true,
        autoPlay: true,
      },
    ]);
    setActiveTrackIndex(0);
  };

  const handlePlayFullSession = async () => {
    if (!session?.id) return;
    const queue = [];

    for (const track of session.narrations || []) {
      if (track.mode !== 'NOTES') {
        queue.push(...buildTrackPlaylistItems(session.id, track, queue.length === 0));
      }
    }

    for (const rec of session.recordings || []) {
      queue.push({
        id: `rec:${rec.id}`,
        title: rec.title,
        sourceBadge: 'Original Recording',
        audioUrl: `/voice/sessions/${session.id}/recordings/${rec.id}/audio`,
        downloadName: rec.originalFileName,
        sessionId: session.id,
        isGenerated: true,
        autoPlay: queue.length === 0,
      });
    }

    const notesTrack = (session.narrations || []).find((t) => t.mode === 'NOTES');
    if (notesTrack) {
      queue.push(...buildTrackPlaylistItems(session.id, notesTrack, queue.length === 0));
    } else if (session.notes?.length > 0 && canEdit) {
      await startNarration('NOTES');
      return;
    }

    if (queue.length === 0) {
      if (session.documents?.some((d) => d.extractionStatus === 'READY') && canEdit) {
        const readyDoc = session.documents.find((d) => d.extractionStatus === 'READY');
        await startNarration('DOCUMENT_FULL', readyDoc);
        return;
      }
      toast.info('Add a document reading, voice recording, or structured note before playing full session.');
      return;
    }

    setPlaylist(queue);
    setActiveTrackIndex(0);
  };

  const handleNeedSegmentSynthesized = useCallback(
    async (trackId, segmentIndex) => {
      if (!session?.id) return null;
      const updatedTrack = await voiceApi.synthesizeSegment(session.id, trackId, segmentIndex);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              narrations: prev.narrations.map((t) =>
                t.id === updatedTrack.id ? updatedTrack : t
              ),
            }
          : prev
      );
      setPlaylist((prev) =>
        prev.map((item) => {
          if (item.trackId !== trackId || item.plannedIndex !== segmentIndex) return item;
          const seg = updatedTrack.segments?.find((s) => s.index === segmentIndex);
          if (!seg) return item;
          return {
            ...item,
            isGenerated: true,
            audioUrl: `/voice/sessions/${session.id}/narrations/${trackId}/segments/${seg.id}/audio`,
          };
        })
      );
      return updatedTrack;
    },
    [session?.id]
  );

  const handleDeleteSession = async (delId) => {
    try {
      await voiceApi.deleteSession(delId);
      if (storageKey && localStorage.getItem(storageKey) === delId) {
        localStorage.removeItem(storageKey);
      }
      refetchHistory();
      toast.success('Voice session and associated files permanently deleted.');
      if (delId === session?.id) {
        setSession(null);
        navigate('/voice', { replace: true });
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to delete session.'));
    }
  };

  const handleDownloadTranscriptText = () => {
    if (!session) return;
    const content = [
      `RPRG LEGAL VOICE SESSION: ${session.title} (${session.sessionCode})`,
      `Status: ${session.status}`,
      '',
      ...(session.recordings || []).map(
        (r) => `--- ${r.title} ---\n${r.editedTranscript || r.originalTranscript || ''}\n`
      ),
      session.liveEditedTranscript || session.liveDraftTranscript
        ? `--- Session Draft Transcript ---\n${session.liveEditedTranscript || session.liveDraftTranscript}`
        : '',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${session.sessionCode}-Transcript.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const visiblePanelCount =
    (!collapsedPanels.docs ? 1 : 0) +
    (!collapsedPanels.recorder ? 1 : 0) +
    (!collapsedPanels.notes ? 1 : 0);

  const colSpanClass =
    visiblePanelCount === 1
      ? 'lg:col-span-12'
      : visiblePanelCount === 2
        ? 'lg:col-span-6'
        : 'lg:col-span-4';

  const currentLangObj = useMemo(
    () =>
      VOICE_SUPPORTED_LANGUAGES.find(
        (l) => l.code === session?.languagePreferences?.narrationLanguage
      ) || VOICE_SUPPORTED_LANGUAGES[0],
    [session?.languagePreferences?.narrationLanguage]
  );

  if (loadingSession) {
    return (
      <div className="h-[70vh] flex items-center justify-center text-[14px] text-ink-muted gap-2">
        <Loader2 className="w-5 h-5 animate-spin" />
        Loading Legal Voice Workspace...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 lg:min-h-[calc(100vh-118px)]">
      {/* Top Session Header */}
      <div className="bg-surface dark:bg-[#0F0F0F] border border-line rounded-[10px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          {session ? (
            <>
              <div className="min-w-[200px] max-w-sm flex-1">
                <input
                  type="text"
                  value={titleDraft}
                  disabled={!canEdit}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => {
                    if (titleDraft.trim() && titleDraft.trim() !== session.title) {
                      patchSession({ title: titleDraft.trim() });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-full bg-transparent text-[17px] font-normal tracking-[-0.2px] text-ink-primary border-b border-transparent focus:border-line-strong focus:outline-none py-0.5"
                  aria-label="Session title"
                />
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted mt-0.5">
                  <span className="font-mono">{session.sessionCode}</span>
                  <span>·</span>
                  <span>
                    {saveState === 'saving'
                      ? 'Saving...'
                      : saveState === 'error'
                        ? 'Save failed'
                        : 'Saved'}
                  </span>
                  {session.linkedProperty && (
                    <>
                      <span>·</span>
                      <span className="text-ink-secondary">
                        Property: {session.linkedProperty.propertyCode}
                      </span>
                    </>
                  )}
                  {session.linkedProposal && (
                    <>
                      <span>·</span>
                      <span className="text-ink-secondary">
                        Proposal: {session.linkedProposal.proposalNumber}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <StatusBadge status={session.status} />
            </>
          ) : (
            <div className="text-[15px] text-ink-secondary">
              No active voice session selected.
            </div>
          )}
        </div>

        {/* Workspace Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Desktop Panel Toggle Bar */}
          <div className="hidden lg:flex items-center gap-1 px-1.5 py-1 rounded-[7px] border border-line bg-surface-secondary">
            <Columns className="w-3.5 h-3.5 text-ink-muted mx-1" />
            {[
              { key: 'docs', label: 'Docs' },
              { key: 'recorder', label: 'Voice' },
              { key: 'notes', label: 'Notes' },
            ].map((p) => {
              const isVisible = !collapsedPanels[p.key];
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() =>
                    setCollapsedPanels((prev) => {
                      const next = { ...prev, [p.key]: !prev[p.key] };
                      if (next.docs && next.recorder && next.notes) return prev;
                      return next;
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[11.5px] transition-colors ${
                    isVisible
                      ? 'bg-surface dark:bg-[#222222] text-ink-primary font-medium'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {session && canEdit && (
            <Button size="sm" variant="secondary" onClick={() => setLinkDialogOpen(true)}>
              <Link2 className="w-3.5 h-3.5" />
              Link Record
            </Button>
          )}

          {session && canEdit && (
            <Button size="sm" variant="secondary" onClick={() => setVoiceSettingsOpen(true)}>
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {currentLangObj.label} · {session.voicePreferences?.voiceName || 'Kore'}
            </Button>
          )}

          <Button size="sm" variant="secondary" onClick={() => setHistoryOpen(true)}>
            <History className="w-3.5 h-3.5" />
            Sessions
          </Button>

          {canEdit && (
            <Button size="sm" variant="outline" onClick={handleCreateNewSession}>
              <Plus className="w-3.5 h-3.5" />
              New
            </Button>
          )}

          {session && (
            <Button size="sm" variant="outline" onClick={handleDownloadTranscriptText}>
              <Download className="w-3.5 h-3.5" />
              Export .txt
            </Button>
          )}

          {session && canEdit && session.status !== 'COMPLETED' && (
            <Button
              size="sm"
              onClick={async () => {
                try {
                  const target = session.status === 'REVIEWED' ? 'COMPLETED' : 'REVIEWED';
                  const updated = await voiceApi.reviewSession(session.id, target);
                  setSession(updated);
                  toast.success(`Session marked as ${target.toLowerCase()}.`);
                } catch (err) {
                  toast.error(extractApiError(err, 'Unable to update review status.'));
                }
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {session.status === 'REVIEWED' ? 'Complete Session' : 'Mark Reviewed'}
            </Button>
          )}
        </div>
      </div>

      {/* Responsive Tabs on Mobile / Tablet */}
      <div className="flex lg:hidden items-center gap-1 p-1 rounded-[8px] border border-line bg-surface-secondary">
        {[
          { key: 'docs', label: `Documents (${session?.documents?.length || 0})` },
          { key: 'recorder', label: 'Recording & Transcript' },
          { key: 'notes', label: `Notes (${session?.notes?.length || 0})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setMobileTab(tab.key)}
            className={`flex-1 py-1.5 px-2 rounded-[6px] text-[12.5px] transition-colors ${
              mobileTab === tab.key
                ? 'bg-surface dark:bg-[#1E1E1E] text-ink-primary font-medium'
                : 'text-ink-secondary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3-Panel Main Legal Documentation Workspace */}
      {session ? (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {!collapsedPanels.docs && (
            <div
              className={`${colSpanClass} min-h-[460px] lg:min-h-0 ${
                mobileTab === 'docs' ? 'block' : 'hidden lg:block'
              }`}
            >
              <VoiceDocumentPanel
                sessionId={session.id}
                documents={session.documents || []}
                canEdit={canEdit}
                narrationLanguage={session.languagePreferences?.narrationLanguage || 'en-IN'}
                narrationBusyKey={narrationBusyKey}
                onUploadFiles={handleUploadFiles}
                onExtractDocument={handleExtractDocument}
                onSummarizeDocument={handleSummarizeDocument}
                onTranslateDocument={handleTranslateDocument}
                onDeleteDocument={handleDeleteDocument}
                onNarrateDocument={startNarration}
              />
            </div>
          )}

          {!collapsedPanels.recorder && (
            <div
              className={`${colSpanClass} min-h-[460px] lg:min-h-0 ${
                mobileTab === 'recorder' ? 'block' : 'hidden lg:block'
              }`}
            >
              <VoiceRecorderPanel
                session={session}
                canEdit={canEdit}
                recorder={recorder}
                isNarrationPlaying={isNarrationPlaying}
                onConfirmConsent={() =>
                  patchSession({ consentConfirmedAt: new Date().toISOString() })
                }
                onChangeRecordingLanguage={(lang) =>
                  patchSession({
                    languagePreferences: {
                      ...session.languagePreferences,
                      recordingLanguage: lang,
                    },
                  })
                }
                onSaveFinishedRecording={handleSaveFinishedRecording}
                onSaveEditedTranscript={handleSaveEditedTranscript}
                onTranscribeRecording={handleTranscribeRecording}
                onGenerateNotes={handleGenerateNotes}
                onPlayRecording={handlePlayRecording}
                generatingNotes={generatingNotes}
              />
            </div>
          )}

          {!collapsedPanels.notes && (
            <div
              className={`${colSpanClass} min-h-[460px] lg:min-h-0 ${
                mobileTab === 'notes' ? 'block' : 'hidden lg:block'
              }`}
            >
              <VoiceNotesPanel
                notes={session.notes || []}
                canEdit={canEdit}
                generatingNotes={generatingNotes}
                narrationBusyKey={narrationBusyKey}
                onAddNote={handleAddManualNote}
                onUpdateNote={handleUpdateNote}
                onDeleteNote={handleDeleteNote}
                onRegenerateNotes={() =>
                  handleGenerateNotes({ incremental: false, replaceAiDrafts: true })
                }
                onDownloadPdf={() =>
                  voiceApi.downloadNotesPdf(session.id, `${session.sessionCode}-Legal-Notes.pdf`)
                }
                onNarrateNotes={() => startNarration('NOTES')}
                onCopySuccess={(msg) => toast.success(msg)}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center border border-line rounded-[10px] bg-surface p-8 text-center">
          <FolderOpen className="w-10 h-10 text-ink-muted mb-2 opacity-50" />
          <p className="text-[15px] text-ink-primary">Open or create a Legal Voice Session</p>
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" onClick={() => setHistoryOpen(true)}>
              Browse Sessions
            </Button>
            {canEdit && <Button onClick={handleCreateNewSession}>Start New Session</Button>}
          </div>
        </div>
      )}

      {/* Bottom Unified Playback Bar */}
      {session && (
        <VoicePlayerBar
          playlist={playlist}
          activeIndex={activeTrackIndex}
          playbackSpeed={playbackSpeed}
          onSelectIndex={(idx, opts) => {
            setActiveTrackIndex(idx);
            if (opts?.autoPlay) {
              setPlaylist((prev) =>
                prev.map((item, i) => (i === idx ? { ...item, autoPlay: true } : item))
              );
            }
          }}
          onPlaybackSpeedChange={setPlaybackSpeed}
          onNeedSegmentSynthesized={handleNeedSegmentSynthesized}
          onPlayFullSession={handlePlayFullSession}
          onPlayingStateChange={setIsNarrationPlaying}
          onError={(msg) => toast.error(msg)}
        />
      )}

      {/* Session History Drawer / Modal */}
      <SessionHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        sessions={historyResp?.data || []}
        activeSessionId={session?.id || ''}
        loading={historyLoading}
        canEdit={canEdit}
        search={historySearch}
        statusFilter={historyStatus}
        onSearchChange={setHistorySearch}
        onStatusFilterChange={setHistoryStatus}
        onSelectSession={loadSessionById}
        onCreateNewSession={handleCreateNewSession}
        onDeleteSession={handleDeleteSession}
      />

      {/* Voice Modulation & Language Preferences Modal */}
      <Dialog
        open={voiceSettingsOpen}
        onClose={() => setVoiceSettingsOpen(false)}
        title="Voice Modulation & Languages"
        description="Configure transcription language, AI narration voice profile, style, and speaking pace."
      >
        {session && (
          <div className="space-y-4">
            <Select
              label="Transcription & Notes Language"
              value={session.languagePreferences?.transcriptionLanguage || 'en-IN'}
              onChange={(e) =>
                patchSession({
                  languagePreferences: {
                    ...session.languagePreferences,
                    transcriptionLanguage: e.target.value,
                  },
                })
              }
              options={VOICE_SUPPORTED_LANGUAGES.map((l) => ({
                value: l.code,
                label: l.label,
              }))}
            />

            <Select
              label="Default AI Narration Output Language"
              value={session.languagePreferences?.narrationLanguage || 'en-IN'}
              onChange={(e) =>
                patchSession({
                  languagePreferences: {
                    ...session.languagePreferences,
                    narrationLanguage: e.target.value,
                  },
                })
              }
              options={VOICE_SUPPORTED_LANGUAGES.map((l) => ({
                value: l.code,
                label: l.label,
              }))}
            />

            <Select
              label="AI Studio Voice Profile (No Voice Cloning)"
              value={session.voicePreferences?.voiceName || 'Kore'}
              onChange={(e) => {
                const picked = voiceProfiles.find((v) => v.id === e.target.value);
                patchSession({
                  voicePreferences: {
                    ...session.voicePreferences,
                    voiceName: e.target.value,
                    gender: picked?.gender || 'NEUTRAL',
                  },
                });
              }}
              options={voiceProfiles.map((v) => ({
                value: v.id,
                label: `${v.label} · ${v.gender}`,
              }))}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Narration Style"
                value={session.voicePreferences?.style || 'PROFESSIONAL'}
                onChange={(e) =>
                  patchSession({
                    voicePreferences: {
                      ...session.voicePreferences,
                      style: e.target.value,
                    },
                  })
                }
                options={[
                  { value: 'PROFESSIONAL', label: 'Professional (Default)' },
                  { value: 'NEUTRAL', label: 'Neutral' },
                  { value: 'CONVERSATIONAL', label: 'Conversational' },
                ]}
              />

              <Select
                label="Speaking Pace"
                value={String(session.voicePreferences?.speakingSpeed || 1)}
                onChange={(e) =>
                  patchSession({
                    voicePreferences: {
                      ...session.voicePreferences,
                      speakingSpeed: Number(e.target.value),
                    },
                  })
                }
                options={[
                  { value: '0.8', label: '0.8x · Measured' },
                  { value: '1', label: '1.0x · Natural' },
                  { value: '1.15', label: '1.15x · Crisp' },
                  { value: '1.35', label: '1.35x · Fast' },
                ]}
              />
            </div>

            <Input
              label="Delivery Tone"
              value={session.voicePreferences?.tone || 'Clear Legal'}
              onChange={(e) =>
                setSession((prev) =>
                  prev
                    ? {
                        ...prev,
                        voicePreferences: { ...prev.voicePreferences, tone: e.target.value },
                      }
                    : prev
                )
              }
              onBlur={(e) =>
                patchSession({
                  voicePreferences: {
                    ...session.voicePreferences,
                    tone: e.target.value.trim() || 'Clear Legal',
                  },
                })
              }
              placeholder="Clear Legal, Calm Formal, Methodical..."
            />

            <div className="flex justify-end pt-2">
              <Button onClick={() => setVoiceSettingsOpen(false)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Link Property / Loan Proposal Modal */}
      <Dialog
        open={linkDialogOpen}
        onClose={() => setLinkDialogOpen(false)}
        title="Associate Property or Loan Proposal"
        description="Optionally bind this legal opinion session to an existing RPRG property record or loan proposal."
      >
        {session && (
          <div className="space-y-4">
            <Select
              label="Linked Property"
              value={session.linkedPropertyId || ''}
              onChange={(e) => patchSession({ linkedPropertyId: e.target.value || null })}
              options={[
                { value: '', label: 'Independent Session (No linked property)' },
                ...(propertiesList?.data || []).map((p) => ({
                  value: p.id || p._id,
                  label: `${p.propertyCode} — ${p.village || p.district || p.propertyType}`,
                })),
              ]}
            />

            <Select
              label="Linked Loan Proposal"
              value={session.linkedProposalId || ''}
              onChange={(e) => patchSession({ linkedProposalId: e.target.value || null })}
              options={[
                { value: '', label: 'Independent Session (No linked loan proposal)' },
                ...(proposalsList?.data || []).map((p) => ({
                  value: p.id || p._id,
                  label: `${p.proposalNumber} — ${p.applicantName}`,
                })),
              ]}
            />

            <div className="flex justify-end pt-2">
              <Button onClick={() => setLinkDialogOpen(false)}>Done</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
