import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { BrandingConfig, Language } from '../types';
import { DICT } from '../lib/i18n';
import { BrandMark } from './BrandMark';

interface PinLockScreenProps {
  branding: BrandingConfig;
  language: Language;
  onUnlock: () => void;
  onToggleLanguage: () => void;
}

export function PinLockScreen({
  branding,
  language,
  onUnlock,
  onToggleLanguage,
}: PinLockScreenProps) {
  const t = DICT[language];
  const isRtl = language === 'ur';
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleDigit = (digit: string) => {
    setError('');
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      if (next === (branding.apkPin || '1234')) {
        setTimeout(() => onUnlock(), 120);
      } else {
        setTimeout(() => {
          setError(language === 'ur' ? 'غلط پن کوڈ، دوبارہ کوشش کریں۔' : 'Incorrect passcode. Please try again.');
          setPin('');
        }, 160);
      }
    }
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#0A1F44] text-[#F8F9FA] flex flex-col items-center justify-center p-4 relative"
    >
      <div
        className="absolute inset-0 bg-cover bg-center opacity-20 pointer-events-none"
        style={{ backgroundImage: `url(${branding.bannerDataUrl})` }}
      />

      <button
        onClick={onToggleLanguage}
        className="absolute top-4 right-4 z-10 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-xs font-semibold text-[#F3D27A] cursor-pointer"
      >
        {language === 'en' ? 'EN | اردو' : 'اردو | EN'}
      </button>

      <div className="glass-surface relative z-10 w-full max-w-sm rounded-2xl border border-[#D4AF37]/45 p-7 text-center shadow-2xl">
        <div className="flex justify-center mb-4">
          <BrandMark branding={branding} size="lg" />
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-[#F3D27A] mb-1">
          <Lock className="w-3.5 h-3.5" />
          <span>{t.pinLockTitle}</span>
        </div>
        <h1 className="font-display text-xl font-bold text-white">{branding.shopName}</h1>
        <p className={`text-xs text-[#CBD5E1] mt-1 ${isRtl ? 'ur-leading' : ''}`}>{t.pinLockSubtitle}</p>

        {/* 4-dot PIN display */}
        <div className="flex items-center justify-center gap-4 my-6" dir="ltr">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-4 h-4 rounded-full border-2 transition-transform ${
                i < pin.length
                  ? 'bg-[#D4AF37] border-[#F3D27A] scale-110'
                  : 'border-[#D4AF37]/50 bg-transparent'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs text-rose-300 mb-3">{error}</p>}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 max-w-[260px] mx-auto" dir="ltr">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              onClick={() => handleDigit(d)}
              className="h-14 rounded-xl bg-[#0E295B] border border-white/10 text-xl font-mono-num font-semibold text-white hover:bg-[#13387A] hover:border-[#D4AF37]/50 active:scale-95 transition-transform cursor-pointer"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            onClick={() => handleDigit('0')}
            className="h-14 rounded-xl bg-[#0E295B] border border-white/10 text-xl font-mono-num font-semibold text-white hover:bg-[#13387A] hover:border-[#D4AF37]/50 active:scale-95 transition-transform cursor-pointer"
          >
            0
          </button>
          <button
            onClick={handleBackspace}
            className="h-14 rounded-xl bg-[#0E295B] border border-white/10 text-[#F3D27A] flex items-center justify-center hover:bg-[#13387A] active:scale-95 transition-transform cursor-pointer"
            aria-label="Delete digit"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
