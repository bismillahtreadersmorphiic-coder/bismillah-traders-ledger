import { useMemo, useRef, useState } from 'react';
import { Search, UserPlus, X, Check } from 'lucide-react';
import {
  Bill,
  Customer,
  CustomerPatternTag,
  Language,
  Payment,
} from '../../types';
import { formatINR } from '../../lib/i18n';
import {
  computeCustomerBalance,
  generateId,
  hashLocalPassword,
} from '../../lib/storage';

interface CustomerAutocompleteProps {
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  selectedCustomerId: string;
  language: Language;
  placeholder?: string;
  onSelectCustomer: (customer: Customer) => void;
  onClearSelection?: () => void;
  onQuickCreateCustomer: (customer: Customer) => void;
  onQueryChange?: (q: string) => void;
}

export function CustomerAutocomplete({
  customers,
  bills,
  payments,
  selectedCustomerId,
  language,
  placeholder,
  onSelectCustomer,
  onClearSelection,
  onQuickCreateCustomer,
  onQueryChange,
}: CustomerAutocompleteProps) {
  const isUr = language === 'ur';
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [creatingInline, setCreatingInline] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newTag, setNewTag] = useState<CustomerPatternTag>('New');
  const [inlineErr, setInlineErr] = useState('');
  const blurTimerRef = useRef<number | null>(null);

  const displayValue = open
    ? query
    : selectedCustomer
    ? `${selectedCustomer.name} (${selectedCustomer.phone})`
    : query;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customers.filter((c) => c.status !== 'BLOCKED');
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '___none___')
      )
      .slice(0, 10);
  }, [customers, query]);

  const trimmed = query.trim();
  const hasExactMatch =
    trimmed.length > 0 &&
    customers.some(
      (c) =>
        c.name.toLowerCase() === trimmed.toLowerCase() ||
        (trimmed.replace(/\D/g, '').length === 10 &&
          c.phone === trimmed.replace(/\D/g, ''))
    );

  const startInlineCreate = () => {
    const digitsOnly = trimmed.replace(/\D/g, '');
    const looksLikePhone = digitsOnly.length >= 6 && /^[0-9+\s-]+$/.test(trimmed);
    setNewName(looksLikePhone ? '' : trimmed);
    setNewPhone(looksLikePhone ? digitsOnly.slice(0, 10) : '');
    setNewTag('New');
    setInlineErr('');
    setCreatingInline(true);
    setOpen(true);
  };

  const handleSaveInlineCustomer = () => {
    const cleanPhone = newPhone.replace(/\D/g, '');
    if (!newName.trim()) {
      setInlineErr(isUr ? 'براہ کرم نام لکھیں۔' : 'Please enter customer name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setInlineErr(
        isUr ? '10 ہندسوں کا موبائل نمبر لکھیں۔' : 'Please enter a valid 10-digit phone number.'
      );
      return;
    }
    if (customers.some((c) => c.phone === cleanPhone)) {
      setInlineErr(
        isUr ? 'یہ نمبر پہلے سے موجود ہے۔' : 'This phone number is already saved.'
      );
      return;
    }
    const created: Customer = {
      id: generateId('cust'),
      name: newName.trim(),
      phone: cleanPhone,
      passwordHash: hashLocalPassword('customer123'),
      patternTag: newTag,
      status: 'APPROVED',
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    onQuickCreateCustomer(created);
    onSelectCustomer(created);
    setQuery('');
    setCreatingInline(false);
    setOpen(false);
    setInlineErr('');
  };

  const handleClear = () => {
    setQuery('');
    setCreatingInline(false);
    onClearSelection?.();
    setOpen(true);
  };

  const cancelBlurClose = () => {
    if (blurTimerRef.current) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
  };

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-[#F3D27A] absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={displayValue}
          onFocus={() => {
            cancelBlurClose();
            if (selectedCustomer && !open) {
              setQuery('');
            }
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            onQueryChange?.(e.target.value);
            setCreatingInline(false);
            setOpen(true);
          }}
          onBlur={() => {
            if (creatingInline) return;
            blurTimerRef.current = window.setTimeout(() => {
              setOpen(false);
            }, 180);
          }}
          placeholder={
            placeholder ||
            (isUr ? 'گاہک کا نام یا فون نمبر لکھیں...' : 'Type customer name or phone...')
          }
          className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 pl-9 pr-9 text-sm text-white placeholder:text-slate-400 focus:border-[#D4AF37] focus:outline-none"
        />
        {(selectedCustomer || query) && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            className="absolute right-2 min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-white cursor-pointer"
            aria-label="Clear customer search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div
          onMouseDown={cancelBlurClose}
          className="absolute z-40 mt-1.5 w-full rounded-xl bg-[#0A1F44] border border-[#D4AF37]/50 shadow-2xl overflow-hidden max-h-80 overflow-y-auto"
        >
          {!creatingInline ? (
            <>
              {matches.length > 0 ? (
                <div className="divide-y divide-white/10">
                  {matches.map((c) => {
                    const bal = computeCustomerBalance(
                      c.id,
                      bills,
                      payments,
                      c.manualBalanceDelta || 0
                    ).pendingBalance;
                    const isSelected = c.id === selectedCustomerId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onSelectCustomer(c);
                          setQuery('');
                          setOpen(false);
                        }}
                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#13387A]' : 'hover:bg-[#0E295B]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                            <span>{c.name}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-[#F3D27A] shrink-0" />}
                          </div>
                          <div className="text-xs text-[#CBD5E1] ltr-digits">{c.phone}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`ltr-digits text-xs font-bold ${
                              bal === 0 ? 'text-emerald-300' : 'text-[#F3D27A]'
                            }`}
                          >
                            {formatINR(bal)}
                          </div>
                          <div className="text-[10px] text-[#CBD5E1]">
                            {bal === 0 ? (isUr ? 'کلیئر' : 'Clear') : isUr ? 'باقی' : 'Pending'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-4 py-3 text-xs text-[#CBD5E1]">
                  {customers.length === 0
                    ? isUr
                      ? 'ابھی کوئی گاہک محفوظ نہیں ہے۔'
                      : 'No customers saved yet.'
                    : isUr
                    ? 'کوئی ملتا جلتا گاہک نہیں ملا۔'
                    : 'No matching customer found.'}
                </div>
              )}

              {!hasExactMatch && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={startInlineCreate}
                  className="w-full px-3.5 py-3 text-left bg-[#13387A] hover:bg-[#19479A] border-t border-[#D4AF37]/40 text-xs font-bold text-[#F3D27A] flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {trimmed
                      ? isUr
                        ? `"${trimmed}" نیا گاہک محفوظ کریں`
                        : `Save '${trimmed}' as New Customer`
                      : isUr
                      ? 'نیا گاہک محفوظ کریں'
                      : 'Save as New Customer'}
                  </span>
                </button>
              )}
            </>
          ) : (
            <div className="p-3.5 space-y-2.5 bg-[#0E295B]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F3D27A]">
                  {isUr ? 'فوری نیا گاہک شامل کریں' : 'Quick Add New Customer'}
                </span>
                <button
                  type="button"
                  onClick={() => setCreatingInline(false)}
                  className="text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
                >
                  {isUr ? 'واپس' : 'Cancel'}
                </button>
              </div>
              {inlineErr && <p className="text-[11px] text-rose-300">{inlineErr}</p>}
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={isUr ? 'پورا نام' : 'Full Name'}
                className="w-full min-h-[38px] rounded-lg bg-[#0A1F44] border border-white/15 px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                autoFocus
              />
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder={isUr ? '10 ہندسوں کا موبائل نمبر' : '10-digit Mobile Number'}
                className="w-full min-h-[38px] rounded-lg bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                {(['Regular', 'Slow', 'New'] as CustomerPatternTag[]).map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => setNewTag(tg)}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      newTag === tg
                        ? 'bg-[#D4AF37] text-[#0A1F44]'
                        : 'bg-[#0A1F44] text-[#CBD5E1]'
                    }`}
                  >
                    {tg}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleSaveInlineCustomer}
                className="w-full min-h-[38px] rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold hover:bg-[#F3D27A] cursor-pointer"
              >
                {isUr ? 'محفوظ کریں اور منتخب کریں' : 'Save & Select Customer'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
