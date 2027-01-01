import { useEffect, useState } from 'react';
import {
  Lock,
  Unlock,
  Upload,
  Download,
  QrCode,
  ShieldAlert,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { LedgerStore, ModuleToggles } from '../../types';
import {
  generateRealQrDataUrl,
  localStorageAdapter,
} from '../../lib/storage';
import { buildOpenAmountUpiLink, downloadTextFile } from '../../lib/receiptEngine';
import { fetchActiveSessionsApi, revokeSessionApi } from '../../lib/aiClient';
import { formatDateShort } from '../../lib/i18n';

interface SettingsTabProps {
  store: LedgerStore;
  adminToken: string;
  onUpdateStore: (updater: (prev: LedgerStore) => LedgerStore) => void;
  onLogAudit: (action: string, entityId: string, reason?: string) => void;
}

export function SettingsTab({
  store,
  adminToken,
  onUpdateStore,
  onLogAudit,
}: SettingsTabProps) {
  const { branding, modules, auditLogs } = store;

  const [sessions, setSessions] = useState<
    Array<{ id: string; deviceLabel: string; issuedAt: string; lastSeenAt: string }>
  >([]);
  const [failedLogins, setFailedLogins] = useState<
    Array<{ id: string; attemptedId: string; userAgent: string; timestamp: string }>
  >([]);
  const [qrInput, setQrInput] = useState(buildOpenAmountUpiLink(branding));
  const [savedMsg, setSavedMsg] = useState('');

  const loadSessions = async () => {
    try {
      const data = await fetchActiveSessionsApi(adminToken);
      setSessions(data.sessions);
      setFailedLogins(data.failedLogins);
    } catch {
      // Ignore if token expired
    }
  };

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  const flashSaved = (msg: string) => {
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleUploadImage = (
    field: 'logoDataUrl' | 'bannerDataUrl' | 'scannerDataUrl',
    file?: File
  ) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      onUpdateStore((prev) => ({
        ...prev,
        branding: { ...prev.branding, [field]: url },
      }));
      onLogAudit(`Updated branding asset (${field})`, 'branding');
      flashSaved('Image updated and bound across the app and .img receipts.');
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateQr = async () => {
    if (!qrInput.trim()) return;
    const url = await generateRealQrDataUrl(qrInput.trim());
    onUpdateStore((prev) => ({
      ...prev,
      branding: { ...prev.branding, scannerDataUrl: url },
    }));
    onLogAudit('Generated new Scanner Vault QR', 'ACTIVE_FIXED_SCANNER');
    flashSaved('Scannable QR saved inside Scanner Vault.');
  };

  const handleToggleModule = (key: keyof ModuleToggles) => {
    onUpdateStore((prev) => ({
      ...prev,
      modules: { ...prev.modules, [key]: !prev.modules[key] },
    }));
  };

  const handleRevoke = async (sessionId: string) => {
    await revokeSessionApi(adminToken, sessionId);
    onLogAudit(`Revoked active admin session ${sessionId}`, sessionId);
    loadSessions();
  };

  return (
    <div className="space-y-6">
      {savedMsg && (
        <div className="rounded-xl bg-emerald-950/80 border border-emerald-400/40 px-4 py-3 text-xs text-emerald-200">
          {savedMsg}
        </div>
      )}

      {/* Brand Identity & Logo Binding */}
      <section className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 space-y-5">
        <h3 className="font-display text-base font-bold text-[#F3D27A]">
          Global Branding, Shop Name &amp; Bank Defaults
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Shop Name</label>
            <input
              type="text"
              value={branding.shopName}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, shopName: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Tagline</label>
            <input
              type="text"
              value={branding.tagline}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, tagline: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Primary Phone (Enquiry &amp; Call)</label>
            <input
              type="text"
              value={branding.primaryPhone}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, primaryPhone: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Secondary Owner Report Phone</label>
            <input
              type="text"
              value={branding.secondaryPhone}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, secondaryPhone: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Bank Name</label>
            <input
              type="text"
              value={branding.bankName}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, bankName: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Account Number</label>
            <input
              type="text"
              value={branding.accountNumber}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, accountNumber: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">IFSC Code</label>
            <input
              type="text"
              value={branding.ifscCode}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, ifscCode: e.target.value },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">APK 4-Digit Entry PIN</label>
            <input
              type="text"
              maxLength={4}
              value={branding.apkPin}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, apkPin: e.target.value.replace(/\D/g, '').slice(0, 4) },
                }))
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="flex items-center gap-4 rounded-xl bg-[#0A1F44] border border-white/10 p-4">
            <img
              src={branding.logoDataUrl}
              alt="Shop Logo"
              className="w-16 h-16 rounded-xl object-cover bg-white border border-[#D4AF37]/40"
            />
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-white">Global Shop Logo</div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage('logoDataUrl', e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl bg-[#0A1F44] border border-white/10 p-4">
            <img
              src={branding.bannerDataUrl}
              alt="Shop Banner"
              className="w-24 h-16 rounded-xl object-cover border border-[#D4AF37]/40"
            />
            <div className="space-y-1.5">
              <div className="text-sm font-semibold text-white">Login &amp; Header Banner</div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-[#F3D27A] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Replace Banner</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage('bannerDataUrl', e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Scanner Vault: ACTIVE_FIXED_SCANNER */}
      <section className="solid-surface rounded-2xl border border-[#D4AF37]/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#F3D27A]">
              Scanner Vault ({branding.scannerVaultKey})
            </h3>
            <p className="text-xs text-[#CBD5E1]">
              Upload, replace, or generate your fixed payment QR code. Locked QR binds onto every .img receipt.
            </p>
          </div>
          <button
            onClick={() =>
              onUpdateStore((prev) => ({
                ...prev,
                branding: { ...prev.branding, scannerLocked: !prev.branding.scannerLocked },
              }))
            }
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
              branding.scannerLocked
                ? 'bg-[#D4AF37] text-[#0A1F44]'
                : 'border border-white/20 bg-[#0A1F44] text-[#CBD5E1]'
            }`}
          >
            {branding.scannerLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            <span>{branding.scannerLocked ? 'Scanner Locked' : 'Unlocked (Editable)'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="bg-white p-3 rounded-2xl border-2 border-[#D4AF37] shrink-0">
            <img
              src={branding.scannerDataUrl}
              alt="Scanner Vault QR"
              className="w-44 h-44 object-contain"
            />
          </div>
          <div className="flex-1 w-full space-y-3">
            <label
              className={`min-h-[42px] px-4 rounded-xl inline-flex items-center gap-2 text-xs font-bold ${
                branding.scannerLocked
                  ? 'bg-white/10 text-slate-400 cursor-not-allowed'
                  : 'bg-[#D4AF37] text-[#0A1F44] cursor-pointer hover:bg-[#F3D27A]'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>Upload Real Scanner Photo</span>
              <input
                type="file"
                accept="image/*"
                disabled={branding.scannerLocked}
                className="hidden"
                onChange={(e) => handleUploadImage('scannerDataUrl', e.target.files?.[0])}
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={qrInput}
                disabled={branding.scannerLocked}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="UPI string or URL for QR"
                className="flex-1 min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits disabled:opacity-50"
              />
              <button
                onClick={handleGenerateQr}
                disabled={branding.scannerLocked}
                className="min-h-[40px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] text-[#F3D27A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <QrCode className="w-4 h-4" />
                <span>Generate QR</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Performance, Security & Module Toggles */}
      <section className="solid-panel rounded-2xl border border-white/15 p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-[#F3D27A]">
          Performance, Security &amp; Feature Controls
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              label: 'Low-End Fast Mode (Disables Blur & Heavy AI)',
              checked: branding.lowEndFastMode,
              onToggle: () =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, lowEndFastMode: !prev.branding.lowEndFastMode },
                })),
            },
            {
              label: 'Require Audit Reason on Edits / Deletes',
              checked: branding.requireEditReason,
              onToggle: () =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, requireEditReason: !prev.branding.requireEditReason },
                })),
            },
            {
              label: 'AI Triage (Gemini Decision 2)',
              checked: modules.aiTriage,
              onToggle: () => handleToggleModule('aiTriage'),
            },
            {
              label: 'AI Translation (EN | اردو)',
              checked: modules.aiTranslation,
              onToggle: () => handleToggleModule('aiTranslation'),
            },
            {
              label: 'AI Listen / TTS (Gemini TTS)',
              checked: modules.aiTts,
              onToggle: () => handleToggleModule('aiTts'),
            },
            {
              label: 'AI Background Intelligence',
              checked: modules.aiIntelligence,
              onToggle: () => handleToggleModule('aiIntelligence'),
            },
            {
              label: 'Customer Complaint Bot',
              checked: modules.complaintBot,
              onToggle: () => handleToggleModule('complaintBot'),
            },
            {
              label: 'Proof Vault Uploads',
              checked: modules.proofVault,
              onToggle: () => handleToggleModule('proofVault'),
            },
            {
              label: 'Incoming Goods (Maal Aaya)',
              checked: modules.incomingGoods,
              onToggle: () => handleToggleModule('incomingGoods'),
            },
          ].map((item) => (
            <button
              key={item.label}
              onClick={item.onToggle}
              className="flex items-center justify-between gap-3 rounded-xl bg-[#0A1F44] border border-white/10 p-3.5 text-left cursor-pointer hover:border-[#D4AF37]/40"
            >
              <span className="text-xs font-medium text-white">{item.label}</span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                  item.checked ? 'bg-[#D4AF37] text-[#0A1F44]' : 'bg-white/10 text-[#CBD5E1]'
                }`}
              >
                {item.checked ? 'ON' : 'OFF'}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Capacitor / APK Distribution Card */}
      <section className="solid-surface rounded-2xl border border-[#D4AF37]/30 p-5 space-y-4">
        <div className="flex items-center gap-2 text-[#F3D27A] font-display text-base font-bold">
          <Smartphone className="w-5 h-5" />
          <span>Customer Android APK Distribution</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Website URL (for View Bill deep links)</label>
            <input
              type="text"
              value={branding.websiteUrl}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, websiteUrl: e.target.value },
                }))
              }
              className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits"
            />
          </div>
          <div>
            <label className="block text-xs text-[#CBD5E1] mb-1">Direct APK Download URL</label>
            <input
              type="text"
              value={branding.apkDownloadUrl}
              onChange={(e) =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, apkDownloadUrl: e.target.value },
                }))
              }
              className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits"
            />
          </div>
        </div>
        <p className="text-xs text-[#CBD5E1]">
          Sideloading note shown on WhatsApp &amp; gates:{' '}
          <strong className="text-[#F3D27A]">Android warning aaye to More details -&gt; Install anyway</strong>.
          To preview the Customer APK surface inside this browser during testing, append{' '}
          <code className="ltr-digits text-[#F3D27A]">?surface=apk</code> to the URL.
        </p>
      </section>

      {/* Active Sessions & Failed Login Warnings */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="solid-surface rounded-2xl border border-white/15 p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#F3D27A]">
            Active Admin Sessions ({sessions.length})
          </h3>
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#0A1F44] p-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{s.deviceLabel}</div>
                  <div className="text-[#CBD5E1] ltr-digits">
                    {s.id} · {formatDateShort(s.issuedAt)}
                  </div>
                </div>
                <button
                  onClick={() => handleRevoke(s.id)}
                  className="px-3 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="solid-surface rounded-2xl border border-white/15 p-5 space-y-3">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-[#F3D27A]">
            <ShieldAlert className="w-4 h-4 text-amber-300" />
            <span>Failed Login Warnings ({failedLogins.length})</span>
          </div>
          {failedLogins.length === 0 ? (
            <p className="text-xs text-[#CBD5E1]">No failed login attempts recorded in this server session.</p>
          ) : (
            <div className="space-y-2">
              {failedLogins.slice(0, 6).map((f) => (
                <div key={f.id} className="rounded-xl bg-amber-950/50 border border-amber-400/30 p-3 text-xs text-amber-100">
                  Attempted ID: <strong className="ltr-digits">{f.attemptedId}</strong> · {f.userAgent} ·{' '}
                  {formatDateShort(f.timestamp)}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Backups & Audit Log */}
      <section className="solid-panel rounded-2xl border border-white/15 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#F3D27A]">
            JSON &amp; CSV Backup Bundles
          </h3>
          <button
            onClick={() => {
              const reset = localStorageAdapter.clearAndReset();
              onUpdateStore(() => reset);
              flashSaved('All records cleared. Ledger reset to a fresh empty start.');
            }}
            className="min-h-[36px] px-3 rounded-lg border border-white/20 text-xs text-[#CBD5E1] inline-flex items-center gap-1.5 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Clean Ledger</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() =>
              downloadTextFile(
                localStorageAdapter.exportJson(store),
                'bismillah-traders-backup.json',
                'application/json'
              )
            }
            className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Full JSON</span>
          </button>
          <button
            onClick={() =>
              downloadTextFile(
                localStorageAdapter.exportCustomersCsv(store),
                'customers.csv',
                'text/csv'
              )
            }
            className="min-h-[40px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] text-[#F3D27A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Customers CSV</span>
          </button>
          <button
            onClick={() =>
              downloadTextFile(
                localStorageAdapter.exportBillsCsv(store),
                'bills.csv',
                'text/csv'
              )
            }
            className="min-h-[40px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] text-[#F3D27A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Bills CSV</span>
          </button>
          <button
            onClick={() =>
              downloadTextFile(
                localStorageAdapter.exportPaymentsCsv(store),
                'payments.csv',
                'text/csv'
              )
            }
            className="min-h-[40px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] text-[#F3D27A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Payments CSV</span>
          </button>
        </div>

        <div className="pt-3 border-t border-white/10">
          <div className="text-xs font-semibold text-[#F3D27A] mb-2">
            Recent Audit Trail ({auditLogs.length})
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-white/10 text-xs">
            {auditLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-white">
                  [{log.actorRole}] {log.action}
                  {log.reason && <span className="text-[#CBD5E1]"> · Reason: {log.reason}</span>}
                </span>
                <span className="text-[#CBD5E1] ltr-digits">{formatDateShort(log.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
