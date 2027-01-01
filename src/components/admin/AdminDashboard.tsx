import { useState } from 'react';
import {
  LayoutDashboard,
  UserCheck,
  Receipt,
  Wallet,
  Moon,
  CalendarHeart,
  Truck,
  MessageSquareWarning,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  Languages,
  Sparkles,
  CheckCircle2,
  Ban,
  MessageCircle,
  Download,
  Star,
  Plus,
  KeyRound,
  UserPlus,
  BookOpen,
  ChevronRight,
  Home,
  Calendar,
  CalendarRange,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import {
  AdminTabId,
  Customer,
  CustomerPatternTag,
  IncomingGood,
  Language,
  LedgerStore,
} from '../../types';
import { DICT, buildWhatsAppLink, formatDateShort, formatINR } from '../../lib/i18n';
import {
  computeBillSubtotal,
  computeCustomerBalance,
  generateId,
  hashLocalPassword,
} from '../../lib/storage';
import {
  ReportPageImage,
  buildEveningSummaryCaption,
  downloadDataUrl,
  renderOccasionWishImage,
  renderOwnerReportPages,
} from '../../lib/receiptEngine';
import { runIntelligenceApi, triageQueueItem } from '../../lib/aiClient';
import { BrandMark } from '../BrandMark';
import { ImagePreviewModal } from '../ImagePreviewModal';
import { LiveTranslateModal } from '../LiveTranslateModal';
import { BillingTab } from './BillingTab';
import { PaymentsTab } from './PaymentsTab';
import { SettingsTab } from './SettingsTab';
import { SplitBillingWorkspace } from './SplitBillingWorkspace';
import { YearlyCustomersTab } from './YearlyCustomersTab';

interface AdminDashboardProps {
  store: LedgerStore;
  adminToken: string;
  language: Language;
  onToggleLanguage: () => void;
  onUpdateStore: (updater: (prev: LedgerStore) => LedgerStore) => void;
  onLogAudit: (
    action: string,
    entityId: string,
    reason?: string,
    beforeSummary?: string,
    afterSummary?: string
  ) => void;
  onLogout: () => void;
}

export function AdminDashboard({
  store,
  adminToken,
  language,
  onToggleLanguage,
  onUpdateStore,
  onLogAudit,
  onLogout,
}: AdminDashboardProps) {
  const t = DICT[language];
  const isRtl = language === 'ur';
  const {
    branding,
    modules,
    customers,
    bills,
    payments,
    paymentProofs,
    incomingGoods,
    sundayReviews,
    complaints,
    triageCache,
  } = store;

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);

  // Image preview modal state
  const [previewState, setPreviewState] = useState<{
    open: boolean;
    title: string;
    imageDataUrl: string;
    filename: string;
    whatsappPhone?: string;
    whatsappCaption?: string;
  }>({ open: false, title: '', imageDataUrl: '', filename: 'image.png' });

  // AI triage state
  const [triageBusyId, setTriageBusyId] = useState<string | null>(null);
  const [triageError, setTriageError] = useState('');

  // Tab 6 Evening Report state
  const [ownerReportPages, setOwnerReportPages] = useState<ReportPageImage[]>([]);
  const [reportBusy, setReportBusy] = useState(false);
  const [digestText, setDigestText] = useState<{
    headline: string;
    advisoryNote: string;
    highlights: string[];
  } | null>(null);
  const [digestBusy, setDigestBusy] = useState(false);

  // Tab 7 Reminders & Wishes
  const [wishFilter, setWishFilter] = useState<'all' | 'pending' | 'settled'>('all');
  const [wishTemplate, setWishTemplate] = useState<'sunday' | 'month' | 'eid' | 'birthday'>('sunday');

  // Tab 8 Incoming Goods ("Maal Aaya" — isolated from sales)
  const [supName, setSupName] = useState('');
  const [challanRef, setChallanRef] = useState('');
  const [incSummary, setIncSummary] = useState('');
  const [incAmount, setIncAmount] = useState('');

  // Dedicated New Customers Portal registration form state
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddr, setNewCustAddr] = useState('');
  const [newCustErr, setNewCustErr] = useState('');

  // Editable Today's Dashboard Counters modal state (Auto base + manual offset)
  const [editingMetric, setEditingMetric] = useState<'totalSale' | 'billsCount' | null>(null);
  const [metricDraftValue, setMetricDraftValue] = useState('');
  const [adjustDeltaValue, setAdjustDeltaValue] = useState('');
  const [metricDraftErr, setMetricDraftErr] = useState('');
  const [resetTodayOpen, setResetTodayOpen] = useState(false);

  const handleRegisterNewCustomer = (targetStatus: 'PENDING_APPROVAL' | 'APPROVED') => {
    const cleanPhone = newCustPhone.replace(/\D/g, '');
    if (!newCustName.trim()) {
      setNewCustErr(language === 'ur' ? 'گاہک کا نام لکھیں۔' : 'Please enter customer name.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setNewCustErr(
        language === 'ur'
          ? '10 ہندسوں کا فون نمبر لکھیں۔'
          : 'Please enter a valid 10-digit phone number.'
      );
      return;
    }
    if (customers.some((c) => c.phone === cleanPhone)) {
      setNewCustErr(
        language === 'ur'
          ? 'یہ فون نمبر پہلے سے موجود ہے۔'
          : 'This phone number is already registered.'
      );
      return;
    }
    const created: Customer = {
      id: generateId('cust'),
      name: newCustName.trim(),
      phone: cleanPhone,
      passwordHash: hashLocalPassword('customer123'),
      patternTag: targetStatus === 'APPROVED' ? 'Regular' : 'New',
      status: targetStatus,
      addressNote: newCustAddr.trim() || undefined,
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    onUpdateStore((prev) => ({ ...prev, customers: [created, ...prev.customers] }));
    onLogAudit(
      `Registered ${targetStatus === 'APPROVED' ? 'Udhaar' : 'New/Pending'} customer ${created.name} (${created.phone})`,
      created.id
    );
    setNewCustName('');
    setNewCustPhone('');
    setNewCustAddr('');
    setNewCustErr('');
  };

  const handleMoveToUdhaarPortal = (cust: Customer) => {
    onUpdateStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === cust.id ? { ...c, status: 'APPROVED', patternTag: 'Regular' as CustomerPatternTag } : c
      ),
    }));
    onLogAudit(`Moved ${cust.name} (${cust.phone}) to Udhaar Portal`, cust.id);
  };

  // Live counts for action indicators (clean plain numbers)
  const pendingApprovals = customers.filter((c) => c.status === 'PENDING_APPROVAL');
  const pendingProofs = paymentProofs.filter((p) => p.status === 'PENDING');
  const openComplaints = complaints.filter((c) => c.status === 'Open');
  const eveningQueuedBills = bills.filter((b) => b.dispatchMode === 'EVENING_BATCH' && !b.eveningDispatched);

  // Today's metrics ONLY (no historical/multi-day totals on Dashboard Hub)
  const todayIso = new Date().toISOString();
  const todayStr = todayIso.slice(0, 10);
  const todayDisplayDate = formatDateShort(todayIso);
  const todaysBills = bills.filter((b) => b.createdAt.slice(0, 10) === todayStr);
  const todaysBillsCount = todaysBills.length;
  const creditToday = todaysBills.reduce((sum, b) => sum + computeBillSubtotal(b.items), 0);
  const collectedToday = payments
    .filter((p) => p.createdAt.slice(0, 10) === todayStr && p.countInTodayCollection !== false)
    .reduce((sum, p) => sum + p.amount, 0);
  const todaysPendingProofsCount = pendingProofs.filter(
    (p) => p.createdAt.slice(0, 10) === todayStr
  ).length;
  const todaysOpenComplaintsCount = openComplaints.filter(
    (c) => c.createdAt.slice(0, 10) === todayStr
  ).length;
  const todaysPendingApprovalsCount = pendingApprovals.filter(
    (c) => c.createdAt.slice(0, 10) === todayStr
  ).length;
  const totalOutstanding = customers.reduce(
    (sum, c) =>
      sum + computeCustomerBalance(c.id, bills, payments, c.manualBalanceDelta || 0).pendingBalance,
    0
  );

  // Auto base + per-date manual offset (new bills always increment autoSale & autoBillCount automatically)
  const autoSale = creditToday;
  const autoBillCount = todaysBillsCount;
  const todayAdj = store.dashboardAdjustment?.[todayStr];
  const saleOffset = todayAdj?.saleOffset ?? 0;
  const billCountOffset = todayAdj?.billCountOffset ?? 0;
  const isTotalSaleManual = saleOffset !== 0;
  const isBillsCountManual = billCountOffset !== 0;
  const displayedTotalSaleToday = Math.max(0, autoSale + saleOffset);
  const displayedBillsCountToday = Math.max(0, autoBillCount + billCountOffset);

  const formatSaleOffsetBadge = (offset: number): string =>
    offset > 0 ? `+${formatINR(offset)}` : `-${formatINR(Math.abs(offset))}`;
  const formatBillOffsetBadge = (offset: number): string =>
    offset > 0 ? `+${offset}` : `${offset}`;

  const saveTodayAdjustment = (nextSaleOffset: number, nextBillCountOffset: number) => {
    const cleanSaleOffset = Math.round(nextSaleOffset);
    const cleanBillOffset = Math.round(nextBillCountOffset);
    onUpdateStore((prev) => {
      const nextMap = { ...(prev.dashboardAdjustment || {}) };
      if (cleanSaleOffset === 0 && cleanBillOffset === 0) {
        delete nextMap[todayStr];
      } else {
        nextMap[todayStr] = {
          saleOffset: cleanSaleOffset,
          billCountOffset: cleanBillOffset,
          updatedAt: new Date().toISOString(),
        };
      }
      return { ...prev, dashboardAdjustment: nextMap };
    });
  };

  const openEditMetric = (metric: 'totalSale' | 'billsCount') => {
    setEditingMetric(metric);
    setMetricDraftErr('');
    setAdjustDeltaValue('');
    setMetricDraftValue(
      metric === 'totalSale'
        ? String(displayedTotalSaleToday)
        : String(displayedBillsCountToday)
    );
  };

  const handleSaveMetricOverride = () => {
    if (!editingMetric) return;
    const raw = Number(metricDraftValue);
    if (!Number.isFinite(raw) || raw < 0) {
      setMetricDraftErr(
        language === 'ur'
          ? 'براہ کرم صفر یا مثبت نمبر درج کریں۔'
          : 'Please enter a valid non-negative number.'
      );
      return;
    }
    const targetVal = editingMetric === 'billsCount' ? Math.floor(raw) : Math.round(raw);
    const prevDisplay =
      editingMetric === 'totalSale'
        ? formatINR(displayedTotalSaleToday)
        : String(displayedBillsCountToday);

    if (editingMetric === 'totalSale') {
      const nextOffset = targetVal - autoSale;
      saveTodayAdjustment(nextOffset, billCountOffset);
      onLogAudit(
        `Set Today's Total Sale target (${todayStr})`,
        `dashboard:${todayStr}:totalSale`,
        `Auto ${formatINR(autoSale)} offset ${formatSaleOffsetBadge(nextOffset)}`,
        prevDisplay,
        formatINR(targetVal)
      );
    } else {
      const nextOffset = targetVal - autoBillCount;
      saveTodayAdjustment(saleOffset, nextOffset);
      onLogAudit(
        `Set Today's Bills Count target (${todayStr})`,
        `dashboard:${todayStr}:billsCount`,
        `Auto ${autoBillCount} offset ${formatBillOffsetBadge(nextOffset)}`,
        prevDisplay,
        String(targetVal)
      );
    }
    setEditingMetric(null);
    setMetricDraftValue('');
    setAdjustDeltaValue('');
    setMetricDraftErr('');
  };

  const handleApplyMetricDelta = (sign: 1 | -1) => {
    if (!editingMetric) return;
    const raw = Number(adjustDeltaValue);
    if (!Number.isFinite(raw) || raw <= 0) {
      setMetricDraftErr(
        language === 'ur'
          ? 'براہ کرم 0 سے بڑی رقم درج کریں۔'
          : 'Please enter an amount greater than 0.'
      );
      return;
    }
    const delta = editingMetric === 'billsCount' ? Math.floor(raw) : Math.round(raw);
    if (delta <= 0) {
      setMetricDraftErr(
        language === 'ur'
          ? 'براہ کرم کم از کم 1 درج کریں۔'
          : 'Please enter at least 1.'
      );
      return;
    }

    if (editingMetric === 'totalSale') {
      const prevDisplay = formatINR(displayedTotalSaleToday);
      const nextOffset = saleOffset + sign * delta;
      const nextDisplayVal = Math.max(0, autoSale + nextOffset);
      saveTodayAdjustment(nextOffset, billCountOffset);
      onLogAudit(
        `${sign === -1 ? 'Subtracted' : 'Added'} ${formatINR(delta)} ${sign === -1 ? 'from' : 'to'} Today's Total Sale (${todayStr})`,
        `dashboard:${todayStr}:totalSale`,
        `Offset: ${nextOffset === 0 ? '0' : formatSaleOffsetBadge(nextOffset)}`,
        prevDisplay,
        formatINR(nextDisplayVal)
      );
      setMetricDraftValue(String(nextDisplayVal));
    } else {
      const prevDisplay = String(displayedBillsCountToday);
      const nextOffset = billCountOffset + sign * delta;
      const nextDisplayVal = Math.max(0, autoBillCount + nextOffset);
      saveTodayAdjustment(saleOffset, nextOffset);
      onLogAudit(
        `${sign === -1 ? 'Subtracted' : 'Added'} ${delta} ${sign === -1 ? 'from' : 'to'} Today's Bills Count (${todayStr})`,
        `dashboard:${todayStr}:billsCount`,
        `Offset: ${nextOffset === 0 ? '0' : formatBillOffsetBadge(nextOffset)}`,
        prevDisplay,
        String(nextDisplayVal)
      );
      setMetricDraftValue(String(nextDisplayVal));
    }
    setAdjustDeltaValue('');
    setMetricDraftErr('');
  };

  const handleResetMetricToAuto = (metric: 'totalSale' | 'billsCount') => {
    if (metric === 'totalSale' && !isTotalSaleManual) return;
    if (metric === 'billsCount' && !isBillsCountManual) return;

    const prevDisplay =
      metric === 'totalSale'
        ? formatINR(displayedTotalSaleToday)
        : String(displayedBillsCountToday);
    const autoDisplay =
      metric === 'totalSale' ? formatINR(autoSale) : String(autoBillCount);

    if (metric === 'totalSale') {
      saveTodayAdjustment(0, billCountOffset);
    } else {
      saveTodayAdjustment(saleOffset, 0);
    }

    onLogAudit(
      metric === 'totalSale'
        ? `Reset Today's Total Sale offset to 0 / Auto (${todayStr})`
        : `Reset Today's Bills Count offset to 0 / Auto (${todayStr})`,
      `dashboard:${todayStr}:${metric}`,
      'Reset to live Auto calculation',
      prevDisplay,
      autoDisplay
    );

    if (editingMetric === metric) {
      setEditingMetric(null);
      setMetricDraftValue('');
      setAdjustDeltaValue('');
      setMetricDraftErr('');
    }
  };

  const handleSetSingleMetricZero = (metric: 'totalSale' | 'billsCount') => {
    const prevDisplay =
      metric === 'totalSale'
        ? formatINR(displayedTotalSaleToday)
        : String(displayedBillsCountToday);
    if (metric === 'totalSale') {
      saveTodayAdjustment(-autoSale, billCountOffset);
    } else {
      saveTodayAdjustment(saleOffset, -autoBillCount);
    }
    onLogAudit(
      metric === 'totalSale'
        ? `Set Today's Total Sale to ₹0 via offset (${todayStr})`
        : `Set Today's Bills Count to 0 via offset (${todayStr})`,
      `dashboard:${todayStr}:${metric}`,
      `Auto offset applied (new bills still auto-add)`,
      prevDisplay,
      metric === 'totalSale' ? '₹0' : '0'
    );
    setEditingMetric(null);
    setMetricDraftValue('');
    setAdjustDeltaValue('');
    setMetricDraftErr('');
  };

  const handleResetBothToZero = () => {
    const prevSummary = `Sale: ${formatINR(displayedTotalSaleToday)}, Bills: ${displayedBillsCountToday}`;
    saveTodayAdjustment(-autoSale, -autoBillCount);
    onLogAudit(
      `Set Today's Total Sale & Bills Count to 0 via offset (${todayStr})`,
      `dashboard:${todayStr}:all`,
      `Offset: sale -${formatINR(autoSale)}, bills -${autoBillCount}`,
      prevSummary,
      'Sale: ₹0, Bills: 0'
    );
    setResetTodayOpen(false);
  };

  const handleResetBothToAuto = () => {
    if (!isTotalSaleManual && !isBillsCountManual) return;
    const prevSummary = `Sale: ${formatINR(displayedTotalSaleToday)}, Bills: ${displayedBillsCountToday}`;
    const autoSummary = `Sale: ${formatINR(autoSale)}, Bills: ${autoBillCount}`;
    saveTodayAdjustment(0, 0);
    onLogAudit(
      `Reset Today's Total Sale & Bills Count offsets to 0 / Auto (${todayStr})`,
      `dashboard:${todayStr}:all`,
      'Reset to live Auto values',
      prevSummary,
      autoSummary
    );
    setResetTodayOpen(false);
  };

  const firstTimeNewCustomers = customers.filter(
    (c) => c.status === 'APPROVED' && c.patternTag === 'New'
  );
  const udhaarActiveCustomers = customers.filter(
    (c) => c.status === 'APPROVED' && c.patternTag !== 'New'
  );

  const navItems: Array<{ id: AdminTabId; label: string; Icon: typeof LayoutDashboard; count?: number }> = [
    { id: 'overview', label: t.homeBtn, Icon: Home },
    { id: 'newbill', label: t.newBillTitle, Icon: Receipt },
    { id: 'approvals', label: t.newCustomersTab, Icon: UserCheck },
    { id: 'billing', label: t.udhaarCustomersTab, Icon: BookOpen },
    { id: 'yearly', label: t.yearlyCustomersTab, Icon: CalendarRange },
    { id: 'payments', label: t.navPayments, Icon: Wallet, count: pendingProofs.length },
    { id: 'evening', label: t.eveningAutomationTab, Icon: Moon, count: eveningQueuedBills.length },
    { id: 'reminders', label: t.navReminders, Icon: CalendarHeart },
    { id: 'incoming', label: t.navIncoming, Icon: Truck },
    { id: 'complaints', label: t.navComplaints, Icon: MessageSquareWarning, count: openComplaints.length },
    { id: 'settings', label: t.navSettings, Icon: Settings },
  ];

  const dashboardTiles: Array<{
    id: AdminTabId;
    title: string;
    desc: string;
    Icon: typeof LayoutDashboard;
    metric?: string;
    highlight?: boolean;
  }> = [
    {
      id: 'newbill',
      title: t.newBillTitle,
      desc: t.tileNewBillDesc,
      Icon: Receipt,
      metric: language === 'ur' ? 'فوری بل' : 'Start',
      highlight: true,
    },
    {
      id: 'approvals',
      title: t.newCustomersTab,
      desc: t.tileNewCustomersDesc,
      Icon: UserPlus,
    },
    {
      id: 'billing',
      title: t.udhaarCustomersTab,
      desc: t.tileUdhaarDesc,
      Icon: BookOpen,
    },
    {
      id: 'yearly',
      title: t.yearlyCustomersTab,
      desc: t.tileYearlyDesc,
      Icon: CalendarRange,
    },
    {
      id: 'payments',
      title: t.navPayments,
      desc: t.tilePaymentsDesc,
      Icon: Wallet,
      metric: `${todaysPendingProofsCount} ${language === 'ur' ? 'آج' : 'today'}`,
    },
    {
      id: 'evening',
      title: t.eveningAutomationTab,
      desc: `${t.tileEveningDesc} · ${branding.secondaryPhone}`,
      Icon: Moon,
      metric: `${eveningQueuedBills.filter((b) => b.createdAt.slice(0, 10) === todayStr).length}`,
    },
    {
      id: 'reminders',
      title: t.navReminders,
      desc: t.tileRemindersDesc,
      Icon: CalendarHeart,
    },
    {
      id: 'incoming',
      title: t.navIncoming,
      desc: t.tileIncomingDesc,
      Icon: Truck,
    },
    {
      id: 'complaints',
      title: t.navComplaints,
      desc: t.tileComplaintsDesc,
      Icon: MessageSquareWarning,
      metric: `${todaysOpenComplaintsCount} ${language === 'ur' ? 'آج' : 'today'}`,
    },
    {
      id: 'settings',
      title: t.navSettings,
      desc: t.tileSettingsDesc,
      Icon: Settings,
    },
  ];

  const handleOpenPreview = (opts: Omit<typeof previewState, 'open'>) => {
    setPreviewState({ ...opts, open: true });
  };

  const handleApprovalAction = (cust: Customer, status: 'APPROVED' | 'BLOCKED') => {
    onUpdateStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === cust.id ? { ...c, status } : c)),
    }));
    onLogAudit(`${status} customer ${cust.name} (${cust.phone})`, cust.id);
  };

  const handleResetCustomerPassword = (cust: Customer) => {
    onUpdateStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === cust.id ? { ...c, passwordHash: hashLocalPassword('customer123') } : c
      ),
    }));
    onLogAudit(`Reset customer password for ${cust.name}`, cust.id);
    alert(`Password reset completed for ${cust.name}.`);
  };

  const handleTriage = async (
    queueType: 'approval' | 'complaint',
    entityId: string,
    payload: Record<string, unknown>
  ) => {
    setTriageError('');
    setTriageBusyId(entityId);
    try {
      const result = await triageQueueItem({
        token: adminToken,
        queueType,
        payload,
        lowEndFastMode: branding.lowEndFastMode,
      });
      onUpdateStore((prev) => ({
        ...prev,
        triageCache: { ...prev.triageCache, [entityId]: result },
      }));
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Triage unavailable.');
    } finally {
      setTriageBusyId(null);
    }
  };

  const handleGenerateOwnerReport = async () => {
    setReportBusy(true);
    try {
      const pages = await renderOwnerReportPages(store);
      setOwnerReportPages(pages);
      onLogAudit(`Generated 5-page evening owner report for ${branding.secondaryPhone}`, 'owner-report');
    } finally {
      setReportBusy(false);
    }
  };

  const handleGenerateAiDigest = async () => {
    setDigestBusy(true);
    try {
      const res = await runIntelligenceApi({
        token: adminToken,
        task: 'owner_digest',
        language,
        lowEndFastMode: branding.lowEndFastMode,
        context: {
          creditToday,
          collectedToday,
          totalOutstanding,
          pendingApprovalsCount: pendingApprovals.length,
          pendingProofsCount: pendingProofs.length,
          openComplaintsCount: openComplaints.length,
          eveningQueuedCount: eveningQueuedBills.length,
        },
      });
      setDigestText({
        headline: res.result.headline,
        advisoryNote: res.result.advisoryNote,
        highlights: res.result.highlights,
      });
    } catch (err) {
      setDigestText({
        headline: 'AI Digest Unavailable',
        advisoryNote: err instanceof Error ? err.message : 'Could not run digest.',
        highlights: [],
      });
    } finally {
      setDigestBusy(false);
    }
  };

  const handleDispatchEveningBatch = async () => {
    const affectedCustomerIds = Array.from(new Set(eveningQueuedBills.map((b) => b.customerId)));
    onUpdateStore((prev) => ({
      ...prev,
      bills: prev.bills.map((b) =>
        b.dispatchMode === 'EVENING_BATCH' && !b.eveningDispatched
          ? { ...b, eveningDispatched: true }
          : b
      ),
    }));
    onLogAudit(
      `Dispatched ${eveningQueuedBills.length} evening batch summaries (${affectedCustomerIds.length} customers)`,
      'evening-batch'
    );
    const firstCust = customers.find((c) => c.id === affectedCustomerIds[0]);
    if (firstCust) {
      const bal = computeCustomerBalance(
        firstCust.id,
        bills,
        payments,
        firstCust.manualBalanceDelta || 0
      );
      const hasPending = bal.pendingBalance > 0;
      const dataUrl = await renderOccasionWishImage({
        title: 'Evening Account Summary',
        subtitle: `Date: ${formatDateShort(new Date().toISOString())}`,
        message: hasPending
          ? 'Here is your updated evening account summary with payment details.'
          : 'Your account balance is ₹0 (Hisaab Clear). Thank you for your business!',
        customerName: firstCust.name,
        pendingBalance: bal.pendingBalance,
        branding,
        showPaymentInfo: hasPending,
      });
      handleOpenPreview({
        title: `Evening Summary — ${firstCust.name}`,
        imageDataUrl: dataUrl,
        filename: `evening-${firstCust.phone}.png`,
        whatsappPhone: firstCust.phone,
        whatsappCaption: buildEveningSummaryCaption({
          customer: firstCust,
          branding,
          pendingBalance: bal.pendingBalance,
          latestBillId: bal.latestBill?.id,
          language,
        }),
      });
    }
  };

  const handleGenerateWish = async (cust: Customer) => {
    const bal = computeCustomerBalance(
      cust.id,
      bills,
      payments,
      cust.manualBalanceDelta || 0
    );
    const templateMap = {
      sunday: {
        title: 'Sunday Friendly Reminder',
        subtitle: 'Weekly Account Check-In',
        message: 'Wishing you a peaceful Sunday! Please review your balance and share your 5-star feedback inside the APK.',
        showPay: bal.pendingBalance > 0,
      },
      month: {
        title: 'Month-End Account Update',
        subtitle: 'Monthly Hisaab Summary',
        message: 'Here is your month-end account statement from our ledger. Thank you for your continued business.',
        showPay: bal.pendingBalance > 0,
      },
      eid: {
        title: 'Warm Festive Greetings',
        subtitle: 'With Gratitude & Best Wishes',
        message: 'May this blessed occasion bring prosperity, peace, and joy to you and your family.',
        showPay: false,
      },
      birthday: {
        title: 'Happy Birthday!',
        subtitle: 'Wishes from Our Shop Family',
        message: 'Warmest birthday wishes! We are grateful to have you as a valued customer.',
        showPay: false,
      },
    };
    const cfg = templateMap[wishTemplate];
    const dataUrl = await renderOccasionWishImage({
      title: cfg.title,
      subtitle: cfg.subtitle,
      message: cfg.message,
      customerName: cust.name,
      pendingBalance: cfg.showPay ? bal.pendingBalance : undefined,
      branding,
      showPaymentInfo: cfg.showPay,
    });
    handleOpenPreview({
      title: `${cfg.title} — ${cust.name}`,
      imageDataUrl: dataUrl,
      filename: `${wishTemplate}-${cust.phone}.png`,
      whatsappPhone: cust.phone,
      whatsappCaption: `Assalamu Alaikum ${cust.name}, ${cfg.title} from ${branding.shopName}! ${
        cfg.showPay ? `Pending Balance: ${formatINR(bal.pendingBalance)}. ` : ''
      }Call / WhatsApp: ${branding.primaryPhone} | ${branding.secondaryPhone}`,
    });
  };

  const handleAddIncoming = () => {
    const amt = Number(incAmount);
    if (!supName.trim() || !incSummary.trim() || !Number.isFinite(amt)) return;
    const entry: IncomingGood = {
      id: generateId('inc'),
      supplierName: supName.trim(),
      challanRef: challanRef.trim() || `CH-${Date.now().toString().slice(-4)}`,
      itemsSummary: incSummary.trim(),
      totalAmount: amt,
      note: 'Isolated supplier record — never linked to customer sales',
      receivedAt: new Date().toISOString(),
    };
    onUpdateStore((prev) => ({ ...prev, incomingGoods: [entry, ...prev.incomingGoods] }));
    onLogAudit(`Logged Maal Aaya challan ${entry.challanRef} (${entry.supplierName})`, entry.id);
    setSupName('');
    setChallanRef('');
    setIncSummary('');
    setIncAmount('');
  };

  const wishCustomers = customers.filter((c) => {
    if (c.status !== 'APPROVED') return false;
    const bal = computeCustomerBalance(
      c.id,
      bills,
      payments,
      c.manualBalanceDelta || 0
    ).pendingBalance;
    if (wishFilter === 'pending') return bal > 0;
    if (wishFilter === 'settled') return bal === 0;
    return true;
  });

  const activeNavMeta = navItems.find((n) => n.id === activeTab)!;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[#0A1F44] text-[#F8F9FA] flex">
      {/* Desktop Sidebar (260px, solid royal navy) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#081938] border-r border-[#D4AF37]/25 sticky top-0 h-screen">
        <div className="p-4 border-b border-white/10">
          <BrandMark branding={branding} size="sm" showName showTagline />
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map(({ id, label, Icon, count }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#13387A] text-[#F3D27A] border border-[#D4AF37]/40'
                    : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {typeof count === 'number' && count > 0 && (
                  <span className="ltr-digits text-[11px] font-bold text-[#0A1F44] bg-[#D4AF37] px-1.5 py-0.5 rounded">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="text-[11px] text-[#CBD5E1] px-2">
            {branding.bankName} · <span className="ltr-digits">{branding.ifscCode}</span>
          </div>
          <button
            onClick={onLogout}
            className="w-full min-h-[40px] px-3 rounded-xl border border-white/15 text-xs text-[#CBD5E1] hover:bg-white/10 hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/65" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 w-72 bg-[#081938] border-r border-[#D4AF37]/30 flex flex-col h-full">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <BrandMark branding={branding} size="sm" showName />
              <button
                onClick={() => setSidebarOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#CBD5E1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map(({ id, label, Icon, count }) => (
                <button
                  key={id}
                  onClick={() => {
                    setActiveTab(id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-xs font-medium cursor-pointer ${
                    activeTab === id
                      ? 'bg-[#13387A] text-[#F3D27A] border border-[#D4AF37]/40'
                      : 'text-[#CBD5E1] hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </span>
                  {typeof count === 'number' && count > 0 && (
                    <span className="ltr-digits text-[11px] font-bold text-[#0A1F44] bg-[#D4AF37] px-1.5 py-0.5 rounded">
                      {count}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                onClick={onLogout}
                className="w-full min-h-[42px] rounded-xl border border-white/15 text-xs text-[#CBD5E1] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Floating Selective Glass Top Bar */}
        <header className="glass-surface sticky top-0 z-30 border-b border-[#D4AF37]/25 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-white/15 text-[#F3D27A] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
                activeTab === 'overview'
                  ? 'bg-[#D4AF37] text-[#0A1F44] border-[#F3D27A]'
                  : 'bg-[#13387A] text-[#F3D27A] border-[#D4AF37]/45 hover:bg-[#19479A]'
              }`}
              aria-label={t.homeBtn}
            >
              <Home className="w-3.5 h-3.5" />
              <span>{t.homeBtn}</span>
            </button>
            <h1 className="font-display text-base sm:text-xl font-bold text-[#F3D27A] truncate">
              {activeNavMeta.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() =>
                onUpdateStore((prev) => ({
                  ...prev,
                  branding: { ...prev.branding, shopOpen: !prev.branding.shopOpen },
                }))
              }
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap border ${
                branding.shopOpen
                  ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-950/70 border-rose-400/40 text-rose-200'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{branding.shopOpen ? t.shopOpen : t.shopClosed}</span>
            </button>

            {!branding.lowEndFastMode && modules.aiTranslation && (
              <button
                onClick={() => setTranslateOpen(true)}
                className="min-h-[38px] px-3 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-xs font-semibold text-[#F3D27A] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Languages className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Translate</span>
              </button>
            )}

            <button
              onClick={onToggleLanguage}
              className="min-h-[38px] px-3 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-xs font-semibold text-[#F3D27A] cursor-pointer whitespace-nowrap"
            >
              {language === 'en' ? 'EN | اردو' : 'اردو | EN'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6 max-w-7xl w-full mx-auto space-y-5">
          {/* Quick Multi-Tab Switcher Bar inside any opened tab (always starts with Home) */}
          {activeTab !== 'overview' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {navItems.map(({ id, label, Icon, count }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors border shrink-0 ${
                      active
                        ? 'bg-[#D4AF37] text-[#0A1F44] border-[#F3D27A]'
                        : 'bg-[#0E295B] text-[#CBD5E1] border-white/10 hover:border-[#D4AF37]/50 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                    {typeof count === 'number' && count > 0 && (
                      <span
                        className={`ltr-digits text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          active ? 'bg-[#0A1F44] text-[#F3D27A]' : 'bg-[#0A1F44] text-white'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* FRONT SCREEN: TODAY'S DAY DETAILS ONLY + CLICKABLE TAB TILES */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Compact Shop Header with Today's Date & Shop Open/Closed Toggle */}
              <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/35 bg-[#13387A]">
                <img
                  src={branding.bannerDataUrl}
                  alt={branding.shopName}
                  className="absolute inset-0 w-full h-full object-cover opacity-25"
                />
                <div className="relative z-10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-[#0A1F44]/95 via-[#0A1F44]/80 to-transparent">
                  <BrandMark branding={branding} size="md" showName showTagline />
                  <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
                    <div className="min-h-[38px] px-3.5 rounded-xl bg-[#0A1F44]/90 border border-[#D4AF37]/35 text-xs text-[#F3D27A] font-semibold inline-flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span className="ltr-digits">{todayDisplayDate}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateStore((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, shopOpen: !prev.branding.shopOpen },
                        }))
                      }
                      className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        branding.shopOpen
                          ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200'
                          : 'bg-rose-950/80 border-rose-400/50 text-rose-200'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      <span>{branding.shopOpen ? t.shopOpen : t.shopClosed}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Strictly TODAY'S DAY Summary Row (No multi-day clutter / no charts / no long tables) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#F3D27A]">
                    {t.todaySummaryTitle} · <span className="ltr-digits">{todayDisplayDate}</span>
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {(isTotalSaleManual || isBillsCountManual) && (
                      <button
                        type="button"
                        onClick={handleResetBothToAuto}
                        className="min-h-[30px] px-2.5 rounded-lg bg-[#0E295B] border border-[#D4AF37]/40 text-[11px] font-semibold text-[#F3D27A] hover:border-[#D4AF37] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>{t.resetToAuto}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setResetTodayOpen(true)}
                      className="min-h-[30px] px-2.5 rounded-lg bg-[#0E295B] border border-white/20 text-[11px] font-semibold text-white hover:border-[#D4AF37] hover:text-[#F3D27A] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" />
                      <span>
                        {language === 'ur' ? 'فروخت اور بل ری سیٹ' : 'Reset Sale & Bills'}
                      </span>
                    </button>
                    <span className="hidden sm:inline text-[11px] text-[#CBD5E1] ltr-digits">
                      {branding.primaryPhone} | {branding.secondaryPhone}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {/* Editable Today's Total Sale (₹) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveTab('newbill')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setActiveTab('newbill');
                    }}
                    className={`solid-panel text-left rounded-2xl border p-4 transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                      isTotalSaleManual
                        ? 'border-[#D4AF37]'
                        : 'border-[#D4AF37]/30 hover:border-[#D4AF37]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-[11px] text-[#CBD5E1] leading-snug">
                        {t.todaysTotalSale}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditMetric('totalSale');
                        }}
                        title={language === 'ur' ? 'ترمیم کریں' : 'Edit'}
                        aria-label={`Edit ${t.todaysTotalSale}`}
                        className="w-6 h-6 shrink-0 rounded-md bg-[#0A1F44] border border-[#D4AF37]/35 text-[#F3D27A] hover:bg-[#D4AF37] hover:text-[#0A1F44] inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="ltr-digits text-xl font-bold text-[#F3D27A]">
                      {formatINR(displayedTotalSaleToday)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('payments')}
                    className="solid-panel text-left rounded-2xl border border-white/15 hover:border-[#D4AF37] p-4 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#CBD5E1]">{t.todaysCashOnline}</div>
                    <div className="ltr-digits text-xl font-bold text-emerald-300 mt-1">
                      {formatINR(collectedToday)}
                    </div>
                  </button>

                  {/* Editable Today's Bills Count */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveTab('billing')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setActiveTab('billing');
                    }}
                    className={`solid-panel text-left rounded-2xl border p-4 transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                      isBillsCountManual
                        ? 'border-[#D4AF37]'
                        : 'border-white/15 hover:border-[#D4AF37]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-[11px] text-[#CBD5E1] leading-snug">
                        {t.todaysBillsCount}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditMetric('billsCount');
                        }}
                        title={language === 'ur' ? 'ترمیم کریں' : 'Edit'}
                        aria-label={`Edit ${t.todaysBillsCount}`}
                        className="w-6 h-6 shrink-0 rounded-md bg-[#0A1F44] border border-[#D4AF37]/35 text-[#F3D27A] hover:bg-[#D4AF37] hover:text-[#0A1F44] inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="ltr-digits text-2xl font-bold text-white">
                      {displayedBillsCountToday}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('payments')}
                    className="solid-panel text-left rounded-2xl border border-white/15 hover:border-[#D4AF37] p-4 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#CBD5E1]">{t.todaysPendingProofs}</div>
                    <div className="ltr-digits text-2xl font-bold text-[#F3D27A] mt-1">
                      {todaysPendingProofsCount}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('complaints')}
                    className="solid-panel text-left rounded-2xl border border-white/15 hover:border-[#D4AF37] p-4 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#CBD5E1]">{t.todaysComplaintsLabel}</div>
                    <div className="ltr-digits text-2xl font-bold text-[#F3D27A] mt-1">
                      {todaysOpenComplaintsCount}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('approvals')}
                    className="solid-panel text-left rounded-2xl border border-white/15 hover:border-[#D4AF37] p-4 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#CBD5E1]">{t.todaysApprovalsLabel}</div>
                    <div className="ltr-digits text-2xl font-bold text-[#F3D27A] mt-1">
                      {todaysPendingApprovalsCount}
                    </div>
                  </button>
                </div>
              </div>

              {/* Main Dashboard Click-to-Open Tile Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {dashboardTiles.map(({ id, title, desc, Icon, metric, highlight }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`group rounded-2xl p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 border active:scale-[0.99] ${
                      highlight
                        ? 'bg-[#D4AF37] border-[#F3D27A] text-[#0A1F44] shadow-xl hover:bg-[#F3D27A]'
                        : 'solid-surface border-[#D4AF37]/30 hover:border-[#D4AF37] text-white hover:bg-[#13387A]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                          highlight
                            ? 'bg-[#0A1F44] text-[#F3D27A]'
                            : 'bg-[#0A1F44] border border-[#D4AF37]/35 text-[#F3D27A]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {metric && (
                        <span
                          className={`ltr-digits text-xs font-bold px-2.5 py-1 rounded-lg ${
                            highlight
                              ? 'bg-[#0A1F44]/15 text-[#0A1F44]'
                              : 'bg-[#0A1F44] text-[#F3D27A] border border-white/10'
                          }`}
                        >
                          {metric}
                        </span>
                      )}
                    </div>

                    <div className="flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className={`font-display text-lg font-bold truncate ${
                            highlight ? 'text-[#0A1F44]' : 'text-[#F3D27A]'
                          }`}
                        >
                          {title}
                        </div>
                        <div
                          className={`text-xs mt-1 leading-snug ${
                            highlight ? 'text-[#0A1F44]/85 font-medium' : 'text-[#CBD5E1]'
                          }`}
                        >
                          {desc}
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-5 h-5 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                          highlight ? 'text-[#0A1F44]' : 'text-[#F3D27A]'
                        } ${isRtl ? 'rotate-180 group-hover:-translate-x-0.5' : ''}`}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DEDICATED NEW BILL TAB (Side-by-Side Split: Customer Details + Add to Bill) */}
          {activeTab === 'newbill' && (
            <SplitBillingWorkspace
              store={store}
              language={language}
              onUpdateStore={onUpdateStore}
              onLogAudit={onLogAudit}
              onPreviewImage={handleOpenPreview}
              onNavigateTab={setActiveTab}
            />
          )}

          {/* TAB 2: DEDICATED NEW CUSTOMERS PORTAL (Pending & First-Time) */}
          {activeTab === 'approvals' && (
            <div className="space-y-5">
              {/* Portal Switcher Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F3D27A]">
                    {t.newCustomersTab}
                  </h2>
                  <p className="text-xs text-[#CBD5E1]">
                    {language === 'ur'
                      ? 'نئے اور منظوری کے منتظر گاہک یہاں الگ رکھے جاتے ہیں تاکہ ادھار کھاتہ صاف رہے۔'
                      : 'First-time & pending signups are kept separate so active Udhaar accounts stay uncluttered.'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('overview')}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#0A1F44] border border-[#D4AF37]/45 text-xs font-bold text-[#F3D27A] inline-flex items-center gap-1.5 hover:bg-[#13387A] cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>{t.homeBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('billing')}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#13387A] border border-[#D4AF37]/45 text-xs font-bold text-[#F3D27A] inline-flex items-center gap-1.5 hover:bg-[#19479A] cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{t.udhaarPortal}</span>
                  </button>
                </div>
              </div>

              {/* Dedicated Register New Customer Form */}
              <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#F3D27A]" />
                  <h3 className="font-display text-sm font-bold text-[#F3D27A]">
                    {t.registerNewCustomer}
                  </h3>
                </div>
                {newCustErr && (
                  <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                    {newCustErr}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder={t.customerNameLabel}
                    className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                  <input
                    type="tel"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder={t.phoneLabel}
                    className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newCustAddr}
                    onChange={(e) => setNewCustAddr(e.target.value)}
                    placeholder={t.addressNote}
                    className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleRegisterNewCustomer('PENDING_APPROVAL')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#13387A] border border-[#D4AF37]/50 text-[#F3D27A] text-xs font-bold hover:bg-[#19479A] cursor-pointer"
                  >
                    {language === 'ur' ? 'نئے گاہک میں محفوظ کریں (پینڈنگ)' : 'Save in New Customers (Pending)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRegisterNewCustomer('APPROVED')}
                    className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold hover:bg-[#F3D27A] cursor-pointer"
                  >
                    {t.moveToUdhaar}
                  </button>
                </div>
              </div>

              {triageError && (
                <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 p-3 text-xs text-rose-200">
                  {triageError}
                </div>
              )}

              <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#F3D27A]">
                  {language === 'ur' ? 'منظوری کے منتظر نئے گاہک' : 'Pending Signups'} (
                  <span className="ltr-digits">{pendingApprovals.length}</span>)
                </h2>
                {pendingApprovals.length === 0 ? (
                  <p className="text-sm text-[#CBD5E1]">{t.noNewCustomers}</p>
                ) : (
                  <div className="space-y-3">
                    {pendingApprovals.map((c) => {
                      const triage = triageCache[c.id];
                      return (
                        <div
                          key={c.id}
                          className="rounded-xl bg-[#0A1F44] border border-white/15 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="text-base font-semibold text-white">{c.name}</div>
                            <div className="text-xs text-[#CBD5E1]">
                              <span className="ltr-digits">{c.phone}</span> · {c.addressNote || 'No address note'} ·{' '}
                              {formatDateShort(c.createdAt)}
                            </div>
                            {triage && (
                              <div className="text-xs text-[#F3D27A] pt-1">
                                AI Triage: {triage.answers.recommended_action?.choice} (
                                {Math.round((triage.answers.recommended_action?.confidence || 0) * 100)}% conf.) · Score:{' '}
                                {(triage.answers.completeness_score?.score || 0).toFixed(1)}/3
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {!branding.lowEndFastMode && modules.aiTriage && (
                              <button
                                onClick={() =>
                                  handleTriage('approval', c.id, {
                                    name: c.name,
                                    phone: c.phone,
                                    addressNote: c.addressNote,
                                  })
                                }
                                disabled={triageBusyId === c.id}
                                className="min-h-[38px] px-3 rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-xs font-semibold text-[#F3D27A] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{triageBusyId === c.id ? 'Checking...' : 'AI Triage'}</span>
                              </button>
                            )}
                            <button
                              onClick={() => handleApprovalAction(c, 'APPROVED')}
                              className="min-h-[38px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              onClick={() => handleApprovalAction(c, 'BLOCKED')}
                              className="min-h-[38px] px-3 rounded-lg bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Block</span>
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                c.phone,
                                `Assalamu Alaikum ${c.name}, your account at ${branding.shopName} has been approved! Open the Android APK to check Mera Hisaab. Call: ${branding.primaryPhone}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Send Approval</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* First-Time / New Tagged Entries (kept separate from Regular Udhaar accounts) */}
              <div className="solid-surface rounded-2xl border border-[#D4AF37]/25 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 font-display text-sm font-bold text-[#F3D27A]">
                  {language === 'ur' ? 'پہلی بار آنے والے گاہک' : 'First-Time / New Entries'} (
                  <span className="ltr-digits">{firstTimeNewCustomers.length}</span>)
                </div>
                <div className="divide-y divide-white/10">
                  {firstTimeNewCustomers.length === 0 ? (
                    <div className="px-5 py-5 text-sm text-[#CBD5E1]">
                      {language === 'ur'
                        ? 'ابھی کوئی نیا ٹیگ والا گاہک نہیں ہے۔'
                        : 'No first-time / new-tagged customers waiting to move.'}
                    </div>
                  ) : (
                    firstTimeNewCustomers.map((c) => {
                      const bal = computeCustomerBalance(
                        c.id,
                        bills,
                        payments,
                        c.manualBalanceDelta || 0
                      ).pendingBalance;
                      return (
                        <div
                          key={c.id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                        >
                          <div>
                            <span className="font-semibold text-white">{c.name}</span>
                            <span className="text-xs text-[#CBD5E1] ml-2">
                              <span className="ltr-digits">{c.phone}</span> ·{' '}
                              <span className="ltr-digits text-[#F3D27A] font-semibold">
                                {formatINR(bal)}
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleMoveToUdhaarPortal(c)}
                              className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold hover:bg-[#F3D27A] cursor-pointer"
                            >
                              {t.moveToUdhaar}
                            </button>
                            <button
                              onClick={() => handleResetCustomerPassword(c)}
                              className="min-h-[34px] px-3 rounded-lg border border-white/20 text-xs text-[#CBD5E1] inline-flex items-center gap-1 hover:text-white cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Reset PW</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Active Udhaar Accounts Quick List */}
              <div className="solid-surface rounded-2xl border border-white/15 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 font-display text-sm font-bold text-[#F3D27A] flex items-center justify-between gap-2">
                  <span>
                    {t.udhaarPortal} (<span className="ltr-digits">{udhaarActiveCustomers.length}</span>)
                  </span>
                </div>
                <div className="divide-y divide-white/10">
                  {udhaarActiveCustomers.length === 0 ? (
                    <div className="px-5 py-6 text-sm text-[#CBD5E1]">{t.noUdhaarCustomers}</div>
                  ) : (
                    udhaarActiveCustomers.map((c) => (
                      <div
                        key={c.id}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-white">{c.name}</span>
                          <span className="text-xs text-[#CBD5E1] ml-2">
                            <span className="ltr-digits">{c.phone}</span> · {c.patternTag}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleResetCustomerPassword(c)}
                            className="min-h-[34px] px-3 rounded-lg border border-white/20 text-xs text-[#CBD5E1] inline-flex items-center gap-1 hover:text-white cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset PW</span>
                          </button>
                          <button
                            onClick={() => handleApprovalAction(c, 'BLOCKED')}
                            className="min-h-[34px] px-3 rounded-lg bg-rose-900/80 text-rose-200 text-xs font-semibold cursor-pointer"
                          >
                            Block
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DEDICATED UDHAAR PORTAL */}
          {activeTab === 'billing' && (
            <BillingTab
              store={store}
              adminToken={adminToken}
              language={language}
              onUpdateStore={onUpdateStore}
              onPreviewImage={handleOpenPreview}
              onLogAudit={onLogAudit}
              onNavigateTab={setActiveTab}
            />
          )}

          {/* TAB: SEPARATE YEARLY CUSTOMERS / FULL-YEAR SALES LIST */}
          {activeTab === 'yearly' && (
            <YearlyCustomersTab
              store={store}
              language={language}
              onUpdateStore={onUpdateStore}
              onLogAudit={onLogAudit}
              onNavigateTab={setActiveTab}
            />
          )}

          {/* TAB 4: PAYMENTS & PROOF VAULT */}
          {activeTab === 'payments' && (
            <PaymentsTab
              store={store}
              adminToken={adminToken}
              language={language}
              onUpdateStore={onUpdateStore}
              onLogAudit={onLogAudit}
            />
          )}

          {/* TAB 6: 1-TAP EVENING AUTOMATION HUB */}
          {activeTab === 'evening' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="solid-panel rounded-2xl border border-[#D4AF37]/40 p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#F3D27A]">
                    1-Tap Owner Report (<span className="ltr-digits">{branding.secondaryPhone}</span>)
                  </h2>
                  <p className="text-xs text-[#CBD5E1]">
                    Generates a crisp 5-page date-stamped `.img` summary covering Executive Sales, Per-Customer Udhaar, Active Item Ledger, Payments Log, and Audit Notes.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      onClick={handleGenerateOwnerReport}
                      disabled={reportBusy}
                      className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-sm font-bold cursor-pointer hover:bg-[#F3D27A] disabled:opacity-60"
                    >
                      {reportBusy ? 'Rendering 5 Pages...' : `Generate Report (${branding.secondaryPhone})`}
                    </button>
                    {!branding.lowEndFastMode && modules.aiIntelligence && (
                      <button
                        onClick={handleGenerateAiDigest}
                        disabled={digestBusy}
                        className="min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/40 bg-[#0A1F44] text-[#F3D27A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>{digestBusy ? 'Summarizing...' : 'AI Digest Note'}</span>
                      </button>
                    )}
                  </div>

                  {digestText && (
                    <div className="rounded-xl bg-[#0A1F44] border border-[#D4AF37]/30 p-4 space-y-2 text-xs">
                      <div className="font-bold text-[#F3D27A]">{digestText.headline}</div>
                      <p className="text-[#CBD5E1]">{digestText.advisoryNote}</p>
                      {digestText.highlights.length > 0 && (
                        <ul className="list-disc pl-4 space-y-1 text-white">
                          {digestText.highlights.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                <div className="solid-panel rounded-2xl border border-[#D4AF37]/40 p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#F3D27A]">
                    Evening Customer Summaries ({eveningQueuedBills.length} Queued)
                  </h2>
                  <p className="text-xs text-[#CBD5E1]">
                    Dispatches queued `EVENING_BATCH` `.img` summaries with locked Scanner Vault QR, J&amp;K Bank details (<span className="ltr-digits">{branding.accountNumber}</span>), and View Bill deep links.
                  </p>
                  <button
                    onClick={handleDispatchEveningBatch}
                    disabled={eveningQueuedBills.length === 0}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Send Evening Customer Summaries</span>
                  </button>
                </div>
              </div>

              {ownerReportPages.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-base font-bold text-[#F3D27A]">
                      Generated 5-Page Report (.img)
                    </h3>
                    <div className="flex gap-2">
                      <button
                        onClick={() =>
                          ownerReportPages.forEach((p, idx) => {
                            setTimeout(() => downloadDataUrl(p.dataUrl, `owner-report-p${p.pageNumber}.png`), idx * 250);
                          })
                        }
                        className="min-h-[38px] px-4 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download All 5 Pages</span>
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          branding.secondaryPhone,
                          `*${branding.shopName} — Evening Owner Report (${formatDateShort(new Date().toISOString())})*\nToday Credit: ${formatINR(creditToday)}\nToday Collected: ${formatINR(collectedToday)}\nTotal Pending Udhaar: ${formatINR(totalOutstanding)}\nPending Approvals: ${pendingApprovals.length} | Proofs: ${pendingProofs.length} | Complaints: ${openComplaints.length}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Share to {branding.secondaryPhone}</span>
                      </a>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {ownerReportPages.map((p) => (
                      <div
                        key={p.pageNumber}
                        className="solid-surface rounded-xl border border-white/15 p-3 space-y-2"
                      >
                        <img
                          src={p.dataUrl}
                          alt={p.title}
                          className="w-full rounded-lg border border-[#D4AF37]/30 cursor-pointer"
                          onClick={() =>
                            handleOpenPreview({
                              title: `Page ${p.pageNumber}: ${p.title}`,
                              imageDataUrl: p.dataUrl,
                              filename: `owner-report-p${p.pageNumber}.png`,
                              whatsappPhone: branding.secondaryPhone,
                              whatsappCaption: `${branding.shopName} Evening Report — Page ${p.pageNumber}: ${p.title}`,
                            })
                          }
                        />
                        <div className="text-xs font-semibold text-[#F3D27A]">
                          Page {p.pageNumber}: {p.title}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 7: REMINDERS & OCCASION WISHES */}
          {activeTab === 'reminders' && (
            <div className="space-y-5">
              <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#0A1F44]">
                  {[
                    { id: 'sunday' as const, label: 'Sunday Reminder' },
                    { id: 'month' as const, label: 'Month-End' },
                    { id: 'eid' as const, label: 'Festival / Eid' },
                    { id: 'birthday' as const, label: 'Birthday Wish' },
                  ].map((tp) => (
                    <button
                      key={tp.id}
                      onClick={() => setWishTemplate(tp.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        wishTemplate === tp.id ? 'bg-[#D4AF37] text-[#0A1F44]' : 'text-[#CBD5E1]'
                      }`}
                    >
                      {tp.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-lg bg-[#0A1F44]">
                  {[
                    { id: 'all' as const, label: 'All' },
                    { id: 'pending' as const, label: 'Pending Only' },
                    { id: 'settled' as const, label: 'Settled (₹0) Only' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setWishFilter(f.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        wishFilter === f.id ? 'bg-[#13387A] text-[#F3D27A] border border-[#D4AF37]/40' : 'text-[#CBD5E1]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {wishCustomers.length === 0 ? (
                  <div className="md:col-span-2 lg:col-span-3 solid-surface rounded-2xl border border-white/15 p-8 text-center text-sm text-[#CBD5E1]">
                    No matching customers yet.
                  </div>
                ) : (
                  wishCustomers.map((c) => {
                    const bal = computeCustomerBalance(
                      c.id,
                      bills,
                      payments,
                      c.manualBalanceDelta || 0
                    ).pendingBalance;
                    return (
                      <div
                        key={c.id}
                        className="solid-surface rounded-2xl border border-white/15 p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-white">{c.name}</div>
                          <div className="text-xs text-[#CBD5E1] ltr-digits">
                            {c.phone} · {formatINR(bal)}
                          </div>
                        </div>
                        <button
                          onClick={() => handleGenerateWish(c)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          Prepare .img
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 8: INCOMING GOODS ("MAAL AAYA" — ISOLATED) */}
          {activeTab === 'incoming' && (
            <div className="space-y-6">
              <div className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#F3D27A]">
                    Incoming Goods (“Maal Aaya” Supplier Ledger)
                  </h2>
                  <p className="text-xs text-[#CBD5E1]">
                    Strictly isolated supplier challan record — never deducts or links to customer sales.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    placeholder="Supplier Name"
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white"
                  />
                  <input
                    type="text"
                    placeholder="Challan Ref (e.g. CH-501)"
                    value={challanRef}
                    onChange={(e) => setChallanRef(e.target.value)}
                    className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits"
                  />
                  <input
                    type="text"
                    placeholder="Goods Summary"
                    value={incSummary}
                    onChange={(e) => setIncSummary(e.target.value)}
                    className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Amount ₹"
                      value={incAmount}
                      onChange={(e) => setIncAmount(e.target.value)}
                      className="flex-1 min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-xs text-white ltr-digits"
                    />
                    <button
                      onClick={handleAddIncoming}
                      className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#0A1F44] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="solid-surface rounded-2xl border border-white/15 divide-y divide-white/10">
                {incomingGoods.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[#CBD5E1]">
                    No Maal Aaya supplier challans recorded yet.
                  </div>
                ) : (
                  incomingGoods.map((g) => (
                    <div key={g.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-white">
                          {g.supplierName} · <span className="ltr-digits text-[#F3D27A]">{g.challanRef}</span>
                        </div>
                        <div className="text-xs text-[#CBD5E1] mt-0.5">{g.itemsSummary}</div>
                      </div>
                      <div className="text-right">
                        <div className="ltr-digits font-bold text-[#F3D27A]">{formatINR(g.totalAmount)}</div>
                        <div className="text-[11px] text-[#CBD5E1]">{formatDateShort(g.receivedAt)}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 9: COMPLAINTS & REVIEWS */}
          {activeTab === 'complaints' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Complaint Slips */}
              <section className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#F3D27A]">
                  Complaint Bot Report Slips ({openComplaints.length} Open)
                </h2>
                {complaints.length === 0 ? (
                  <p className="text-xs text-[#CBD5E1]">No complaint slips recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {complaints.map((c) => {
                      const cust = customers.find((x) => x.id === c.customerId);
                      const triage = triageCache[c.id];
                      return (
                        <div key={c.id} className="rounded-xl bg-[#0A1F44] border border-white/15 p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white">
                              {cust?.name || c.customerId}
                            </span>
                            <span
                              className={`text-xs font-bold ${
                                c.status === 'Resolved' ? 'text-emerald-300' : 'text-[#F3D27A]'
                              }`}
                            >
                              {c.status}
                            </span>
                          </div>
                          <p className="text-xs text-white font-medium">{c.summary}</p>
                          <p className="text-xs text-[#CBD5E1] whitespace-pre-line">{c.transcript}</p>
                          {triage && (
                            <div className="rounded-lg bg-[#0E295B] border border-[#D4AF37]/30 px-3 py-2 text-[11px] text-[#F3D27A]">
                              AI Triage: {triage.answers.category?.choice} · Urgency:{' '}
                              {(triage.answers.urgency_score?.score || 0).toFixed(1)}/3
                            </div>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {!branding.lowEndFastMode && modules.aiTriage && (
                              <button
                                onClick={() =>
                                  handleTriage('complaint', c.id, {
                                    summary: c.summary,
                                    transcript: c.transcript,
                                  })
                                }
                                disabled={triageBusyId === c.id}
                                className="min-h-[34px] px-3 rounded-lg border border-[#D4AF37]/40 text-xs text-[#F3D27A] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{triageBusyId === c.id ? 'Checking...' : 'AI Triage'}</span>
                              </button>
                            )}
                            <button
                              onClick={() =>
                                onUpdateStore((prev) => ({
                                  ...prev,
                                  complaints: prev.complaints.map((x) =>
                                    x.id === c.id
                                      ? { ...x, status: x.status === 'Open' ? 'Resolved' : 'Open' }
                                      : x
                                  ),
                                }))
                              }
                              className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37] text-[#0A1F44] text-xs font-bold cursor-pointer"
                            >
                              {c.status === 'Open' ? 'Mark Resolved' : 'Reopen'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Sunday Reviews */}
              <section className="solid-panel rounded-2xl border border-white/15 p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-[#F3D27A]">
                  Sunday 1–5 Star Reviews ({sundayReviews.length})
                </h2>
                {sundayReviews.length === 0 ? (
                  <p className="text-xs text-[#CBD5E1]">No Sunday reviews yet.</p>
                ) : (
                  <div className="space-y-3">
                    {sundayReviews.map((r) => {
                      const cust = customers.find((x) => x.id === r.customerId);
                      return (
                        <div key={r.id} className="rounded-xl bg-[#0A1F44] border border-white/15 p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white">
                              {cust?.name || r.customerId}
                            </span>
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  className={`w-4 h-4 ${
                                    n <= r.stars ? 'fill-[#D4AF37] text-[#F3D27A]' : 'text-slate-600'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {r.comment && <p className="text-xs text-[#CBD5E1]">{r.comment}</p>}
                          {r.voiceNoteUrl && <audio controls src={r.voiceNoteUrl} className="w-full h-9" />}
                          <div className="text-[11px] text-[#CBD5E1]">{formatDateShort(r.createdAt)}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 10: BRANDING, SCANNER VAULT, BANK & SETTINGS */}
          {activeTab === 'settings' && (
            <SettingsTab
              store={store}
              adminToken={adminToken}
              onUpdateStore={onUpdateStore}
              onLogAudit={onLogAudit}
            />
          )}
        </main>
      </div>

      <ImagePreviewModal
        open={previewState.open}
        onClose={() => setPreviewState((p) => ({ ...p, open: false }))}
        title={previewState.title}
        imageDataUrl={previewState.imageDataUrl}
        filename={previewState.filename}
        whatsappPhone={previewState.whatsappPhone}
        whatsappCaption={previewState.whatsappCaption}
      />

      <LiveTranslateModal
        open={translateOpen}
        onClose={() => setTranslateOpen(false)}
        language={language}
        lowEndFastMode={branding.lowEndFastMode}
      />

      {/* Adjust Today's Summary Counter Modal (Auto base + manual offset) */}
      {editingMetric && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="solid-panel w-full max-w-sm rounded-2xl border border-[#D4AF37]/50 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#F3D27A]">
                  {editingMetric === 'totalSale' ? t.todaysTotalSale : t.todaysBillsCount}
                </h3>
                <p className="text-[11px] text-[#CBD5E1] mt-0.5 ltr-digits">
                  {todayDisplayDate} · {language === 'ur' ? 'آٹو:' : 'Auto:'}{' '}
                  {editingMetric === 'totalSale' ? formatINR(autoSale) : autoBillCount} ·{' '}
                  {language === 'ur' ? 'فرق:' : 'Offset:'}{' '}
                  {editingMetric === 'totalSale'
                    ? saleOffset === 0
                      ? '0'
                      : formatSaleOffsetBadge(saleOffset)
                    : billCountOffset === 0
                    ? '0'
                    : formatBillOffsetBadge(billCountOffset)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMetric(null)}
                className="w-8 h-8 rounded-lg bg-[#0A1F44] border border-white/15 text-[#CBD5E1] hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action 1: Subtract / Add (+/-) */}
            <div className="rounded-xl bg-[#0A1F44] border border-white/10 p-3 space-y-2">
              <label className="block text-xs font-semibold text-[#F3D27A]">
                {language === 'ur' ? 'کم یا زیادہ کریں (+/-)' : 'Subtract / Add (+/-)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  step={editingMetric === 'billsCount' ? '1' : 'any'}
                  placeholder={editingMetric === 'totalSale' ? '500' : '1'}
                  value={adjustDeltaValue}
                  onChange={(e) => {
                    setAdjustDeltaValue(e.target.value);
                    setMetricDraftErr('');
                  }}
                  className="flex-1 min-h-[40px] rounded-lg bg-[#081938] border border-white/15 px-3 text-sm font-bold text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleApplyMetricDelta(-1)}
                  className="min-h-[40px] px-3 rounded-lg bg-rose-950/80 border border-rose-400/40 text-xs font-bold text-rose-200 hover:bg-rose-900 cursor-pointer whitespace-nowrap"
                >
                  − {language === 'ur' ? 'کم' : 'Subtract'}
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyMetricDelta(1)}
                  className="min-h-[40px] px-3 rounded-lg bg-emerald-950/80 border border-emerald-400/40 text-xs font-bold text-emerald-200 hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
                >
                  + {language === 'ur' ? 'جمع' : 'Add'}
                </button>
              </div>
            </div>

            {/* Action 2: Set Exact Target */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#CBD5E1]">
                {editingMetric === 'totalSale'
                  ? language === 'ur'
                    ? 'مطلوبہ کل فروخت (₹)'
                    : 'Set Exact Target (₹)'
                  : language === 'ur'
                  ? 'مطلوبہ بل تعداد'
                  : 'Set Exact Target Count'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step={editingMetric === 'billsCount' ? '1' : 'any'}
                  value={metricDraftValue}
                  onChange={(e) => {
                    setMetricDraftValue(e.target.value);
                    setMetricDraftErr('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveMetricOverride();
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#0A1F44] border border-[#D4AF37]/40 px-3 text-base font-bold text-white ltr-digits focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveMetricOverride}
                  className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3D27A] text-[#0A1F44] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {t.saveBtn}
                </button>
              </div>
              {metricDraftErr && (
                <p className="text-[11px] text-rose-300">{metricDraftErr}</p>
              )}
              <p className="text-[11px] text-[#CBD5E1]/80">
                {language === 'ur'
                  ? 'نئے بل بننے پر آٹو حساب خود بخود بڑھتا رہے گا۔ انفرادی بل اور گاہک کا ادھار نہیں بدلے گا۔'
                  : 'New bills added today still auto-add on top. Individual bills, Udhaar balances, and .img receipts stay unchanged.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetSingleMetricZero(editingMetric)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#0A1F44] border border-white/20 text-xs font-semibold text-white hover:border-[#D4AF37] hover:text-[#F3D27A] cursor-pointer"
                >
                  {language === 'ur' ? 'صفر کریں' : 'Set to 0'}
                </button>
                {(editingMetric === 'totalSale' ? isTotalSaleManual : isBillsCountManual) && (
                  <button
                    type="button"
                    onClick={() => handleResetMetricToAuto(editingMetric)}
                    className="min-h-[38px] px-2.5 rounded-xl border border-[#D4AF37]/40 text-xs font-semibold text-[#F3D27A] hover:border-[#D4AF37] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.resetToAuto}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEditingMetric(null)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0A1F44] border border-white/15 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {t.cancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Today's Total Sale & Bills Count Confirmation Modal */}
      {resetTodayOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="solid-panel w-full max-w-sm rounded-2xl border border-[#D4AF37]/50 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#F3D27A]">
                  {language === 'ur' ? 'آج کی فروخت اور بل ری سیٹ کریں' : "Reset Today's Sale & Bills"}
                </h3>
                <p className="text-[11px] text-[#CBD5E1] mt-0.5 ltr-digits">{todayDisplayDate}</p>
              </div>
              <button
                type="button"
                onClick={() => setResetTodayOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#0A1F44] border border-white/15 text-[#CBD5E1] hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0A1F44] border border-white/10 p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#CBD5E1]">{t.todaysTotalSale}</span>
                <span className="ltr-digits font-bold text-[#F3D27A]">
                  {formatINR(displayedTotalSaleToday)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#CBD5E1]">{t.todaysBillsCount}</span>
                <span className="ltr-digits font-bold text-white">{displayedBillsCountToday}</span>
              </div>
              <div className="pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px] text-[#CBD5E1]">
                <span>{language === 'ur' ? 'اصل آٹو حساب:' : 'Live Auto:'}</span>
                <span className="ltr-digits">
                  {formatINR(creditToday)} · {todaysBillsCount}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#CBD5E1]/85">
              {language === 'ur'
                ? 'صرف ڈیش بورڈ کی آج کی فروخت اور بل کی گنتی ری سیٹ ہوگی۔ گاہکوں کے اصل بل، ادھار کھاتہ اور .img رسیدیں محفوظ رہیں گی۔'
                : "Only today's Dashboard counters will reset. Actual customer bills, Udhaar balances, and .img receipts remain completely untouched."}
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleResetBothToZero}
                className="w-full min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3D27A] text-[#0A1F44] text-xs font-bold cursor-pointer"
              >
                {language === 'ur' ? 'دونوں صفر (0) کریں' : 'Set Sale & Bills to 0'}
              </button>
              {(isTotalSaleManual || isBillsCountManual) && (
                <button
                  type="button"
                  onClick={handleResetBothToAuto}
                  className="w-full min-h-[40px] px-4 rounded-xl bg-[#13387A] border border-[#D4AF37]/45 text-[#F3D27A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#19479A] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{language === 'ur' ? 'اصل آٹو حساب واپس لائیں' : 'Restore Live Auto Values'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setResetTodayOpen(false)}
                className="w-full min-h-[38px] px-4 rounded-xl bg-[#0A1F44] border border-white/15 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {t.cancelBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Mobile Bottom Navigation Bar (1-tap Home from every screen) */}
      <nav className="glass-surface fixed bottom-0 left-0 right-0 z-30 lg:hidden border-t border-[#D4AF37]/35">
        <div className="grid grid-cols-5 h-16">
          {[
            { id: 'overview' as AdminTabId, label: t.homeBtn, Icon: Home },
            { id: 'newbill' as AdminTabId, label: t.newBillTitle, Icon: Receipt },
            { id: 'approvals' as AdminTabId, label: language === 'ur' ? 'نئے' : 'New', Icon: UserPlus },
            { id: 'billing' as AdminTabId, label: language === 'ur' ? 'ادھار' : 'Udhaar', Icon: BookOpen },
            { id: 'payments' as AdminTabId, label: language === 'ur' ? 'وصولی' : 'Pay', Icon: Wallet },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer ${
                  active ? 'text-[#F3D27A]' : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-[64px]">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
