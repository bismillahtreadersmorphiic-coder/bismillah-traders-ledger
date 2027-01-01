import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  Square,
  Phone,
  MessageCircle,
  Upload,
  Star,
  Mic,
  MicOff,
  Send,
  FileImage,
  QrCode,
  Bot,
  BookOpen,
  Languages,
  LogOut,
  WifiOff,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Home,
} from 'lucide-react';
import {
  Bill,
  ChatMessage,
  ComplaintSlip,
  Customer,
  Language,
  LedgerStore,
  PaymentProof,
  SundayReview,
} from '../types';
import { DICT, buildTelLink, buildWhatsAppLink, formatDateShort, formatINR } from '../lib/i18n';
import { computeBillSubtotal, computeCustomerBalance, generateId } from '../lib/storage';
import { renderBillReceiptImage, buildBillWhatsAppCaption } from '../lib/receiptEngine';
import { sendCustomerChatApi, synthesizeSpeechApi } from '../lib/aiClient';
import { BrandMark } from './BrandMark';
import { ImagePreviewModal } from './ImagePreviewModal';
import { LiveTranslateModal } from './LiveTranslateModal';

interface CustomerPortalProps {
  store: LedgerStore;
  customer: Customer;
  language: Language;
  deepLinkBillId?: string | null;
  onClearDeepLink?: () => void;
  onToggleLanguage: () => void;
  onAddProof: (proof: PaymentProof) => void;
  onAddReview: (review: SundayReview) => void;
  onAddComplaint: (slip: ComplaintSlip) => void;
  onLogout: () => void;
}

type PortalTab = 'hisaab' | 'pay' | 'review' | 'bot';

export function CustomerPortal({
  store,
  customer,
  language,
  deepLinkBillId,
  onClearDeepLink,
  onToggleLanguage,
  onAddProof,
  onAddReview,
  onAddComplaint,
  onLogout,
}: CustomerPortalProps) {
  const t = DICT[language];
  const isRtl = language === 'ur';
  const { branding, modules } = store;

  const [tab, setTab] = useState<PortalTab>('hisaab');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [translateOpen, setTranslateOpen] = useState(false);

  // Audio TTS state
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsError, setTtsError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Receipt Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewImg, setPreviewImg] = useState('');
  const [previewFile, setPreviewFile] = useState('bill.png');
  const [previewCaption, setPreviewCaption] = useState('');

  // Proof upload
  const [proofAmount, setProofAmount] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofSuccess, setProofSuccess] = useState(false);

  // Sunday Review + Voice Recorder
  const [stars, setStars] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [voiceUrl, setVoiceUrl] = useState<string | undefined>(undefined);
  const [recording, setRecording] = useState(false);
  const [reviewSaved, setReviewSaved] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // 24/7 AI Complaint Bot
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      text:
        language === 'ur'
          ? `السلام علیکم ${customer.name}! میں ${branding.shopName} کا 24/7 مددگار ہوں۔ بل یا پیمنٹ کے بارے میں کوئی بھی سوال ہو یا شکایت درج کرنی ہو تو یہاں لکھیں۔`
          : `Assalamu Alaikum ${customer.name}! I am the 24/7 assistant for ${branding.shopName}. Ask about your balance or report any bill issue here and I will create a slip for the shop Admin.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  const customerBills = store.bills
    .filter((b) => b.customerId === customer.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const customerPayments = store.payments
    .filter((p) => p.customerId === customer.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const balance = computeCustomerBalance(
    customer.id,
    store.bills,
    store.payments,
    customer.manualBalanceDelta || 0
  );
  const customerProofs = store.paymentProofs.filter((p) => p.customerId === customer.id);

  // Account ownership check for /bill/[billId] deep link
  const deepLinkedBill = deepLinkBillId
    ? store.bills.find((b) => b.id.toLowerCase() === deepLinkBillId.toLowerCase()) || null
    : null;
  const deepLinkUnauthorized = Boolean(deepLinkedBill && deepLinkedBill.customerId !== customer.id);

  const handleOpenBillImage = async (bill: Bill) => {
    const dataUrl = await renderBillReceiptImage({
      bill,
      customer,
      branding,
      currentPending: balance.pendingBalance,
    });
    const caption = buildBillWhatsAppCaption({
      bill,
      customer,
      branding,
      currentPending: balance.pendingBalance,
      language,
    });
    setPreviewTitle(`${branding.shopName} · Bill ${bill.id}`);
    setPreviewImg(dataUrl);
    setPreviewFile(`${bill.id}.png`);
    setPreviewCaption(caption);
    setPreviewOpen(true);
  };

  const handleListenBalance = async () => {
    setTtsError('');
    if (ttsPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setTtsPlaying(false);
      return;
    }
    if (branding.lowEndFastMode || !modules.aiTts) {
      setTtsError(t.fastModeNotice);
      return;
    }

    const latest = customerBills[0];
    const spokenText =
      language === 'ur'
        ? `${branding.shopName}. السلام علیکم ${customer.name}. آپ کے باقی پیسے ${balance.pendingBalance} روپے ہیں۔ ${
            latest
              ? `آخری بل نمبر ${latest.id} کی تاریخ ${formatDateShort(latest.updatedAt)} ہے۔`
              : ''
          } ادائیگی یا کسی سوال کے لیے ${branding.primaryPhone} پر فون یا واٹس ایپ کریں۔`
        : `${branding.shopName}. Hello ${customer.name}. Your current pending balance is ${balance.pendingBalance} rupees. ${
            latest
              ? `Your latest bill ${latest.id} has grand total ${latest.grandTotal} rupees.`
              : ''
          } For any question, please call or WhatsApp ${branding.primaryPhone}.`;

    setTtsLoading(true);
    try {
      const { audioDataUrl } = await synthesizeSpeechApi({
        text: spokenText,
        language,
        lowEndFastMode: branding.lowEndFastMode,
      });
      const audio = new Audio(audioDataUrl);
      audioRef.current = audio;
      audio.onended = () => setTtsPlaying(false);
      audio.onerror = () => {
        setTtsPlaying(false);
        setTtsError('Audio playback failed.');
      };
      await audio.play();
      setTtsPlaying(true);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Voice playback unavailable.');
    } finally {
      setTtsLoading(false);
    }
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const imgUrl = String(reader.result || '');
      const proof: PaymentProof = {
        id: generateId('prf'),
        customerId: customer.id,
        imageDataUrl: imgUrl,
        amountClaimed: proofAmount ? Number(proofAmount) : undefined,
        note: proofNote.trim() || 'Uploaded via Customer APK',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };
      onAddProof(proof);
      setProofAmount('');
      setProofNote('');
      setProofSuccess(true);
      setTimeout(() => setProofSuccess(false), 5000);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToggleRecording = async () => {
    if (recording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => setVoiceUrl(String(reader.result || ''));
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      alert('Microphone permission is required to record a voice note.');
    }
  };

  const handleSubmitReview = () => {
    onAddReview({
      id: generateId('rev'),
      customerId: customer.id,
      stars,
      comment: reviewComment.trim() || undefined,
      voiceNoteUrl: voiceUrl,
      createdAt: new Date().toISOString(),
    });
    setReviewComment('');
    setVoiceUrl(undefined);
    setReviewSaved(true);
    setTimeout(() => setReviewSaved(false), 4000);
  };

  const handleSendChat = async () => {
    const msg = chatInput.trim();
    if (!msg || chatBusy) return;
    setChatError('');

    const userMsg: ChatMessage = {
      id: generateId('msg'),
      role: 'user',
      text: msg,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatBusy(true);

    try {
      const res = await sendCustomerChatApi({
        history: chatHistory,
        message: msg,
        language,
        lowEndFastMode: branding.lowEndFastMode,
        customerContext: {
          name: customer.name,
          phone: customer.phone,
          pendingBalance: balance.pendingBalance,
          recentBillCount: customerBills.length,
          shopName: branding.shopName,
          primaryPhone: branding.primaryPhone,
          secondaryPhone: branding.secondaryPhone,
        },
      });

      let slipCreatedId: string | undefined;
      if (res.shouldCreateSlip && res.complaintSummary) {
        const slipId = generateId('cmp');
        onAddComplaint({
          id: slipId,
          customerId: customer.id,
          summary: res.complaintSummary,
          transcript: `Customer: ${msg}\nAssistant: ${res.reply}`,
          status: 'Open',
          routePhone: res.routePhone || branding.primaryPhone,
          createdAt: new Date().toISOString(),
        });
        slipCreatedId = slipId;
      }

      setChatHistory([
        ...nextHistory,
        {
          id: generateId('msg'),
          role: 'assistant',
          text: res.reply,
          timestamp: new Date().toISOString(),
          slipCreatedId,
          routePhone: res.routePhone,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Assistant unavailable right now.');
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[#0A1F44] text-[#F8F9FA] flex flex-col">
      {/* Compact Sticky Top Strip (<= 60px to stay within 15% mobile cap) */}
      <header className="glass-surface sticky top-0 z-30 border-b border-[#D4AF37]/30 px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              setTab('hisaab');
              onClearDeepLink?.();
            }}
            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 border ${
              tab === 'hisaab' && !deepLinkBillId
                ? 'bg-[#D4AF37] text-[#0A1F44] border-[#F3D27A]'
                : 'bg-[#13387A] text-[#F3D27A] border-[#D4AF37]/40 hover:bg-[#19479A]'
            }`}
            aria-label={t.homeBtn}
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.homeBtn}</span>
          </button>
          <BrandMark branding={branding} size="sm" showName />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline text-xs font-medium text-[#CBD5E1] px-2">
            {branding.shopOpen ? t.shopOpen : t.shopClosed}
          </span>
          <button
            onClick={handleListenBalance}
            disabled={ttsLoading}
            className="min-h-[38px] px-2.5 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#F3D27A] cursor-pointer whitespace-nowrap disabled:opacity-60"
            title={t.listenToBill}
          >
            {ttsPlaying ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{ttsLoading ? '...' : ttsPlaying ? t.stopListening : language === 'ur' ? 'سنیں' : 'Listen'}</span>
          </button>
          <button
            onClick={onToggleLanguage}
            className="min-h-[38px] px-2.5 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-xs font-semibold text-[#F3D27A] cursor-pointer whitespace-nowrap"
          >
            {language === 'en' ? 'اردو' : 'EN'}
          </button>
          <button
            onClick={onLogout}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label={t.logout}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-5 pb-24 space-y-5">
        {!isOnline && (
          <div className="flex items-center gap-2.5 rounded-xl bg-amber-950/80 border border-amber-400/40 px-4 py-3 text-xs text-amber-100">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.offlineNotice}</span>
          </div>
        )}

        {branding.lowEndFastMode && (
          <div className="flex items-center gap-2 rounded-xl bg-[#0E295B] border border-[#D4AF37]/30 px-4 py-2.5 text-xs text-[#CBD5E1]">
            <AlertCircle className="w-4 h-4 text-[#F3D27A] shrink-0" />
            <span>{t.fastModeNotice}</span>
          </div>
        )}

        {ttsError && (
          <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{ttsError}</span>
            <button onClick={() => setTtsError('')} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Deep Link /bill/[billId] Ownership Gate */}
        {deepLinkBillId && (
          <div className="solid-panel rounded-2xl border border-[#D4AF37]/40 p-4 flex flex-wrap items-center justify-between gap-3">
            {deepLinkUnauthorized ? (
              <div className="flex items-center gap-2.5 text-sm text-rose-200">
                <ShieldAlert className="w-5 h-5 shrink-0 text-rose-400" />
                <span>Access denied: Bill {deepLinkBillId} belongs to another customer account.</span>
              </div>
            ) : deepLinkedBill ? (
              <div className="flex items-center justify-between w-full gap-3 flex-wrap">
                <div>
                  <div className="text-xs text-[#F3D27A]">Linked Bill</div>
                  <div className="font-mono-num text-base font-bold text-white">
                    {deepLinkedBill.id} · {formatINR(deepLinkedBill.grandTotal)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenBillImage(deepLinkedBill)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold cursor-pointer"
                  >
                    Open .img Receipt
                  </button>
                  {onClearDeepLink && (
                    <button
                      onClick={onClearDeepLink}
                      className="min-h-[40px] px-3 rounded-xl border border-white/20 text-xs text-[#CBD5E1] cursor-pointer"
                    >
                      Close
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between w-full text-sm text-[#CBD5E1]">
                <span>Bill ID <span className="ltr-digits">{deepLinkBillId}</span> was not found.</span>
                {onClearDeepLink && (
                  <button onClick={onClearDeepLink} className="underline text-xs cursor-pointer">
                    Dismiss
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 1: MERA HISAAB */}
        {tab === 'hisaab' && (
          <div className="space-y-5">
            {/* Hero Balance Card — solid luxury navy with gold hairline */}
            <section className="solid-panel rounded-2xl border border-[#D4AF37]/40 p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-[#CBD5E1]">
                    {branding.shopOpen ? t.shopOpen : t.shopClosed} · {customer.name} ·{' '}
                    <span className="ltr-digits">{customer.phone}</span>
                  </div>
                  <div className="text-sm text-[#F3D27A] mt-2 font-medium">
                    {balance.pendingBalance === 0 ? t.hisaabClear : t.pendingBalance}
                  </div>
                  <div className="ltr-digits text-4xl sm:text-5xl font-bold text-white mt-1">
                    {formatINR(balance.pendingBalance)}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={buildTelLink(branding.primaryPhone)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#F3D27A]"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.callShop}</span>
                  </a>
                  <a
                    href={buildWhatsAppLink(
                      branding.primaryPhone,
                      `Assalamu Alaikum ${branding.shopName}, my name is ${customer.name} (${customer.phone}). Enquiry regarding my balance ${formatINR(balance.pendingBalance)}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white font-semibold text-sm inline-flex items-center gap-2 hover:bg-emerald-500"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t.enquiryWhatsApp}</span>
                  </a>
                  {!branding.lowEndFastMode && modules.aiTranslation && (
                    <button
                      onClick={() => setTranslateOpen(true)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#0E295B] text-[#F3D27A] font-medium text-sm inline-flex items-center gap-2 hover:bg-[#16408B] cursor-pointer"
                    >
                      <Languages className="w-4 h-4" />
                      <span>{t.liveTranslate}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6 pt-5 border-t border-white/10">
                <div>
                  <div className="text-xs text-[#CBD5E1]">{t.totalBill}</div>
                  <div className="ltr-digits text-lg font-bold text-white mt-0.5">
                    {formatINR(balance.totalBilled)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#CBD5E1]">{t.paidReceived}</div>
                  <div className="ltr-digits text-lg font-bold text-emerald-300 mt-0.5">
                    {formatINR(balance.totalPaid)}
                  </div>
                </div>
              </div>
            </section>

            {/* Bills Feed (Solid razor-sharp surfaces, zero blur) */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#F3D27A]">{t.myBill}</h2>
                <span className="text-xs text-[#CBD5E1]">Tap any item to ask on WhatsApp</span>
              </div>

              {customerBills.length === 0 ? (
                <div className="solid-surface rounded-2xl border border-white/10 p-8 text-center text-sm text-[#CBD5E1]">
                  {t.noBillsYet}
                </div>
              ) : (
                customerBills.map((bill) => {
                  const itemsSub = computeBillSubtotal(bill.items);
                  return (
                    <article
                      key={bill.id}
                      className="ledger-row solid-surface rounded-2xl border border-[#D4AF37]/25 overflow-hidden"
                    >
                      <div className="px-4 sm:px-5 py-3.5 bg-[#0A1F44] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs sm:text-sm text-[#CBD5E1]">
                          <span className="ltr-digits font-bold text-[#F3D27A]">{bill.id}</span>
                          <span className="mx-2">·</span>
                          <span>{formatDateShort(bill.updatedAt)}</span>
                          <span className="mx-2">·</span>
                          <span>{bill.status === 'SETTLED' ? t.hisaabClear : 'Active'}</span>
                        </div>
                        <button
                          onClick={() => handleOpenBillImage(bill)}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#13387A] border border-[#D4AF37]/40 text-xs font-semibold text-[#F3D27A] inline-flex items-center gap-1.5 hover:bg-[#19479A] cursor-pointer"
                        >
                          <FileImage className="w-3.5 h-3.5" />
                          <span>{t.viewBill} (.img)</span>
                        </button>
                      </div>

                      <div className="divide-y divide-white/10">
                        {bill.items.map((item) => {
                          const lineTotal = item.qty * item.rate;
                          const itemWaText = `Assalamu Alaikum ${branding.shopName}, enquiry about item "${item.name}" (${item.qty} ${item.unit} @ ${formatINR(item.rate)} = ${formatINR(lineTotal)}) on Bill ${bill.id}.`;
                          return (
                            <a
                              key={item.id}
                              href={buildWhatsAppLink(branding.primaryPhone, itemWaText)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#13387A]/70 transition-colors min-h-[56px]"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-white truncate">
                                  {item.name}
                                </div>
                                <div className="text-xs text-[#CBD5E1] mt-0.5">
                                  <span className="ltr-digits">
                                    {item.qty} {item.unit} × {formatINR(item.rate)}
                                  </span>
                                  {item.noteTag && <span> · {item.noteTag}</span>}
                                </div>
                              </div>
                              <div className="text-right shrink-0 flex items-center gap-2.5">
                                <span className="ltr-digits text-sm font-bold text-[#F3D27A]">
                                  {formatINR(lineTotal)}
                                </span>
                                <MessageCircle className="w-4 h-4 text-emerald-400" />
                              </div>
                            </a>
                          );
                        })}
                      </div>

                      <div className="px-4 sm:px-5 py-3 bg-[#0A1F44]/70 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="text-[#CBD5E1]">
                          {t.todaysBill}: <span className="ltr-digits font-semibold text-white">{formatINR(itemsSub)}</span>
                          <span className="mx-2">·</span>
                          {t.previousBalance}:{' '}
                          <span className="ltr-digits font-semibold text-white">{formatINR(bill.previousBalance)}</span>
                        </div>
                        <div className="font-bold text-[#F3D27A]">
                          {t.totalBill}: <span className="ltr-digits">{formatINR(bill.grandTotal)}</span>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>

            {/* Recent Payments History */}
            <section className="solid-surface rounded-2xl border border-white/10 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 font-display text-sm font-bold text-[#F3D27A]">
                {t.paidReceived}
              </div>
              {customerPayments.length === 0 ? (
                <div className="p-5 text-xs text-[#CBD5E1]">No payments recorded yet.</div>
              ) : (
                <div className="divide-y divide-white/10">
                  {customerPayments.map((p) => (
                    <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <div className="font-medium text-white">
                          {p.method} · {formatDateShort(p.createdAt)}
                        </div>
                        {p.note && <div className="text-xs text-[#CBD5E1]">{p.note}</div>}
                      </div>
                      <div className="ltr-digits font-bold text-emerald-300">{formatINR(p.amount)}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: PAY & SCREENSHOT PROOF */}
        {tab === 'pay' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Locked Fixed Scanner Vault Block (solid white background for zero scan errors) */}
            <section className="solid-panel rounded-2xl border border-[#D4AF37]/40 p-5 text-center">
              <h2 className="font-display text-lg font-bold text-[#F3D27A]">{t.payViaScanner}</h2>
              <p className="text-xs text-[#CBD5E1] mt-1">
                {branding.scannerLocked ? 'Verified locked shop payment QR' : 'Shop payment QR'}
              </p>
              <div className="mt-4 inline-block rounded-2xl bg-white p-3 border-2 border-[#D4AF37]">
                <img
                  src={branding.scannerDataUrl}
                  alt="Fixed Shop Payment Scanner QR"
                  className="w-56 h-56 object-contain"
                />
              </div>

              <div className="mt-5 rounded-xl bg-[#0A1F44] border border-white/10 p-4 text-left space-y-1.5 text-sm">
                <div className="text-xs text-[#F3D27A] font-semibold">{t.bankDetails}</div>
                <div className="text-white font-semibold">{branding.bankName}</div>
                <div className="text-[#CBD5E1] text-xs">
                  A/C: <span className="ltr-digits text-white font-semibold">{branding.accountNumber}</span>
                </div>
                <div className="text-[#CBD5E1] text-xs">
                  IFSC: <span className="ltr-digits text-white font-semibold">{branding.ifscCode}</span>
                </div>
              </div>
            </section>

            {/* Upload Payment Screenshot */}
            <section className="solid-panel rounded-2xl border border-white/15 p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#F3D27A]">{t.sendScreenshot}</h2>
              <p className="text-xs text-[#CBD5E1]">
                After paying via UPI or J&amp;K Bank, upload your receipt screenshot here for shop Admin approval.
              </p>

              {proofSuccess && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-950/80 border border-emerald-400/40 p-3 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.proofSubmitted}</span>
                </div>
              )}

              <div>
                <label className="block text-xs text-[#CBD5E1] mb-1">Amount Paid (₹)</label>
                <input
                  type="number"
                  value={proofAmount}
                  onChange={(e) => setProofAmount(e.target.value)}
                  placeholder="e.g. 2000"
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-[#CBD5E1] mb-1">Note / Reference (Optional)</label>
                <input
                  type="text"
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="GPay / PhonePe / Bank transfer"
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <label className="flex flex-col items-center justify-center gap-2 min-h-[120px] rounded-xl border-2 border-dashed border-[#D4AF37]/50 bg-[#0A1F44] hover:bg-[#0E295B] cursor-pointer p-4 text-center">
                <Upload className="w-6 h-6 text-[#F3D27A]" />
                <span className="text-sm font-semibold text-[#F3D27A]">{t.uploadProof}</span>
                <span className="text-xs text-[#CBD5E1]">JPG or PNG screenshot</span>
                <input type="file" accept="image/*" onChange={handleProofFileChange} className="hidden" />
              </label>

              {customerProofs.length > 0 && (
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="text-xs font-semibold text-[#CBD5E1]">Your Submitted Screenshots</div>
                  {customerProofs.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#0A1F44] px-3 py-2 text-xs"
                    >
                      <span className="text-white truncate">
                        {pr.amountClaimed ? formatINR(pr.amountClaimed) : 'Screenshot'} · {formatDateShort(pr.createdAt)}
                      </span>
                      <span
                        className={
                          pr.status === 'APPROVED'
                            ? 'text-emerald-300 font-semibold'
                            : pr.status === 'REJECTED'
                            ? 'text-rose-300 font-semibold'
                            : 'text-[#F3D27A] font-semibold'
                        }
                      >
                        {pr.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: SUNDAY REVIEW */}
        {tab === 'review' && (
          <section className="solid-panel rounded-2xl border border-[#D4AF37]/40 p-6 max-w-xl mx-auto text-center space-y-5">
            <h2 className="font-display text-xl font-bold text-[#F3D27A]">{t.sundayReview}</h2>
            <p className="text-xs text-[#CBD5E1]">
              Share how satisfied you are with {branding.shopName} service and photo-bills.
            </p>

            {reviewSaved && (
              <div className="rounded-xl bg-emerald-950/80 border border-emerald-400/40 p-3 text-xs text-emerald-200">
                Thank you! Your review has been sent to the shop.
              </div>
            )}

            <div className="flex items-center justify-center gap-2 sm:gap-3" dir="ltr">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  onClick={() => setStars(s)}
                  className="min-h-[52px] min-w-[52px] rounded-xl bg-[#0A1F44] border border-[#D4AF37]/30 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  aria-label={`${s} stars`}
                >
                  <Star
                    className={`w-7 h-7 ${
                      s <= stars ? 'fill-[#D4AF37] text-[#F3D27A]' : 'text-slate-500'
                    }`}
                  />
                </button>
              ))}
            </div>

            <textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              rows={3}
              placeholder={language === 'ur' ? 'اپنی رائے یہاں لکھیں...' : 'Optional short feedback...'}
              className="w-full rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={handleToggleRecording}
                className={`min-h-[48px] px-5 rounded-xl font-semibold text-sm inline-flex items-center gap-2 cursor-pointer ${
                  recording
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#0E295B] border border-[#D4AF37]/40 text-[#F3D27A]'
                }`}
              >
                {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{recording ? t.stopVoice : t.recordVoice}</span>
              </button>
              {voiceUrl && (
                <audio controls src={voiceUrl} className="h-10 max-w-full" />
              )}
            </div>

            <button
              onClick={handleSubmitReview}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm hover:bg-[#F3D27A] cursor-pointer"
            >
              {t.submitReview}
            </button>
          </section>
        )}

        {/* TAB 4: 24/7 AI COMPLAINT BOT */}
        {tab === 'bot' && (
          <section className="solid-panel rounded-2xl border border-[#D4AF37]/40 flex flex-col h-[calc(100vh-210px)] min-h-[440px] max-h-[680px]">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Bot className="w-5 h-5 text-[#F3D27A]" />
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#F3D27A]">
                    24/7 {t.voiceComplaint}
                  </h2>
                  <p className="text-[11px] text-[#CBD5E1]">
                    Creates complaint slips for Admin · Routes urgent calls to{' '}
                    <span className="ltr-digits">{branding.primaryPhone}</span> /{' '}
                    <span className="ltr-digits">{branding.secondaryPhone}</span>
                  </p>
                </div>
              </div>
              <a
                href={buildTelLink(branding.primaryPhone)}
                className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call</span>
              </a>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chatHistory.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#D4AF37] text-[#0A1F44] font-medium'
                        : 'bg-[#0A1F44] border border-white/15 text-[#F8F9FA]'
                    } ${isRtl ? 'ur-leading' : ''}`}
                  >
                    <div>{m.text}</div>
                    {m.slipCreatedId && (
                      <div className="mt-2 pt-2 border-t border-white/15 text-xs text-[#F3D27A] font-semibold">
                        Complaint Slip created for Admin ({m.slipCreatedId})
                      </div>
                    )}
                    {m.routePhone && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <a
                          href={buildTelLink(m.routePhone)}
                          className="text-xs underline text-[#F3D27A]"
                        >
                          Call {m.routePhone}
                        </a>
                        <a
                          href={buildWhatsAppLink(m.routePhone, m.text)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs underline text-emerald-300"
                        >
                          WhatsApp {m.routePhone}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {chatBusy && (
                <div className="text-xs text-[#CBD5E1] px-2">Thinking...</div>
              )}
              {chatError && (
                <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 p-3 text-xs text-rose-200">
                  {chatError} — You can call <span className="ltr-digits">{branding.primaryPhone}</span> directly.
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="p-3 border-t border-white/10 flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendChat();
                }}
                disabled={branding.lowEndFastMode || chatBusy}
                placeholder={
                  branding.lowEndFastMode
                    ? 'Bot paused in Fast Mode — tap Call above'
                    : language === 'ur'
                    ? 'اپنا سوال یا شکایت لکھیں...'
                    : 'Describe your bill question or complaint...'
                }
                className="flex-1 min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none disabled:opacity-50"
              />
              <button
                onClick={handleSendChat}
                disabled={branding.lowEndFastMode || chatBusy || !chatInput.trim()}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#D4AF37] text-[#0A1F44] flex items-center justify-center hover:bg-[#F3D27A] disabled:opacity-50 cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Fixed Bottom Navigation (Thumb-zone ergonomic, <=64px, selective frosted glass) */}
      <nav className="glass-surface fixed bottom-0 left-0 right-0 z-30 border-t border-[#D4AF37]/30 pb-safe">
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {[
            { id: 'hisaab' as const, label: t.homeBtn, Icon: Home },
            { id: 'pay' as const, label: 'Pay & QR', Icon: QrCode },
            { id: 'review' as const, label: 'Review', Icon: Star },
            { id: 'bot' as const, label: t.askBot, Icon: Bot },
          ].map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  active ? 'text-[#F3D27A]' : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[80px]">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ImagePreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={previewTitle}
        imageDataUrl={previewImg}
        filename={previewFile}
        whatsappPhone={branding.primaryPhone}
        whatsappCaption={previewCaption}
      />

      <LiveTranslateModal
        open={translateOpen}
        onClose={() => setTranslateOpen(false)}
        language={language}
        lowEndFastMode={branding.lowEndFastMode}
      />
    </div>
  );
}
