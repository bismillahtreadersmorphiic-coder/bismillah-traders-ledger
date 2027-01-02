import { useEffect, useState } from 'react';
import { ComplaintSlip, Customer, Language, LedgerStore, PaymentProof, SundayReview } from './types';
import { generateId, localStorageAdapter } from './lib/storage';
import { detectLowEndDevice, detectRuntimeSurface, isCustomerGatePath, parseBillDeepLink } from './lib/surface';
import { cloudLogout, pullCloud, pushCloud } from './lib/firebase';
import { AuthGate } from './components/AuthGate';
import { AdminOnlyGate } from './components/AdminOnlyGate';
import { PinLockScreen } from './components/PinLockScreen';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { CustomerPortal } from './components/CustomerPortal';
import { AdminDashboard } from './components/admin/AdminDashboard';

export default function App() {
  const [surface] = useState(() => detectRuntimeSurface());
  const [deepLinkBillId, setDeepLinkBillId] = useState<string | null>(() => parseBillDeepLink());
  const [language, setLanguage] = useState<Language>('en');

  const [store, setStore] = useState<LedgerStore>(() => {
    const loaded = localStorageAdapter.load();
    if (detectLowEndDevice() && !loaded.branding.lowEndFastMode) {
      return { ...loaded, branding: { ...loaded.branding, lowEndFastMode: true } };
    }
    return loaded;
  });

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null);
  const [showAdminOnlyGate, setShowAdminOnlyGate] = useState<boolean>(() => isCustomerGatePath());
  const [apkPinUnlocked, setApkPinUnlocked] = useState<boolean>(false);
  const [cloud, setCloud] = useState<'loading' | 'ready' | 'error'>('loading');
  const [syncError, setSyncError] = useState(false);

  useEffect(() => {
    localStorageAdapter.save(store);
  }, [store]);

  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    pullCloud()
      .then((patch) => {
        if (cancelled) return;
        if (patch) setStore((prev) => ({ ...prev, ...patch }));
        setCloud('ready');
      })
      .catch(() => {
        if (!cancelled) setCloud('error');
      });
    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  useEffect(() => {
    if (adminToken && cloud === 'ready') pushCloud(store, () => setSyncError(true));
  }, [store, cloud, adminToken]);

  useEffect(() => {
    document.documentElement.classList.toggle('low-end-mode', store.branding.lowEndFastMode);
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = language === 'ur' ? 'ur' : 'en';
  }, [store.branding.lowEndFastMode, language]);

  const handleUpdateStore = (updater: (prev: LedgerStore) => LedgerStore) => {
    setStore((prev) => updater(prev));
  };

  const handleLogAudit = (
    action: string,
    entityId: string,
    reason?: string,
    beforeSummary?: string,
    afterSummary?: string
  ) => {
    handleUpdateStore((prev) => ({
      ...prev,
      auditLogs: [
        {
          id: generateId('aud'),
          actorRole: (adminToken ? 'admin' : 'customer') as 'admin' | 'customer',
          action,
          entityId,
          reason,
          beforeSummary,
          afterSummary,
          timestamp: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ].slice(0, 200),
    }));
  };

  const handleToggleLanguage = () => setLanguage((l) => (l === 'en' ? 'ur' : 'en'));

  const handleAdminLogout = () => {
    setCloud('loading');
    setSyncError(false);
    setAdminToken(null);
    cloudLogout();
  };

  const handleCustomerRegistered = (newCustomer: Customer) => {
    handleUpdateStore((prev) => ({ ...prev, customers: [newCustomer, ...prev.customers] }));
    handleLogAudit(`New customer registration: ${newCustomer.name}`, newCustomer.id);
    setActiveCustomerId(newCustomer.id);
  };

  const handleAddProof = (proof: PaymentProof) => {
    handleUpdateStore((prev) => ({ ...prev, paymentProofs: [proof, ...prev.paymentProofs] }));
    handleLogAudit(`Customer submitted payment screenshot (${proof.id})`, proof.id);
  };

  const handleAddReview = (review: SundayReview) => {
    handleUpdateStore((prev) => ({ ...prev, sundayReviews: [review, ...prev.sundayReviews] }));
    handleLogAudit(`Customer submitted ${review.stars}-star Sunday review`, review.id);
  };

  const handleAddComplaint = (slip: ComplaintSlip) => {
    handleUpdateStore((prev) => ({ ...prev, complaints: [slip, ...prev.complaints] }));
    handleLogAudit(`AI Complaint Bot created slip: ${slip.summary}`, slip.id);
  };

  if (adminToken) {
    if (cloud !== 'ready') {
      return (
        <div className="min-h-screen bg-[#0A1F44] text-white flex flex-col items-center justify-center gap-4">
          <p>{cloud === 'loading' ? 'Loading online data...' : 'Could not load online data. Check internet and rules.'}</p>
          <button onClick={handleAdminLogout} className="underline">Sign Out</button>
        </div>
      );
    }
    return (
      <>
        {syncError && (
          <div className="bg-red-700 text-white text-center text-sm p-2">
            Some data was NOT saved online. Check internet, then sign out and sign in.
          </div>
        )}
        <AdminDashboard
          store={store}
          adminToken={adminToken}
          language={language}
          onToggleLanguage={handleToggleLanguage}
          onUpdateStore={handleUpdateStore}
          onLogAudit={handleLogAudit}
          onLogout={handleAdminLogout}
        />
      </>
    );
  }

  if (surface === 'apk') {
    if (!apkPinUnlocked) {
      return (
        <PinLockScreen
          branding={store.branding}
          language={language}
          onUnlock={() => setApkPinUnlocked(true)}
          onToggleLanguage={handleToggleLanguage}
        />
      );
    }

    const activeCustomer = activeCustomerId
      ? store.customers.find((c) => c.id === activeCustomerId) || null
      : null;

    if (activeCustomer) {
      if (activeCustomer.status !== 'APPROVED') {
        return (
          <PendingApprovalScreen
            branding={store.branding}
            customer={activeCustomer}
            language={language}
            onToggleLanguage={handleToggleLanguage}
            onLogout={() => setActiveCustomerId(null)}
          />
        );
      }
      return (
        <CustomerPortal
          store={store}
          customer={activeCustomer}
          language={language}
          deepLinkBillId={deepLinkBillId}
          onClearDeepLink={() => setDeepLinkBillId(null)}
          onToggleLanguage={handleToggleLanguage}
          onAddProof={handleAddProof}
          onAddReview={handleAddReview}
          onAddComplaint={handleAddComplaint}
          onLogout={() => setActiveCustomerId(null)}
        />
      );
    }

    return (
      <AuthGate
        surface="apk"
        branding={store.branding}
        language={language}
        customers={store.customers}
        onToggleLanguage={handleToggleLanguage}
        onAdminAuthenticated={(token) => setAdminToken(token)}
        onCustomerAuthenticated={(cust) => setActiveCustomerId(cust.id)}
        onCustomerRegistered={handleCustomerRegistered}
        onNonAdminWebAttempt={() => undefined}
      />
    );
  }

  if (showAdminOnlyGate) {
    return (
      <AdminOnlyGate
        branding={store.branding}
        language={language}
        onToggleLanguage={handleToggleLanguage}
        onBackToLogin={() => setShowAdminOnlyGate(false)}
      />
    );
  }

  return (
    <AuthGate
      surface="web"
      branding={store.branding}
      language={language}
      customers={store.customers}
      onToggleLanguage={handleToggleLanguage}
      onAdminAuthenticated={(token) => {
        setShowAdminOnlyGate(false);
        setAdminToken(token);
      }}
      onCustomerAuthenticated={() => setShowAdminOnlyGate(true)}
      onCustomerRegistered={() => setShowAdminOnlyGate(true)}
      onNonAdminWebAttempt={() => setShowAdminOnlyGate(true)}
    />
  );
}
