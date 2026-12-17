import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { ShieldCheck, Loader2 } from 'lucide-react';
import { auth } from './firebase';
import { HomeBillboard } from './HomeBillboard';

function friendly(code: string): string {
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'Email or password is incorrect.';
  if (code.includes('email-already-in-use')) return 'An account with this email already exists. Try signing in.';
  if (code.includes('weak-password')) return 'Please use a password with at least 8 characters.';
  if (code.includes('invalid-email')) return 'Please enter a valid email address.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (code.includes('network')) return 'No connection. Please check your internet.';
  return 'Something went wrong. Please try again.';
}

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (mode === 'signup' && password.length < 8) {
      setError('Please use a password with at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') await createUserWithEmailAndPassword(auth(), email.trim(), password);
      else await signInWithEmailAndPassword(auth(), email.trim(), password);
    } catch (err) {
      setError(friendly(String((err as { code?: string }).code || '')));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Enter your email above first.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth(), email.trim());
      setNotice('Check your email for a link to reset your password.');
    } catch (err) {
      setError(friendly(String((err as { code?: string }).code || '')));
    }
  };

  return (
    <div className="min-h-screen bg-[#050811] text-white flex items-center justify-center p-5">
      <div className="w-full max-w-md space-y-6">
        <HomeBillboard />
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-black flex items-center justify-center gap-2"><ShieldCheck className="w-7 h-7 text-cyan-300" /> STEARSafe</h1>
          <p className="text-sm text-neutral-400">Safe rides, freight, escorts and medical courier — one app.</p>
          <p className="text-xs text-amber-300/90 font-semibold">Created by a Detroit Motor City native to be the safest rideshare and driver app in the world.</p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-neutral-900 border border-white/10" role="tablist">
          {(['signin', 'signup'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-[44px] rounded-xl text-sm font-bold ${mode === m ? 'bg-cyan-500 text-neutral-950' : 'text-neutral-300'}`}
            >
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="text-neutral-300">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full min-h-[48px] px-4 rounded-xl bg-neutral-950 border border-white/15 focus:border-cyan-400 outline-none"
            />
          </label>
          <label className="block text-sm">
            <span className="text-neutral-300">Password</span>
            <input
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full min-h-[48px] px-4 rounded-xl bg-neutral-950 border border-white/15 focus:border-cyan-400 outline-none"
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          {notice && <p className="text-sm text-emerald-300">{notice}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[52px] rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-neutral-950 font-black flex items-center justify-center gap-2"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
          {mode === 'signin' && (
            <button type="button" onClick={reset} className="w-full min-h-[40px] text-sm text-cyan-300">
              Forgot password?
            </button>
          )}
        </form>

        <p className="text-[11px] text-neutral-500 text-center">
          By continuing you agree to the{' '}
          <a href="/terms.html" className="underline">Terms</a> and{' '}
          <a href="/privacy.html" className="underline">Privacy Policy</a>.
        </p>
      </div>
    </div>
  );
};
