import QRCode from 'qrcode';
import {
  AuditLog,
  Bill,
  BrandingConfig,
  LedgerStore,
  ModuleToggles,
  Payment,
  YearlyCustomer,
  YearlySaleEntry,
} from '../types';
import { DEFAULT_BANNER_IMAGE_URL, DEFAULT_BRAND_LOGO_DATA_URL } from '../assets/brandLogo';

const STORAGE_KEY = 'bismillah_traders_ledger_v2';
const CACHE_KEY = 'bismillah_traders_offline_cache_v2';
const STORE_VERSION = 2;

export interface LedgerStorageAdapter {
  load(): LedgerStore;
  save(store: LedgerStore): void;
  clearAndReset(): LedgerStore;
  exportJson(store: LedgerStore): string;
  exportCustomersCsv(store: LedgerStore): string;
  exportBillsCsv(store: LedgerStore): string;
  exportPaymentsCsv(store: LedgerStore): string;
}

export function hashLocalPassword(raw: string): string {
  // Deterministic lightweight hash for local APK customer login demo
  let hash = 5381;
  const input = `bt:${raw}`;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return `h_${(hash >>> 0).toString(16)}`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function buildPlaceholderScannerSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" width="260" height="260">
    <rect width="260" height="260" fill="#FFFFFF" rx="16"/>
    <rect x="14" y="14" width="232" height="232" fill="none" stroke="#0A1F44" stroke-width="2" stroke-dasharray="6 6" rx="10"/>
    <g fill="#0A1F44">
      <rect x="34" y="34" width="54" height="54" rx="4"/><rect x="42" y="42" width="38" height="38" fill="#FFF" rx="2"/><rect x="50" y="50" width="22" height="22" rx="1"/>
      <rect x="172" y="34" width="54" height="54" rx="4"/><rect x="180" y="42" width="38" height="38" fill="#FFF" rx="2"/><rect x="188" y="50" width="22" height="22" rx="1"/>
      <rect x="34" y="172" width="54" height="54" rx="4"/><rect x="42" y="180" width="38" height="38" fill="#FFF" rx="2"/><rect x="50" y="188" width="22" height="22" rx="1"/>
      <rect x="108" y="38" width="12" height="12"/><rect x="132" y="38" width="12" height="12"/><rect x="108" y="62" width="24" height="12"/>
      <rect x="144" y="62" width="12" height="24"/><rect x="38" y="108" width="24" height="12"/><rect x="74" y="108" width="12" height="24"/>
      <rect x="108" y="108" width="44" height="44" fill="#D4AF37" rx="6"/>
      <text x="130" y="135" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="16" fill="#0A1F44">BT</text>
      <rect x="172" y="108" width="12" height="24"/><rect x="196" y="108" width="28" height="12"/><rect x="108" y="172" width="24" height="12"/>
      <rect x="144" y="172" width="12" height="24"/><rect x="172" y="172" width="24" height="24"/><rect x="208" y="184" width="18" height="42"/>
      <rect x="108" y="204" width="36" height="12"/><rect x="160" y="208" width="28" height="12"/>
    </g>
    <text x="130" y="242" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="700" fill="#0A1F44">ACTIVE_FIXED_SCANNER • PLACEHOLDER</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export async function generateRealQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    color: { dark: '#0A1F44', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
  });
}

export function createDefaultBranding(): BrandingConfig {
  return {
    shopName: 'Bismillah Traders',
    tagline: 'The Name Behind Every Perfect Detail.',
    logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
    bannerDataUrl: DEFAULT_BANNER_IMAGE_URL,
    scannerDataUrl: buildPlaceholderScannerSvg(),
    scannerLocked: true,
    scannerVaultKey: 'ACTIVE_FIXED_SCANNER',
    bankName: 'J&K Bank',
    accountNumber: '0256010100002634',
    ifscCode: 'JAKA0QAMMAR',
    primaryPhone: '8899203177',
    secondaryPhone: '9086116055',
    shopOpen: true,
    websiteUrl: 'https://bismillahtraders.example',
    apkDownloadUrl: 'https://bismillahtraders.example/downloads/bismillah-traders-customer.apk',
    lowEndFastMode: false,
    requireEditReason: false,
    apkPin: '1234',
  };
}

export function createDefaultModules(): ModuleToggles {
  return {
    eveningAutomation: true,
    proofVault: true,
    vipClearCards: true,
    occasionWishes: true,
    incomingGoods: true,
    sundayReviews: true,
    complaintBot: true,
    aiTriage: true,
    aiTranslation: true,
    aiTts: true,
    aiIntelligence: true,
  };
}

export function createSeedStore(): LedgerStore {
  const nowIso = new Date().toISOString();

  const auditLogs: AuditLog[] = [
    {
      id: 'aud-init',
      actorRole: 'system',
      action: 'Ledger initialized clean with J&K Bank defaults and ACTIVE_FIXED_SCANNER slot',
      entityId: 'system',
      timestamp: nowIso,
    },
  ];

  return {
    version: STORE_VERSION,
    branding: createDefaultBranding(),
    modules: createDefaultModules(),
    customers: [],
    yearlyCustomers: [],
    bills: [],
    payments: [],
    paymentProofs: [],
    incomingGoods: [],
    sundayReviews: [],
    complaints: [],
    auditLogs,
    triageCache: {},
    dashboardAdjustment: {},
    dashboardOverrides: {},
    lastSyncedAt: nowIso,
  };
}

export function upsertYearlyCustomerSale(
  list: YearlyCustomer[],
  params: {
    name: string;
    phone: string;
    addressNote?: string;
    entry: YearlySaleEntry;
  }
): YearlyCustomer[] {
  const cleanPhone = params.phone.replace(/\D/g, '');
  const nowIso = new Date().toISOString();
  const idx = list.findIndex((y) => y.phone.replace(/\D/g, '') === cleanPhone);
  if (idx !== -1) {
    return list.map((y, i) => {
      if (i !== idx) return y;
      // Avoid duplicate entry for the exact same billId if updated
      const filteredSales = y.sales.filter((s) => s.billId !== params.entry.billId);
      return {
        ...y,
        name: params.name.trim() || y.name,
        addressNote: params.addressNote?.trim() || y.addressNote,
        sales: [params.entry, ...filteredSales],
        updatedAt: nowIso,
      };
    });
  }
  const created: YearlyCustomer = {
    id: generateId('yr'),
    name: params.name.trim(),
    phone: cleanPhone,
    addressNote: params.addressNote?.trim() || undefined,
    sales: [params.entry],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return [created, ...list];
}

export function exportYearlyCustomersCsv(
  yearlyCustomers: YearlyCustomer[],
  year: number
): string {
  const header = [
    'Customer Name',
    'Phone',
    'Year',
    'Total Paid (INR)',
    'Cash Paid (INR)',
    'Scanner Paid (INR)',
    'Bills Count',
    'Last Visit Date',
  ];
  const rows = yearlyCustomers
    .map((c) => {
      const yearSales = c.sales
        .filter((s) => s.year === year)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (yearSales.length === 0) return null;
      const cashPaid = yearSales
        .filter((s) => s.method === 'Cash')
        .reduce((sum, s) => sum + s.amount, 0);
      const scannerPaid = yearSales
        .filter((s) => s.method === 'Scanner')
        .reduce((sum, s) => sum + s.amount, 0);
      const totalPaid = cashPaid + scannerPaid;
      const lastVisit = yearSales[0]?.date.slice(0, 10) || '';
      return [
        c.name,
        c.phone,
        year,
        totalPaid,
        cashPaid,
        scannerPaid,
        yearSales.length,
        lastVisit,
      ]
        .map(escapeCsvCell)
        .join(',');
    })
    .filter((r): r is string => Boolean(r));
  return [header.join(','), ...rows].join('\n');
}

export function computeCustomerBalance(
  customerId: string,
  bills: Bill[],
  payments: Payment[],
  manualBalanceDelta = 0
): {
  totalBilled: number;
  totalPaid: number;
  pendingBalance: number;
  latestBill: Bill | null;
} {
  const customerBills = bills
    .filter((b) => b.customerId === customerId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const totalBilled = customerBills.reduce(
    (sum, b) => sum + b.items.reduce((s, it) => s + it.qty * it.rate, 0),
    0
  );
  const totalPaid = payments
    .filter((p) => p.customerId === customerId)
    .reduce((sum, p) => sum + p.amount, 0);

  return {
    totalBilled,
    totalPaid,
    pendingBalance: Math.max(0, totalBilled - totalPaid + manualBalanceDelta),
    latestBill: customerBills[0] || null,
  };
}

export function computeBillSubtotal(items: Bill['items']): number {
  return items.reduce((sum, item) => sum + item.qty * item.rate, 0);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const localStorageAdapter: LedgerStorageAdapter = {
  load(): LedgerStore {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LedgerStore;
        if (parsed && parsed.branding && Array.isArray(parsed.customers)) {
          return {
            ...createSeedStore(),
            ...parsed,
            branding: {
              ...createDefaultBranding(),
              ...parsed.branding,
              scannerVaultKey: 'ACTIVE_FIXED_SCANNER',
            },
            modules: {
              ...createDefaultModules(),
              ...(parsed.modules || {}),
            },
          };
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    const seed = createSeedStore();
    this.save(seed);
    return seed;
  },

  save(store: LedgerStore): void {
    const stamped = { ...store, lastSyncedAt: new Date().toISOString() };
    try {
      const json = JSON.stringify(stamped);
      localStorage.setItem(STORAGE_KEY, json);
      localStorage.setItem(CACHE_KEY, json);
    } catch {
      // Handle quota gracefully (e.g. if user uploaded oversized images)
    }
  },

  clearAndReset(): LedgerStore {
    const seed = createSeedStore();
    this.save(seed);
    return seed;
  },

  exportJson(store: LedgerStore): string {
    return JSON.stringify(store, null, 2);
  },

  exportCustomersCsv(store: LedgerStore): string {
    const header = ['Customer ID', 'Name', 'Phone', 'Tag', 'Status', 'Total Billed (INR)', 'Total Paid (INR)', 'Pending Balance (INR)', 'Created At'];
    const rows = store.customers.map((c) => {
      const calc = computeCustomerBalance(c.id, store.bills, store.payments, c.manualBalanceDelta || 0);
      return [c.id, c.name, c.phone, c.patternTag, c.status, calc.totalBilled, calc.totalPaid, calc.pendingBalance, c.createdAt].map(escapeCsvCell).join(',');
    });
    return [header.join(','), ...rows].join('\n');
  },

  exportBillsCsv(store: LedgerStore): string {
    const header = ['Bill ID', 'Customer Name', 'Phone', 'Items Count', 'Items Subtotal (INR)', 'Previous Balance (INR)', 'Grand Total (INR)', 'Dispatch Mode', 'Status', 'Created At'];
    const rows = store.bills.map((b) => {
      const cust = store.customers.find((c) => c.id === b.customerId);
      const sub = computeBillSubtotal(b.items);
      return [b.id, cust?.name || b.customerId, cust?.phone || '', b.items.length, sub, b.previousBalance, b.grandTotal, b.dispatchMode, b.status, b.createdAt].map(escapeCsvCell).join(',');
    });
    return [header.join(','), ...rows].join('\n');
  },

  exportPaymentsCsv(store: LedgerStore): string {
    const header = ['Payment ID', 'Customer Name', 'Amount (INR)', 'Method', 'Note', 'Date'];
    const rows = store.payments.map((p) => {
      const cust = store.customers.find((c) => c.id === p.customerId);
      return [p.id, cust?.name || p.customerId, p.amount, p.method, p.note || '', p.createdAt].map(escapeCsvCell).join(',');
    });
    return [header.join(','), ...rows].join('\n');
  },
};
