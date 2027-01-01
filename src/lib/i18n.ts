import { Language } from '../types';

export interface Dictionary {
  myBill: string;
  pendingBalance: string;
  totalBill: string;
  previousBalance: string;
  todaysBill: string;
  paidReceived: string;
  sendScreenshot: string;
  voiceComplaint: string;
  waitingApproval: string;
  enquiryWhatsApp: string;
  callShop: string;
  sundayReview: string;
  addPayment: string;
  viewBill: string;
  shopOpen: string;
  shopClosed: string;
  listenToBill: string;
  hisaabClear: string;
  adminOnlyTitle: string;
  adminOnlyMessage: string;
  downloadApk: string;
  sideloadNote: string;
  loginTitle: string;
  loginSubtitle: string;
  userIdLabel: string;
  passwordLabel: string;
  signInBtn: string;
  newCustomerSignup: string;
  alreadyCustomer: string;
  customerNameLabel: string;
  phoneLabel: string;
  createAccountBtn: string;
  pinLockTitle: string;
  pinLockSubtitle: string;
  offlineNotice: string;
  fastModeNotice: string;
  noBillsYet: string;
  payViaScanner: string;
  bankDetails: string;
  askBot: string;
  stopListening: string;
  liveTranslate: string;
  logout: string;
  customerApkHint: string;
  billDetails: string;
  itemName: string;
  qty: string;
  rate: string;
  amount: string;
  recordVoice: string;
  stopVoice: string;
  submitReview: string;
  uploadProof: string;
  proofSubmitted: string;
  settledVipMsg: string;
  newCustomerBtn: string;
  newBillBtn: string;
  udhaarPortal: string;
  newCustomersTab: string;
  newBillTitle: string;
  addToBillTitle: string;
  customerDetails: string;
  saveAsNewCustomer: string;
  addressNote: string;
  billDate: string;
  dispatchMode: string;
  sendNow: string;
  eveningBatch: string;
  unitLabel: string;
  addItemBtn: string;
  deleteItemBtn: string;
  activeBillItems: string;
  carryForward: string;
  grandTotal: string;
  generateShareImg: string;
  saveEveningBatch: string;
  moveToUdhaar: string;
  registerNewCustomer: string;
  navOverview: string;
  navPayments: string;
  navVip: string;
  navEvening: string;
  navReminders: string;
  navIncoming: string;
  navComplaints: string;
  navSettings: string;
  noNewCustomers: string;
  noUdhaarCustomers: string;
  searchUdhaarPlaceholder: string;
  navDashboard: string;
  udhaarCustomersTab: string;
  yearlyCustomersTab: string;
  eveningAutomationTab: string;
  creditVsCash: string;
  openComplaintsLabel: string;
  pendingApprovalsLabel: string;
  pendingProofsLabel: string;
  tileNewBillDesc: string;
  tileNewCustomersDesc: string;
  tileUdhaarDesc: string;
  tileYearlyDesc: string;
  tilePaymentsDesc: string;
  tileEveningDesc: string;
  tileVipDesc: string;
  tileRemindersDesc: string;
  tileIncomingDesc: string;
  tileComplaintsDesc: string;
  tileSettingsDesc: string;
  homeBtn: string;
  removeCustomerBtn: string;
  removeCustomerTitle: string;
  removeCustomerWarn: string;
  removeCustomerSafeNote: string;
  confirmRemoveBtn: string;
  todaySummaryTitle: string;
  todaysBillsCount: string;
  todaysCreditTotal: string;
  todaysCashOnline: string;
  todaysPendingProofs: string;
  todaysComplaintsLabel: string;
  todaysApprovalsLabel: string;
  paymentModeLabel: string;
  payCashLabel: string;
  payScannerLabel: string;
  payUdhaarLabel: string;
  paidNowLabel: string;
  remainingUdhaarLabel: string;
  newTotalPendingLabel: string;
  todaysTotalSale: string;
  manualBadge: string;
  resetToAuto: string;
  saveBtn: string;
  cancelBtn: string;
}

export const DICT: Record<Language, Dictionary> = {
  en: {
    myBill: 'My Bill',
    pendingBalance: 'Pending Balance',
    totalBill: 'Total Bill',
    previousBalance: 'Previous Balance',
    todaysBill: "Today's Bill",
    paidReceived: 'Paid / Received',
    sendScreenshot: 'Send Screenshot',
    voiceComplaint: 'Voice Complaint',
    waitingApproval: 'Waiting for Approval',
    enquiryWhatsApp: 'Enquiry on WhatsApp',
    callShop: 'Call Shop',
    sundayReview: 'Sunday Review (5 Stars)',
    addPayment: 'Add Payment',
    viewBill: 'View Bill',
    shopOpen: 'Shop Open',
    shopClosed: 'Shop Closed',
    listenToBill: 'Listen to Bill',
    hisaabClear: 'Hisaab Clear',
    adminOnlyTitle: 'Admin Portal Only',
    adminOnlyMessage:
      'This website is strictly for shop Admin management. Customers please use the official Android APK app to view your Mera Hisaab ledger.',
    downloadApk: 'Download Free Android APK',
    sideloadNote: 'Android warning aaye to More details -> Install anyway',
    loginTitle: 'Ledger Sign In',
    loginSubtitle: 'Enter your registered ID or phone and password to continue.',
    userIdLabel: 'Phone / ID',
    passwordLabel: 'Password',
    signInBtn: 'Sign In',
    newCustomerSignup: 'New Customer? Sign Up',
    alreadyCustomer: 'Already registered? Sign In',
    customerNameLabel: 'Full Name',
    phoneLabel: 'Mobile Number (10 digits)',
    createAccountBtn: 'Request Account Approval',
    pinLockTitle: 'Passcode Lock',
    pinLockSubtitle: 'Enter your 4-digit PIN to open Mera Hisaab.',
    offlineNotice: 'Offline cached view. Connect to internet to reload fresh ledger updates.',
    fastModeNotice: 'Low-End Fast Mode active: heavy AI helpers are paused for smooth speed.',
    noBillsYet: 'No bills recorded yet.',
    payViaScanner: 'Pay via Fixed Scanner',
    bankDetails: 'Bank Details',
    askBot: 'Ask Help Bot',
    stopListening: 'Stop',
    liveTranslate: 'Live Translate',
    logout: 'Sign Out',
    customerApkHint: 'Customer? Get the Android APK',
    billDetails: 'Bill Details',
    itemName: 'Item',
    qty: 'Qty',
    rate: 'Rate',
    amount: 'Amount',
    recordVoice: 'Record Voice Note',
    stopVoice: 'Stop Recording',
    submitReview: 'Save Sunday Review',
    uploadProof: 'Upload Payment Screenshot',
    proofSubmitted: 'Screenshot submitted for shop verification.',
    settledVipMsg: 'Your account balance is ₹0. Thank you for trusting us.',
    newCustomerBtn: '+ New Customer',
    newBillBtn: '+ New Bill',
    udhaarPortal: 'Udhaar Portal',
    newCustomersTab: 'New Customers',
    newBillTitle: 'New Bill',
    addToBillTitle: 'Add to Bill',
    customerDetails: 'Customer Details',
    saveAsNewCustomer: 'Save as New Customer',
    addressNote: 'Address / Note (optional)',
    billDate: 'Bill Date',
    dispatchMode: 'Dispatch Mode',
    sendNow: 'Send Now',
    eveningBatch: 'Evening Batch',
    unitLabel: 'Unit',
    addItemBtn: 'Add to Bill',
    deleteItemBtn: 'Delete Item',
    activeBillItems: 'Active Bill Items',
    carryForward: 'Carry-Forward Pending',
    grandTotal: 'Grand Total',
    generateShareImg: 'Generate & Share .img Receipt',
    saveEveningBatch: 'Save to Evening Batch',
    moveToUdhaar: 'Move to Udhaar Portal',
    registerNewCustomer: 'Register New Customer',
    navOverview: 'New Bill',
    navPayments: 'Payments & Proofs',
    navVip: 'VIP Hisaab Clear',
    navEvening: 'Evening Hub',
    navReminders: 'Reminders & Wishes',
    navIncoming: 'Maal Aaya (Suppliers)',
    navComplaints: 'Complaints & Reviews',
    navSettings: 'Branding & Settings',
    noNewCustomers: 'No new or pending customers right now.',
    noUdhaarCustomers: 'No active Udhaar customers yet. Save or approve a customer to start.',
    searchUdhaarPlaceholder: 'Search Udhaar customer by name or phone...',
    navDashboard: 'Dashboard',
    udhaarCustomersTab: 'Udhaar Customers',
    yearlyCustomersTab: 'Yearly Customers',
    eveningAutomationTab: 'Evening Automation',
    creditVsCash: 'Credit vs Cash/Online',
    openComplaintsLabel: 'Open Complaints',
    pendingApprovalsLabel: 'Pending Approvals',
    pendingProofsLabel: 'Pending Proofs',
    tileNewBillDesc: 'Customer autocomplete + Add to Bill items & .img receipt',
    tileNewCustomersDesc: 'First-time & pending signups kept separate',
    tileUdhaarDesc: 'Balances, bill history, proofs & deep links',
    tileYearlyDesc: 'Full-year Cash / Scanner sales list separate from Udhaar',
    tilePaymentsDesc: 'Record cash/online, glitch override & proof vault',
    tileEveningDesc: '1-tap owner report & queued .img summaries',
    tileVipDesc: 'Luxury ₹0 settled cards ready for WhatsApp',
    tileRemindersDesc: 'Sunday reminders, month-end & festive wishes',
    tileIncomingDesc: 'Supplier challans isolated from customer sales',
    tileComplaintsDesc: 'Complaint slips, voice reviews & routing',
    tileSettingsDesc: 'Logo, bank details, locked scanner & PIN',
    homeBtn: 'Home',
    removeCustomerBtn: 'Remove',
    removeCustomerTitle: 'Remove Customer',
    removeCustomerWarn: 'Warning: This customer has a non-zero pending balance. Please confirm before removing their account from the Udhaar ledger.',
    removeCustomerSafeNote: 'This customer has a ₹0 settled balance and will be removed from the active ledger.',
    confirmRemoveBtn: 'Yes, Remove Customer',
    todaySummaryTitle: "Today's Summary",
    todaysBillsCount: "Today's Bills",
    todaysCreditTotal: "Today's Credit",
    todaysCashOnline: "Cash / Online Today",
    todaysPendingProofs: "Pending Proofs Today",
    todaysComplaintsLabel: "Complaints Today",
    todaysApprovalsLabel: "Approvals Today",
    paymentModeLabel: 'Payment Mode',
    payCashLabel: 'Cash',
    payScannerLabel: 'Scanner',
    payUdhaarLabel: 'Udhaar',
    paidNowLabel: 'Paid Amount',
    remainingUdhaarLabel: 'Remaining to Udhaar',
    newTotalPendingLabel: 'Total Pending Balance',
    todaysTotalSale: "Today's Total Sale",
    manualBadge: 'Manual',
    resetToAuto: 'Reset to Auto',
    saveBtn: 'Save',
    cancelBtn: 'Cancel',
  },
  ur: {
    myBill: 'میرا بل',
    pendingBalance: 'باقی پیسے',
    totalBill: 'کل بل',
    previousBalance: 'پچھلا باقی',
    todaysBill: 'آج کا بل',
    paidReceived: 'جمع ہوئے',
    sendScreenshot: 'اسکرین شاٹ بھیجیں',
    voiceComplaint: 'بول کر شکایت کریں',
    waitingApproval: 'دکان کی منظوری کا انتظار',
    enquiryWhatsApp: 'واٹس ایپ پر پوچھیں',
    callShop: 'فون کریں',
    sundayReview: 'اتوار کی رائے (5 ستارے)',
    addPayment: 'پیسے جوڑیں',
    viewBill: 'بل دیکھیں',
    shopOpen: 'دکان کھلی ہے',
    shopClosed: 'دکان بند ہے',
    listenToBill: 'بل سنیں',
    hisaabClear: 'حساب کلیئر',
    adminOnlyTitle: 'صرف ایڈمن پورٹل',
    adminOnlyMessage:
      'یہ ویب سائٹ صرف دکان کے ایڈمن کے لیے ہے۔ کسٹمر حضرات اپنا میرا حساب دیکھنے کے لیے اینڈرائیڈ ایپ (APK) استعمال کریں۔',
    downloadApk: 'مفت اینڈرائیڈ APK ڈاؤن لوڈ کریں',
    sideloadNote: 'Android warning aaye to More details -> Install anyway',
    loginTitle: 'کھاتہ لاگ ان',
    loginSubtitle: 'جاری رکھنے کے لیے اپنا فون نمبر / آئی ڈی اور پاس ورڈ لکھیں۔',
    userIdLabel: 'فون نمبر / آئی ڈی',
    passwordLabel: 'پاس ورڈ',
    signInBtn: 'لاگ ان کریں',
    newCustomerSignup: 'نئے کسٹمر؟ اکاؤنٹ بنائیں',
    alreadyCustomer: 'پہلے سے اکاؤنٹ ہے؟ لاگ ان کریں',
    customerNameLabel: 'پورا نام',
    phoneLabel: 'موبائل نمبر (10 ہندسے)',
    createAccountBtn: 'منظوری کے لیے بھیجیں',
    pinLockTitle: '4 ہندسوں کا پن کوڈ',
    pinLockSubtitle: 'میرا حساب کھولنے کے لیے اپنا 4 ہندسوں کا کوڈ لگائیں۔',
    offlineNotice: 'آف لائن محفوظ ریکارڈ دکھایا جا رہا ہے۔ نیا حساب دیکھنے کے لیے انٹرنیٹ آن کریں۔',
    fastModeNotice: 'فاسٹ موڈ چالو ہے: فون کو تیز رکھنے کے لیے اے آئی مدد رکی ہوئی ہے۔',
    noBillsYet: 'ابھی کوئی بل نہیں بنا ہے۔',
    payViaScanner: 'اسکینر سے ادائیگی کریں',
    bankDetails: 'بینک تفصیل',
    askBot: 'مددگار سے پوچھیں',
    stopListening: 'رکیں',
    liveTranslate: 'لائیو ترجمہ',
    logout: 'باہر نکلیں',
    customerApkHint: 'کسٹمر ہیں؟ اینڈرائیڈ ایپ لیں',
    billDetails: 'بل کی تفصیل',
    itemName: 'سامان',
    qty: 'تعداد',
    rate: 'ریٹ',
    amount: 'رقم',
    recordVoice: 'آواز ریکارڈ کریں',
    stopVoice: 'ریکارڈنگ بند کریں',
    submitReview: 'اتوار کی رائے بھیجیں',
    uploadProof: 'پیمنٹ کا اسکرین شاٹ اپلوڈ کریں',
    proofSubmitted: 'اسکرین شاٹ جانچ کے لیے دکان کو بھیج دیا گیا ہے۔',
    settledVipMsg: 'آپ کا حساب ₹0 کلیئر ہے۔ اعتماد کا شکریہ۔',
    newCustomerBtn: '+ نیا گاہک',
    newBillBtn: '+ نیا بل',
    udhaarPortal: 'ادھار کھاتہ',
    newCustomersTab: 'نئے گاہک',
    newBillTitle: 'نیا بل',
    addToBillTitle: 'بل میں سامان ڈالیں',
    customerDetails: 'گاہک کی تفصیل',
    saveAsNewCustomer: 'نیا گاہک محفوظ کریں',
    addressNote: 'پتہ / نوٹ (اختیاری)',
    billDate: 'بل کی تاریخ',
    dispatchMode: 'بھیجنے کا طریقہ',
    sendNow: 'ابھی بھیجیں',
    eveningBatch: 'شام کا بیچ',
    unitLabel: 'اکائی',
    addItemBtn: 'بل میں شامل کریں',
    deleteItemBtn: 'سامان ہٹائیں',
    activeBillItems: 'بل کا سامان',
    carryForward: 'پچھلا باقی ادھار',
    grandTotal: 'کل رقم',
    generateShareImg: '.img رسید بنائیں اور شیئر کریں',
    saveEveningBatch: 'شام کے بیچ میں محفوظ کریں',
    moveToUdhaar: 'ادھار کھاتہ میں بھیجیں',
    registerNewCustomer: 'نیا گاہک درج کریں',
    navOverview: 'نیا بل',
    navPayments: 'وصولی اور اسکرین شاٹ',
    navVip: 'VIP حساب کلیئر',
    navEvening: 'شام کا ہب',
    navReminders: 'یاد دہانی اور مبارکباد',
    navIncoming: 'مال آیا (سپلائرز)',
    navComplaints: 'شکایت اور رائے',
    navSettings: 'برانڈنگ اور سیٹنگز',
    noNewCustomers: 'ابھی کوئی نیا یا منظوری والا گاہک نہیں ہے۔',
    noUdhaarCustomers: 'ابھی کوئی ادھار گاہک موجود نہیں ہے۔ نیا گاہک محفوظ یا منظور کریں۔',
    searchUdhaarPlaceholder: 'ادھار گاہک کا نام یا فون نمبر تلاش کریں...',
    navDashboard: 'ڈیش بورڈ',
    udhaarCustomersTab: 'ادھار گاہک',
    yearlyCustomersTab: 'سال بھر کے گاہک',
    eveningAutomationTab: 'شام کی آٹومیشن',
    creditVsCash: 'ادھار بمقابلہ نقد/آن لائن',
    openComplaintsLabel: 'کھلی شکایات',
    pendingApprovalsLabel: 'منظوری باقی',
    pendingProofsLabel: 'اسکرین شاٹ باقی',
    tileNewBillDesc: 'گاہک آٹو تلاش + سامان شامل کریں اور .img رسید',
    tileNewCustomersDesc: 'نئے اور منظوری والے گاہک الگ رکھے گئے ہیں',
    tileUdhaarDesc: 'بقایا، بل ہسٹری اور ادائیگی اسکرین شاٹ',
    tileYearlyDesc: 'سال بھر کے نقد / اسکینر گاہک ادھار سے الگ',
    tilePaymentsDesc: 'نقد/آن لائن وصولی اور پروف والٹ',
    tileEveningDesc: 'شام کی مالک رپورٹ اور بیچ رسیدیں',
    tileVipDesc: '₹0 کلیئر VIP کارڈ واٹس ایپ کے لیے',
    tileRemindersDesc: 'اتوار یاد دہانی اور تہوار مبارکباد',
    tileIncomingDesc: 'سپلائر چالان فروخت سے الگ',
    tileComplaintsDesc: 'شکایت پرچی اور گاہک کی رائے',
    tileSettingsDesc: 'لوگو، بینک تفصیل، اسکینر لاک اور پن',
    homeBtn: 'ہوم',
    removeCustomerBtn: 'ختم کریں',
    removeCustomerTitle: 'گاہک ختم کریں',
    removeCustomerWarn: 'خبردار: اس گاہک کا باقی ادھار ابھی صفر نہیں ہے۔ براہ کرم تصدیق کر کے ختم کریں۔',
    removeCustomerSafeNote: 'اس گاہک کا حساب ₹0 کلیئر ہے۔ تصدیق پر یہ ادھار کھاتہ سے ختم ہو جائے گا۔',
    confirmRemoveBtn: 'ہاں، گاہک ختم کریں',
    todaySummaryTitle: 'آج کا خلاصہ',
    todaysBillsCount: 'آج کے بل',
    todaysCreditTotal: 'آج کا ادھار',
    todaysCashOnline: 'آج کی نقد / آن لائن وصولی',
    todaysPendingProofs: 'آج کے باقی اسکرین شاٹ',
    todaysComplaintsLabel: 'آج کی شکایات',
    todaysApprovalsLabel: 'آج کی منظوری',
    paymentModeLabel: 'ادائیگی کا طریقہ',
    payCashLabel: 'نقد / Cash',
    payScannerLabel: 'اسکینر / Scanner',
    payUdhaarLabel: 'ادھار / Udhaar',
    paidNowLabel: 'ابھی ادا ہوئے',
    remainingUdhaarLabel: 'باقی ادھار میں',
    newTotalPendingLabel: 'کل باقی ادھار',
    todaysTotalSale: 'آج کی کل فروخت',
    manualBadge: 'مینوئل',
    resetToAuto: 'آٹو پر واپس',
    saveBtn: 'محفوظ کریں',
    cancelBtn: 'منسوخ',
  },
};

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatDateShort(iso: string): string {
  try {
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleString('en-US', { month: 'short' });
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return iso.slice(0, 10);
  }
}

export function buildWhatsAppPhoneLink(phone: string): string {
  const clean = phone.replace(/\D/g, '');
  const full = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${full}`;
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const clean = phone.replace(/\D/g, '');
  const full = clean.length === 10 ? `91${clean}` : clean;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function buildTelLink(phone: string): string {
  const clean = phone.replace(/\D/g, '');
  return `tel:${clean}`;
}
