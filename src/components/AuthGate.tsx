import { useState, FormEvent } from 'react';
import { Eye, EyeOff, ArrowRight, UserPlus } from 'lucide-react';
import { BrandingConfig, Customer, Language, RuntimeSurface } from '../types';
import { DICT } from '../lib/i18n';
import { adminLoginApi } from '../lib/aiClient';
import { generateId, hashLocalPassword } from '../lib/storage';
import { BrandMark } from './BrandMark';

interface AuthGateProps {
  surface: RuntimeSurface;
  branding: BrandingConfig;
  language: Language;
  customers: Customer[];
  onToggleLanguage: () => void;
  onAdminAuthenticated: (token: string) => void;
  onCustomerAuthenticated: (customer: Customer) => void;
  onCustomerRegistered: (customer: Customer) => void;
  onNonAdminWebAttempt: () => void;
}

export function AuthGate({
  surface,
  branding,
  language,
  customers,
  onToggleLanguage,
  onAdminAuthenticated,
  onCustomerAuthenticated,
  onCustomerRegistered,
  onNonAdminWebAttempt,
}: AuthGateProps) {
  const t = DICT[language];
  const isRtl = language === 'ur';

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupAddress, setSignupAddress] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const idTrim = identifier.trim();
    if (!idTrim || !password) {
      setError('Please enter both ID/Phone and password.');
      return;
    }

    setBusy(true);
    try {
      // First check server-side Admin authentication (no credentials ever embedded in UI)
      try {
        const res = await adminLoginApi(idTrim, password, surface);
        onAdminAuthenticated(res.token);
        return;
      } catch {
        // Not admin credentials; handle strictly by surface rule
      }

      if (surface === 'web') {
        // Website is STRICTLY Admin-Only: non-admin attempts route to AdminOnlyGate
        const cleanDigits = idTrim.replace(/\D/g, '');
        const matchesCustomer = customers.some((c) => c.phone === cleanDigits);
        if (matchesCustomer || cleanDigits.length === 10) {
          onNonAdminWebAttempt();
          return;
        }
        setError('Invalid sign-in details.');
        return;
      }

      // APK / Mobile surface: authenticate customer from local store
      const cleanPhone = idTrim.replace(/\D/g, '');
      const customer = customers.find((c) => c.phone === cleanPhone);
      if (!customer) {
        setError(language === 'ur' ? 'یہ فون نمبر رجسٹرڈ نہیں ہے۔' : 'Phone number not found. Use Sign Up below.');
        return;
      }
      if (customer.passwordHash !== hashLocalPassword(password)) {
        setError(language === 'ur' ? 'پاس ورڈ غلط ہے۔' : 'Incorrect password.');
        return;
      }
      onCustomerAuthenticated(customer);
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanPhone = signupPhone.replace(/\D/g, '');
    if (!signupName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (password.length < 4) {
      setError('Please choose a password of at least 4 characters.');
      return;
    }
    if (customers.some((c) => c.phone === cleanPhone)) {
      setError('This mobile number is already registered. Please sign in.');
      return;
    }

    const newCustomer: Customer = {
      id: generateId('cust'),
      name: signupName.trim(),
      phone: cleanPhone,
      passwordHash: hashLocalPassword(password),
      patternTag: 'New',
      status: 'PENDING_APPROVAL',
      addressNote: signupAddress.trim() || undefined,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    onCustomerRegistered(newCustomer);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#0A1F44] text-[#F8F9FA] flex flex-col justify-between p-4 sm:p-6 relative"
    >
      <div
        className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
        style={{ backgroundImage: `url(${branding.bannerDataUrl})` }}
      />

      <header className="relative z-10 flex items-center justify-between max-w-5xl w-full mx-auto py-2">
        <BrandMark branding={branding} size="sm" showName />
        <button
          onClick={onToggleLanguage}
          className="px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B]/90 text-xs font-semibold text-[#F3D27A] hover:bg-[#13387A] cursor-pointer whitespace-nowrap"
        >
          {language === 'en' ? 'EN | اردو' : 'اردو | EN'}
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center py-6">
        <div className="glass-surface w-full max-w-md rounded-2xl border border-[#D4AF37]/45 p-7 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <BrandMark branding={branding} size="lg" />
            <h1 className="font-display text-2xl font-bold text-[#F3D27A] mt-4">
              {branding.shopName}
            </h1>
            <p className="text-xs text-[#CBD5E1] italic mt-0.5">{branding.tagline}</p>
            <div className="mt-3 text-xs text-[#CBD5E1]">
              {branding.shopOpen ? t.shopOpen : t.shopClosed} ·{' '}
              <span className="ltr-digits">{branding.primaryPhone}</span>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  {t.userIdLabel}
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white placeholder:text-slate-400 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                  {t.passwordLabel}
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 pr-11 text-sm text-white placeholder:text-slate-400 focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#CBD5E1] hover:text-white cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F3D27A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>{busy ? 'Verifying...' : t.signInBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  {t.customerNameLabel}
                </label>
                <input
                  type="text"
                  value={signupName}
                  onChange={(e) => setSignupName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  {t.phoneLabel}
                </label>
                <input
                  type="tel"
                  value={signupPhone}
                  onChange={(e) => setSignupPhone(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  Area / Bazar (Optional)
                </label>
                <input
                  type="text"
                  value={signupAddress}
                  onChange={(e) => setSignupAddress(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#CBD5E1] mb-1">
                  {t.passwordLabel}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F3D27A] cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{t.createAccountBtn}</span>
              </button>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-white/10 text-center space-y-2">
            {surface === 'apk' ? (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode((m) => (m === 'login' ? 'signup' : 'login'));
                }}
                className="text-xs font-medium text-[#F3D27A] hover:underline cursor-pointer"
              >
                {mode === 'login' ? t.newCustomerSignup : t.alreadyCustomer}
              </button>
            ) : (
              <button
                type="button"
                onClick={onNonAdminWebAttempt}
                className="text-xs font-medium text-[#CBD5E1] hover:text-[#F3D27A] cursor-pointer"
              >
                {t.customerApkHint}
              </button>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-[#CBD5E1]/70 py-2">
        {branding.shopName} · <span className="ltr-digits">{branding.bankName}</span> ·{' '}
        <span className="ltr-digits">{branding.primaryPhone}</span> ·{' '}
        <span className="ltr-digits">{branding.secondaryPhone}</span>
      </footer>
    </div>
  );
}
