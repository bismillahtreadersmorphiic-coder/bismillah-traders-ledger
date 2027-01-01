import { useMemo, useState } from 'react';
import {
  CalendarRange,
  Download,
  Home,
  Pencil,
  Plus,
  Search,
  Trash2,
  Banknote,
  QrCode,
  History,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  AdminTabId,
  Language,
  LedgerStore,
  YearlyCustomer,
  YearlySaleEntry,
} from '../../types';
import { DICT, formatDateShort, formatINR } from '../../lib/i18n';
import {
  exportYearlyCustomersCsv,
  generateId,
  upsertYearlyCustomerSale,
} from '../../lib/storage';
import { downloadTextFile } from '../../lib/receiptEngine';

interface YearlyCustomersTabProps {
  store: LedgerStore;
  language: Language;
  onUpdateStore: (updater: (prev: LedgerStore) => LedgerStore) => void;
  onLogAudit: (
    action: string,
    entityId: string,
    reason?: string,
    beforeSummary?: string,
    afterSummary?: string
  ) => void;
  onNavigateTab: (tab: AdminTabId) => void;
}

export function YearlyCustomersTab({
  store,
  language,
  onUpdateStore,
  onLogAudit,
  onNavigateTab,
}: YearlyCustomersTabProps) {
  const isUr = language === 'ur';
  const t = DICT[language];
  const currentYear = new Date().getFullYear();
  const yearlyCustomers = store.yearlyCustomers || [];

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState('');

  // Add / Edit Customer modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<YearlyCustomer | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [addPaymentAmount, setAddPaymentAmount] = useState('');
  const [addPaymentMethod, setAddPaymentMethod] = useState<'Cash' | 'Scanner'>('Cash');
  const [addPaymentDate, setAddPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addPaymentItems, setAddPaymentItems] = useState('');
  const [formError, setFormError] = useState('');

  // History modal
  const [historyTargetId, setHistoryTargetId] = useState<string | null>(null);

  // Remove confirmation modal
  const [removeTarget, setRemoveTarget] = useState<{
    customer: YearlyCustomer;
    totalPaid: number;
    billsCount: number;
  } | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    yearlyCustomers.forEach((c) => {
      c.sales.forEach((s) => years.add(s.year));
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [yearlyCustomers, currentYear]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearlyCustomers
      .map((c) => {
        const yearSales = c.sales
          .filter((s) => s.year === selectedYear)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const cashPaid = yearSales
          .filter((s) => s.method === 'Cash')
          .reduce((sum, s) => sum + s.amount, 0);
        const scannerPaid = yearSales
          .filter((s) => s.method === 'Scanner')
          .reduce((sum, s) => sum + s.amount, 0);
        const totalPaid = cashPaid + scannerPaid;
        const lastVisit = yearSales[0]?.date || c.updatedAt;
        return {
          customer: c,
          yearSales,
          cashPaid,
          scannerPaid,
          totalPaid,
          billsCount: yearSales.length,
          lastVisit,
        };
      })
      .filter((row) => {
        // Show customers who have sales in selectedYear OR were added without sales yet (if created in selectedYear)
        const createdYear = new Date(row.customer.createdAt).getFullYear();
        const inSelectedYear = row.billsCount > 0 || createdYear === selectedYear;
        if (!inSelectedYear) return false;
        if (!q) return true;
        return (
          row.customer.name.toLowerCase().includes(q) ||
          row.customer.phone.includes(q)
        );
      })
      .sort((a, b) => {
        if (b.totalPaid !== a.totalPaid) return b.totalPaid - a.totalPaid;
        return new Date(b.lastVisit).getTime() - new Date(a.lastVisit).getTime();
      });
  }, [yearlyCustomers, selectedYear, searchQuery]);

  const summary = useMemo(() => {
    const totalCustomers = rows.length;
    const totalCash = rows.reduce((s, r) => s + r.cashPaid, 0);
    const totalScanner = rows.reduce((s, r) => s + r.scannerPaid, 0);
    return {
      totalCustomers,
      totalCash,
      totalScanner,
      totalReceived: totalCash + totalScanner,
    };
  }, [rows]);

  const historyCustomer = historyTargetId
    ? yearlyCustomers.find((c) => c.id === historyTargetId) || null
    : null;
  const historyYearSales = historyCustomer
    ? historyCustomer.sales
        .filter((s) => s.year === selectedYear)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  const openAddModal = () => {
    setEditingCustomer(null);
    setFormName('');
    setFormPhone('');
    setFormAddress('');
    setAddPaymentAmount('');
    setAddPaymentMethod('Cash');
    const todayIso = new Date().toISOString().slice(0, 10);
    setAddPaymentDate(
      selectedYear === currentYear ? todayIso : `${selectedYear}-01-01`
    );
    setAddPaymentItems('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (c: YearlyCustomer) => {
    setEditingCustomer(c);
    setFormName(c.name);
    setFormPhone(c.phone);
    setFormAddress(c.addressNote || '');
    setAddPaymentAmount('');
    setAddPaymentMethod('Cash');
    const todayIso = new Date().toISOString().slice(0, 10);
    setAddPaymentDate(
      selectedYear === currentYear ? todayIso : `${selectedYear}-01-01`
    );
    setAddPaymentItems('');
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveCustomer = () => {
    const cleanName = formName.trim();
    const cleanPhone = formPhone.replace(/\D/g, '');
    if (!cleanName) {
      setFormError(isUr ? 'براہ کرم گاہک کا نام درج کریں۔' : 'Please enter customer name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setFormError(
        isUr ? 'براہ کرم 10 ہندسوں کا درست فون نمبر درج کریں۔' : 'Please enter a valid 10-digit phone number.'
      );
      return;
    }

    const payAmtNum = Number(addPaymentAmount);
    const hasPayment = addPaymentAmount.trim() !== '' && Number.isFinite(payAmtNum) && payAmtNum > 0;
    const payDateIso = addPaymentDate
      ? new Date(`${addPaymentDate}T${new Date().toTimeString().slice(0, 8)}`).toISOString()
      : new Date().toISOString();
    const payYear = new Date(payDateIso).getFullYear();

    if (editingCustomer) {
      const duplicate = yearlyCustomers.some(
        (c) => c.id !== editingCustomer.id && c.phone.replace(/\D/g, '') === cleanPhone
      );
      if (duplicate) {
        setFormError(
          isUr ? 'اس فون نمبر کا گاہک پہلے ہی سالانہ فہرست میں موجود ہے۔' : 'Another yearly customer already uses this phone number.'
        );
        return;
      }

      onUpdateStore((prev) => {
        const list = prev.yearlyCustomers || [];
        const updated = list.map((c) => {
          if (c.id !== editingCustomer.id) return c;
          const nextSales: YearlySaleEntry[] = hasPayment
            ? [
                {
                  id: generateId('ys'),
                  billId: `YR-${Math.floor(1000 + Math.random() * 9000)}`,
                  date: payDateIso,
                  year: payYear,
                  amount: Math.round(payAmtNum * 100) / 100,
                  method: addPaymentMethod,
                  itemsSummary: addPaymentItems.trim() || 'Manual entry',
                },
                ...c.sales,
              ]
            : c.sales;
          return {
            ...c,
            name: cleanName,
            phone: cleanPhone,
            addressNote: formAddress.trim() || undefined,
            sales: nextSales,
            updatedAt: new Date().toISOString(),
          };
        });
        return { ...prev, yearlyCustomers: updated };
      });
      onLogAudit(
        `Updated yearly customer ${cleanName} (${cleanPhone})${hasPayment ? ` + ${addPaymentMethod} ${formatINR(payAmtNum)}` : ''}`,
        editingCustomer.id
      );
      setToast(
        isUr ? `${cleanName} کا ریکارڈ اپڈیٹ ہو گیا۔` : `Updated ${cleanName} in Yearly Customers.`
      );
      setFormOpen(false);
      return;
    }

    // Add new customer strictly inside yearlyCustomers (never touches Udhaar store.customers)
    const nowIso = new Date().toISOString();
    if (hasPayment) {
      const entry: YearlySaleEntry = {
        id: generateId('ys'),
        billId: `YR-${Math.floor(1000 + Math.random() * 9000)}`,
        date: payDateIso,
        year: payYear,
        amount: Math.round(payAmtNum * 100) / 100,
        method: addPaymentMethod,
        itemsSummary: addPaymentItems.trim() || 'Manual entry',
      };
      onUpdateStore((prev) => ({
        ...prev,
        yearlyCustomers: upsertYearlyCustomerSale(prev.yearlyCustomers || [], {
          name: cleanName,
          phone: cleanPhone,
          addressNote: formAddress.trim() || undefined,
          entry,
        }),
      }));
      onLogAudit(
        `Added yearly customer ${cleanName} (${cleanPhone}) with ${addPaymentMethod} ${formatINR(payAmtNum)}`,
        entry.billId
      );
    } else {
      const duplicate = yearlyCustomers.some((c) => c.phone.replace(/\D/g, '') === cleanPhone);
      if (duplicate) {
        setFormError(
          isUr ? 'یہ گاہک پہلے ہی سالانہ فہرست میں موجود ہے۔' : 'A customer with this phone already exists in Yearly Customers.'
        );
        return;
      }
      const created: YearlyCustomer = {
        id: generateId('yr'),
        name: cleanName,
        phone: cleanPhone,
        addressNote: formAddress.trim() || undefined,
        sales: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      onUpdateStore((prev) => ({
        ...prev,
        yearlyCustomers: [created, ...(prev.yearlyCustomers || [])],
      }));
      onLogAudit(`Added yearly customer ${cleanName} (${cleanPhone})`, created.id);
    }

    setToast(
      isUr ? `${cleanName} سالانہ فہرست میں شامل ہو گئے۔` : `Added ${cleanName} to Yearly Customers.`
    );
    setFormOpen(false);
  };

  const handleConfirmRemove = () => {
    if (!removeTarget) return;
    const { customer, totalPaid, billsCount } = removeTarget;
    onUpdateStore((prev) => ({
      ...prev,
      yearlyCustomers: (prev.yearlyCustomers || []).filter((c) => c.id !== customer.id),
    }));
    onLogAudit(
      `Removed yearly customer ${customer.name} (${customer.phone})`,
      customer.id,
      'Removed from Yearly Customers list (Udhaar untouched)',
      `Year ${selectedYear}: ${formatINR(totalPaid)} (${billsCount} bills)`,
      'Removed from Yearly list'
    );
    if (historyTargetId === customer.id) setHistoryTargetId(null);
    setToast(
      isUr
        ? `${customer.name} سالانہ فہرست سے ختم کر دیے گئے۔`
        : `Removed ${customer.name} from Yearly Customers.`
    );
    setRemoveTarget(null);
  };

  const handleRemoveSaleEntry = (cust: YearlyCustomer, entry: YearlySaleEntry) => {
    onUpdateStore((prev) => ({
      ...prev,
      yearlyCustomers: (prev.yearlyCustomers || []).map((c) =>
        c.id === cust.id
          ? {
              ...c,
              sales: c.sales.filter((s) => s.id !== entry.id),
              updatedAt: new Date().toISOString(),
            }
          : c
      ),
    }));
    onLogAudit(
      `Removed yearly sale entry ${entry.billId} (${entry.method} ${formatINR(entry.amount)}) for ${cust.name}`,
      entry.billId
    );
  };

  const handleExportCsv = () => {
    const csv = exportYearlyCustomersCsv(yearlyCustomers, selectedYear);
    downloadTextFile(
      csv,
      `bismillah-traders-yearly-customers-${selectedYear}.csv`,
      'text/csv;charset=utf-8'
    );
    setToast(
      isUr
        ? `${selectedYear} کی CSV فائل ڈاؤن لوڈ ہو گئی۔`
        : `Exported ${selectedYear} Yearly Customers CSV.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <CalendarRange className="w-5 h-5 text-[#F3D27A] shrink-0" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3D27A]">
              {t.yearlyCustomersTab}
            </h2>
          </div>
          <p className="text-xs text-[#CBD5E1] mt-0.5">
            {isUr
              ? 'نقد / اسکینر سے ادائیگی کرنے والے سال بھر کے گاہک (ادھار کھاتہ سے 100% الگ)'
              : 'Full-year Cash / Scanner sales list — 100% separate from Udhaar Customers'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#13387A] border border-[#D4AF37]/45 text-xs font-bold text-[#F3D27A] inline-flex items-center gap-1.5 hover:bg-[#19479A] cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>{t.homeBtn}</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#F3D27A] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isUr ? 'گاہک شامل کریں' : 'Add Customer'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#0E295B] border border-[#D4AF37]/40 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:border-[#D4AF37] hover:text-[#F3D27A] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isUr ? 'CSV ایکسپورٹ' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-4 py-2.5 text-xs font-semibold text-emerald-100 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>{toast}</span>
          </span>
          <button
            type="button"
            onClick={() => setToast('')}
            className="text-white/80 hover:text-white cursor-pointer"
          >
            {isUr ? 'بند کریں' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Top Summary Strip strictly inside Yearly Customers tab */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#CBD5E1]">
              {isUr ? 'کل سالانہ گاہک' : 'Total Yearly Customers'}
            </div>
            <div className="ltr-digits font-display text-2xl sm:text-3xl font-bold text-[#F3D27A] mt-0.5">
              {summary.totalCustomers}
            </div>
          </div>
          <div className="text-xs font-semibold text-[#CBD5E1] bg-[#0A1F44] border border-white/10 px-3 py-1.5 rounded-lg ltr-digits">
            {selectedYear}
          </div>
        </div>

        <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 px-5 py-4">
          <div className="text-xs font-medium text-[#CBD5E1]">
            {isUr ? 'اس سال موصول کل رقم (₹)' : 'Total Yearly Payment Received (₹)'}
          </div>
          <div className="ltr-digits font-display text-2xl sm:text-3xl font-bold text-emerald-300 mt-0.5">
            {formatINR(summary.totalReceived)}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#CBD5E1] mt-1.5">
            <span className="inline-flex items-center gap-1">
              <Banknote className="w-3.5 h-3.5 text-[#F3D27A]" />
              <span>{isUr ? 'نقد:' : 'Cash:'}</span>
              <span className="ltr-digits font-semibold text-white">
                {formatINR(summary.totalCash)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5 text-sky-300" />
              <span>{isUr ? 'اسکینر:' : 'Scanner:'}</span>
              <span className="ltr-digits font-semibold text-white">
                {formatINR(summary.totalScanner)}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Year Filter + Search Bar */}
      <div className="solid-panel rounded-2xl border border-white/15 p-3.5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <label className="text-xs font-semibold text-[#F3D27A]">
            {isUr ? 'سال:' : 'Year:'}
          </label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="min-h-[40px] rounded-xl bg-[#0A1F44] border border-[#D4AF37]/40 px-3 text-sm font-bold text-white ltr-digits focus:border-[#F3D27A] focus:outline-none cursor-pointer"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#CBD5E1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isUr
                ? 'گاہک کا نام یا فون نمبر تلاش کریں...'
                : 'Search by customer name or phone...'
            }
            className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 pl-9 pr-3 text-xs sm:text-sm text-white focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
      </div>

      {/* Clean Yearly Customers Table */}
      <div className="solid-surface rounded-2xl border border-[#D4AF37]/30 overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CalendarRange className="w-9 h-9 text-[#D4AF37]/50 mx-auto" />
            <div className="text-sm font-semibold text-white">
              {yearlyCustomers.length === 0
                ? isUr
                  ? 'ابھی سال بھر کے گاہکوں کی فہرست خالی ہے'
                  : 'No yearly customers recorded yet'
                : isUr
                ? `${selectedYear} کے لیے کوئی ملتا ہوا گاہک نہیں ملا`
                : `No customers match ${selectedYear}`}
            </div>
            <p className="text-xs text-[#CBD5E1] max-w-md mx-auto">
              {isUr
                ? 'جب آپ نئے بل میں نقد یا اسکینر سے بل محفوظ کریں گے تو گاہک خود بخود یہاں شامل ہو جائیں گے (ادھار کھاتہ سے الگ)۔'
                : 'Cash and Scanner bills created in New Bill automatically record customers here — completely separate from Udhaar Customers.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#0A1F44] border-b border-white/10 text-[11px] uppercase tracking-wider text-[#F3D27A]">
                <tr>
                  <th className="px-4 py-3 font-semibold">
                    {isUr ? 'گاہک کا نام اور فون' : 'Customer Name & Phone'}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {isUr ? 'اس سال کل ادا شدہ (₹)' : 'Total Paid This Year (₹)'}
                  </th>
                  <th className="px-4 py-3 font-semibold text-center">
                    {isUr ? 'بل تعداد' : 'Bills Count'}
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    {isUr ? 'آخری آمد تاریخ' : 'Last Visit Date'}
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    {isUr ? 'کارروائی' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {rows.map(({ customer, cashPaid, scannerPaid, totalPaid, billsCount, lastVisit }) => (
                  <tr
                    key={customer.id}
                    className="ledger-row hover:bg-[#13387A]/40 transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-white">{customer.name}</div>
                      <div className="text-xs text-[#CBD5E1] ltr-digits mt-0.5">
                        {customer.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="ltr-digits font-bold text-emerald-300 text-base">
                        {formatINR(totalPaid)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#CBD5E1] mt-0.5">
                        {cashPaid > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#F3D27A]">
                            <Banknote className="w-3 h-3" />
                            <span className="ltr-digits">{formatINR(cashPaid)}</span>
                          </span>
                        )}
                        {scannerPaid > 0 && (
                          <span className="inline-flex items-center gap-1 text-sky-300">
                            <QrCode className="w-3 h-3" />
                            <span className="ltr-digits">{formatINR(scannerPaid)}</span>
                          </span>
                        )}
                        {cashPaid === 0 && scannerPaid === 0 && (
                          <span>{isUr ? 'کوئی ادائیگی نہیں' : 'No payments'}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span className="ltr-digits font-bold text-white bg-[#0A1F44] border border-white/15 px-2.5 py-1 rounded-lg text-xs">
                        {billsCount}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#CBD5E1] ltr-digits whitespace-nowrap">
                      {billsCount > 0 ? formatDateShort(lastVisit) : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setHistoryTargetId(customer.id)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#13387A] border border-[#D4AF37]/40 text-[11px] font-semibold text-[#F3D27A] hover:bg-[#19479A] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <History className="w-3 h-3" />
                          <span>{isUr ? 'ہسٹری' : 'History'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(customer)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#0A1F44] border border-white/20 text-[11px] font-semibold text-white hover:border-[#D4AF37] hover:text-[#F3D27A] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{isUr ? 'تبدیل' : 'Edit'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoveTarget({ customer, totalPaid, billsCount })}
                          className="min-h-[32px] px-2.5 rounded-lg border border-rose-400/35 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/70 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{isUr ? 'ختم' : 'Remove'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Yearly Customer Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="glass-surface w-full max-w-md rounded-2xl border border-[#D4AF37]/50 p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-display text-lg font-bold text-[#F3D27A]">
                {editingCustomer
                  ? isUr
                    ? 'سالانہ گاہک میں ترمیم'
                    : 'Edit Yearly Customer'
                  : isUr
                  ? 'نیا سالانہ گاہک شامل کریں'
                  : 'Add Yearly Customer'}
              </h4>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#F3D27A] mb-1">
                  {isUr ? 'گاہک کا نام' : 'Customer Name'}
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    setFormError('');
                  }}
                  placeholder={isUr ? 'پورا نام...' : 'Full name'}
                  className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F3D27A] mb-1">
                  {isUr ? 'فون نمبر (10 ہندسے)' : 'Phone (10 digits)'}
                </label>
                <input
                  type="tel"
                  value={formPhone}
                  onChange={(e) => {
                    setFormPhone(e.target.value);
                    setFormError('');
                  }}
                  placeholder="98XXXXXXXX"
                  className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#CBD5E1] mb-1">
                  {isUr ? 'پتہ / نوٹ (اختیاری)' : 'Address / Note (optional)'}
                </label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder={isUr ? 'بازار یا پتہ...' : 'Bazar / address'}
                  className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              {/* Optional Cash / Scanner Sale Entry */}
              <div className="rounded-xl bg-[#0A1F44] border border-[#D4AF37]/30 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#F3D27A]">
                  {editingCustomer
                    ? isUr
                      ? 'نئی نقد / اسکینر ادائیگی شامل کریں (اختیاری)'
                      : 'Record Additional Payment (optional)'
                    : isUr
                    ? 'ابتدائی نقد / اسکینر ادائیگی (اختیاری)'
                    : 'Initial Cash / Scanner Payment (optional)'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAddPaymentMethod('Cash')}
                    className={`min-h-[38px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      addPaymentMethod === 'Cash'
                        ? 'bg-[#D4AF37] border-[#F3D27A] text-[#0A1F44]'
                        : 'bg-[#0E295B] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>{isUr ? 'نقد / Cash' : 'Cash'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddPaymentMethod('Scanner')}
                    className={`min-h-[38px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      addPaymentMethod === 'Scanner'
                        ? 'bg-[#D4AF37] border-[#F3D27A] text-[#0A1F44]'
                        : 'bg-[#0E295B] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{isUr ? 'اسکینر / Scanner' : 'Scanner'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={addPaymentAmount}
                    onChange={(e) => setAddPaymentAmount(e.target.value)}
                    placeholder={isUr ? 'رقم ₹' : 'Amount ₹'}
                    className="min-h-[38px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits"
                  />
                  <input
                    type="date"
                    value={addPaymentDate}
                    onChange={(e) => setAddPaymentDate(e.target.value)}
                    className="min-h-[38px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits"
                  />
                </div>
                <input
                  type="text"
                  value={addPaymentItems}
                  onChange={(e) => setAddPaymentItems(e.target.value)}
                  placeholder={isUr ? 'سامان کی مختصر تفصیل (اختیاری)' : 'Short items note (optional)'}
                  className="w-full min-h-[36px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white"
                />
              </div>
            </div>

            {formError && (
              <div className="rounded-lg bg-rose-950/75 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-white/20 text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleSaveCustomer}
                className="min-h-[40px] px-5 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold hover:bg-[#F3D27A] cursor-pointer"
              >
                {t.saveBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Yearly Bills History Modal */}
      {historyCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="glass-surface w-full max-w-2xl rounded-2xl border border-[#D4AF37]/50 p-6 space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <h4 className="font-display text-lg font-bold text-[#F3D27A]">
                  {historyCustomer.name} — <span className="ltr-digits">{selectedYear}</span>
                </h4>
                <div className="text-xs text-[#CBD5E1] ltr-digits">
                  {historyCustomer.phone}
                  {historyCustomer.addressNote ? ` · ${historyCustomer.addressNote}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTargetId(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {historyYearSales.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#CBD5E1]">
                  {isUr
                    ? `${selectedYear} میں کوئی بل ریکارڈ نہیں ہے۔`
                    : `No bills recorded for ${selectedYear}.`}
                </div>
              ) : (
                historyYearSales.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl bg-[#0A1F44] border border-white/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="ltr-digits font-bold text-[#F3D27A]">{s.billId}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold inline-flex items-center gap-1 ${
                            s.method === 'Cash'
                              ? 'bg-[#D4AF37]/20 text-[#F3D27A]'
                              : 'bg-sky-500/20 text-sky-200'
                          }`}
                        >
                          {s.method === 'Cash' ? (
                            <Banknote className="w-3 h-3" />
                          ) : (
                            <QrCode className="w-3 h-3" />
                          )}
                          <span>{s.method}</span>
                        </span>
                        <span className="text-[#CBD5E1] ltr-digits">
                          {formatDateShort(s.date)}
                        </span>
                      </div>
                      <div className="text-[#CBD5E1] mt-1 truncate max-w-md">
                        {s.itemsSummary}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="ltr-digits font-bold text-emerald-300 text-sm">
                        {formatINR(s.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSaleEntry(historyCustomer, s)}
                        className="min-h-[30px] px-2 rounded-lg border border-rose-400/35 text-rose-300 hover:bg-rose-950/70 inline-flex items-center gap-1 cursor-pointer"
                        title="Remove entry"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryTargetId(null)}
                className="min-h-[40px] px-5 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold hover:bg-[#F3D27A] cursor-pointer"
              >
                {isUr ? 'بند کریں' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove Customer Confirmation Modal */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="glass-surface w-full max-w-md rounded-2xl border border-rose-400/50 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-300">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h4 className="font-display text-lg font-bold text-white">
                {isUr ? 'سالانہ گاہک ختم کریں' : 'Remove Yearly Customer'}
              </h4>
            </div>

            <div className="rounded-xl bg-[#0A1F44] border border-white/15 p-4 space-y-1.5 text-sm">
              <div className="font-bold text-white">{removeTarget.customer.name}</div>
              <div className="text-xs text-[#CBD5E1] ltr-digits">
                {removeTarget.customer.phone}
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-[#CBD5E1]">
                  {isUr ? `${selectedYear} کل ادا شدہ:` : `${selectedYear} Total Paid:`}
                </span>
                <span className="ltr-digits font-bold text-emerald-300">
                  {formatINR(removeTarget.totalPaid)} ({removeTarget.billsCount})
                </span>
              </div>
            </div>

            <p className="text-xs text-[#CBD5E1]">
              {isUr
                ? 'یہ گاہک صرف سالانہ فہرست سے ختم ہوگا۔ ادھار کھاتہ پر کوئی اثر نہیں پڑے گا۔'
                : 'This only removes the record from Yearly Customers. Udhaar Customers will not be affected.'}
            </p>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-white/20 text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
              >
                {t.confirmRemoveBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
