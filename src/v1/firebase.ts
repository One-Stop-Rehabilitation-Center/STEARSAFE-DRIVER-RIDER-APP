import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  type Auth,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

/**
 * Firebase web config comes from .env (VITE_FIREBASE_*). These values are not
 * secret, but restrict the API key to your app's domains in Google Cloud.
 */
const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string,
  appId: env.VITE_FIREBASE_APP_ID as string,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

const app = firebaseConfigured ? (getApps().length ? getApp() : initializeApp(config)) : null;

let authInstance: Auth | null = null;
export function auth(): Auth {
  if (!app) throw new Error('Firebase is not configured.');
  if (authInstance) return authInstance;
  try {
    // IndexedDB persistence is required for sign-in to stick inside the iPhone app.
    authInstance = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  } catch {
    authInstance = getAuth(app);
  }
  return authInstance;
}

let dbInstance: Firestore | null = null;
export function db(): Firestore {
  if (!app) throw new Error('Firebase is not configured.');
  if (!dbInstance) {
    const dbId = (env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim();
    dbInstance = dbId ? getFirestore(app, dbId) : getFirestore(app);
  }
  return dbInstance;
}
