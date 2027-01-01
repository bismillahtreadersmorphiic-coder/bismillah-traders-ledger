/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ComplaintSlip, Customer, Language, LedgerStore, PaymentProof, SundayReview } from './types';
import { generateId, localStorageAdapter } from './lib/storage';
import { detectLowEndDevice, detectRuntimeSurface, isCustomerGatePath, parseBillDeepLink } from './lib/surface';
import { adminLogoutApi } from './lib/aiClient';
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

  // Strict fresh-session policy: auth tokens live ONLY in React memory (never persisted auto-login)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null);
  const [showAdminOnlyGate, setShowAdminOnlyGate] = useState<boolean>(() => isCustomerGatePath());
  const [apkPinUnlocked, setApkPinUnlocked] = useState<boolean>(false);

  // Persist ledger data changes cleanly to localStorage adapter (offline cache synced)
  useEffect(() => {
    localStorageAdapter.save(store);
  }, [store]);

  // Sync Low-End Fast Mode CSS class & document direction/lang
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
    if (adminToken) {
      adminLogoutApi(adminToken);
    }
    setAdminToken(null);
  };

  const handleCustomerRegistered = (newCustomer: Customer) => {
    handleUpdateStore((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
      auditLogs: [
        {
          id: generateId('aud'),
          actorRole: 'customer',
          action: `New customer registration awaiting approval: ${newCustomer.name} (${newCustomer.phone})`,
          entityId: newCustomer.id,
          timestamp: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ],
    }));
    setActiveCustomerId(newCustomer.id);
  };

  const handleAddProof = (proof: PaymentProof) => {
    handleUpdateStore((prev) => ({
      ...prev,
      paymentProofs: [proof, ...prev.paymentProofs],
    }));
    handleLogAudit(`Customer submitted payment screenshot (${proof.id})`, proof.id);
  };

  const handleAddReview = (review: SundayReview) => {
    handleUpdateStore((prev) => ({
      ...prev,
      sundayReviews: [review, ...prev.sundayReviews],
    }));
    handleLogAudit(`Customer submitted ${review.stars}-star Sunday review`, review.id);
  };

  const handleAddComplaint = (slip: ComplaintSlip) => {
    handleUpdateStore((prev) => ({
      ...prev,
      complaints: [slip, ...prev.complaints],
    }));
    handleLogAudit(`AI Complaint Bot created slip: ${slip.summary}`, slip.id);
  };

  // ---------------------------------------------------------------------------
  // 1. Authenticated Admin Dashboard (available on web or after explicit APK admin login)
  // ---------------------------------------------------------------------------
  if (adminToken) {
    return (
      <AdminDashboard
        store={store}
        adminToken={adminToken}
        language={language}
        onToggleLanguage={handleToggleLanguage}
        onUpdateStore={handleUpdateStore}
        onLogAudit={handleLogAudit}
        onLogout={handleAdminLogout}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // 2. CUSTOMER APK / MOBILE SURFACE (?surface=apk, /apk, or Capacitor native)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // 3. ADMIN-ONLY WEBSITE SURFACE (default desktop/mobile browser)
  // ---------------------------------------------------------------------------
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
