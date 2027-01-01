import { useState } from 'react';
import {
  Plus,
  Trash2,
  FileImage,
  MessageCircle,
  AlertTriangle,
  UserPlus,
  Sparkles,
  Check,
  Upload,
  Users,
  Link2,
  Home,
  PlusCircle,
  MinusCircle,
  CheckCircle2,
  Banknote,
  QrCode,
  X,
} from 'lucide-react';
import {
  AdminTabId,
  Bill,
  BillItem,
  BillUnit,
  Customer,
  CustomerPatternTag,
  DispatchMode,
  Language,
  LedgerStore,
  Payment,
} from '../../types';
import { DICT, formatDateShort, formatINR } from '../../lib/i18n';
import {
  computeBillSubtotal,
  computeCustomerBalance,
  generateId,
  hashLocalPassword,
} from '../../lib/storage';
import {
  buildBillWhatsAppCaption,
  downloadDataUrl,
  renderBillReceiptImage,
  shareImageFirstWhatsApp,
} from '../../lib/receiptEngine';
import { runIntelligenceApi } from '../../lib/aiClient';
import { CustomerAutocomplete } from './CustomerAutocomplete';

const UNITS: BillUnit[] = ['Piece', 'Metre', 'Box', 'Kg', 'Packet', 'Roll'];
const TAGS: CustomerPatternTag[] = ['Regular', 'Slow', 'New'];

interface BillingTabProps {
  store: LedgerStore;
  adminToken: string;
  language: Language;
  onUpdateStore: (updater: (prev: LedgerStore) => LedgerStore) => void;
  onPreviewImage: (opts: {
    title: string;
    imageDataUrl: string;
    filename: string;
    whatsappPhone?: string;
    whatsappCaption?: string;
  }) => void;
  onLogAudit: (
    action: string,
    entityId: string,
    reason?: string,
    beforeSummary?: string,
    afterSummary?: string
  ) => void;
  onNavigateTab?: (tab: AdminTabId) => void;
}

export function BillingTab({
  store,
  adminToken,
  language,
  onUpdateStore,
  onPreviewImage,
  onLogAudit,
  onNavigateTab,
}: BillingTabProps) {
  const t = DICT[language];
  const { branding, customers, bills, payments, modules } = store;

  // Udhaar Portal strictly shows APPROVED ledger accounts (Pending signups stay strictly separate in New Customers tab)
  const approvedCustomers = customers.filter((c) => c.status === 'APPROVED');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    approvedCustomers[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');

  // New Customer inline modal
  const [showAddCust, setShowAddCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustTag, setNewCustTag] = useState<CustomerPatternTag>('New');
  const [newCustAddr, setNewCustAddr] = useState('');

  // Draft Bill state
  const [draftItems, setDraftItems] = useState<BillItem[]>([
    { id: generateId('it'), name: '', unit: 'Piece', qty: 1, rate: 0 },
  ]);
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>('SEND_NOW');
  const [editReason, setEditReason] = useState('');
  const [dupAdvice, setDupAdvice] = useState<string>('');
  const [aiBusy, setAiBusy] = useState(false);
  const [shareToast, setShareToast] = useState<{
    message: string;
    dataUrl: string;
    filename: string;
    whatsappUrl: string;
    isWarn?: boolean;
  } | null>(null);

  // Edit existing item deletion reason modal
  const [deleteTarget, setDeleteTarget] = useState<{ bill: Bill; item: BillItem } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  // Remove customer confirmation modal state
  const [removeTarget, setRemoveTarget] = useState<{ customer: Customer; balance: number } | null>(null);

  // Manual Udhaar Balance Adjustment modal state (Add / Cut / Set ₹0 Clear)
  const [balanceAdjustTarget, setBalanceAdjustTarget] = useState<{
    customer: Customer;
    mode: 'add' | 'cut' | 'clear';
    currentBalance: number;
  } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustMethod, setAdjustMethod] = useState<'Cash' | 'Scanner'>('Cash');
  const [adjustCountInToday, setAdjustCountInToday] = useState(true);
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustError, setAdjustError] = useState('');
  const [adjustToast, setAdjustToast] = useState<string>('');

  const openBalanceAdjust = (
    customer: Customer,
    mode: 'add' | 'cut' | 'clear',
    currentBalance: number
  ) => {
    setBalanceAdjustTarget({ customer, mode, currentBalance });
    setAdjustAmount(mode === 'clear' ? String(currentBalance) : '');
    setAdjustMethod('Cash');
    setAdjustCountInToday(true);
    setAdjustNote('');
    setAdjustError('');
  };

  const handleConfirmBalanceAdjust = () => {
    if (!balanceAdjustTarget) return;
    const { customer: targetCust, mode, currentBalance } = balanceAdjustTarget;
    const rawNum = Number(adjustAmount);
    if (!Number.isFinite(rawNum) || rawNum <= 0) {
      setAdjustError(
        language === 'ur' ? 'براہ کرم صفر سے بڑی درست رقم درج کریں۔' : 'Please enter a valid amount greater than ₹0.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const noteTrimmed = adjustNote.trim();

    if (mode === 'add') {
      const addAmt = Math.round(rawNum * 100) / 100;
      const afterBal = Math.max(0, currentBalance + addAmt);
      onUpdateStore((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === targetCust.id
            ? { ...c, manualBalanceDelta: (c.manualBalanceDelta || 0) + addAmt, lastActiveAt: nowIso }
            : c
        ),
      }));
      onLogAudit(
        `Manual Udhaar Add +${formatINR(addAmt)} for ${targetCust.name} (${targetCust.phone})`,
        targetCust.id,
        noteTrimmed || 'Manual Udhaar balance added by Admin',
        `Balance before: ${formatINR(currentBalance)}`,
        `Balance after: ${formatINR(afterBal)}`
      );
      setAdjustToast(
        language === 'ur'
          ? `${targetCust.name} کے کھاتے میں ${formatINR(addAmt)} شامل ہو گئے۔ نیا باقی: ${formatINR(afterBal)}`
          : `Added ${formatINR(addAmt)} to ${targetCust.name}. New balance: ${formatINR(afterBal)}.`
      );
      setBalanceAdjustTarget(null);
      return;
    }

    // Cut / Deduct or Set ₹0 (Clear) — strictly clamped at ₹0
    if (currentBalance <= 0) {
      setAdjustError(
        language === 'ur' ? 'اس گاہک کا باقی ادھار پہلے ہی ₹0 ہے۔' : 'This customer already has a ₹0 pending balance.'
      );
      return;
    }
    const actualDeduct = Math.min(Math.round(rawNum * 100) / 100, currentBalance);
    const afterBal = Math.max(0, currentBalance - actualDeduct);
    const actionLabel = mode === 'clear' ? 'Set ₹0 (Clear)' : 'Manual Cut / Deduct';
    const noteParts = [actionLabel];
    if (!adjustCountInToday) noteParts.push('Write-off (Excluded from Today)');
    if (noteTrimmed) noteParts.push(noteTrimmed);

    const payment: Payment = {
      id: generateId('pay'),
      customerId: targetCust.id,
      amount: actualDeduct,
      method: adjustMethod, // strictly 'Cash' | 'Scanner' — NO UPI
      note: noteParts.join(' · '),
      countInTodayCollection: adjustCountInToday,
      isManualAdjustment: true,
      createdAt: nowIso,
    };

    onUpdateStore((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
      customers: prev.customers.map((c) =>
        c.id === targetCust.id ? { ...c, lastActiveAt: nowIso } : c
      ),
      bills:
        afterBal === 0
          ? prev.bills.map((b) => (b.customerId === targetCust.id ? { ...b, status: 'SETTLED' } : b))
          : prev.bills,
    }));

    const collectionText = adjustCountInToday
      ? `counted in today's ${adjustMethod}`
      : 'excluded from today (write-off)';
    onLogAudit(
      `${actionLabel} ${formatINR(actualDeduct)} via ${adjustMethod} (${collectionText}) for ${targetCust.name} (${targetCust.phone})`,
      targetCust.id,
      noteTrimmed || `${actionLabel} by Admin`,
      `Balance before: ${formatINR(currentBalance)}`,
      `Balance after: ${formatINR(afterBal)}`
    );
    setAdjustToast(
      language === 'ur'
        ? `${targetCust.name} کے کھاتے سے ${formatINR(actualDeduct)} (${adjustMethod === 'Cash' ? 'نقد' : 'اسکینر'}) کٹ گئے۔ نیا باقی: ${formatINR(afterBal)}`
        : `${mode === 'clear' ? 'Cleared' : 'Deducted'} ${formatINR(actualDeduct)} (${adjustMethod}${adjustCountInToday ? '' : ', not in today'}) for ${targetCust.name}. New balance: ${formatINR(afterBal)}.`
    );
    setBalanceAdjustTarget(null);
  };

  const handleConfirmRemoveCustomer = () => {
    if (!removeTarget) return;
    const { customer: targetCust, balance: targetBal } = removeTarget;
    onUpdateStore((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== targetCust.id),
    }));
    onLogAudit(
      `Removed customer ${targetCust.name} (${targetCust.phone}) from Udhaar Portal`,
      targetCust.id,
      targetBal !== 0 ? `Removed with pending balance ${formatINR(targetBal)}` : 'Removed with settled ₹0 balance',
      `Balance before removal: ${formatINR(targetBal)}`,
      'Customer removed'
    );
    if (selectedCustomerId === targetCust.id) {
      setSelectedCustomerId('');
    }
    setRemoveTarget(null);
  };

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;
  const custBalance = selectedCustomer
    ? computeCustomerBalance(
        selectedCustomer.id,
        bills,
        payments,
        selectedCustomer.manualBalanceDelta || 0
      )
    : null;
  const custBills = selectedCustomer
    ? bills
        .filter((b) => b.customerId === selectedCustomer.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];

  const filteredCustomers = approvedCustomers.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.phone.includes(q);
  });

  const draftSubtotal = computeBillSubtotal(draftItems);
  const draftGrandTotal = draftSubtotal + (custBalance?.pendingBalance || 0);

  // Local duplicate bill warning (same customer, same total billed today)
  const todayStr = new Date().toISOString().slice(0, 10);
  const duplicateToday =
    selectedCustomer && draftSubtotal > 0
      ? custBills.find(
          (b) =>
            b.createdAt.slice(0, 10) === todayStr &&
            Math.abs(computeBillSubtotal(b.items) - draftSubtotal) < 1
        )
      : undefined;

  const handleAddCustomer = () => {
    const cleanPhone = newCustPhone.replace(/\D/g, '');
    if (!newCustName.trim() || cleanPhone.length !== 10) return;
    if (customers.some((c) => c.phone === cleanPhone)) return;
    const cust: Customer = {
      id: generateId('cust'),
      name: newCustName.trim(),
      phone: cleanPhone,
      passwordHash: hashLocalPassword('customer123'),
      patternTag: newCustTag,
      status: 'APPROVED',
      addressNote: newCustAddr.trim() || undefined,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    onUpdateStore((prev) => ({ ...prev, customers: [cust, ...prev.customers] }));
    onLogAudit(`Created approved customer ${cust.name} (${cust.phone})`, cust.id);
    setSelectedCustomerId(cust.id);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustAddr('');
    setShowAddCust(false);
  };

  const handleCustomerPhotoUpload = (customerId: string, file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateStore((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, profilePhotoUrl: String(reader.result || '') } : c
        ),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleTagChange = (customerId: string, tag: CustomerPatternTag) => {
    onUpdateStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customerId ? { ...c, patternTag: tag } : c)),
    }));
  };

  const updateDraftItem = (id: string, patch: Partial<BillItem>) => {
    setDraftItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleCheckDuplicateAi = async () => {
    if (!selectedCustomer || branding.lowEndFastMode || !modules.aiIntelligence) return;
    setAiBusy(true);
    setDupAdvice('');
    try {
      const res = await runIntelligenceApi({
        token: adminToken,
        task: 'duplicate_check',
        language,
        lowEndFastMode: branding.lowEndFastMode,
        context: {
          customer: selectedCustomer.name,
          draftTotal: draftSubtotal,
          draftItems: draftItems.filter((i) => i.name.trim()),
          recentBillsToday: custBills
            .filter((b) => b.createdAt.slice(0, 10) === todayStr)
            .map((b) => ({ id: b.id, subtotal: computeBillSubtotal(b.items), items: b.items })),
        },
      });
      setDupAdvice(`${res.result.headline} — ${res.result.advisoryNote}`);
    } catch (err) {
      setDupAdvice(err instanceof Error ? err.message : 'Check unavailable.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleCreateBill = async () => {
    if (!selectedCustomer) return;
    const validItems = draftItems.filter((it) => it.name.trim() && it.qty > 0 && it.rate >= 0);
    if (validItems.length === 0) return;

    if (branding.requireEditReason && !editReason.trim()) {
      alert('Admin setting requires a brief reason/note before saving this bill.');
      return;
    }

    const prevBal = custBalance?.pendingBalance || 0;
    const newSubtotal = computeBillSubtotal(validItems);
    const grandTotal = prevBal + newSubtotal;
    const billId = `BT-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const newBill: Bill = {
      id: billId,
      customerId: selectedCustomer.id,
      items: validItems,
      previousBalance: prevBal,
      grandTotal,
      dispatchMode,
      eveningDispatched: dispatchMode === 'SEND_NOW',
      status: 'ACTIVE',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onUpdateStore((prev) => ({
      ...prev,
      bills: [newBill, ...prev.bills],
    }));
    onLogAudit(
      `Created bill ${billId} (${dispatchMode}) for ${selectedCustomer.name} — ₹${newSubtotal}`,
      billId,
      editReason.trim() || undefined
    );

    setDraftItems([{ id: generateId('it'), name: '', unit: 'Piece', qty: 1, rate: 0 }]);
    setEditReason('');
    setDupAdvice('');

    // If Send Now, immediately render crisp .img receipt off-screen for WhatsApp share
    if (dispatchMode === 'SEND_NOW') {
      const dataUrl = await renderBillReceiptImage({
        bill: newBill,
        customer: selectedCustomer,
        branding,
        currentPending: grandTotal,
      });
      const caption = buildBillWhatsAppCaption({
        bill: newBill,
        customer: selectedCustomer,
        branding,
        currentPending: grandTotal,
        language,
      });
      onPreviewImage({
        title: `Bill ${billId} — ${selectedCustomer.name}`,
        imageDataUrl: dataUrl,
        filename: `Bill-${billId}.png`,
        whatsappPhone: selectedCustomer.phone,
        whatsappCaption: caption,
      });
    }
  };

  const handleOpenBillPreview = async (bill: Bill, badge?: string) => {
    const cust = customers.find((c) => c.id === bill.customerId);
    if (!cust) return;
    const bal = computeCustomerBalance(cust.id, bills, payments, cust.manualBalanceDelta || 0);
    const dataUrl = await renderBillReceiptImage({
      bill,
      customer: cust,
      branding,
      currentPending: bal.pendingBalance,
      headerBadge: badge,
    });
    const caption = buildBillWhatsAppCaption({
      bill,
      customer: cust,
      branding,
      currentPending: bal.pendingBalance,
      notePrefix: badge ? `${branding.shopName} — ${badge}` : undefined,
      language,
    });
    onPreviewImage({
      title: `${bill.id} — ${cust.name}`,
      imageDataUrl: dataUrl,
      filename: `Bill-${bill.id}.png`,
      whatsappPhone: cust.phone,
      whatsappCaption: caption,
    });
  };

  const handleShareBillImage = async (bill: Bill) => {
    const cust = customers.find((c) => c.id === bill.customerId);
    if (!cust) return;
    const bal = computeCustomerBalance(cust.id, bills, payments, cust.manualBalanceDelta || 0);
    const filename = `Bill-${bill.id}.png`;
    const dataUrl = await renderBillReceiptImage({
      bill,
      customer: cust,
      branding,
      currentPending: bal.pendingBalance,
    });
    const result = await shareImageFirstWhatsApp({
      dataUrl,
      filename,
      phone: cust.phone,
    });
    if (result.mode !== 'cancelled' && result.message) {
      setShareToast({
        message: result.message,
        dataUrl,
        filename,
        whatsappUrl: result.whatsappUrl,
        isWarn: result.mode === 'fallback',
      });
    }
  };

  // HARD RULE: Inside active bill, ONLY "Delete Item" exists — NO Return/Exchange/Credit Note.
  // Deleting an item immediately updates the bill and triggers an updated .img receipt WhatsApp share!
  const confirmDeleteItem = async () => {
    if (!deleteTarget) return;
    const { bill, item } = deleteTarget;
    if (branding.requireEditReason && !deleteReason.trim()) {
      alert('Please enter a reason before deleting this item.');
      return;
    }

    const beforeSub = computeBillSubtotal(bill.items);
    const remaining = bill.items.filter((i) => i.id !== item.id);
    const afterSub = computeBillSubtotal(remaining);
    const updatedBill: Bill = {
      ...bill,
      items: remaining,
      grandTotal: bill.previousBalance + afterSub,
      updatedAt: new Date().toISOString(),
    };

    const nextBills = bills.map((b) => (b.id === bill.id ? updatedBill : b));
    onUpdateStore((prev) => ({ ...prev, bills: nextBills }));
    onLogAudit(
      `Deleted item "${item.name}" from bill ${bill.id}`,
      bill.id,
      deleteReason.trim() || 'Item deleted by Admin',
      `Before: ${formatINR(beforeSub)}`,
      `After: ${formatINR(afterSub)}`
    );

    const cust = customers.find((c) => c.id === bill.customerId);
    setDeleteTarget(null);
    setDeleteReason('');

    if (cust) {
      const updatedBal = computeCustomerBalance(cust.id, nextBills, payments, cust.manualBalanceDelta || 0);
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
        title: `Updated Bill ${bill.id} (Item Deleted)`,
        imageDataUrl: dataUrl,
        filename: `${bill.id}-updated.png`,
        whatsappPhone: cust.phone,
        whatsappCaption: caption,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Portal Switcher Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-lg font-bold text-[#F3D27A]">{t.udhaarPortal}</h2>
            <span className="text-xs font-semibold text-[#F3D27A] bg-[#13387A] border border-[#D4AF37]/40 px-2.5 py-0.5 rounded-lg">
              {language === 'ur' ? 'کل ادھار گاہک:' : 'Total Udhaar Customers:'}{' '}
              <span className="ltr-digits font-bold text-white">{approvedCustomers.length}</span>
            </span>
          </div>
          <p className="text-xs text-[#CBD5E1] mt-0.5">
            {language === 'ur'
              ? 'موجودہ ادھار گاہکوں کا کھاتہ، بقایا، بل ہسٹری اور ادائیگی اسکرین شاٹ'
              : 'Active ledger accounts with pending balance, bill history & proofs'}
          </p>
        </div>
        {onNavigateTab && (
          <div className="flex items-center gap-2">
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
              onClick={() => onNavigateTab('approvals')}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0E295B] border border-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 hover:border-[#D4AF37] hover:text-[#F3D27A] cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t.newCustomersTab}</span>
            </button>
          </div>
        )}
      </div>

      {adjustToast && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-4 py-2.5 text-xs font-semibold text-emerald-100 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>{adjustToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setAdjustToast('')}
            className="text-white/80 hover:text-white cursor-pointer"
          >
            {language === 'ur' ? 'بند کریں' : 'Dismiss'}
          </button>
        </div>
      )}

      {shareToast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: Udhaar Customer Directory */}
      <div className="xl:col-span-4 solid-panel rounded-2xl border border-[#D4AF37]/30 flex flex-col max-h-[820px]">
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#F3D27A]">
              {t.udhaarPortal}
            </h3>
            <button
              onClick={() => setShowAddCust((s) => !s)}
              className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{language === 'ur' ? 'شامل' : 'Add'}</span>
            </button>
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchUdhaarPlaceholder}
            className="w-full min-h-[38px] rounded-lg bg-[#0A1F44] border border-white/15 px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          />

          {showAddCust && (
            <div className="rounded-xl bg-[#0A1F44] border border-[#D4AF37]/35 p-3 space-y-2">
              <input
                type="text"
                placeholder="Customer Full Name"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="w-full min-h-[36px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white"
              />
              <input
                type="tel"
                placeholder="10-digit Mobile"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                className="w-full min-h-[36px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits"
              />
              <input
                type="text"
                placeholder="Bazar / Address (optional)"
                value={newCustAddr}
                onChange={(e) => setNewCustAddr(e.target.value)}
                className="w-full min-h-[36px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white"
              />
              <div className="flex items-center gap-1.5">
                {TAGS.map((tg) => (
                  <button
                    key={tg}
                    onClick={() => setNewCustTag(tg)}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      newCustTag === tg
                        ? 'bg-[#D4AF37] text-[#0A1F44]'
                        : 'bg-[#0E295B] text-[#CBD5E1]'
                    }`}
                  >
                    {tg}
                  </button>
                ))}
              </div>
              <button
                onClick={handleAddCustomer}
                className="w-full min-h-[36px] rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold cursor-pointer"
              >
                Save Customer
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/10">
          {filteredCustomers.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#CBD5E1]">
              {approvedCustomers.length === 0 ? t.noUdhaarCustomers : 'No matching customers.'}
            </div>
          ) : (
            filteredCustomers.map((c) => {
              const bal = computeCustomerBalance(c.id, bills, payments, c.manualBalanceDelta || 0);
              const active = c.id === selectedCustomerId;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedCustomerId(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCustomerId(c.id);
                    }
                  }}
                  className={`ledger-row w-full text-left px-4 py-3.5 space-y-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-[#0A1F44] border-r-2 border-[#D4AF37]' : 'hover:bg-[#0E295B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#0E295B] border border-[#D4AF37]/30 shrink-0 flex items-center justify-center text-xs font-bold text-[#F3D27A]">
                        {c.profilePhotoUrl ? (
                          <img src={c.profilePhotoUrl} alt={c.name} className="w-full h-full object-cover" />
                        ) : (
                          c.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{c.name}</div>
                        <div className="text-xs text-[#CBD5E1]">
                          <span className="ltr-digits">{c.phone}</span> · {c.patternTag}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div
                          className={`ltr-digits text-sm font-bold ${
                            bal.pendingBalance === 0 ? 'text-emerald-300' : 'text-[#F3D27A]'
                          }`}
                        >
                          {formatINR(bal.pendingBalance)}
                        </div>
                        <div className="text-[10px] text-[#CBD5E1]">
                          {c.status === 'APPROVED' ? 'Active' : c.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRemoveTarget({ customer: c, balance: bal.pendingBalance });
                        }}
                        className="min-h-[30px] px-2 rounded-lg border border-rose-400/35 text-[10px] font-semibold text-rose-300 hover:bg-rose-950/70 inline-flex items-center gap-1 cursor-pointer"
                        title={t.removeCustomerTitle}
                      >
                        <Trash2 className="w-3 h-3 shrink-0" />
                        <span>{t.removeCustomerBtn}</span>
                      </button>
                    </div>
                  </div>

                  {/* Manual Udhaar Balance Controls */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openBalanceAdjust(c, 'add', bal.pendingBalance);
                      }}
                      className="min-h-[32px] px-2 rounded-lg bg-[#13387A] border border-[#D4AF37]/45 text-[11px] font-semibold text-[#F3D27A] hover:bg-[#19479A] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <PlusCircle className="w-3 h-3 shrink-0" />
                      <span>{language === 'ur' ? 'پیسے جوڑیں' : 'Add'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openBalanceAdjust(c, 'cut', bal.pendingBalance);
                      }}
                      disabled={bal.pendingBalance === 0}
                      className="min-h-[32px] px-2 rounded-lg bg-[#0E295B] border border-sky-400/40 text-[11px] font-semibold text-sky-200 hover:bg-sky-950/70 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <MinusCircle className="w-3 h-3 shrink-0" />
                      <span>{language === 'ur' ? 'پیسے کاٹیں' : 'Cut / Deduct'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openBalanceAdjust(c, 'clear', bal.pendingBalance);
                      }}
                      disabled={bal.pendingBalance === 0}
                      className="min-h-[32px] px-2 rounded-lg bg-emerald-950/75 border border-emerald-400/45 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/75 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>{language === 'ur' ? 'صفر کریں' : 'Set ₹0'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Customer Detail + Manual Billing Entry */}
      <div className="xl:col-span-8 space-y-5">
        <div className="solid-panel rounded-2xl border border-[#D4AF37]/30 p-4">
          <div className="text-xs font-semibold text-[#F3D27A] mb-2">
            {language === 'ur' ? 'بل کے لیے گاہک تلاش کریں یا نیا شامل کریں' : 'Type-to-Search Customer for Billing'}
          </div>
          <CustomerAutocomplete
            customers={customers}
            bills={bills}
            payments={payments}
            selectedCustomerId={selectedCustomerId}
            language={language}
            onSelectCustomer={(c) => setSelectedCustomerId(c.id)}
            onClearSelection={() => setSelectedCustomerId('')}
            onQuickCreateCustomer={(created) => {
              onUpdateStore((prev) => ({
                ...prev,
                customers: [created, ...prev.customers],
              }));
              onLogAudit(`Quick-added customer ${created.name} (${created.phone})`, created.id);
              setSelectedCustomerId(created.id);
            }}
          />
        </div>

        {!selectedCustomer ? (
          <div className="solid-panel rounded-2xl border border-white/10 p-10 text-center text-sm text-[#CBD5E1]">
            {customers.length === 0
              ? 'No customers yet. Type a name above to add one and start billing right away.'
              : 'Search and select a customer above to create bills or review items.'}
          </div>
        ) : (
          <>
            {/* Customer Profile Strip */}
            <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <label className="relative w-14 h-14 rounded-2xl overflow-hidden bg-[#0A1F44] border border-[#D4AF37]/40 cursor-pointer flex items-center justify-center text-[#F3D27A] font-bold">
                  {selectedCustomer.profilePhotoUrl ? (
                    <img
                      src={selectedCustomer.profilePhotoUrl}
                      alt={selectedCustomer.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    selectedCustomer.name.slice(0, 2).toUpperCase()
                  )}
                  <span className="absolute inset-0 bg-black/45 opacity-0 hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Upload className="w-4 h-4 text-white" />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleCustomerPhotoUpload(selectedCustomer.id, e.target.files?.[0])}
                  />
                </label>
                <div>
                  <div className="font-display text-lg font-bold text-white">{selectedCustomer.name}</div>
                  <div className="text-xs text-[#CBD5E1]">
                    <span className="ltr-digits">{selectedCustomer.phone}</span>
                    {selectedCustomer.addressNote && ` · ${selectedCustomer.addressNote}`}
                  </div>
                  <div className="flex items-center gap-1.5 mt-2">
                    {TAGS.map((tg) => (
                      <button
                        key={tg}
                        onClick={() => handleTagChange(selectedCustomer.id, tg)}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                          selectedCustomer.patternTag === tg
                            ? 'bg-[#D4AF37] text-[#0A1F44]'
                            : 'bg-[#0A1F44] text-[#CBD5E1] hover:text-white'
                        }`}
                      >
                        {tg}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-right space-y-1.5">
                <div className="text-xs text-[#CBD5E1]">{t.carryForward}</div>
                <div
                  className={`ltr-digits text-2xl font-bold ${
                    (custBalance?.pendingBalance || 0) === 0
                      ? 'text-emerald-300'
                      : 'text-[#F3D27A]'
                  }`}
                >
                  {formatINR(custBalance?.pendingBalance || 0)}
                </div>
                <div className="flex items-center justify-end gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      openBalanceAdjust(
                        selectedCustomer,
                        'add',
                        custBalance?.pendingBalance || 0
                      )
                    }
                    className="min-h-[34px] px-3 rounded-lg bg-[#13387A] border border-[#D4AF37]/50 text-[#F3D27A] text-xs font-semibold hover:bg-[#19479A] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>{language === 'ur' ? 'پیسے جوڑیں' : 'Add'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openBalanceAdjust(
                        selectedCustomer,
                        'cut',
                        custBalance?.pendingBalance || 0
                      )
                    }
                    disabled={(custBalance?.pendingBalance || 0) === 0}
                    className="min-h-[34px] px-3 rounded-lg bg-[#0E295B] border border-sky-400/45 text-sky-200 text-xs font-semibold hover:bg-sky-950/70 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <MinusCircle className="w-3.5 h-3.5" />
                    <span>{language === 'ur' ? 'پیسے کاٹیں' : 'Cut / Deduct'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openBalanceAdjust(
                        selectedCustomer,
                        'clear',
                        custBalance?.pendingBalance || 0
                      )
                    }
                    disabled={(custBalance?.pendingBalance || 0) === 0}
                    className="min-h-[34px] px-3 rounded-lg bg-emerald-950/80 border border-emerald-400/50 text-emerald-200 text-xs font-semibold hover:bg-emerald-900/80 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{language === 'ur' ? 'صفر / کلیئر کریں' : 'Set ₹0 (Clear)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRemoveTarget({
                        customer: selectedCustomer,
                        balance: custBalance?.pendingBalance || 0,
                      })
                    }
                    className="min-h-[34px] px-3 rounded-lg border border-rose-400/40 text-rose-300 text-xs font-semibold hover:bg-rose-950/70 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.removeCustomerBtn}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Create New Bill Form (Manual item math — ZERO GST, ZERO stock deduction, ZERO interest) */}
            <div className="solid-surface rounded-2xl border border-[#D4AF37]/30 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#F3D27A]">
                    New Manual Bill (.img Photo-Bill)
                  </h3>
                  <p className="text-xs text-[#CBD5E1]">
                    Units: Piece, Metre, Box, Kg, Packet, Roll · Pure item totals + carry-forward balance
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0A1F44] border border-white/10">
                  <button
                    onClick={() => setDispatchMode('SEND_NOW')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      dispatchMode === 'SEND_NOW'
                        ? 'bg-[#D4AF37] text-[#0A1F44]'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    Send Now
                  </button>
                  <button
                    onClick={() => setDispatchMode('EVENING_BATCH')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      dispatchMode === 'EVENING_BATCH'
                        ? 'bg-[#D4AF37] text-[#0A1F44]'
                        : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    Evening Batch
                  </button>
                </div>
              </div>

              {duplicateToday && (
                <div className="flex items-start gap-2.5 rounded-xl bg-amber-950/70 border border-amber-400/40 p-3 text-xs text-amber-100">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                  <span>
                    Duplicate-bill warning: Bill <strong className="ltr-digits">{duplicateToday.id}</strong> with the same
                    items subtotal (<span className="ltr-digits">{formatINR(draftSubtotal)}</span>) was already created today.
                  </span>
                </div>
              )}

              {dupAdvice && (
                <div className="rounded-xl bg-[#0A1F44] border border-[#D4AF37]/40 p-3 text-xs text-[#F3D27A]">
                  AI Check: {dupAdvice}
                </div>
              )}

              <div className="space-y-2.5">
                {draftItems.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 gap-2 items-center bg-[#0A1F44] rounded-xl p-2.5 border border-white/10"
                  >
                    <input
                      type="text"
                      placeholder="Item name"
                      value={item.name}
                      onChange={(e) => updateDraftItem(item.id, { name: e.target.value })}
                      className="col-span-12 sm:col-span-4 min-h-[38px] rounded-lg bg-[#0E295B] border border-white/15 px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => updateDraftItem(item.id, { unit: e.target.value as BillUnit })}
                      className="col-span-4 sm:col-span-2 min-h-[38px] rounded-lg bg-[#0E295B] border border-white/15 px-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Qty"
                      value={item.qty}
                      onChange={(e) => updateDraftItem(item.id, { qty: Number(e.target.value) || 0 })}
                      className="col-span-3 sm:col-span-2 min-h-[38px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Rate ₹"
                      value={item.rate || ''}
                      onChange={(e) => updateDraftItem(item.id, { rate: Number(e.target.value) || 0 })}
                      className="col-span-4 sm:col-span-2 min-h-[38px] rounded-lg bg-[#0E295B] border border-white/15 px-2.5 text-xs text-white ltr-digits"
                    />
                    <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                      <span className="ltr-digits text-xs font-bold text-[#F3D27A]">
                        {formatINR(item.qty * item.rate)}
                      </span>
                      {draftItems.length > 1 && (
                        <button
                          onClick={() => setDraftItems((p) => p.filter((x) => x.id !== item.id))}
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                          aria-label="Remove draft row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setDraftItems((prev) => [
                        ...prev,
                        { id: generateId('it'), name: '', unit: 'Piece', qty: 1, rate: 0 },
                      ])
                    }
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] text-xs font-semibold text-[#F3D27A] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item Row</span>
                  </button>
                  {!branding.lowEndFastMode && modules.aiIntelligence && (
                    <button
                      onClick={handleCheckDuplicateAi}
                      disabled={aiBusy}
                      className="min-h-[40px] px-3.5 rounded-xl border border-white/15 bg-[#0A1F44] text-xs text-[#CBD5E1] inline-flex items-center gap-1.5 hover:text-[#F3D27A] cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{aiBusy ? 'Checking...' : 'Check Duplicate'}</span>
                    </button>
                  )}
                </div>

                <div className="text-right text-xs">
                  <div className="text-[#CBD5E1]">
                    Items: <span className="ltr-digits text-white font-semibold">{formatINR(draftSubtotal)}</span>
                    {' + '}Prev:{' '}
                    <span className="ltr-digits text-white font-semibold">
                      {formatINR(custBalance?.pendingBalance || 0)}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#F3D27A] mt-0.5">
                    Grand Total: <span className="ltr-digits">{formatINR(draftGrandTotal)}</span>
                  </div>
                </div>
              </div>

              {branding.requireEditReason && (
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Required audit reason / note..."
                  className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-[#D4AF37]/40 px-3.5 text-xs text-white"
                />
              )}

              <button
                onClick={handleCreateBill}
                className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#F3D27A] cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {dispatchMode === 'SEND_NOW'
                    ? 'Save Bill & Prepare .img Receipt'
                    : 'Save Bill to Evening Batch Queue'}
                </span>
              </button>
            </div>

            {/* Active Customer Bills (ONLY Delete Item exists inside bill!) */}
            <div className="space-y-4">
              <h3 className="font-display text-base font-bold text-[#F3D27A]">
                Customer Bills ({custBills.length})
              </h3>
              {custBills.map((bill) => (
                <article
                  key={bill.id}
                  className="ledger-row solid-surface rounded-2xl border border-white/15 overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#0A1F44] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-[#CBD5E1]">
                      <span className="ltr-digits font-bold text-[#F3D27A]">{bill.id}</span>
                      <span className="mx-2">·</span>
                      <span>{formatDateShort(bill.updatedAt)}</span>
                      <span className="mx-2">·</span>
                      <span>
                        {bill.dispatchMode === 'EVENING_BATCH'
                          ? bill.eveningDispatched
                            ? 'Evening Sent'
                            : 'Queued for Evening'
                          : 'Direct Sent'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0E295B] border border-white/10 text-[11px] text-[#CBD5E1] inline-flex items-center gap-1 ltr-digits"
                        title="APK Ownership-checked Deep Link"
                      >
                        <Link2 className="w-3 h-3 text-[#F3D27A]" />
                        <span>/bill/{bill.id}</span>
                      </span>
                      <button
                        onClick={() => handleOpenBillPreview(bill)}
                        className="min-h-[34px] px-3 rounded-lg bg-[#13387A] border border-[#D4AF37]/40 text-xs font-semibold text-[#F3D27A] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileImage className="w-3.5 h-3.5" />
                        <span>.img Bill</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareBillImage(bill)}
                        className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Share on WhatsApp</span>
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-white/10">
                    {bill.items.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">{item.name}</div>
                          <div className="text-xs text-[#CBD5E1] ltr-digits">
                            {item.qty} {item.unit} × {formatINR(item.rate)}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="ltr-digits font-semibold text-[#F3D27A]">
                            {formatINR(item.qty * item.rate)}
                          </span>
                          <button
                            onClick={() => {
                              setDeleteTarget({ bill, item });
                              setDeleteReason('');
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg border border-rose-400/35 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/60 inline-flex items-center gap-1 cursor-pointer"
                            title="Delete Item & trigger updated .img receipt"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete Item</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Delete Item Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="glass-surface w-full max-w-md rounded-2xl border border-[#D4AF37]/45 p-6 space-y-4">
            <h4 className="font-display text-lg font-bold text-[#F3D27A]">
              Delete Item &amp; Update .img Bill
            </h4>
            <p className="text-sm text-[#CBD5E1]">
              Remove <strong className="text-white">{deleteTarget.item.name}</strong> (
              <span className="ltr-digits">
                {formatINR(deleteTarget.item.qty * deleteTarget.item.rate)}
              </span>
              ) from Bill <span className="ltr-digits">{deleteTarget.bill.id}</span>? An updated
              `.img` receipt will open immediately for WhatsApp share.
            </p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder={
                branding.requireEditReason
                  ? 'Required reason for audit log...'
                  : 'Optional Before/After note for audit log...'
              }
              className="w-full min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white"
            />
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-white/20 text-xs text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteItem}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
              >
                Delete Item &amp; Prepare .img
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
                {t.removeCustomerTitle}
              </h4>
            </div>

            <div className="rounded-xl bg-[#0A1F44] border border-white/15 p-4 space-y-1.5 text-sm">
              <div className="font-bold text-white text-base">{removeTarget.customer.name}</div>
              <div className="text-xs text-[#CBD5E1] ltr-digits">{removeTarget.customer.phone}</div>
              <div className="pt-1 flex items-center justify-between text-xs border-t border-white/10 mt-2">
                <span className="text-[#CBD5E1]">{t.pendingBalance}</span>
                <span
                  className={`ltr-digits font-bold text-sm ${
                    removeTarget.balance === 0 ? 'text-emerald-300' : 'text-[#F3D27A]'
                  }`}
                >
                  {formatINR(removeTarget.balance)}
                </span>
              </div>
            </div>

            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                removeTarget.balance !== 0
                  ? 'bg-amber-950/75 border-amber-400/45 text-amber-100'
                  : 'bg-[#0E295B] border-white/15 text-[#CBD5E1]'
              }`}
            >
              {removeTarget.balance !== 0 ? t.removeCustomerWarn : t.removeCustomerSafeNote}
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-white/20 text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {language === 'ur' ? 'منسوخ کریں' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveCustomer}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
              >
                {t.confirmRemoveBtn}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Manual Udhaar Balance Adjustment Modal (Add / Cut / Set ₹0 Clear) */}
      {balanceAdjustTarget && (() => {
        const { customer: targetCust, mode, currentBalance } = balanceAdjustTarget;
        const parsedAmt = Number(adjustAmount) || 0;
        const effectiveAmt =
          mode === 'add' ? Math.max(0, parsedAmt) : Math.min(Math.max(0, parsedAmt), currentBalance);
        const projectedBalance =
          mode === 'add'
            ? currentBalance + effectiveAmt
            : Math.max(0, currentBalance - effectiveAmt);
        const willClamp = mode !== 'add' && parsedAmt > currentBalance;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="glass-surface w-full max-w-md rounded-2xl border border-[#D4AF37]/50 p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {mode === 'add' && <PlusCircle className="w-5 h-5 text-[#F3D27A]" />}
                  {mode === 'cut' && <MinusCircle className="w-5 h-5 text-sky-300" />}
                  {mode === 'clear' && <CheckCircle2 className="w-5 h-5 text-emerald-300" />}
                  <h4 className="font-display text-lg font-bold text-[#F3D27A]">
                    {mode === 'add'
                      ? language === 'ur'
                        ? 'ادھار جوڑیں (Add)'
                        : 'Add to Udhaar Balance'
                      : mode === 'cut'
                      ? language === 'ur'
                        ? 'ادھار کاٹیں (Cut / Deduct)'
                        : 'Cut / Deduct Udhaar'
                      : language === 'ur'
                      ? 'صفر / کلیئر کریں (Set ₹0)'
                      : 'Set ₹0 (Full Clear)'}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setBalanceAdjustTarget(null)}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-[#0A1F44] border border-white/15 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white">{targetCust.name}</div>
                    <div className="text-xs text-[#CBD5E1] ltr-digits">{targetCust.phone}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#CBD5E1]">
                      {language === 'ur' ? 'موجودہ باقی' : 'Current Balance'}
                    </div>
                    <div className="ltr-digits font-bold text-[#F3D27A] text-base">
                      {formatINR(currentBalance)}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-[#CBD5E1]">
                    {language === 'ur' ? 'تبدیلی کے بعد نیا باقی' : 'New Balance After'}
                  </span>
                  <span
                    className={`ltr-digits font-bold text-sm ${
                      projectedBalance === 0 ? 'text-emerald-300' : 'text-white'
                    }`}
                  >
                    {formatINR(projectedBalance)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#F3D27A]">
                  {language === 'ur' ? 'رقم (₹)' : 'Amount (₹)'}
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={adjustAmount}
                  onChange={(e) => {
                    setAdjustAmount(e.target.value);
                    setAdjustError('');
                  }}
                  placeholder={language === 'ur' ? 'رقم درج کریں...' : 'Enter amount in ₹'}
                  className="w-full min-h-[44px] rounded-xl bg-[#0A1F44] border border-[#D4AF37]/40 px-3.5 text-base font-bold text-white ltr-digits focus:border-[#F3D27A] focus:outline-none"
                  autoFocus
                />
                {willClamp && (
                  <p className="text-[11px] text-amber-200">
                    {language === 'ur'
                      ? `زیادہ سے زیادہ ${formatINR(currentBalance)} کٹ سکتا ہے تاکہ باقی منفی نہ ہو (₹0 رہے گا)۔`
                      : `Clamped to ${formatINR(currentBalance)} so remaining balance stays ₹0.`}
                  </p>
                )}
              </div>

              {mode !== 'add' && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#F3D27A]">
                      {language === 'ur' ? 'ادائیگی کا طریقہ' : 'Payment Method'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setAdjustMethod('Cash')}
                        className={`min-h-[42px] rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                          adjustMethod === 'Cash'
                            ? 'bg-[#D4AF37] border-[#F3D27A] text-[#0A1F44]'
                            : 'bg-[#0A1F44] border-white/15 text-[#CBD5E1] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <Banknote className="w-4 h-4" />
                        <span>{language === 'ur' ? 'نقد / Cash' : 'Cash'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdjustMethod('Scanner')}
                        className={`min-h-[42px] rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                          adjustMethod === 'Scanner'
                            ? 'bg-[#D4AF37] border-[#F3D27A] text-[#0A1F44]'
                            : 'bg-[#0A1F44] border-white/15 text-[#CBD5E1] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <QrCode className="w-4 h-4" />
                        <span>{language === 'ur' ? 'اسکینر / Scanner' : 'Scanner'}</span>
                      </button>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjustCountInToday}
                      onChange={(e) => setAdjustCountInToday(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#D4AF37] cursor-pointer"
                    />
                    <span className="text-xs leading-snug">
                      <span className="block font-semibold text-white">
                        {language === 'ur'
                          ? 'آج کی نقد / اسکینر وصولی میں شمار کریں'
                          : "Count in Today's Cash/Scanner"}
                      </span>
                      <span className="block text-[11px] text-[#CBD5E1] mt-0.5">
                        {language === 'ur'
                          ? 'خالص رعایت / معافی کے لیے اسے بند رکھیں۔'
                          : 'Turn off for a pure write-off / discount not collected today.'}
                      </span>
                    </span>
                  </label>
                </>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#CBD5E1]">
                  {language === 'ur' ? 'وجہ / نوٹ (اختیاری)' : 'Note / Reason (optional)'}
                </label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder={
                    mode === 'add'
                      ? language === 'ur'
                        ? 'مثلاً پرانا کھاتہ باقی'
                        : 'e.g. Opening balance / manual entry'
                      : language === 'ur'
                      ? 'مثلاً دکان پر نقد ادائیگی'
                      : 'e.g. Paid at counter / settlement'
                  }
                  className="w-full min-h-[40px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              {adjustError && (
                <div className="rounded-lg bg-rose-950/75 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                  {adjustError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setBalanceAdjustTarget(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-white/20 text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
                >
                  {language === 'ur' ? 'منسوخ کریں' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBalanceAdjust}
                  className={`min-h-[42px] px-5 rounded-xl text-xs font-bold cursor-pointer ${
                    mode === 'clear'
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : mode === 'cut'
                      ? 'bg-sky-500 text-[#0A1F44] hover:bg-sky-400'
                      : 'bg-[#D4AF37] text-[#0A1F44] hover:bg-[#F3D27A]'
                  }`}
                >
                  {mode === 'add'
                    ? language === 'ur'
                      ? 'تصدیق کریں (جوڑیں)'
                      : 'Confirm Add'
                    : mode === 'cut'
                    ? language === 'ur'
                      ? 'تصدیق کریں (کاٹیں)'
                      : 'Confirm Cut'
                    : language === 'ur'
                    ? 'تصدیق کریں (صفر کریں)'
                    : 'Confirm Clear (₹0)'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      </div>
    </div>
  );
}
