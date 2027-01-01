import { ChatMessage, Language, TriageResult } from '../types';

export interface IntelligenceResponse {
  task: 'owner_digest' | 'duplicate_check' | 'item_note_clarity';
  result: {
    headline: string;
    advisoryNote: string;
    highlights: string[];
    cautionFlag: boolean;
  };
  model: string;
}

export interface ChatResponse {
  reply: string;
  shouldCreateSlip: boolean;
  complaintSummary: string;
  routePhone: string;
  model: string;
}

export async function adminLoginApi(
  id: string,
  password: string,
  surface: 'web' | 'apk'
): Promise<{ token: string; session: { id: string; deviceLabel: string; issuedAt: string; lastSeenAt: string } }> {
  const res = await fetch('/api/auth/admin-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, password, surface }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Login failed.');
  }
  return data;
}

export async function fetchActiveSessionsApi(token: string) {
  const res = await fetch('/api/auth/sessions', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load sessions.');
  return data as {
    sessions: Array<{ id: string; deviceLabel: string; issuedAt: string; lastSeenAt: string }>;
    failedLogins: Array<{ id: string; attemptedId: string; userAgent: string; timestamp: string }>;
  };
}

export async function revokeSessionApi(token: string, sessionId: string) {
  const res = await fetch('/api/auth/sessions/revoke', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ sessionId }),
  });
  if (!res.ok) throw new Error('Could not revoke session.');
}

export async function adminLogoutApi(token: string) {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);
}

// 1. Sort, score & decide (Gemini Decision 2)
export async function triageQueueItem(params: {
  token: string;
  queueType: 'approval' | 'proof' | 'complaint';
  payload: Record<string, unknown>;
  imageDataUrl?: string;
  lowEndFastMode: boolean;
}): Promise<TriageResult> {
  if (params.lowEndFastMode) {
    throw new Error('Skipped while Low-End Fast Mode is enabled.');
  }
  const res = await fetch('/api/ai/triage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      queueType: params.queueType,
      payload: params.payload,
      imageDataUrl: params.imageDataUrl,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Triage check failed.');
  }
  return data as TriageResult;
}

// 2. Text translation helper preserving 0-9 digits
export async function translateTextApi(params: {
  text: string;
  targetLanguage: Language;
  lowEndFastMode: boolean;
}): Promise<string> {
  if (params.lowEndFastMode) {
    throw new Error('Translation paused in Low-End Fast Mode.');
  }
  const res = await fetch('/api/ai/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: params.text, targetLanguage: params.targetLanguage }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Translation failed.');
  return data.translatedText || '';
}

// 3. Text-to-speech (Gemini 3.8 Flash Lite TTS -> unary WAV played directly)
export async function synthesizeSpeechApi(params: {
  text: string;
  language: Language;
  lowEndFastMode: boolean;
}): Promise<{ audioDataUrl: string; mimeType: string }> {
  if (params.lowEndFastMode) {
    throw new Error('Voice playback paused in Low-End Fast Mode.');
  }
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: params.text, language: params.language }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'TTS synthesis failed.');
  const mime = data.mimeType || 'audio/wav';
  return { audioDataUrl: `data:${mime};base64,${data.audioBase64}`, mimeType: mime };
}

// 4. Gemini Intelligence background helper (never modifies math)
export async function runIntelligenceApi(params: {
  token: string;
  task: 'owner_digest' | 'duplicate_check' | 'item_note_clarity';
  context: Record<string, unknown>;
  language: Language;
  lowEndFastMode: boolean;
}): Promise<IntelligenceResponse> {
  if (params.lowEndFastMode) {
    throw new Error('Background AI helper paused in Low-End Fast Mode.');
  }
  const res = await fetch('/api/ai/intelligence', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify({
      task: params.task,
      context: params.context,
      language: params.language,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Intelligence helper failed.');
  return data as IntelligenceResponse;
}

// 5. Gemini Chatbot for APK Complaint Bot
export async function sendCustomerChatApi(params: {
  history: ChatMessage[];
  message: string;
  language: Language;
  lowEndFastMode: boolean;
  customerContext?: {
    name: string;
    phone: string;
    pendingBalance: number;
    recentBillCount: number;
    shopName: string;
    primaryPhone: string;
    secondaryPhone: string;
  };
}): Promise<ChatResponse> {
  if (params.lowEndFastMode) {
    throw new Error('Chat assistant paused in Low-End Fast Mode.');
  }
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      history: params.history.map((m) => ({ role: m.role, text: m.text })),
      message: params.message,
      language: params.language,
      customerContext: params.customerContext,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Chatbot request failed.');
  return data as ChatResponse;
}

// PCM helpers for Live Speech-to-Speech Translation WebSocket
export function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}
