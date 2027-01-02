import './firebase';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, collection, doc, getDocFromServer, getDocsFromServer, setDoc, query, where } from 'firebase/firestore';
import type { Customer, LedgerStore } from '../types';

const mail = (phone: string) => `${phone}@c.bismillah.app`;
const OWN = ['bills', 'payments', 'paymentProofs', 'sundayReviews', 'complaints'] as const;

export const emptyData = {
  customers: [], yearlyCustomers: [], bills: [], payments: [], paymentProofs: [],
  incomingGoods: [], sundayReviews: [], complaints: [], auditLogs: [],
};

async function load(uid: string) {
  const db = getFirestore();
  const snap = await getDocFromServer(doc(db, 'customers', uid));
  if (!snap.exists()) throw new Error('Record not found. Please Sign Up again.');
  const me = snap.data() as Customer;
  const data: Record<string, unknown[]> = { ...emptyData, customers: [me] };
  if (me.status === 'APPROVED') {
    for (const name of OWN) {
      const res = await getDocsFromServer(query(collection(db, name), where('customerId', '==', uid)));
      data[name] = res.docs
        .map((d) => d.data())
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    }
  }
  return { me, data: data as Partial<LedgerStore> };
}

export type CustomerSession = Awaited<ReturnType<typeof load>>;

export async function customerLogin(phone: string, password: string) {
  const { user } = await signInWithEmailAndPassword(getAuth(), mail(phone), password);
  return load(user.uid);
}

export async function customerSignup(name: string, phone: string, address: string, password: string) {
  const auth = getAuth();
  const { user } = await createUserWithEmailAndPassword(auth, mail(phone), password).catch((err) => {
    if (err.code !== 'auth/email-already-in-use') throw err;
    return signInWithEmailAndPassword(auth, mail(phone), password);
  });
  const ref = doc(getFirestore(), 'customers', user.uid);
  if (!(await getDocFromServer(ref)).exists()) {
    const now = new Date().toISOString();
    await setDoc(ref, {
      id: user.uid, name, phone, passwordHash: '', patternTag: 'New',
      status: 'PENDING_APPROVAL', createdAt: now, lastActiveAt: now,
      ...(address ? { addressNote: address } : {}),
    });
  }
  return load(user.uid);
}

export function customerAdd(name: string, item: { id: string }) {
  return setDoc(doc(getFirestore(), name, item.id), JSON.parse(JSON.stringify(item)));
}

// Joins an approved signup with the old admin-made record of the same phone
export function mergeSignups(store: LedgerStore): LedgerStore {
  let s = store;
  for (const c of store.customers) {
    if (c.id.startsWith('cust-') || c.status !== 'APPROVED') continue;
    const old = s.customers.find((o) => o.id.startsWith('cust-') && o.phone === c.phone);
    if (!old) continue;
    const move = <T extends { customerId: string }>(list: T[]) =>
      list.map((x) => (x.customerId === old.id ? { ...x, customerId: c.id } : x));
    s = {
      ...s,
      customers: s.customers
        .filter((x) => x.id !== old.id)
        .map((x) => x.id === c.id
          ? { ...x, patternTag: old.patternTag, manualBalanceDelta: old.manualBalanceDelta || 0 }
          : x),
      bills: move(s.bills),
      payments: move(s.payments),
      paymentProofs: move(s.paymentProofs),
      sundayReviews: move(s.sundayReviews),
      complaints: move(s.complaints),
    };
  }
  return s;
}
