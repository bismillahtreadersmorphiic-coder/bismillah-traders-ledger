import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  Sparkles,
  Archive,
  Image as ImageIcon,
} from 'lucide-react';
import {
  Customer,
  Language,
  LedgerStore,
  Payment,
  PaymentMethod,
  PaymentProof,
} from '../../types';
import { formatDateShort, formatINR } from '../../lib/i18n';
import { computeCustomerBalance, generateId } from '../../lib/storage';
import { triageQueueItem } from '../../lib/aiClient';
import { CustomerAutocomplete } from './CustomerAutocomplete';

const METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Bank'];

interface PaymentsTabProps {
  store: LedgerStore;
  adminToken: string;
  language: Language;
  onUpdateStore: (updater: (prev: LedgerStore) => LedgerStore) => void;
  onLogAudit: (action: string, entityId: string, reason?: string) => void;
}

export function PaymentsTab({
  store,
  adminToken,
  language,
  onUpdateStore,
  onLogAudit,
}: PaymentsTabProps) {
  const { branding, customers, bills, payments, paymentProofs, modules, triageCache } = store;

  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [note, setNote] = useState('');
  const [triageBusyId, setTriageBusyId] = useState<string | null>(null);
  const [triageError, setTriageError] = useState('');

  const pendingProofs = paymentProofs.filter((p) => p.status === 'PENDING');
  const settledBills = bills.filter((b) => b.status === 'SETTLED');

  const handleAddPayment = () => {
    const num = Number(amount);
    if (!customerId || !Number.isFinite(num) || num <= 0) return;
    const cust = customers.find((c) => c.id === customerId);
    const payment: Payment = {
      id: generateId('pay'),
      customerId,
      amount: num,
      method,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const nextPayments = [payment, ...payments];
    const newBal = computeCustomerBalance(
      customerId,
      bills,
      nextPayments,
      cust?.manualBalanceDelta || 0
    );

    onUpdateStore((prev) => ({
      ...prev,
      payments: nextPayments,
      bills:
        newBal.pendingBalance === 0
          ? prev.bills.map((b) => (b.customerId === customerId ? { ...b, status: 'SETTLED' } : b))
          : prev.bills,
    }));
    onLogAudit(`Recorded ${method} payment of ${formatINR(num)} for ${cust?.name || customerId}`, payment.id);
    setAmount('');
    setNote('');
  };

  const handleDeletePayment = (payment: Payment) => {
    onUpdateStore((prev) => ({
      ...prev,
      payments: prev.payments.filter((p) => p.id !== payment.id),
    }));
    onLogAudit(`Removed payment ${payment.id} (${formatINR(payment.amount)})`, payment.id, 'Admin glitch override');
  };

  const handleProofDecision = (proof: PaymentProof, status: 'APPROVED' | 'REJECTED') => {
    const cust = customers.find((c) => c.id === proof.customerId);
    onUpdateStore((prev) => {
      const updatedProofs = prev.paymentProofs.map((p) =>
        p.id === proof.id ? { ...p, status } : p
      );
      let updatedPayments = prev.payments;
      if (status === 'APPROVED' && proof.amountClaimed && proof.amountClaimed > 0) {
        updatedPayments = [
          {
            id: generateId('pay'),
            customerId: proof.customerId,
            amount: proof.amountClaimed,
            method: 'UPI',
            note: `Approved from screenshot ${proof.id}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.payments,
        ];
      }
      return { ...prev, paymentProofs: updatedProofs, payments: updatedPayments };
    });
    onLogAudit(
      `${status} payment screenshot for ${cust?.name || proof.customerId}`,
      proof.id
    );
  };

  const handleTriageProof = async (proof: PaymentProof) => {
    setTriageError('');
    setTriageBusyId(proof.id);
    try {
      const result = await triageQueueItem({
        token: adminToken,
        queueType: 'proof',
        lowEndFastMode: branding.lowEndFastMode,
        imageDataUrl: proof.imageDataUrl,
        payload: {
          amountClaimed: proof.amountClaimed,
          note: proof.note,
          createdAt: proof.createdAt,
        },
      });
      onUpdateStore((prev) => ({
        ...prev,
        triageCache: { ...prev.triageCache, [proof.id]: result },
      }));
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Triage unavailable.');
    } finally {
      setTriageBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Payment Form */}
      <section className="solid-panel rounded-2xl border border-[#D4AF37]/35 p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-[#F3D27A]">
          Record Payment (Cash / UPI / Bank)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-start">
          <div className="sm:col-span-2 lg:col-span-1">
            <CustomerAutocomplete
              customers={customers}
              bills={bills}
              payments={payments}
              selectedCustomerId={customerId}
              language={language}
              onSelectCustomer={(c) => setCustomerId(c.id)}
              onClearSelection={() => setCustomerId('')}
              onQuickCreateCustomer={(created: Customer) => {
                onUpdateStore((prev) => ({
                  ...prev,
                  customers: [created, ...prev.customers],
                }));
                onLogAudit(`Quick-added customer ${created.name} (${created.phone})`, created.id);
              }}
            />
          </div>
          <input
            type="number"
            min="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount ₹"
            className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white ltr-digits"
          />
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note / ref"
            className="min-h-[42px] rounded-xl bg-[#0A1F44] border border-white/15 px-3 text-sm text-white"
          />
          <button
            onClick={handleAddPayment}
            className="min-h-[42px] rounded-xl bg-[#D4AF37] text-[#0A1F44] font-bold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-[#F3D27A] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Payment</span>
          </button>
        </div>
      </section>

      {/* Payment Screenshot Verification Queue */}
      <section className="solid-surface rounded-2xl border border-[#D4AF37]/30 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#F3D27A]">
            Proof Vault Queue ({pendingProofs.length} Pending)
          </h3>
          {triageError && <span className="text-xs text-rose-300">{triageError}</span>}
        </div>

        {paymentProofs.length === 0 ? (
          <div className="text-sm text-[#CBD5E1] py-4">No payment screenshots uploaded yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paymentProofs.map((proof) => {
              const cust = customers.find((c) => c.id === proof.customerId);
              const triage = triageCache[proof.id];
              return (
                <article
                  key={proof.id}
                  className="rounded-xl bg-[#0A1F44] border border-white/15 overflow-hidden flex flex-col"
                >
                  <div className="h-48 bg-white flex items-center justify-center overflow-hidden">
                    <img
                      src={proof.imageDataUrl}
                      alt={`Payment proof from ${cust?.name || 'customer'}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white truncate">
                          {cust?.name || proof.customerId}
                        </span>
                        <span className="ltr-digits text-sm font-bold text-[#F3D27A]">
                          {proof.amountClaimed ? formatINR(proof.amountClaimed) : 'Photo'}
                        </span>
                      </div>
                      <div className="text-xs text-[#CBD5E1]">
                        {formatDateShort(proof.createdAt)} · {proof.status}
                      </div>
                      {proof.note && <div className="text-xs text-[#CBD5E1]">{proof.note}</div>}

                      {triage && (
                        <div className="mt-2 rounded-lg bg-[#0E295B] border border-[#D4AF37]/30 p-2.5 text-[11px] text-[#F3D27A] space-y-0.5">
                          <div>
                            AI Check: {triage.answers.recommended_action?.choice || 'review'} (
                            {Math.round((triage.answers.recommended_action?.confidence || 0) * 100)}% conf.)
                          </div>
                          {typeof triage.answers.clarity_score?.score === 'number' && (
                            <div className="text-[#CBD5E1]">
                              Clarity score: {triage.answers.clarity_score.score.toFixed(1)} / 3.0
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-2">
                      {!branding.lowEndFastMode && modules.aiTriage && (
                        <button
                          onClick={() => handleTriageProof(proof)}
                          disabled={triageBusyId === proof.id}
                          className="w-full min-h-[34px] rounded-lg border border-[#D4AF37]/40 bg-[#0E295B] text-[11px] font-semibold text-[#F3D27A] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{triageBusyId === proof.id ? 'Checking...' : 'AI Triage Check'}</span>
                        </button>
                      )}
                      {proof.status === 'PENDING' && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => handleProofDecision(proof, 'APPROVED')}
                            className="min-h-[38px] rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-emerald-500"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            onClick={() => handleProofDecision(proof, 'REJECTED')}
                            className="min-h-[38px] rounded-lg bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-rose-600"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Payments Ledger Table with Glitch Override Delete */}
      <section className="solid-surface rounded-2xl border border-white/15 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 font-display text-sm font-bold text-[#F3D27A] flex items-center gap-2">
          <ImageIcon className="w-4 h-4" />
          <span>Payment Entries ({payments.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0A1F44] text-xs text-[#CBD5E1]">
              <tr>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Method</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Note</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {payments.map((p) => {
                const cust = customers.find((c) => c.id === p.customerId);
                return (
                  <tr key={p.id} className="ledger-row hover:bg-[#13387A]/50">
                    <td className="px-4 py-3 font-medium text-white">{cust?.name || p.customerId}</td>
                    <td className="px-4 py-3 text-[#CBD5E1]">{p.method}</td>
                    <td className="px-4 py-3 text-[#CBD5E1] ltr-digits text-xs">{formatDateShort(p.createdAt)}</td>
                    <td className="px-4 py-3 text-[#CBD5E1] text-xs">
                      <span>{p.note || '—'}</span>
                      {p.countInTodayCollection === false && (
                        <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-400/35 text-[10px] font-semibold text-amber-200">
                          {language === 'ur' ? 'آج کی وصولی میں شامل نہیں' : 'Not in Today'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-300 ltr-digits">
                      {formatINR(p.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleDeletePayment(p)}
                        className="min-h-[32px] px-2.5 rounded-lg text-xs text-rose-300 hover:bg-rose-950/60 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Read-Only Settled Archive */}
      <section className="solid-surface rounded-2xl border border-white/10 p-5 space-y-3">
        <div className="flex items-center gap-2 font-display text-sm font-bold text-[#F3D27A]">
          <Archive className="w-4 h-4" />
          <span>Settled Bills Archive (Read-Only · {settledBills.length})</span>
        </div>
        {settledBills.length === 0 ? (
          <p className="text-xs text-[#CBD5E1]">No settled bills yet.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {settledBills.map((b) => {
              const cust = customers.find((c) => c.id === b.customerId);
              return (
                <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-white">
                    <span className="ltr-digits text-[#F3D27A] font-semibold">{b.id}</span> ·{' '}
                    {cust?.name || b.customerId} · {formatDateShort(b.updatedAt)}
                  </span>
                  <span className="ltr-digits text-emerald-300 font-semibold">
                    {formatINR(b.grandTotal)} (Settled)
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
