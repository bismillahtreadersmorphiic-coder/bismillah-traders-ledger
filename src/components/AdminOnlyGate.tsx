import { Phone, MessageCircle, Download, Smartphone, ArrowLeft } from 'lucide-react';
import { BrandingConfig, Language } from '../types';
import { DICT, buildTelLink, buildWhatsAppLink } from '../lib/i18n';
import { BrandMark } from './BrandMark';

interface AdminOnlyGateProps {
  branding: BrandingConfig;
  language: Language;
  onToggleLanguage: () => void;
  onBackToLogin?: () => void;
}

export function AdminOnlyGate({
  branding,
  language,
  onToggleLanguage,
  onBackToLogin,
}: AdminOnlyGateProps) {
  const t = DICT[language];
  const isRtl = language === 'ur';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#0A1F44] text-[#F8F9FA] flex flex-col justify-between p-4 sm:p-6 relative"
    >
      <div
        className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
        style={{ backgroundImage: `url(${branding.bannerDataUrl})` }}
      />

      <header className="relative z-10 flex items-center justify-between max-w-4xl w-full mx-auto py-2">
        <BrandMark branding={branding} size="sm" showName />
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleLanguage}
            className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B]/90 text-xs font-semibold text-[#F3D27A] hover:bg-[#13387A] cursor-pointer whitespace-nowrap"
          >
            {language === 'en' ? 'EN | اردو' : 'اردو | EN'}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center py-8">
        <div className="glass-surface w-full max-w-lg rounded-2xl border border-[#D4AF37]/45 p-7 sm:p-9 text-center shadow-2xl">
          <div className="flex justify-center mb-5">
            <BrandMark branding={branding} size="xl" />
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F3D27A]">
            {branding.shopName}
          </h1>
          <p className="text-xs sm:text-sm italic text-[#CBD5E1] mt-1">
            {branding.tagline}
          </p>

          <div className="mt-6 py-3 px-4 rounded-xl bg-[#0A1F44]/90 border border-[#D4AF37]/30">
            <div className="text-sm font-semibold text-[#F3D27A]">
              {t.adminOnlyTitle} — Customers use the Android APK
            </div>
            <p className={`mt-2 text-sm text-[#CBD5E1] leading-relaxed ${isRtl ? 'ur-leading' : ''}`}>
              {t.adminOnlyMessage}
            </p>
          </div>

          <div className="mt-6 space-y-3">
            <a
              href={branding.apkDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F3D27A] transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.downloadApk}</span>
            </a>

            <div className="flex items-start gap-2.5 text-left rounded-xl bg-[#0E295B] border border-white/10 p-3 text-xs text-[#CBD5E1]">
              <Smartphone className="w-4 h-4 text-[#F3D27A] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#F3D27A]">Sideloading Note: </span>
                <span className="ltr-digits">{t.sideloadNote}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 space-y-3">
            <div className="text-xs text-[#CBD5E1]">
              Direct Shop Support &amp; Enquiries
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={buildTelLink(branding.primaryPhone)}
                className="min-h-[44px] px-3 rounded-xl border border-[#D4AF37]/40 bg-[#0E295B] text-[#F8F9FA] text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-[#13387A]"
              >
                <Phone className="w-3.5 h-3.5 text-[#F3D27A]" />
                <span>Call <span className="ltr-digits">{branding.primaryPhone}</span></span>
              </a>
              <a
                href={buildWhatsAppLink(
                  branding.primaryPhone,
                  `Assalamu Alaikum ${branding.shopName}, please send me the Customer Android APK link.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-emerald-900/60"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp <span className="ltr-digits">{branding.primaryPhone}</span></span>
              </a>
              <a
                href={buildTelLink(branding.secondaryPhone)}
                className="min-h-[44px] px-3 rounded-xl border border-white/15 bg-[#0E295B] text-[#F8F9FA] text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-[#13387A]"
              >
                <Phone className="w-3.5 h-3.5 text-[#F3D27A]" />
                <span>Call <span className="ltr-digits">{branding.secondaryPhone}</span></span>
              </a>
              <a
                href={buildWhatsAppLink(
                  branding.secondaryPhone,
                  `Assalamu Alaikum ${branding.shopName} Owner Desk, I need help with my account.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-emerald-900/60"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp <span className="ltr-digits">{branding.secondaryPhone}</span></span>
              </a>
            </div>
          </div>

          {onBackToLogin && (
            <button
              onClick={onBackToLogin}
              className="mt-5 inline-flex items-center gap-1.5 text-xs text-[#CBD5E1] hover:text-[#F3D27A] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to sign in</span>
            </button>
          )}
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-[#CBD5E1]/70 py-2">
        {branding.shopName} · <span className="ltr-digits">{branding.primaryPhone}</span> ·{' '}
        <span className="ltr-digits">{branding.secondaryPhone}</span>
      </footer>
    </div>
  );
}
