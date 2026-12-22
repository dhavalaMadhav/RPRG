import crypto from 'crypto';
import { WebSocketServer } from 'ws';
import { Modality } from '@google/genai';
import { getEnv } from '../config/env.js';
import { getLogger } from '../config/logger.js';
import { Session, User, VoiceSession } from '../models/index.js';
import { verifyAccessToken } from '../security/authentication/jwt.js';
import { getDefaultPermissionsForRole, hasAnyPermission } from '../security/permissions/rbac.js';
import { PERMISSIONS } from '../constants/index.js';
import { getGeminiClient, mapGeminiError } from './gemini.service.js';

const usedTickets = new Map();

function pruneUsedTickets() {
  const now = Date.now();
  for (const [jti, exp] of usedTickets.entries()) {
    if (exp < now) usedTickets.delete(jti);
  }
}

export function createLiveWsTicket({ userId, sessionId, voiceSessionId }) {
  const env = getEnv();
  pruneUsedTickets();
  const payload = {
    sub: String(userId),
    sid: String(sessionId),
    vsid: String(voiceSessionId || ''),
    jti: crypto.randomUUID(),
    exp: Date.now() + 90 * 1000,
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyLiveWsTicket(ticket) {
  const env = getEnv();
  pruneUsedTickets();
  if (!ticket || typeof ticket !== 'string' || !ticket.includes('.')) return null;

  const [data, sig] = ticket.split('.');
  const expectedSig = crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (usedTickets.has(parsed.jti)) return null;
    usedTickets.set(parsed.jti, parsed.exp);
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader).split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

async function authenticateUpgradeRequest(req, searchParams) {
  const ticket = searchParams.get('ticket');
  let sub = null;
  let sid = null;
  let voiceSessionId = searchParams.get('sessionId') || '';

  if (ticket) {
    const ticketPayload = verifyLiveWsTicket(ticket);
    if (!ticketPayload) return null;
    sub = ticketPayload.sub;
    sid = ticketPayload.sid;
    voiceSessionId = ticketPayload.vsid || voiceSessionId;
  } else {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies.rprg_access;
    if (!token) return null;
    try {
      const decoded = verifyAccessToken(token);
      sub = decoded.sub;
      sid = decoded.sid;
    } catch {
      return null;
    }
  }

  const [user, session] = await Promise.all([
    User.findById(sub).select('role isActive isActivated').lean(),
    Session.findOne({ _id: sid, userId: sub, revokedAt: null, expiresAt: { $gt: new Date() } }).lean(),
  ]);

  if (!user || !user.isActive || !user.isActivated || !session) {
    return null;
  }

  const permissions = getDefaultPermissionsForRole(user.role);
  if (!hasAnyPermission(permissions, [PERMISSIONS.PROPOSALS_CREATE, PERMISSIONS.PROPERTIES_CREATE, PERMISSIONS.PROPOSALS_UPDATE])) {
    return null;
  }

  if (voiceSessionId) {
    const vs = await VoiceSession.findOne({ _id: voiceSessionId, deletedAt: null }).select('_id').lean();
    if (!vs) return null;
  }

  return { userId: sub, sessionId: sid, voiceSessionId };
}

/**
 * Attaches authenticated Gemini Live Transcription WebSocket relay at /api/v1/voice/live.
 * Relays 16kHz PCM audio silently to Gemini and emits real-time interim/final transcript events.
 */
export function attachVoiceLiveWebSocket(httpServer) {
  const logger = getLogger();
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', async (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/api/v1/voice/live') {
        socket.destroy();
        return;
      }

      const authCtx = await authenticateUpgradeRequest(req, url.searchParams);
      if (!authCtx) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, authCtx, url.searchParams);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs, req, authCtx, searchParams) => {
    const env = getEnv();
    const langParam = String(searchParams.get('language') || 'auto').trim();
    let liveSession = null;
    let isClosing = false;

    const sendJson = (payload) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const ai = getGeminiClient();
      const languageCodes = langParam && langParam !== 'auto' ? [langParam] : [];

      liveSession = await ai.live.connect({
        model: env.GEMINI_STT_MODEL,
        config: {
          responseModalities: [Modality.TEXT],
          systemInstruction:
            'You are a silent legal dictation transcriber. Never generate spoken or conversational replies, advice, or interruptions. Support accurate verbatim transcription silently.',
          inputAudioTranscription: {
            ...(languageCodes.length > 0 ? { languageCodes } : {}),
            mode: 'SMART',
            customVocabulary: [
              'RPRG',
              'Sy. No.',
              'Mandal',
              'Taluq',
              'Pattadar',
              'Encumbrance Certificate',
              'Sale Deed',
              'Aadhaar',
              'PAN',
              'GSTIN',
              'CIBIL',
              'EMI',
            ],
          },
        },
        callbacks: {
          onopen: () => {
            sendJson({ type: 'ready', model: env.GEMINI_STT_MODEL, language: langParam || 'auto' });
          },
          onmessage: (msg) => {
            const sc = msg?.serverContent;
            if (!sc) return;

            if (sc.interimInputTranscription?.text) {
              sendJson({
                type: 'transcript',
                isFinal: false,
                text: sc.interimInputTranscription.text,
                languageCode: sc.interimInputTranscription.languageCode || '',
              });
            }

            if (sc.inputTranscription?.text) {
              sendJson({
                type: 'transcript',
                isFinal: true,
                finished: Boolean(sc.inputTranscription.finished),
                text: sc.inputTranscription.text,
                languageCode: sc.inputTranscription.languageCode || '',
              });
            }
          },
          onerror: (err) => {
            const mapped = mapGeminiError(err, 'Live transcription stream error.');
            logger.warn({ code: mapped.code }, 'Gemini live session error');
            sendJson({ type: 'error', code: mapped.code, message: mapped.message });
          },
          onclose: () => {
            if (!isClosing) {
              sendJson({ type: 'closed' });
              if (clientWs.readyState === clientWs.OPEN) {
                clientWs.close(1000, 'Live transcription ended');
              }
            }
          },
        },
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Unable to start Gemini Live Transcription session.');
      logger.warn({ code: mapped.code }, 'Failed to connect Gemini Live API');
      sendJson({ type: 'error', code: mapped.code, message: mapped.message });
      clientWs.close(1011, mapped.message.slice(0, 100));
      return;
    }

    clientWs.on('message', (data, isBinary) => {
      if (!liveSession) return;
      try {
        if (isBinary) {
          const b64 = Buffer.from(data).toString('base64');
          liveSession.sendRealtimeInput({
            audio: { data: b64, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }
        const msg = JSON.parse(String(data));
        if (msg.type === 'audio' && msg.data) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: msg.mimeType || 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'pause' || msg.type === 'audioStreamEnd') {
          liveSession.sendRealtimeInput({ audioStreamEnd: true });
        }
      } catch {
        // Ignore malformed client control frames cleanly
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      try {
        liveSession?.sendRealtimeInput?.({ audioStreamEnd: true });
        liveSession?.close?.();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  return wss;
}
