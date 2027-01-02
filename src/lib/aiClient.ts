import './firebase';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { getApp } from 'firebase/app';
import { ChatMessage, Language, TriageResult } from '../types';

export interface IntelligenceResponse {
  task: 'owner_digest' | 'duplicate_check' | 'item_note_clarity';
  result: { headline: string; advisoryNote: string; highlights: string[]; cautionFlag: boolean };
  model: string;
}
export interface ChatResponse {
  reply: string;
  shouldCreateSlip: boolean;
  complaintSummary: string;
  routePhone: string;
  model: string;
}

async function call(url: string, body?: unknown, token?: string): Promise<any> {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error('This feature is not available yet.');
  return res.json();
}

export const fetchActiveSessionsApi = (token: string): Promise<{
  sessions: Array<{ id: string; deviceLabel: string; issuedAt: string; lastSeenAt: string }>;
  failedLogins: Array<{ id: string; attemptedId: string; userAgent: string; timestamp: string }>;
}> => call('/api/auth/sessions', undefined, token);

export const revokeSessionApi = async (token: string, sessionId: string) => {
  await call('/api/auth/sessions/revoke', { sessionId }, token);
};
export const adminLogoutApi = async (_token: string) => {};

export async function triageQueueItem(p: {
  token: string; queueType: 'approval' | 'proof' | 'complaint';
  payload: Record<string, unknown>; imageDataUrl?: string; lowEndFastMode: boolean;
}): Promise<TriageResult> {
  return call('/api/ai/triage', { queueType: p.queueType, payload: p.payload, imageDataUrl: p.imageDataUrl }, p.token);
}

export async function translateTextApi(p: { text: string; targetLanguage: Language; lowEndFastMode: boolean }): Promise<string> {
  return (await call('/api/ai/translate', { text: p.text, targetLanguage: p.targetLanguage })).translatedText || '';
}

export async function synthesizeSpeechApi(p: { text: string; language: Language; lowEndFastMode: boolean }) {
  const d = await call('/api/ai/tts', { text: p.text, language: p.language });
  const mimeType: string = d.mimeType || 'audio/wav';
  return { audioDataUrl: `data:${mimeType};base64,${d.audioBase64}`, mimeType };
}

export async function runIntelligenceApi(p: {
  token: string; task: 'owner_digest' | 'duplicate_check' | 'item_note_clarity';
  context: Record<string, unknown>; language: Language; lowEndFastMode: boolean;
}): Promise<IntelligenceResponse> {
  return call('/api/ai/intelligence', { task: p.task, context: p.context, language: p.language }, p.token);
}

export async function sendCustomerChatApi(p: {
  history: ChatMessage[]; message: string; language: Language; lowEndFastMode: boolean;
  customerContext?: {
    name: string; phone: string; pendingBalance: number; recentBillCount: number;
    shopName: string; primaryPhone: string; secondaryPhone: string;
  };
}): Promise<ChatResponse> {
  if (p.lowEndFastMode) throw new Error('Chat assistant paused in Low-End Fast Mode.');
  const c = p.customerContext;
  const model = getGenerativeModel(getAI(getApp(), { backend: new GoogleAIBackend() }), {
    model: 'gemini-3.5-flash-lite',
    generationConfig: { responseMimeType: 'application/json' },
    systemInstruction: `You are the customer help assistant of ${c?.shopName || 'Bismillah Traders'}.
Reply briefly in ${p.language === 'ur' ? 'Urdu' : 'simple English or Hinglish, matching the customer'}, using 0-9 digits.
Customer pending balance: ${c?.pendingBalance ?? 'unknown'} INR. Bills: ${c?.recentBillCount ?? 'unknown'}.
Never invent prices or change balances. No GST, returns, exchange, interest or late fees.
If unsure, give the shop phone ${c?.primaryPhone || '8899203177'}.
Answer as JSON: {"reply": string, "shouldCreateSlip": boolean, "complaintSummary": string}.
Set shouldCreateSlip true only for a real complaint.`,
  });
  const chat = p.history.slice(-8).map((m) => `${m.role}: ${m.text}`).join('\n');
  const result = await model.generateContent(`${chat}\nuser: ${p.message}`);
  const d = JSON.parse(result.response.text());
  return {
    reply: String(d.reply || ''),
    shouldCreateSlip: Boolean(d.shouldCreateSlip),
    complaintSummary: String(d.complaintSummary || ''),
    routePhone: c?.primaryPhone || '8899203177',
    model: 'gemini-3.5-flash-lite',
  };
}

export function float32ToPcm16Base64(input: Float32Array): string {
  const view = new DataView(new ArrayBuffer(input.length * 2));
  input.forEach((v, i) => {
    const s = Math.max(-1, Math.min(1, v));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  });
  let binary = '';
  new Uint8Array(view.buffer).forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
  return Float32Array.from(new Int16Array(bytes.buffer), (v) => v / 0x8000);
}
