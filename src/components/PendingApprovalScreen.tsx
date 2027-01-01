import { Clock, Ban, Phone, MessageCircle, LogOut } from 'lucide-react';
import { BrandingConfig, Customer, Language } from '../types';
import { DICT, buildTelLink, buildWhatsAppLink } from '../lib/i18n';
import { BrandMark } from './BrandMark';

interface PendingApprovalScreenProps {
  branding: BrandingConfig;
  customer: Customer;
  language: Language;
  onToggleLanguage: () => void;
  onLogout: () => void;
}

export function PendingApprovalScreen({
  branding,
  customer,
  language,
  onToggleLanguage,
  onLogout,
}: PendingApprovalScreenProps) {
  const t = DICT[language];
  const isRtl = language === 'ur';
  const isBlocked = customer.status === 'BLOCKED';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#0A1F44] text-[#F8F9FA] flex flex-col items-center justify-center p-4"
    >
      <div className="glass-surface w-full max-w-md rounded-2xl border border-[#D4AF37]/45 p-7 text-center shadow-2xl">
        <div className="flex justify-between items-center mb-4">
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logout}</span>
          </button>
          <button
            onClick={onToggleLanguage}
            className="px-2.5 py-1 rounded-lg border border-[#D4AF37]/40 text-xs text-[#F3D27A] cursor-pointer"
          >
            {language === 'en' ? 'EN | اردو' : 'اردو | EN'}
          </button>
        </div>

        <div className="flex justify-center mb-4">
          <BrandMark branding={branding} size="lg" />
        </div>

        <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#F3D27A] mb-2">
          {isBlocked ? <Ban className="w-4 h-4 text-rose-400" /> : <Clock className="w-4 h-4 text-[#F3D27A]" />}
          <span>{isBlocked ? 'Account Temporarily Blocked' : t.waitingApproval}</span>
        </div>

        <h1 className="font-display text-xl font-bold text-white">{customer.name}</h1>
        <p className="text-xs text-[#CBD5E1] ltr-digits mt-0.5">{customer.phone}</p>

        <p className={`mt-4 text-sm text-[#CBD5E1] leading-relaxed ${isRtl ? 'ur-leading' : ''}`}>
          {isBlocked
            ? 'Your account access has been paused by the shop Admin. Please call or WhatsApp the shop to restore access.'
            : language === 'ur'
            ? 'آپ کی درخواست دکان کے پاس پہنچ گئی ہے۔ ایڈمن کی منظوری کے بعد آپ اپنا میرا حساب اور بل دیکھ سکیں گے۔'
            : 'Your registration request has been received. Once the shop Admin approves your account, Mera Hisaab will unlock immediately.'}
        </p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={buildTelLink(branding.primaryPhone)}
            className="min-h-[44px] px-3 rounded-xl bg-[#D4AF37] text-[#0A1F44] font-semibold text-xs inline-flex items-center justify-center gap-2 hover:bg-[#F3D27A]"
          >
            <Phone className="w-4 h-4" />
            <span>{t.callShop} <span className="ltr-digits">{branding.primaryPhone}</span></span>
          </a>
          <a
            href={buildWhatsAppLink(
              branding.primaryPhone,
              `Assalamu Alaikum ${branding.shopName}, please approve my Mera Hisaab account. Name: ${customer.name}, Phone: ${customer.phone}`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 hover:bg-emerald-500"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp <span className="ltr-digits">{branding.primaryPhone}</span></span>
          </a>
          <a
            href={buildTelLink(branding.secondaryPhone)}
            className="min-h-[44px] px-3 rounded-xl border border-white/15 bg-[#0E295B] text-white font-medium text-xs inline-flex items-center justify-center gap-2 hover:bg-[#13387A]"
          >
            <Phone className="w-4 h-4 text-[#F3D27A]" />
            <span>Call <span className="ltr-digits">{branding.secondaryPhone}</span></span>
          </a>
          <a
            href={buildWhatsAppLink(
              branding.secondaryPhone,
              `Assalamu Alaikum Owner Desk, requesting account approval for ${customer.name} (${customer.phone}).`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-200 font-medium text-xs inline-flex items-center justify-center gap-2 hover:bg-emerald-900/60"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp <span className="ltr-digits">{branding.secondaryPhone}</span></span>
          </a>
        </div>
      </div>
    </div>
  );
}
