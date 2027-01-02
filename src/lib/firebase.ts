import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, collection, doc, getDocsFromServer, setDoc, deleteDoc } from 'firebase/firestore';
import type { LedgerStore } from '../types';

const ADMIN_UID = 'cnHWp9wou7PEqmNxzcLVwRS8FSy2';

const app = initializeApp({
  apiKey: 'AIzaSyCPD62TMARmOr07nkAUud9KgDthaX2NuQs',
  authDomain: 'bismillahtrader.firebaseapp.com',
  projectId: 'bismillahtrader',
  storageBucket: 'bismillahtrader.firebasestorage.app',
  messagingSenderId: '623758214878',
  appId: '1:623758214878:web:374d1234f111190557e44f',
});

initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider('6LejVFYuAAAAAGv_jJQ3jYpnNRCgBGhB2sgecYCe'),
  isTokenAutoRefreshEnabled: true,
});

const auth = initializeAuth(app, { persistence: inMemoryPersistence });
const db = getFirestore(app);

export async function adminLoginApi(id: string, password: string, _surface: 'web' | 'apk') {
  const { user } = await signInWithEmailAndPassword(auth, id, password);
  if (user.uid !== ADMIN_UID) {
    await signOut(auth);
    throw new Error('Not admin');
  }
  return { token: await user.getIdToken() };
}

const NAMES = ['customers', 'yearlyCustomers', 'bills', 'payments', 'paymentProofs', 'incomingGoods', 'sundayReviews', 'complaints'] as const;

// Last data known to be online: path -> JSON
const known = new Map<string, string>();

export async function pullCloud(): Promise<Partial<LedgerStore> | null> {
  known.clear();
  const patch: Record<string, unknown[]> = {};
  let total = 0;
  for (const name of NAMES) {
    const snap = await getDocsFromServer(collection(db, name));
    const items = snap.docs.map((d) => {
      const data = d.data();
      known.set(`${name}/${d.id}`, JSON.stringify(data));
      return data;
    });
    items.sort((a, b) =>
      String(b.createdAt || b.receivedAt || '').localeCompare(String(a.createdAt || a.receivedAt || ''))
    );
    patch[name] = items;
    total += items.length;
  }
  return total ? (patch as Partial<LedgerStore>) : null;
}

export function pushCloud(store: LedgerStore, onError: () => void) {
  for (const name of NAMES) {
    const ids = new Set<string>();
    for (const item of (store[name] || []) as { id: string }[]) {
      const path = `${name}/${item.id}`;
      const json = JSON.stringify(item);
      ids.add(path);
      if (known.get(path) === json) continue;
      known.set(path, json);
      setDoc(doc(db, name, item.id), JSON.parse(json)).catch(() => {
        known.delete(path);
        onError();
      });
    }
    for (const path of Array.from(known.keys())) {
      if (path.startsWith(`${name}/`) && !ids.has(path)) {
        known.delete(path);
        deleteDoc(doc(db, path)).catch(onError);
      }
    }
  }
}

export async function cloudLogout() {
  known.clear();
  await signOut(auth);
}
