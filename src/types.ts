export type Language = 'en' | 'ur';
export type RuntimeSurface = 'web' | 'apk';

export type CustomerStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'BLOCKED';
export type CustomerPatternTag = 'Regular' | 'Slow' | 'New';
export type BillUnit = 'Piece' | 'Metre' | 'Box' | 'Kg' | 'Packet' | 'Roll';
export type DispatchMode = 'SEND_NOW' | 'EVENING_BATCH';
export type BillStatus = 'ACTIVE' | 'SETTLED';
export type BillPaymentMode = 'Cash' | 'Scanner' | 'Udhaar';
export type PaymentMethod = 'Cash' | 'Scanner' | 'Bank' | 'UPI';
export type ProofStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ComplaintStatus = 'Open' | 'Resolved';

export interface BrandingConfig {
  shopName: string;
  tagline: string;
  logoDataUrl: string;
  bannerDataUrl: string;
  scannerDataUrl: string;
  scannerLocked: boolean;
  scannerVaultKey: 'ACTIVE_FIXED_SCANNER';
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  primaryPhone: string;
  secondaryPhone: string;
  shopOpen: boolean;
  websiteUrl: string;
  apkDownloadUrl: string;
  lowEndFastMode: boolean;
  requireEditReason: boolean;
  apkPin: string;
}

export interface ModuleToggles {
  eveningAutomation: boolean;
  proofVault: boolean;
  vipClearCards?: boolean;
  occasionWishes: boolean;
  incomingGoods: boolean;
  sundayReviews: boolean;
  complaintBot: boolean;
  aiTriage: boolean;
  aiTranslation: boolean;
  aiTts: boolean;
  aiIntelligence: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  passwordHash: string; // simple local salt hash for APK customer portal demo
  patternTag: CustomerPatternTag;
  profilePhotoUrl?: string;
  status: CustomerStatus;
  createdAt: string;
  lastActiveAt: string;
  addressNote?: string;
  manualBalanceDelta?: number;
}

export interface BillItem {
  id: string;
  name: string;
  unit: BillUnit;
  qty: number;
  rate: number;
  noteTag?: string;
}

export interface Bill {
  id: string;
  customerId: string;
  items: BillItem[];
  previousBalance: number;
  grandTotal: number;
  dispatchMode: DispatchMode;
  eveningDispatched: boolean;
  status: BillStatus;
  paymentMode?: BillPaymentMode;
  paidAmount?: number;
  udhaarRemaining?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  customerId: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
  countInTodayCollection?: boolean;
  isManualAdjustment?: boolean;
  createdAt: string;
}

export interface PaymentProof {
  id: string;
  customerId: string;
  imageDataUrl: string;
  amountClaimed?: number;
  note?: string;
  status: ProofStatus;
  createdAt: string;
}

export interface IncomingGood {
  id: string;
  supplierName: string;
  challanRef: string;
  itemsSummary: string;
  totalAmount: number;
  note?: string;
  receivedAt: string;
}

export interface SundayReview {
  id: string;
  customerId: string;
  stars: number; // 1..5
  comment?: string;
  voiceNoteUrl?: string;
  createdAt: string;
}

export interface ComplaintSlip {
  id: string;
  customerId: string;
  summary: string;
  transcript: string;
  status: ComplaintStatus;
  routePhone?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorRole: 'admin' | 'customer' | 'system';
  action: string;
  entityId: string;
  reason?: string;
  beforeSummary?: string;
  afterSummary?: string;
  timestamp: string;
}

export interface TriageAnswer {
  type: 'noul' | 'choice' | 'score';
  noul?: number;
  choice?: string;
  score?: number;
  confidence?: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

export interface TriageResult {
  queueType: 'approval' | 'proof' | 'complaint';
  answers: Record<string, TriageAnswer>;
  model: string;
  evaluatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  slipCreatedId?: string;
  routePhone?: string;
}

export interface DashboardDayAdjustment {
  saleOffset: number;
  billCountOffset: number;
  updatedAt?: string;
}

export interface DashboardDayOverride {
  billsCount?: number;
  totalSale?: number;
  updatedAt: string;
}

export interface YearlySaleEntry {
  id: string;
  billId: string;
  date: string; // ISO
  year: number;
  amount: number;
  method: 'Cash' | 'Scanner';
  itemsSummary: string;
}

export interface YearlyCustomer {
  id: string;
  name: string;
  phone: string;
  addressNote?: string;
  sales: YearlySaleEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface LedgerStore {
  version: number;
  branding: BrandingConfig;
  modules: ModuleToggles;
  customers: Customer[];
  yearlyCustomers?: YearlyCustomer[];
  bills: Bill[];
  payments: Payment[];
  paymentProofs: PaymentProof[];
  incomingGoods: IncomingGood[];
  sundayReviews: SundayReview[];
  complaints: ComplaintSlip[];
  auditLogs: AuditLog[];
  triageCache: Record<string, TriageResult>;
  dashboardAdjustment?: Record<string, DashboardDayAdjustment>;
  dashboardOverrides?: Record<string, DashboardDayOverride>;
  lastSyncedAt: string;
}

export type AdminTabId =
  | 'overview'
  | 'newbill'
  | 'approvals'
  | 'billing'
  | 'yearly'
  | 'payments'
  | 'evening'
  | 'reminders'
  | 'incoming'
  | 'complaints'
  | 'settings';
