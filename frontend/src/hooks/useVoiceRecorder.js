import { useCallback, useEffect, useRef, useState } from 'react';
import { buildLiveWsUrl, voiceApi } from '../services/voice.api.js';
import { extractApiError } from '../services/apiClient.js';

function downsampleBuffer(float32Array, inputSampleRate, targetSampleRate = 16000) {
  if (inputSampleRate === targetSampleRate) {
    const int16 = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return int16.buffer;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const newLen = Math.round(float32Array.length / ratio);
  const int16 = new Int16Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < newLen) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Array.length; i++) {
      accum += float32Array[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    int16[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }

  return int16.buffer;
}

function chooseMediaRecorderMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

function mapMicPermissionError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Enable microphone access in your browser site settings and retry.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone input device was detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is currently in use by another application.';
  }
  return err?.message || 'Unable to access the device microphone.';
}

export function useVoiceRecorder({
  sessionId,
  language = 'auto',
  suppressLiveCapture = false,
  onSegmentFinalized,
  onIncrementalCapture,
}) {
  const [recordingState, setRecordingState] = useState('idle'); // idle | recording | paused | stopped
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [micError, setMicError] = useState('');
  const [wsStatus, setWsStatus] = useState('disconnected'); // disconnected | connecting | connected | fallback
  const [wsMessage, setWsMessage] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState('');
  const [interimText, setInterimText] = useState('');
  const [finalSegments, setFinalSegments] = useState([]);
  const [waveformLevels, setWaveformLevels] = useState(() => new Array(36).fill(4));
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedMimeType, setRecordedMimeType] = useState('audio/webm');

  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const processorRef = useRef(null);
  const chunksRef = useRef([]);
  const wsRef = useRef(null);
  const timerRef = useRef(null);
  const animFrameRef = useRef(null);
  const durationRef = useRef(0);
  const pausedRef = useRef(false);
  const suppressRef = useRef(suppressLiveCapture);
  const incrementalBufferRef = useRef('');
  const incrementalTimerRef = useRef(null);

  useEffect(() => {
    suppressRef.current = Boolean(suppressLiveCapture);
    if (suppressLiveCapture && wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({ type: 'pause' }));
      } catch {
        // Ignore WS send error on pause
      }
    }
  }, [suppressLiveCapture]);

  const cleanupHardware = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (incrementalTimerRef.current) {
      clearInterval(incrementalTimerRef.current);
      incrementalTimerRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    try {
      processorRef.current?.disconnect();
    } catch {
      // Ignore
    }
    processorRef.current = null;
    try {
      audioCtxRef.current?.close();
    } catch {
      // Ignore
    }
    audioCtxRef.current = null;
    analyserRef.current = null;

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'audioStreamEnd' }));
        }
        wsRef.current.close(1000, 'Recording finished');
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
  }, []);

  useEffect(() => () => cleanupHardware(), [cleanupHardware]);

  const startWaveformLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!analyserRef.current) return;
      if (pausedRef.current || suppressRef.current) {
        setWaveformLevels(new Array(36).fill(4));
      } else {
        analyser.getByteFrequencyData(dataArray);
        const bars = [];
        const step = Math.max(1, Math.floor(dataArray.length / 36));
        for (let i = 0; i < 36; i++) {
          const val = dataArray[i * step] || 0;
          bars.push(Math.max(4, Math.min(100, Math.round((val / 255) * 100))));
        }
        setWaveformLevels(bars);
      }
      animFrameRef.current = requestAnimationFrame(tick);
    };
    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  const connectLiveSocket = useCallback(async () => {
    if (!sessionId) return;
    setWsStatus('connecting');
    setWsMessage('');

    try {
      const { ticket } = await voiceApi.createLiveTicket(sessionId);
      const wsUrl = buildLiveWsUrl({ ticket, sessionId, language });
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setWsStatus('connected');
          } else if (msg.type === 'transcript') {
            if (msg.languageCode) {
              setDetectedLanguage(msg.languageCode);
            }
            if (msg.isFinal) {
              const clean = String(msg.text || '').trim();
              if (clean) {
                const seg = {
                  offsetSeconds: durationRef.current,
                  text: clean,
                  detectedLanguage: msg.languageCode || '',
                  isFinal: true,
                };
                setFinalSegments((prev) => [...prev, seg]);
                setInterimText('');
                incrementalBufferRef.current = `${incrementalBufferRef.current} ${clean}`.trim();
                onSegmentFinalized?.(seg);
              }
            } else {
              setInterimText(String(msg.text || ''));
            }
          } else if (msg.type === 'error') {
            setWsStatus('fallback');
            setWsMessage(
              msg.message ||
                'Live stream interrupted; recording audio continues and will transcribe on save.'
            );
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onerror = () => {
        setWsStatus('fallback');
        setWsMessage('Live transcription WebSocket unavailable; local audio capture active.');
      };

      ws.onclose = () => {
        setWsStatus((prev) => (prev === 'connected' ? 'disconnected' : prev));
      };
    } catch (err) {
      setWsStatus('fallback');
      setWsMessage(
        extractApiError(
          err,
          'Live transcription unavailable; continuing audio capture for post-recording transcription.'
        )
      );
    }
  }, [sessionId, language, onSegmentFinalized]);

  const startRecording = useCallback(async () => {
    setMicError('');
    setRecordedBlob(null);
    setFinalSegments([]);
    setInterimText('');
    setDetectedLanguage('');
    setDurationSeconds(0);
    durationRef.current = 0;
    pausedRef.current = false;
    chunksRef.current = [];
    incrementalBufferRef.current = '';

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Audio recording is not supported by this browser.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      mediaStreamRef.current = stream;

      const mime = chooseMediaRecorderMime();
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      setRecordedMimeType(recorder.mimeType || mime || 'audio/webm');
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyserRef.current = analyser;
      source.connect(analyser);

      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      processor.onaudioprocess = (ev) => {
        if (pausedRef.current || suppressRef.current) return;
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        const input = ev.inputBuffer.getChannelData(0);
        const pcmBuffer = downsampleBuffer(input, audioCtx.sampleRate, 16000);
        ws.send(pcmBuffer);
      };

      recorder.start(1000);
      setRecordingState('recording');
      startWaveformLoop();

      timerRef.current = setInterval(() => {
        if (!pausedRef.current) {
          durationRef.current += 1;
          setDurationSeconds(durationRef.current);
        }
      }, 1000);

      // Trigger incremental structured note capture roughly every 24s if new words arrived
      incrementalTimerRef.current = setInterval(() => {
        if (!pausedRef.current && incrementalBufferRef.current.split(/\s+/).length >= 16) {
          const textChunk = incrementalBufferRef.current;
          incrementalBufferRef.current = '';
          onIncrementalCapture?.(textChunk);
        }
      }, 24000);

      connectLiveSocket();
      return true;
    } catch (err) {
      setMicError(mapMicPermissionError(err));
      cleanupHardware();
      setRecordingState('idle');
      return false;
    }
  }, [cleanupHardware, connectLiveSocket, onIncrementalCapture, startWaveformLoop]);

  const pauseRecording = useCallback(() => {
    if (recordingState !== 'recording') return;
    pausedRef.current = true;
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'pause' }));
    }
    setRecordingState('paused');
  }, [recordingState]);

  const resumeRecording = useCallback(() => {
    if (recordingState !== 'paused') return;
    pausedRef.current = false;
    if (mediaRecorderRef.current?.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
    setRecordingState('recording');
  }, [recordingState]);

  const stopRecording = useCallback(() => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      const finalDuration = durationRef.current;
      const finalMime = recordedMimeType;

      if (!recorder || recorder.state === 'inactive') {
        cleanupHardware();
        setRecordingState('stopped');
        resolve({ blob: null, durationSeconds: finalDuration, usedFallback: wsStatus === 'fallback' });
        return;
      }

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: finalMime || 'audio/webm' });
        setRecordedBlob(blob);
        setWaveformLevels(new Array(36).fill(4));
        cleanupHardware();
        setRecordingState('stopped');
        resolve({
          blob,
          durationSeconds: finalDuration,
          usedFallback: wsStatus === 'fallback',
        });
      };

      try {
        recorder.stop();
      } catch {
        cleanupHardware();
        setRecordingState('stopped');
        resolve({ blob: null, durationSeconds: finalDuration, usedFallback: true });
      }
    });
  }, [cleanupHardware, recordedMimeType, wsStatus]);

  const resetRecordingState = useCallback(() => {
    cleanupHardware();
    setRecordingState('idle');
    setDurationSeconds(0);
    durationRef.current = 0;
    setRecordedBlob(null);
    setFinalSegments([]);
    setInterimText('');
    setDetectedLanguage('');
    setWsMessage('');
    setWsStatus('disconnected');
  }, [cleanupHardware]);

  return {
    recordingState,
    durationSeconds,
    micError,
    wsStatus,
    wsMessage,
    detectedLanguage,
    interimText,
    finalSegments,
    waveformLevels,
    recordedBlob,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetRecordingState,
  };
}
