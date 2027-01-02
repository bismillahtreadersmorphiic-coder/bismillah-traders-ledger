import { useEffect, useState } from 'react';
import { Language, LedgerStore } from './types';
import { localStorageAdapter } from './lib/storage';
import { detectLowEndDevice, detectRuntimeSurface, isCustomerGatePath, parseBillDeepLink } from './lib/surface';
import { cloudLogout, pullCloud, pushCloud } from './lib/firebase';
import { customerAdd, emptyData, mergeSignups, CustomerSession } from './lib/customerCloud';
import { generateId } from './lib/storage';
import { AuthGate } from './components/AuthGate';
import { CustomerAuth } from './components/CustomerAuth';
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
    const s = localStorageAdapter.load();
    return detectLowEndDevice() ? { ...s, branding: { ...s.branding, lowEndFastMode: true } } : s;
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [showGate, setShowGate] = useState(() => isCustomerGatePath());
  const [pinOk, setPinOk] = useState(false);
  const [cloud, setCloud] = useState<'loading' | 'ready' | 'error'>('loading');
  const [syncError, setSyncError] = useState(false);

  useEffect(() => { localStorageAdapter.save(store); }, [store]);

  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    pullCloud()
      .then((patch) => {
        if (cancelled) return;
        if (patch) setStore((prev) => mergeSignups({ ...prev, ...patch }));
        setCloud('ready');
      })
      .catch(() => !cancelled && setCloud('error'));
    return () => { cancelled = true; };
  }, [adminToken]);

  useEffect(() => {
    if (adminToken && cloud === 'ready') pushCloud(store, () => setSyncError(true));
  }, [store, cloud, adminToken]);

  useEffect(() => {
    document.documentElement.classList.toggle('low-end-mode', store.branding.lowEndFastMode);
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [store.branding.lowEndFastMode, language]);

  const update = (fn: (prev: LedgerStore) => LedgerStore) => setStore((prev) => mergeSignups(fn(prev)));
  const toggleLanguage = () => setLanguage((l) => (l === 'en' ? 'ur' : 'en'));

  const logAudit = (action: string, entityId: string, reason?: string, beforeSummary?: string, afterSummary?: string) =>
    update((prev) => ({
      ...prev,
      auditLogs: [
        { id: generateId('aud'), actorRole: 'admin' as const, action, entityId, reason, beforeSummary, afterSummary, timestamp: new Date().toISOString() },
        ...prev.auditLogs,
      ].slice(0, 200),
    }));

  const adminLogout = () => {
    setCloud('loading');
    setSyncError(false);
    setAdminToken(null);
    cloudLogout();
  };

  const customerLogout = () => {
    setCustomerId(null);
    setStore((prev) => ({ ...prev, ...emptyData }));
    cloudLogout();
  };

  const openCustomer = ({ me, data }: CustomerSession) => {
    setStore((prev) => ({ ...prev, ...data }));
    setCustomerId(me.id);
  };

  const add = (key: 'paymentProofs' | 'sundayReviews' | 'complaints') => (item: any) => {
    setStore((prev) => ({ ...prev, [key]: [item, ...prev[key]] }));
    customerAdd(key, item).catch(() => alert('Not sent. Please call the shop. / نہیں بھیجا گیا'));
  };

  if (adminToken) {
    if (cloud !== 'ready') {
      return (
        <div className="min-h-screen bg-[#0A1F44] text-white flex flex-col items-center justify-center gap-4">
          <p>{cloud === 'loading' ? 'Loading online data...' : 'Could not load online data.'}</p>
          <button onClick={adminLogout} className="underline">Sign Out</button>
        </div>
      );
    }
    return (
      <>
        {syncError && <div className="bg-red-700 text-white text-center text-sm p-2">Some data was NOT saved online.</div>}
        <AdminDashboard store={store} adminToken={adminToken} language={language} onToggleLanguage={toggleLanguage}
          onUpdateStore={update} onLogAudit={logAudit} onLogout={adminLogout} />
      </>
    );
  }

  if (surface === 'apk') {
    if (!pinOk) {
      return <PinLockScreen branding={store.branding} language={language} onUnlock={() => setPinOk(true)} onToggleLanguage={toggleLanguage} />;
    }
    const me = store.customers.find((c) => c.id === customerId);
    if (!me) return <CustomerAuth onAdmin={setAdminToken} onCustomer={openCustomer} />;
    if (me.status !== 'APPROVED') {
      return <PendingApprovalScreen branding={store.branding} customer={me} language={language} onToggleLanguage={toggleLanguage} onLogout={customerLogout} />;
    }
    return (
      <CustomerPortal store={store} customer={me} language={language} deepLinkBillId={deepLinkBillId}
        onClearDeepLink={() => setDeepLinkBillId(null)} onToggleLanguage={toggleLanguage}
        onAddProof={add('paymentProofs')} onAddReview={add('sundayReviews')} onAddComplaint={add('complaints')}
        onLogout={customerLogout} />
    );
  }

  if (showGate) {
    return <AdminOnlyGate branding={store.branding} language={language} onToggleLanguage={toggleLanguage} onBackToLogin={() => setShowGate(false)} />;
  }

  return (
    <AuthGate surface="web" branding={store.branding} language={language} customers={store.customers}
      onToggleLanguage={toggleLanguage} onAdminAuthenticated={setAdminToken}
      onCustomerAuthenticated={() => setShowGate(true)} onCustomerRegistered={() => setShowGate(true)}
      onNonAdminWebAttempt={() => setShowGate(true)} />
  );
}
