// Preview stand-in for Firebase Auth: one demo account, Jeanell Land. Sign out shows the welcome screen.
import { changed } from './store';
export type User = { uid: string; email: string; getIdToken: () => Promise<string> };
export type Auth = { currentUser: User | null };
const demoUser: User = { uid: 'jeanell', email: 'jeanell@stearsafe.com', getIdToken: async () => 'preview' };
const theAuth: Auth = { currentUser: demoUser };
const subs = new Set<(u: User | null) => void>();
const emit = () => { subs.forEach((s) => s(theAuth.currentUser)); changed(); };
export const indexedDBLocalPersistence = {};
export const browserLocalPersistence = {};
export const initializeAuth = () => theAuth;
export const getAuth = () => theAuth;
export function onAuthStateChanged(_a: Auth, cb: (u: User | null) => void) {
  subs.add(cb);
  setTimeout(() => cb(theAuth.currentUser), 0);
  return () => subs.delete(cb);
}
export async function signOut() { theAuth.currentUser = null; emit(); }
export async function signInWithEmailAndPassword() { theAuth.currentUser = demoUser; emit(); return { user: demoUser }; }
export async function createUserWithEmailAndPassword() { theAuth.currentUser = demoUser; emit(); return { user: demoUser }; }
export async function sendPasswordResetEmail() {}
export const EmailAuthProvider = { credential: (e: string, p: string) => ({ e, p }) };
export async function reauthenticateWithCredential() {}
