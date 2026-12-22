import { apiClient } from './apiClient.js';

function resolveMediaUrl(relativePath) {
  const base = String(apiClient.defaults.baseURL || '/api/v1').replace(/\/+$/, '');
  return `${base}${relativePath.startsWith('/') ? relativePath : `/${relativePath}`}`;
}

export function buildLiveWsUrl({ ticket, sessionId, language = 'auto' }) {
  const explicit = String(import.meta.env.VITE_WS_BASE_URL || '').trim().replace(/\/+$/, '');
  let wsBase = '';

  if (explicit) {
    wsBase = explicit.endsWith('/api/v1/voice/live') ? explicit : `${explicit}/api/v1/voice/live`;
  } else {
    const apiBase = String(apiClient.defaults.baseURL || '/api/v1').trim();
    if (apiBase.startsWith('http')) {
      const url = new URL(apiBase);
      const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
      wsBase = `${wsProto}//${url.host}/api/v1/voice/live`;
    } else if (
      typeof window !== 'undefined' &&
      import.meta.env.PROD &&
      window.location.hostname.endsWith('vercel.app')
    ) {
      wsBase = 'wss://rprg.onrender.com/api/v1/voice/live';
    } else if (typeof window !== 'undefined') {
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsBase = `${wsProto}//${window.location.host}/api/v1/voice/live`;
    }
  }

  const params = new URLSearchParams();
  if (ticket) params.set('ticket', ticket);
  if (sessionId) params.set('sessionId', sessionId);
  if (language) params.set('language', language);
  return `${wsBase}?${params.toString()}`;
}

export const voiceApi = {
  getVoices: () => apiClient.get('/voice/voices').then((r) => r.data.data),

  createLiveTicket: (voiceSessionId) =>
    apiClient.post('/voice/live-ticket', { voiceSessionId }).then((r) => r.data.data),

  listSessions: (params) => apiClient.get('/voice/sessions', { params }).then((r) => r.data),

  createSession: (payload) => apiClient.post('/voice/sessions', payload).then((r) => r.data.data),

  getSession: (id) => apiClient.get(`/voice/sessions/${id}`).then((r) => r.data.data),

  updateSession: (id, payload) =>
    apiClient.patch(`/voice/sessions/${id}`, payload).then((r) => r.data.data),

  reviewSession: (id, status = 'REVIEWED') =>
    apiClient.post(`/voice/sessions/${id}/review`, { status }).then((r) => r.data.data),

  deleteSession: (id) => apiClient.delete(`/voice/sessions/${id}`).then((r) => r.data.data),

  uploadDocument: async (sessionId, file, onProgress) => {
    const buf = await file.arrayBuffer();
    const res = await apiClient.post(`/voice/sessions/${sessionId}/documents/upload`, buf, {
      timeout: 120000,
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name || 'document'),
        'x-mime-type': encodeURIComponent(file.type || ''),
      },
      onUploadProgress: onProgress
        ? (e) => {
            if (e.total) onProgress(Math.round((e.loaded * 100) / e.total));
          }
        : undefined,
    });
    return res.data.data;
  },

  extractDocument: (sessionId, docId) =>
    apiClient
      .post(`/voice/sessions/${sessionId}/documents/${docId}/extract`, {}, { timeout: 180000 })
      .then((r) => r.data.data),

  summarizeDocument: (sessionId, docId, force = false) =>
    apiClient
      .post(
        `/voice/sessions/${sessionId}/documents/${docId}/summarize`,
        { force },
        { timeout: 120000 }
      )
      .then((r) => r.data.data),

  translateDocument: (sessionId, docId, targetLanguageCode, force = false) =>
    apiClient
      .post(
        `/voice/sessions/${sessionId}/documents/${docId}/translate`,
        { targetLanguageCode, force },
        { timeout: 120000 }
      )
      .then((r) => r.data.data),

  deleteDocument: (sessionId, docId) =>
    apiClient.delete(`/voice/sessions/${sessionId}/documents/${docId}`).then((r) => r.data.data),

  getDocumentFileUrl: (sessionId, docId, { download = false } = {}) =>
    resolveMediaUrl(
      `/voice/sessions/${sessionId}/documents/${docId}/file${download ? '?download=1' : ''}`
    ),

  fetchDocumentBlob: (sessionId, docId) =>
    apiClient
      .get(`/voice/sessions/${sessionId}/documents/${docId}/file`, {
        responseType: 'blob',
        timeout: 60000,
      })
      .then((r) => r.data),

  uploadRecording: async (
    sessionId,
    blob,
    { title, fileName, durationSeconds, inputLanguage, detectedLanguage } = {}
  ) => {
    const buf = await blob.arrayBuffer();
    const res = await apiClient.post(`/voice/sessions/${sessionId}/recordings/upload`, buf, {
      timeout: 120000,
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-recording-title': encodeURIComponent(title || ''),
        'x-file-name': encodeURIComponent(fileName || 'recording.webm'),
        'x-mime-type': encodeURIComponent(blob.type || 'audio/webm'),
        'x-duration-seconds': String(Math.round(durationSeconds || 0)),
        'x-input-language': encodeURIComponent(inputLanguage || 'auto'),
        'x-detected-language': encodeURIComponent(detectedLanguage || ''),
      },
    });
    return res.data.data;
  },

  updateRecording: (sessionId, recId, payload) =>
    apiClient.patch(`/voice/sessions/${sessionId}/recordings/${recId}`, payload).then((r) => r.data.data),

  transcribeRecording: (sessionId, recId, languageCode) =>
    apiClient
      .post(
        `/voice/sessions/${sessionId}/recordings/${recId}/transcribe`,
        { languageCode },
        { timeout: 120000 }
      )
      .then((r) => r.data.data),

  getRecordingAudioUrl: (sessionId, recId, { download = false } = {}) =>
    resolveMediaUrl(
      `/voice/sessions/${sessionId}/recordings/${recId}/audio${download ? '?download=1' : ''}`
    ),

  generateNotes: (sessionId, payload = {}) =>
    apiClient
      .post(`/voice/sessions/${sessionId}/notes/generate`, payload, { timeout: 120000 })
      .then((r) => r.data.data),

  addManualNote: (sessionId, payload) =>
    apiClient.post(`/voice/sessions/${sessionId}/notes`, payload).then((r) => r.data.data),

  updateNote: (sessionId, noteId, payload) =>
    apiClient.patch(`/voice/sessions/${sessionId}/notes/${noteId}`, payload).then((r) => r.data.data),

  deleteNote: (sessionId, noteId) =>
    apiClient.delete(`/voice/sessions/${sessionId}/notes/${noteId}`).then((r) => r.data.data),

  downloadNotesPdf: async (sessionId, fileNameHint = 'Legal-Notes.pdf') => {
    const res = await apiClient.post(
      `/voice/sessions/${sessionId}/notes/pdf`,
      {},
      { responseType: 'blob', timeout: 120000 }
    );
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileNameHint;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },

  narrate: (sessionId, payload) =>
    apiClient
      .post(`/voice/sessions/${sessionId}/narrate`, payload, { timeout: 120000 })
      .then((r) => r.data.data),

  synthesizeSegment: (sessionId, trackId, segmentIndex) =>
    apiClient
      .post(
        `/voice/sessions/${sessionId}/narrations/${trackId}/segments/${segmentIndex}/synthesize`,
        {},
        { timeout: 120000 }
      )
      .then((r) => r.data.data),

  getNarrationAudioUrl: (sessionId, trackId, segId, { download = false } = {}) =>
    resolveMediaUrl(
      `/voice/sessions/${sessionId}/narrations/${trackId}/segments/${segId}/audio${
        download ? '?download=1' : ''
      }`
    ),
};
