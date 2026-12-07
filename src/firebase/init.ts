'use client';

import { firebaseConfig } from '@/firebase/config';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  initializeFirestore, 
  memoryLocalCache
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getMessaging } from 'firebase/messaging';

/**
 * @fileOverview Base initialization for Firebase SDKs.
 * Uses memoryLocalCache + globalThis singleton to prevent HMR re-init and
 * IndexedDB multi-tab WatchChangeAggregator assertion errors (ca9 / b815).
 */
const globalForFirebase = globalThis as typeof globalThis & {
  __firebaseFirestoreInstance?: ReturnType<typeof getFirestore>;
};

export function initializeFirebase() {
  const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  
  if (!globalForFirebase.__firebaseFirestoreInstance) {
    if (typeof window !== 'undefined') {
      try {
        globalForFirebase.__firebaseFirestoreInstance = initializeFirestore(app, {
          localCache: memoryLocalCache(),
        });
      } catch (e) {
        console.warn('Firestore already initialized, reusing active instance:', e);
        globalForFirebase.__firebaseFirestoreInstance = getFirestore(app);
      }
    } else {
      globalForFirebase.__firebaseFirestoreInstance = getFirestore(app);
    }
  }

  return {
    firebaseApp: app,
    auth: getAuth(app),
    firestore: globalForFirebase.__firebaseFirestoreInstance,
    storage: getStorage(app),
    messaging: typeof window !== 'undefined' ? getMessaging(app) : null
  };
}