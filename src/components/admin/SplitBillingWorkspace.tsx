import { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  FileImage,
  UserPlus,
  Calendar,
  MapPin,
  Phone,
  PackagePlus,
  Check,
  Users,
  BookOpen,
  MessageCircle,
  Home,
} from 'lucide-react';
import {
  AdminTabId,
  Bill,
  BillItem,
  BillPaymentMode,
  BillUnit,
  Customer,
  DispatchMode,
  Language,
  LedgerStore,
  Payment,
  YearlySaleEntry,
} from '../../types';
import { DICT, formatDateShort, formatINR } from '../../lib/i18n';
import {
  computeBillSubtotal,
  computeCustomerBalance,
  generateId,
  hashLocalPassword,
  upsertYearlyCustomerSale,
} from '../../lib/storage';
import {
  buildBillWhatsAppCaption,
  downloadDataUrl,
  renderBillReceiptImage,
  shareImageFirstWhatsApp,
} from '../../lib/receiptEngine';
import { CustomerAutocomplete } from './CustomerAutocomplete';

const UNITS: BillUnit[] = ['Piece', 'Metre', 'Box', 'Kg', 'Packet', 'Roll'];
const BILL_PAYMENT_MODES: BillPaymentMode[] = ['Cash', 'Scanner', 'Udhaar'];

interface SplitBillingWorkspaceProps {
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
  onPreviewImage: (opts: {
    title: string;
    imageDataUrl: string;
    filename: string;
    whatsappPhone?: string;
    whatsappCaption?: string;
  }) => void;
  onNavigateTab: (tab: AdminTabId) => void;
}

export function SplitBillingWorkspace({
  store,
  language,
  onUpdateStore,
  onLogAudit,
  onPreviewImage,
  onNavigateTab,
}: SplitBillingWorkspaceProps) {
  const t = DICT[language];
  const isUr = language === 'ur';
  const { branding, customers, bills, payments } = store;

  // Left Panel — New Bill (Customer Details)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [typedName, setTypedName] = useState<string>('');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [addressInput, setAddressInput] = useState<string>('');
  const [billDate, setBillDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>('SEND_NOW');
  const [formMsg, setFormMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Right Panel — Add to Bill (Samaan / Items)
  const [entryName, setEntryName] = useState('');
  const [entryUnit, setEntryUnit] = useState<BillUnit>('Piece');
  const [entryQty, setEntryQty] = useState<number>(1);
  const [entryRate, setEntryRate] = useState<string>('');
  const [activeItems, setActiveItems] = useState<BillItem[]>([]);
  const [lastSavedBillId, setLastSavedBillId] = useState<string | null>(null);
  const [lastSavedCustomerSnapshot, setLastSavedCustomerSnapshot] = useState<Customer | null>(null);
  const [shareToast, setShareToast] = useState<{
    message: string;
    dataUrl: string;
    filename: string;
    isWarn?: boolean;
  } | null>(null);

  // Payment Mode strictly Cash | Scanner | Udhaar (NO UPI)
  const [paymentMode, setPaymentMode] = useState<BillPaymentMode>('Cash');
  // null => auto-fill full itemsTotal when Cash/Scanner; string => user-edited partial amount
  const [paidAmountManual, setPaidAmountManual] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const prevBalance = selectedCustomer
    ? computeCustomerBalance(
        selectedCustomer.id,
        bills,
        payments,
        selectedCustomer.manualBalanceDelta || 0
      ).pendingBalance
    : 0;

  const itemsTotal = computeBillSubtotal(activeItems);
  const grandTotal = itemsTotal + prevBalance;
  const entryRateNum = Number(entryRate) || 0;
  const entryLineTotal = (Number(entryQty) || 0) * entryRateNum;

  // Partial payment calculations
  const pendingDraftSubtotal =
    itemsTotal + (entryName.trim() && Number(entryQty) > 0 ? entryLineTotal : 0);
  const effectivePaidAmount =
    paymentMode === 'Udhaar'
      ? 0
      : paidAmountManual !== null
      ? Math.max(0, Math.min(itemsTotal, Number(paidAmountManual) || 0))
      : itemsTotal;
  const remainingToUdhaar = Math.max(0, itemsTotal - effectivePaidAmount);
  const projectedTotalPending = prevBalance + remainingToUdhaar;

  const handleSelectPaymentMode = (mode: BillPaymentMode) => {
    setPaymentMode(mode);
    if (mode === 'Udhaar') {
      setPaidAmountManual('0');
    } else {
      // Cash or Scanner auto-fills full bill total (editable for partial payment)
      setPaidAmountManual(null);
    }
  };

  const lastSavedBill = useMemo(
    () => (lastSavedBillId ? bills.find((b) => b.id === lastSavedBillId) || null : null),
    [bills, lastSavedBillId]
  );
  const lastSavedCustomer = useMemo(() => {
    if (!lastSavedBill) return null;
    return (
      customers.find((c) => c.id === lastSavedBill.customerId) ||
      (lastSavedCustomerSnapshot?.id === lastSavedBill.customerId
        ? lastSavedCustomerSnapshot
        : null)
    );
  }, [customers, lastSavedBill, lastSavedCustomerSnapshot]);

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setTypedName(c.name);
    setPhoneInput(c.phone);
    setAddressInput(c.addressNote || '');
    setFormMsg(null);
  };

  const handleClearCustomer = () => {
    setSelectedCustomerId('');
    setTypedName('');
    setPhoneInput('');
    setAddressInput('');
    setFormMsg(null);
  };

  const handleQuickCreateFromAutocomplete = (created: Customer) => {
    onUpdateStore((prev) => ({
      ...prev,
      customers: [created, ...prev.customers],
    }));
    onLogAudit(`Saved new customer ${created.name} (${created.phone})`, created.id);
    handleSelectCustomer(created);
    setFormMsg({
      type: 'success',
      text: isUr
        ? `${created.name} کو نیا گاہک محفوظ کر لیا گیا۔`
        : `${created.name} saved as a new customer.`,
    });
  };

  const handleSaveAsNewCustomer = () => {
    setFormMsg(null);
    const nameToSave = typedName.trim();
    const cleanPhone = phoneInput.replace(/\D/g, '');
    if (!nameToSave) {
      setFormMsg({
        type: 'error',
        text: isUr ? 'براہ کرم گاہک کا نام لکھیں۔' : 'Please type a customer name first.',
      });
      return;
    }
    if (cleanPhone.length !== 10) {
      setFormMsg({
        type: 'error',
        text: isUr
          ? '10 ہندسوں کا موبائل نمبر درج کریں۔'
          : 'Please enter a valid 10-digit phone number.',
      });
      return;
    }
    const existing = customers.find((c) => c.phone === cleanPhone);
    if (existing) {
      handleSelectCustomer(existing);
      setFormMsg({
        type: 'success',
        text: isUr
          ? `${existing.name} پہلے سے محفوظ ہے، منتخب کر لیا گیا۔`
          : `${existing.name} is already saved and selected.`,
      });
      return;
    }

    const created: Customer = {
      id: generateId('cust'),
      name: nameToSave,
      phone: cleanPhone,
      passwordHash: hashLocalPassword('customer123'),
      patternTag: 'New',
      status: 'APPROVED',
      addressNote: addressInput.trim() || undefined,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    onUpdateStore((prev) => ({
      ...prev,
      customers: [created, ...prev.customers],
    }));
    onLogAudit(`Saved new customer ${created.name} (${created.phone})`, created.id);
    setSelectedCustomerId(created.id);
    setFormMsg({
      type: 'success',
      text: isUr
        ? `${created.name} کو محفوظ کر لیا گیا — اب بل بنائیں۔`
        : `${created.name} saved — ready to generate bill.`,
    });
  };

  const handleAddItemToBill = () => {
    if (!entryName.trim()) {
      setFormMsg({
        type: 'error',
        text: isUr ? 'براہ کرم سامان کا نام لکھیں۔' : 'Please enter an item name to add.',
      });
      return;
    }
    const qtyVal = Number(entryQty);
    const rateVal = Number(entryRate);
    if (!Number.isFinite(qtyVal) || qtyVal <= 0) {
      setFormMsg({
        type: 'error',
        text: isUr ? 'تعداد 0 سے زیادہ ہونی چاہیے۔' : 'Quantity must be greater than 0.',
      });
      return;
    }
    if (!Number.isFinite(rateVal) || rateVal < 0) {
      setFormMsg({
        type: 'error',
        text: isUr ? 'صحیح ریٹ درج کریں۔' : 'Please enter a valid rate.',
      });
      return;
    }
    setFormMsg(null);
    const newItem: BillItem = {
      id: generateId('it'),
      name: entryName.trim(),
      unit: entryUnit,
      qty: qtyVal,
      rate: rateVal,
    };
    setActiveItems((prev) => [...prev, newItem]);
    setEntryName('');
    setEntryQty(1);
    setEntryRate('');
  };

  const handleDeleteDraftItem = (itemId: string) => {
    setActiveItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  // Delete Item from already-saved bill immediately triggers updated .img receipt WhatsApp share
  const handleDeleteSavedBillItem = async (bill: Bill, item: BillItem) => {
    const cust =
      customers.find((c) => c.id === bill.customerId) ||
      (lastSavedCustomerSnapshot?.id === bill.customerId ? lastSavedCustomerSnapshot : null);
    if (!cust) return;
    const beforeSub = computeBillSubtotal(bill.items);
    const remaining = bill.items.filter((i) => i.id !== item.id);
    const afterSub = computeBillSubtotal(remaining);
    const updatedPaid =
      bill.paymentMode === 'Udhaar' ? 0 : Math.min(bill.paidAmount ?? 0, afterSub);
    const updatedRemaining = Math.max(0, afterSub - updatedPaid);
    const updatedBill: Bill = {
      ...bill,
      items: remaining,
      grandTotal: bill.previousBalance + afterSub,
      paidAmount: bill.paymentMode ? updatedPaid : bill.paidAmount,
      udhaarRemaining: bill.paymentMode ? updatedRemaining : bill.udhaarRemaining,
      updatedAt: new Date().toISOString(),
    };
    const nextBills = bills.map((b) => (b.id === bill.id ? updatedBill : b));
    const nextItemsSummary = remaining.map((it) => `${it.name} (${it.qty} ${it.unit})`).join(', ');
    onUpdateStore((prev) => ({
      ...prev,
      bills: nextBills,
      yearlyCustomers: (prev.yearlyCustomers || []).map((yc) => ({
        ...yc,
        sales: yc.sales.map((s) =>
          s.billId === bill.id
            ? {
                ...s,
                amount: updatedPaid,
                itemsSummary: nextItemsSummary || 'All items removed',
              }
            : s
        ),
        updatedAt: yc.sales.some((s) => s.billId === bill.id)
          ? new Date().toISOString()
          : yc.updatedAt,
      })),
    }));
    onLogAudit(
      `Deleted item "${item.name}" from bill ${bill.id}`,
      bill.id,
      'Deleted from front billing panel',
      `Before: ${formatINR(beforeSub)}`,
      `After: ${formatINR(afterSub)}`
    );

    const updatedBal = computeCustomerBalance(
      cust.id,
      nextBills,
      payments,
      cust.manualBalanceDelta || 0
    );
    const dataUrl = await renderBillReceiptImage({
      bill: updatedBill,
      customer: cust,
      branding,
      currentPending: updatedBal.pendingBalance,
      headerBadge: 'UPDATED BILL',
    });
    const caption = buildBillWhatsAppCaption({
      bill: updatedBill,
      customer: cust,
      branding,
      currentPending: updatedBal.pendingBalance,
      notePrefix: `${branding.shopName} — UPDATED BILL (Item Removed: ${item.name})`,
      language,
    });
    onPreviewImage({
      title: `Updated Bill ${bill.id} — ${cust.name}`,
      imageDataUrl: dataUrl,
      filename: `${bill.id}-updated.png`,
      whatsappPhone: cust.phone,
      whatsappCaption: caption,
    });
  };

  const handleGenerateBill = async () => {
    setFormMsg(null);
    // Include pending entry box item automatically if user typed it and forgot to tap + Add
    let itemsToSave = [...activeItems];
    if (entryName.trim() && Number(entryQty) > 0) {
      itemsToSave.push({
        id: generateId('it'),
        name: entryName.trim(),
        unit: entryUnit,
        qty: Number(entryQty),
        rate: Number(entryRate) || 0,
      });
    }

    if (itemsToSave.length === 0) {
      setFormMsg({
        type: 'error',
        text: isUr
          ? 'براہ کرم بل میں کم از کم ایک سامان شامل کریں۔'
          : 'Please add at least one item in "Add to Bill" first.',
      });
      return;
    }

    const sub = computeBillSubtotal(itemsToSave);
    const billPaidAmount =
      paymentMode === 'Udhaar'
        ? 0
        : paidAmountManual !== null
        ? Math.max(0, Math.min(sub, Number(paidAmountManual) || 0))
        : sub;
    const billRemainingUdhaar = Math.max(0, sub - billPaidAmount);

    let cust = selectedCustomer;
    let shouldPersistInUdhaar = false;
    if (!cust) {
      const cleanPhone = phoneInput.replace(/\D/g, '');
      if (!typedName.trim() || cleanPhone.length !== 10) {
        setFormMsg({
          type: 'error',
          text: isUr
            ? 'گاہک منتخب کریں یا نام اور 10 ہندسوں کا فون نمبر لکھیں۔'
            : 'Select a saved customer, or enter Name and 10-digit Phone Number.',
        });
        return;
      }
      const existingByPhone = customers.find((c) => c.phone === cleanPhone);
      if (existingByPhone) {
        cust = existingByPhone;
        setSelectedCustomerId(existingByPhone.id);
      } else {
        cust = {
          id: generateId('cust'),
          name: typedName.trim(),
          phone: cleanPhone,
          passwordHash: hashLocalPassword('customer123'),
          patternTag: 'New',
          status: 'APPROVED',
          addressNote: addressInput.trim() || undefined,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        };
        // Only create an entry in Udhaar Customers when there is an actual pending Udhaar balance
        if (billRemainingUdhaar > 0) {
          shouldPersistInUdhaar = true;
          setSelectedCustomerId(cust.id);
        } else {
          // Fully paid Cash/Scanner walk-in: keep strictly out of Udhaar Customers
          setSelectedCustomerId('');
        }
      }
    }

    const custPrevBal = shouldPersistInUdhaar
      ? 0
      : computeCustomerBalance(
          cust.id,
          bills,
          payments,
          cust.manualBalanceDelta || 0
        ).pendingBalance;
    const totalWithPrev = custPrevBal + sub;
    const billPendingAfter = custPrevBal + billRemainingUdhaar;
    const billId = `BT-${Math.floor(1000 + Math.random() * 9000)}`;
    const parsedDateIso = billDate
      ? new Date(`${billDate}T${new Date().toTimeString().slice(0, 8)}`).toISOString()
      : new Date().toISOString();

    const newBill: Bill = {
      id: billId,
      customerId: cust.id,
      items: itemsToSave,
      previousBalance: custPrevBal,
      grandTotal: totalWithPrev,
      dispatchMode,
      eveningDispatched: dispatchMode === 'SEND_NOW',
      status: billPendingAfter === 0 ? 'SETTLED' : 'ACTIVE',
      paymentMode,
      paidAmount: billPaidAmount,
      udhaarRemaining: billRemainingUdhaar,
      createdAt: parsedDateIso,
      updatedAt: parsedDateIso,
    };

    const newPaymentRecord: Payment | null =
      billPaidAmount > 0 && paymentMode !== 'Udhaar'
        ? {
            id: generateId('pay'),
            customerId: cust.id,
            amount: billPaidAmount,
            method: paymentMode === 'Cash' ? 'Cash' : 'Scanner',
            note: `Paid on Bill ${billId} (${paymentMode})`,
            createdAt: parsedDateIso,
          }
        : null;

    const yearlyEntry: YearlySaleEntry | null =
      billPaidAmount > 0 && (paymentMode === 'Cash' || paymentMode === 'Scanner')
        ? {
            id: generateId('ys'),
            billId,
            date: parsedDateIso,
            year: new Date(parsedDateIso).getFullYear(),
            amount: billPaidAmount,
            method: paymentMode,
            itemsSummary: itemsToSave.map((it) => `${it.name} (${it.qty} ${it.unit})`).join(', '),
          }
        : null;

    const createdCustForStore = shouldPersistInUdhaar ? cust : null;
    const targetCustSnapshot = cust;

    onUpdateStore((prev) => ({
      ...prev,
      customers: createdCustForStore
        ? [createdCustForStore, ...prev.customers]
        : prev.customers,
      yearlyCustomers: yearlyEntry
        ? upsertYearlyCustomerSale(prev.yearlyCustomers || [], {
            name: targetCustSnapshot.name,
            phone: targetCustSnapshot.phone,
            addressNote: targetCustSnapshot.addressNote,
            entry: yearlyEntry,
          })
        : prev.yearlyCustomers || [],
      bills: [newBill, ...prev.bills],
      payments: newPaymentRecord ? [newPaymentRecord, ...prev.payments] : prev.payments,
    }));

    if (createdCustForStore) {
      onLogAudit(
        `Auto-saved Udhaar customer ${createdCustForStore.name} (${createdCustForStore.phone}) with pending ₹${billRemainingUdhaar}`,
        createdCustForStore.id
      );
    }
    onLogAudit(
      `Created bill ${billId} (${paymentMode}, Paid ₹${billPaidAmount}, Udhaar ₹${billRemainingUdhaar}) for ${cust.name} — ₹${sub}${yearlyEntry ? ' [Yearly Customers updated]' : ''}`,
      billId
    );

    setActiveItems([]);
    setEntryName('');
    setEntryQty(1);
    setEntryRate('');
    setPaidAmountManual(paymentMode === 'Udhaar' ? '0' : null);
    setLastSavedCustomerSnapshot(cust);
    setLastSavedBillId(billId);

    if (dispatchMode === 'SEND_NOW') {
      const dataUrl = await renderBillReceiptImage({
        bill: newBill,
        customer: cust,
        branding,
        currentPending: billPendingAfter,
      });
      const caption = buildBillWhatsAppCaption({
        bill: newBill,
        customer: cust,
        branding,
        currentPending: billPendingAfter,
        language,
      });
      onPreviewImage({
        title: `Bill ${billId} — ${cust.name} (${paymentMode})`,
        imageDataUrl: dataUrl,
        filename: `Bill-${billId}.png`,
        whatsappPhone: cust.phone,
        whatsappCaption: caption,
      });
    } else {
      setFormMsg({
        type: 'success',
        text: isUr
          ? `بل ${billId} (${paymentMode}) شام کے بیچ میں محفوظ ہو گیا۔ باقی ادھار: ${formatINR(billPendingAfter)}`
          : `Bill ${billId} (${paymentMode}) saved to Evening Batch queue. Pending: ${formatINR(billPendingAfter)}.`,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Portal Switcher Strip (Separate Udhaar Portal vs. New Customers) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="font-display text-sm sm:text-base font-bold text-[#F3D27A]">
            {isUr ? 'فوری بلنگ ڈیسک' : 'Front Billing Desk'}
          </span>
          <span className="text-xs text-[#CBD5E1] hidden sm:inline">
            · {isUr ? 'نیا بل + بل میں سامان ڈالیں' : 'New Bill + Add to Bill'}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#0A1F44] border border-[#D4AF37]/45 text-xs font-bold text-[#F3D27A] inline-flex items-center gap-1.5 hover:bg-[#13387A] cursor-pointer whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span>{t.homeBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('billing')}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#13387A] border border-[#D4AF37]/45 text-xs font-bold text-[#F3D27A] inline-flex items-center gap-1.5 hover:bg-[#19479A] cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{t.udhaarPortal}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('approvals')}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#0E295B] border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 hover:border-[#D4AF37] hover:text-[#F3D27A] cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>{t.newCustomersTab}</span>
          </button>
        </div>
      </div>

      {formMsg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            formMsg.type === 'error'
              ? 'bg-rose-950/75 border-rose-400/40 text-rose-200'
              : 'bg-emerald-950/75 border-emerald-400/40 text-emerald-200'
          }`}
        >
          {formMsg.text}
        </div>
      )}

      {/* Side-by-Side Split: LEFT = New Bill (Customer Details) | RIGHT = Add to Bill (Samaan / Items) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT PANEL — NEW BILL (CUSTOMER DETAILS) */}
        <section className="lg:col-span-5 solid-panel rounded-2xl border border-[#D4AF37]/45 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3D27A]">{t.newBillTitle}</h2>
              <p className="text-[11px] text-[#CBD5E1]">{t.customerDetails}</p>
            </div>
            {selectedCustomer ? (
              <div className="text-right">
                <div className="text-[10px] text-[#CBD5E1]">{t.previousBalance}</div>
                <div
                  className={`ltr-digits text-sm font-bold ${
                    prevBalance === 0 ? 'text-emerald-300' : 'text-[#F3D27A]'
                  }`}
                >
                  {formatINR(prevBalance)}
                </div>
              </div>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-1 rounded-md bg-[#0A1F44] border border-white/10 text-[#CBD5E1]">
                {isUr ? 'آٹو تلاش' : 'Type-to-Search'}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {/* Customer Name (Type-to-search autocomplete) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#F3D27A]">
                {t.customerNameLabel}
              </label>
              <CustomerAutocomplete
                customers={customers}
                bills={bills}
                payments={payments}
                selectedCustomerId={selectedCustomerId}
                language={language}
                placeholder={
                  isUr ? 'گاہک کا نام یا فون لکھیں...' : 'Type customer name or phone...'
                }
                onSelectCustomer={handleSelectCustomer}
                onClearSelection={handleClearCustomer}
                onQueryChange={(q) => {
                  setTypedName(q);
                  if (selectedCustomerId) {
                    setSelectedCustomerId('');
                  }
                }}
                onQuickCreateCustomer={handleQuickCreateFromAutocomplete}
              />
            </div>

            {/* Phone Number */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                <Phone className="w-3.5 h-3.5 text-[#F3D27A]" />
                <span>{t.phoneLabel}</span>
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (selectedCustomer && e.target.value !== selectedCustomer.phone) {
                    setSelectedCustomerId('');
                  }
                }}
                placeholder="98XXXXXXXX"
                className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white ltr-digits placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            {/* Optional Address / Note */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                <MapPin className="w-3.5 h-3.5 text-[#F3D27A]" />
                <span>{t.addressNote}</span>
              </label>
              <input
                type="text"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                placeholder={isUr ? 'بازار / پتہ یا نوٹ' : 'Bazar / Area or short note'}
                className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            {/* Inline Save as New Customer button when not matched to an existing customer */}
            {!selectedCustomer && (typedName.trim() || phoneInput.trim()) && (
              <button
                type="button"
                onClick={handleSaveAsNewCustomer}
                className="w-full min-h-[40px] rounded-xl bg-[#13387A] border border-[#D4AF37]/60 text-[#F3D27A] text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-[#19479A] cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>{t.saveAsNewCustomer}</span>
              </button>
            )}

            {/* Bill Date & Dispatch Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                  <Calendar className="w-3.5 h-3.5 text-[#F3D27A]" />
                  <span>{t.billDate}</span>
                </label>
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBD5E1]">
                  {t.dispatchMode}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0A1F44] border border-white/15 min-h-[42px]">
                  <button
                    type="button"
                    onClick={() => setDispatchMode('SEND_NOW')}
                    className={`rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      dispatchMode === 'SEND_NOW'
                        ? 'bg-[#D4AF37] text-[#0A1F44]'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {t.sendNow}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDispatchMode('EVENING_BATCH')}
                    className={`rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      dispatchMode === 'EVENING_BATCH'
                        ? 'bg-[#D4AF37] text-[#0A1F44]'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {t.eveningBatch}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 text-[11px] text-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
            <span>
              {branding.bankName} · <span className="ltr-digits">{branding.accountNumber}</span>
            </span>
            <span className="ltr-digits text-[#F3D27A] font-semibold">{branding.ifscCode}</span>
          </div>
        </section>

        {/* RIGHT PANEL — ADD TO BILL (SAMAAN / ITEMS) */}
        <section className="lg:col-span-7 solid-panel rounded-2xl border border-[#D4AF37]/45 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <PackagePlus className="w-5 h-5 text-[#F3D27A] shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F3D27A]">
                    {t.addToBillTitle}
                  </h2>
                  <p className="text-[11px] text-[#CBD5E1]">
                    {isUr
                      ? 'پیس، میٹر، ڈبہ، کلو، پیکٹ، رول — بغیر GST / بغیر انٹرسٹ'
                      : 'Piece, Metre, Box, Kg, Packet, Roll · Pure item totals'}
                  </p>
                </div>
              </div>
              <span className="ltr-digits text-xs font-bold px-2.5 py-1 rounded-lg bg-[#0A1F44] border border-[#D4AF37]/30 text-[#F3D27A]">
                {activeItems.length} {isUr ? 'آئٹم' : activeItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Dedicated Item-Entry Box */}
            <div className="rounded-xl bg-[#0A1F44] border border-[#D4AF37]/30 p-3.5 space-y-3">
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-12 sm:col-span-5">
                  <label className="block text-[10px] font-semibold text-[#CBD5E1] mb-1">
                    {t.itemName}
                  </label>
                  <input
                    type="text"
                    value={entryName}
                    onChange={(e) => setEntryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddItemToBill();
                      }
                    }}
                    placeholder={isUr ? 'سامان کا نام لکھیں...' : 'e.g. Cotton Suit, Thread Box'}
                    className="w-full min-h-[40px] rounded-lg bg-[#0E295B] border border-white/15 px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <label className="block text-[10px] font-semibold text-[#CBD5E1] mb-1">
                    {t.unitLabel}
                  </label>
                  <select
                    value={entryUnit}
                    onChange={(e) => setEntryUnit(e.target.value as BillUnit)}
                    className="w-full min-h-[40px] rounded-lg bg-[#0E295B] border border-white/15 px-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-[#CBD5E1] mb-1">
                    {t.qty}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={entryQty}
                    onChange={(e) => setEntryQty(Number(e.target.value) || 0)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddItemToBill();
                      }
                    }}
                    className="w-full min-h-[40px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-[#CBD5E1] mb-1">
                    {t.rate} (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={entryRate}
                    onChange={(e) => setEntryRate(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddItemToBill();
                      }
                    }}
                    placeholder="0"
                    className="w-full min-h-[40px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-xs text-[#CBD5E1]">
                  {t.amount}:{' '}
                  <span className="ltr-digits font-bold text-[#F3D27A] text-sm">
                    {formatINR(entryLineTotal)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddItemToBill}
                  className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#F3D27A] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addItemBtn}</span>
                </button>
              </div>
            </div>

            {/* Active Draft Bill Items */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#CBD5E1]">{t.activeBillItems}</div>
              {activeItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-[#0A1F44]/50 px-4 py-6 text-center text-xs text-[#CBD5E1]">
                  {isUr
                    ? 'اوپر سامان لکھ کر "بل میں شامل کریں" دبائیں۔'
                    : 'Enter goods above and click "Add to Bill" to list items here.'}
                </div>
              ) : (
                <div className="rounded-xl border border-white/15 bg-[#0A1F44] divide-y divide-white/10 max-h-56 overflow-y-auto">
                  {activeItems.map((it) => (
                    <div
                      key={it.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{it.name}</div>
                        <div className="text-[11px] text-[#CBD5E1] ltr-digits">
                          {it.qty} {it.unit} × {formatINR(it.rate)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="ltr-digits font-bold text-[#F3D27A] text-sm">
                          {formatINR(it.qty * it.rate)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteDraftItem(it.id)}
                          className="min-h-[30px] px-2 rounded-lg border border-rose-400/35 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/60 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span className="hidden sm:inline">{t.deleteItemBtn}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Payment Mode (STRICTLY Cash / Scanner / Udhaar — NO UPI) & Totals Footer */}
          <div className="space-y-3 border-t border-white/10 pt-3.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F3D27A]">{t.paymentModeLabel}</span>
                {pendingDraftSubtotal > itemsTotal && (
                  <span className="text-[10px] text-[#CBD5E1] ltr-digits">
                    {isUr ? 'شامل نہ کیا گیا آئٹم' : 'Pending item'}: +{formatINR(pendingDraftSubtotal - itemsTotal)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {BILL_PAYMENT_MODES.map((mode) => {
                  const active = paymentMode === mode;
                  const label =
                    mode === 'Cash'
                      ? t.payCashLabel
                      : mode === 'Scanner'
                      ? t.payScannerLabel
                      : t.payUdhaarLabel;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSelectPaymentMode(mode)}
                      className={`min-h-[42px] px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#D4AF37] text-[#0A1F44] border-[#F3D27A] shadow-md'
                          : 'bg-[#0A1F44] text-[#CBD5E1] border-white/15 hover:border-[#D4AF37]/50 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Partial Payment Input (Auto-filled on Cash/Scanner, locked to 0 on Udhaar) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="space-y-1">
                  <label className="block text-[10px] font-semibold text-[#CBD5E1]">
                    {t.paidNowLabel} ({paymentMode})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={paymentMode === 'Udhaar'}
                    value={
                      paymentMode === 'Udhaar'
                        ? 0
                        : paidAmountManual !== null
                        ? paidAmountManual
                        : itemsTotal
                    }
                    onChange={(e) => setPaidAmountManual(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm font-bold text-emerald-300 ltr-digits focus:border-[#D4AF37] focus:outline-none disabled:opacity-55 disabled:text-[#CBD5E1]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-semibold text-[#CBD5E1]">
                    {t.remainingUdhaarLabel}
                  </label>
                  <div className="w-full min-h-[40px] rounded-xl bg-[#0A1F44]/70 border border-white/10 px-3 flex items-center justify-between text-sm font-bold ltr-digits text-[#F3D27A]">
                    <span>{formatINR(remainingToUdhaar)}</span>
                    <span className="text-[10px] font-normal text-[#CBD5E1]">
                      {paymentMode === 'Udhaar'
                        ? isUr
                          ? 'مکمل ادھار'
                          : 'Full Udhaar'
                        : remainingToUdhaar === 0
                        ? isUr
                          ? 'مکمل ادا'
                          : 'Full Paid'
                        : isUr
                        ? 'جزوی ادھار'
                        : 'Partial'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#0A1F44] border border-white/10 p-3 text-center">
              <div>
                <div className="text-[10px] text-[#CBD5E1]">{t.todaysBill}</div>
                <div className="ltr-digits text-sm sm:text-base font-bold text-white mt-0.5">
                  {formatINR(itemsTotal)}
                </div>
              </div>
              <div className="border-x border-white/10 px-1">
                <div className="text-[10px] text-[#CBD5E1]">{t.carryForward}</div>
                <div className="ltr-digits text-sm sm:text-base font-bold text-[#F3D27A] mt-0.5">
                  {formatINR(prevBalance)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#CBD5E1]">{t.newTotalPendingLabel}</div>
                <div
                  className={`ltr-digits text-base sm:text-lg font-bold mt-0.5 ${
                    projectedTotalPending === 0 ? 'text-emerald-300' : 'text-[#F3D27A]'
                  }`}
                >
                  {formatINR(projectedTotalPending)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateBill}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F3D27A] active:scale-[0.99] transition-all cursor-pointer shadow-lg"
            >
              {dispatchMode === 'SEND_NOW' ? (
                <>
                  <FileImage className="w-4 h-4 shrink-0" />
                  <span>{t.generateShareImg}</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{t.saveEveningBatch}</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Recently Saved Active Bill (Delete Item immediately triggers updated .img WhatsApp share) */}
      {lastSavedBill && lastSavedCustomer && (
        <div className="solid-surface rounded-2xl border border-[#D4AF37]/35 overflow-hidden">
          <div className="px-4 py-3 bg-[#0A1F44] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#CBD5E1]">
              <span className="font-bold text-[#F3D27A] ltr-digits">{lastSavedBill.id}</span>
              <span className="mx-2">·</span>
              <span className="font-semibold text-white">{lastSavedCustomer.name}</span>
              <span className="mx-2">·</span>
              <span className="ltr-digits">{formatDateShort(lastSavedBill.updatedAt)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const bal = computeCustomerBalance(
                    lastSavedCustomer.id,
                    bills,
                    payments,
                    lastSavedCustomer.manualBalanceDelta || 0
                  );
                  const dataUrl = await renderBillReceiptImage({
                    bill: lastSavedBill,
                    customer: lastSavedCustomer,
                    branding,
                    currentPending: bal.pendingBalance,
                  });
                  onPreviewImage({
                    title: `${lastSavedBill.id} — ${lastSavedCustomer.name}`,
                    imageDataUrl: dataUrl,
                    filename: `Bill-${lastSavedBill.id}.png`,
                    whatsappPhone: lastSavedCustomer.phone,
                    whatsappCaption: buildBillWhatsAppCaption({
                      bill: lastSavedBill,
                      customer: lastSavedCustomer,
                      branding,
                      currentPending: bal.pendingBalance,
                      language,
                    }),
                  });
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#13387A] border border-[#D4AF37]/40 text-xs font-semibold text-[#F3D27A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileImage className="w-3.5 h-3.5" />
                <span>.img</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const bal = computeCustomerBalance(
                    lastSavedCustomer.id,
                    bills,
                    payments,
                    lastSavedCustomer.manualBalanceDelta || 0
                  );
                  const filename = `Bill-${lastSavedBill.id}.png`;
                  const dataUrl = await renderBillReceiptImage({
                    bill: lastSavedBill,
                    customer: lastSavedCustomer,
                    branding,
                    currentPending: bal.pendingBalance,
                  });
                  const result = await shareImageFirstWhatsApp({
                    dataUrl,
                    filename,
                    phone: lastSavedCustomer.phone,
                  });
                  if (result.mode !== 'cancelled' && result.message) {
                    setShareToast({
                      message: result.message,
                      dataUrl,
                      filename,
                      isWarn: result.mode === 'fallback',
                    });
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Share on WhatsApp</span>
              </button>
            </div>
          </div>
          {shareToast && (
            <div
              className={`mx-4 mt-3 rounded-xl border px-3.5 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                shareToast.isWarn
                  ? 'bg-amber-950/85 border-[#D4AF37]/50 text-[#F3D27A]'
                  : 'bg-emerald-950/85 border-emerald-400/50 text-emerald-100'
              }`}
            >
              <span>{shareToast.message}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadDataUrl(shareToast.dataUrl, shareToast.filename)}
                  className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#0A1F44] font-bold cursor-pointer"
                >
                  Download .img
                </button>
                <button
                  type="button"
                  onClick={() => setShareToast(null)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
          <div className="divide-y divide-white/10">
            {lastSavedBill.items.map((it) => (
              <div
                key={it.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-white">{it.name}</span>
                  <span className="text-[#CBD5E1] ml-2 ltr-digits">
                    {it.qty} {it.unit} × {formatINR(it.rate)}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="ltr-digits font-bold text-[#F3D27A]">
                    {formatINR(it.qty * it.rate)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteSavedBillItem(lastSavedBill, it)}
                    className="min-h-[30px] px-2.5 rounded-lg border border-rose-400/35 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/60 inline-flex items-center gap-1 cursor-pointer"
                    title="Delete Item & share updated .img bill"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{t.deleteItemBtn}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
