import { useRef, useState } from 'react';
import { Mic, MicOff, X, Languages, ArrowRightLeft, AlertCircle } from 'lucide-react';
import { Language } from '../types';
import {
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
  translateTextApi,
} from '../lib/aiClient';

interface LiveTranslateModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  lowEndFastMode: boolean;
}

export function LiveTranslateModal({
  open,
  onClose,
  language,
  lowEndFastMode,
}: LiveTranslateModalProps) {
  const [targetLang, setTargetLang] = useState<Language>(language === 'en' ? 'ur' : 'en');
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [inputText, setInputText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Voice WebSocket refs
  const [listening, setListening] = useState(false);
  const [inputTranscript, setInputTranscript] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  if (!open) return null;

  const stopVoiceSession = () => {
    setListening(false);
    try {
      processorRef.current?.disconnect();
      processorRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      inputCtxRef.current?.close();
      inputCtxRef.current = null;
      outputCtxRef.current?.close();
      outputCtxRef.current = null;
      wsRef.current?.close();
      wsRef.current = null;
    } catch {
      // Ignore cleanup errors
    }
    nextStartTimeRef.current = 0;
  };

  const handleClose = () => {
    stopVoiceSession();
    onClose();
  };

  const handleTranslateText = async () => {
    if (!inputText.trim()) return;
    setError('');
    setBusy(true);
    try {
      const result = await translateTextApi({
        text: inputText.trim(),
        targetLanguage: targetLang,
        lowEndFastMode,
      });
      setTranslatedText(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setBusy(false);
    }
  };

  const startVoiceSession = async () => {
    setError('');
    if (lowEndFastMode) {
      setError('Live voice translation is paused while Low-End Fast Mode is active.');
      return;
    }
    setInputTranscript('');
    setOutputTranscript('');
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${protocol}://${window.location.host}/ws/translate?target=${targetLang}`);
      wsRef.current = ws;

      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            ready?: boolean;
            error?: string;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
          };
          if (msg.error) {
            setError(msg.error);
            stopVoiceSession();
            return;
          }
          if (msg.inputTranscript) {
            setInputTranscript((prev) => (prev ? `${prev} ${msg.inputTranscript}` : msg.inputTranscript!));
          }
          if (msg.outputTranscript) {
            setOutputTranscript((prev) => (prev ? `${prev} ${msg.outputTranscript}` : msg.outputTranscript!));
          }
          if (msg.audio && outputCtxRef.current) {
            const float32 = pcm16Base64ToFloat32(msg.audio);
            const buf = outputCtxRef.current.createBuffer(1, float32.length, 24000);
            buf.getChannelData(0).set(float32);
            const src = outputCtxRef.current.createBufferSource();
            src.buffer = buf;
            src.connect(outputCtxRef.current.destination);
            const startAt = Math.max(outputCtxRef.current.currentTime, nextStartTimeRef.current);
            src.start(startAt);
            nextStartTimeRef.current = startAt + buf.duration;
          }
          if (msg.interrupted) {
            nextStartTimeRef.current = outputCtxRef.current?.currentTime || 0;
          }
        } catch {
          // Ignore malformed WS frame
        }
      };

      ws.onerror = () => {
        setError('Could not connect to live translation bridge.');
        stopVoiceSession();
      };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const base64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
          wsRef.current.send(JSON.stringify({ audio: base64 }));
        }
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);
      setListening(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Microphone access failed.');
      stopVoiceSession();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="glass-surface w-full max-w-xl rounded-2xl border border-[#D4AF37]/40 p-6 text-[#F8F9FA] shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Languages className="w-5 h-5 text-[#F3D27A]" />
            <h3 className="font-display text-lg font-bold text-[#F3D27A]">
              Live EN | اردو Translation
            </h3>
          </div>
          <button
            onClick={handleClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close translator"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0A1F44] border border-white/10">
            <button
              onClick={() => {
                stopVoiceSession();
                setMode('text');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'text' ? 'bg-[#D4AF37] text-[#0A1F44]' : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              Text Translate
            </button>
            <button
              onClick={() => setMode('voice')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'voice' ? 'bg-[#D4AF37] text-[#0A1F44]' : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              Live Speech (Gemini)
            </button>
          </div>

          <button
            onClick={() => setTargetLang((prev) => (prev === 'ur' ? 'en' : 'ur'))}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 text-xs font-medium text-[#F3D27A] hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            {targetLang === 'ur' ? 'EN → اردو' : 'اردو → EN'}
          </button>
        </div>

        <p className="mt-3 text-xs text-[#CBD5E1]">
          Amounts, bank details (J&amp;K Bank <span className="ltr-digits">0256010100002634</span>,{' '}
          <span className="ltr-digits">JAKA0QAMMAR</span>), and phone numbers (
          <span className="ltr-digits">8899203177</span>,{' '}
          <span className="ltr-digits">9086116055</span>) stay in standard <span className="ltr-digits">0-9</span> digits.
        </p>

        {lowEndFastMode && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] p-3 text-xs text-[#F3D27A]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Low-End Fast Mode is enabled. Turn it off in Admin Settings to run AI translation.</span>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-rose-400/40 bg-rose-950/60 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {mode === 'text' ? (
          <div className="mt-4 space-y-3">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={3}
              placeholder={
                targetLang === 'ur'
                  ? 'Type English message (e.g. Pending balance is ₹4,500. Call 8899203177)...'
                  : 'Type Urdu message...'
              }
              className="w-full rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              onClick={handleTranslateText}
              disabled={busy || lowEndFastMode || !inputText.trim()}
              className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-semibold text-sm hover:bg-[#F3D27A] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {busy ? 'Translating...' : targetLang === 'ur' ? 'Translate to اردو' : 'Translate to English'}
            </button>
            {translatedText && (
              <div
                dir={targetLang === 'ur' ? 'rtl' : 'ltr'}
                className={`rounded-xl bg-[#0E295B] border border-[#D4AF37]/30 p-4 text-base text-[#F8F9FA] ${
                  targetLang === 'ur' ? 'ur-leading' : ''
                }`}
              >
                {translatedText}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex justify-center">
              <button
                onClick={listening ? stopVoiceSession : startVoiceSession}
                disabled={lowEndFastMode}
                className={`min-h-[56px] px-6 rounded-xl font-semibold text-sm inline-flex items-center gap-2.5 cursor-pointer transition-transform active:scale-[0.98] disabled:opacity-50 ${
                  listening
                    ? 'bg-rose-600 text-white hover:bg-rose-500'
                    : 'bg-[#D4AF37] text-[#0A1F44] hover:bg-[#F3D27A]'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                {listening ? 'Stop Live Interpreter' : 'Start Live Speech Translate'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#0E295B] border border-white/10 p-3 min-h-[88px]">
                <div className="text-xs text-[#CBD5E1] mb-1.5">Heard</div>
                <div className="text-sm text-white">{inputTranscript || 'Speak into your mic...'}</div>
              </div>
              <div
                dir={targetLang === 'ur' ? 'rtl' : 'ltr'}
                className="rounded-xl bg-[#0E295B] border border-[#D4AF37]/30 p-3 min-h-[88px]"
              >
                <div className="text-xs text-[#F3D27A] mb-1.5">Translated Speech</div>
                <div className="text-sm text-white">{outputTranscript || 'Audio translation plays automatically...'}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
