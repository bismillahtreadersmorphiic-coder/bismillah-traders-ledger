import { initializeApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';

const ADMIN_UID = 'cnHWp9wou7PEqmNxzcLVwRS8FSy2';

const app = initializeApp({
  apiKey: 'AIzaSyCPD62TMARmOr07nkAUud9KgDthaX2NuQs',
  authDomain: 'bismillahtrader.firebaseapp.com',
  projectId: 'bismillahtrader',
  storageBucket: 'bismillahtrader.firebasestorage.app',
  messagingSenderId: '623758214878',
  appId: '1:623758214878:web:374d1234f111190557e44f',
});

const auth = initializeAuth(app, { persistence: inMemoryPersistence });

export async function adminLoginApi(id: string, password: string, _surface: 'web' | 'apk') {
  const { user } = await signInWithEmailAndPassword(auth, id, password);
  if (user.uid !== ADMIN_UID) {
    await signOut(auth);
    throw new Error('Not admin');
  }
  return { token: await user.getIdToken() };
}
