import React, { useState } from 'react';
import { ScanFace, Mic, CheckCircle2, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react';
import { apiUrl } from '../lib/api';

/**
 * Face & voice verification with written consent (BIPA / CCPA style notice).
 *
 * Zero-honeypot: this screen never turns on the camera or microphone itself.
 * Face + ID capture happens on the verification provider's secure page;
 * STEARSafe only ever learns "verified" or "not verified".
 */

type Subject = 'rider' | 'driver';
type FaceState =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'in_progress'; sessionId: string }
  | { kind: 'checking'; sessionId: string }
  | { kind: 'verified' }
  | { kind: 'message'; text: string; tone: 'info' | 'error' };

interface Props {
  subject: Subject;
  onVerified?: () => void;
  compact?: boolean;
  /** fetch that adds the user's sign-in token (v1 app). Defaults to plain fetch. */
  fetcher?: typeof fetch;
  /** API base path. v1 app uses '/api/v1/verification'. */
  basePath?: string;
  /** Hide the voice verification card. */
  hideVoice?: boolean;
}

const sessionKey = (subject: Subject) => `stearsafe.verificationSession.${subject}`;

function readSession(subject: Subject): string | null {
  try {
    return localStorage.getItem(sessionKey(subject));
  } catch {
    return null;
  }
}
function writeSession(subject: Subject, id: string | null) {
  try {
    if (id) localStorage.setItem(sessionKey(subject), id);
    else localStorage.removeItem(sessionKey(subject));
  } catch {
    // ignore
  }
}

export const BiometricVerificationPanel: React.FC<Props> = ({
  subject,
  onVerified,
  compact,
  fetcher = (input, init) => fetch(input, init),
  basePath = '/api/verification',
  hideVoice,
}) => {
  const [consented, setConsented] = useState(false);
  const [face, setFace] = useState<FaceState>(() => {
    const existing = readSession(subject);
    return existing ? { kind: 'in_progress', sessionId: existing } : { kind: 'idle' };
  });
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);

  const startFace = async () => {
    if (!consented) return;
    setFace({ kind: 'starting' });
    try {
      const res = await fetcher(apiUrl(`${basePath}/start`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'face', subject, returnUrl: window.location.origin.startsWith('https://') ? window.location.href : '' }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; url?: string; sessionId?: string; message?: string };
      if (res.ok && data.url && data.sessionId) {
        writeSession(subject, data.sessionId);
        setFace({ kind: 'in_progress', sessionId: data.sessionId });
        window.open(data.url, '_blank', 'noopener');
        return;
      }
      setFace({
        kind: 'message',
        tone: data.status === 'not_configured' ? 'info' : 'error',
        text: data.message || 'Verification could not start. Please try again.',
      });
    } catch {
      setFace({ kind: 'message', tone: 'error', text: 'No connection. Please try again when you are online.' });
    }
  };

  const checkFace = async (sessionId: string) => {
    setFace({ kind: 'checking', sessionId });
    try {
      const res = await fetcher(apiUrl(`${basePath}/status/${encodeURIComponent(sessionId)}`));
      const data = (await res.json().catch(() => ({}))) as { status?: string };
      if (data.status === 'verified') {
        writeSession(subject, null);
        setFace({ kind: 'verified' });
        onVerified?.();
        return;
      }
      if (data.status === 'requires_input' || data.status === 'canceled') {
        writeSession(subject, null);
        setFace({ kind: 'message', tone: 'error', text: 'Verification was not completed. You can start again.' });
        return;
      }
      setFace({ kind: 'in_progress', sessionId });
    } catch {
      setFace({ kind: 'in_progress', sessionId });
    }
  };

  const startVoice = async () => {
    try {
      const res = await fetcher(apiUrl(`${basePath}/start`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'voice', subject }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      setVoiceMessage(data.message || 'Voice verification is not available yet.');
    } catch {
      setVoiceMessage('No connection. Please try again when you are online.');
    }
  };

  return (
    <div className={`space-y-3 ${compact ? '' : 'p-4 rounded-2xl bg-neutral-950/70 border border-white/10'}`}>
      {/* Consent notice */}
      <div className="p-3 rounded-xl bg-cyan-500/5 border border-cyan-500/20 text-[11px] leading-relaxed text-neutral-300 space-y-1.5">
        <div className="text-xs font-bold text-cyan-300">Before you verify</div>
        <p>
          To confirm you are the person on your ID, our verification partner (Stripe Identity) will ask for a photo
          of your government ID and a live selfie, and compare them.
        </p>
        <p>
          <strong className="text-white">STEARSafe never receives or stores your face images, face measurements or voice recordings.</strong>{' '}
          We keep only the result (verified or not) and the date. The partner keeps the images under its own privacy
          policy and retention schedule, and you can ask it to delete them.
        </p>
        <label className="flex items-start gap-2 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={consented}
            onChange={(e) => setConsented(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-cyan-500"
          />
          <span className="text-neutral-200">
            I agree to the collection and comparison of my ID and face images by STEARSafe's verification partner for
            identity verification.
          </span>
        </label>
      </div>

      {/* Face + ID */}
      <div className="p-3 rounded-xl bg-neutral-900/70 border border-white/10 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ScanFace className="w-4 h-4 text-cyan-400" />
          <span>Face & ID verification</span>
        </div>

        {face.kind === 'verified' && (
          <p className="text-sm text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Verified
          </p>
        )}

        {(face.kind === 'idle' || face.kind === 'message' || face.kind === 'starting') && (
          <button
            onClick={startFace}
            disabled={!consented || face.kind === 'starting'}
            className="w-full min-h-[44px] rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed text-neutral-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {face.kind === 'starting' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
            <span>{face.kind === 'starting' ? 'Starting…' : 'Start verification'}</span>
          </button>
        )}

        {(face.kind === 'in_progress' || face.kind === 'checking') && (
          <div className="space-y-2">
            <p className="text-xs text-neutral-300">
              Finish the steps on the verification page, then come back here.
            </p>
            <button
              onClick={() => checkFace(face.sessionId)}
              disabled={face.kind === 'checking'}
              className="w-full min-h-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {face.kind === 'checking' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>I've finished — check my result</span>
            </button>
          </div>
        )}

        {face.kind === 'message' && (
          <p className={`text-xs flex items-start gap-1.5 ${face.tone === 'error' ? 'text-red-300' : 'text-amber-300'}`}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{face.text}</span>
          </p>
        )}
      </div>

      {/* Voice */}
      {!hideVoice && (
      <div className="p-3 rounded-xl bg-neutral-900/70 border border-white/10 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Mic className="w-4 h-4 text-purple-400" />
          <span>Voice verification</span>
        </div>
        <button
          onClick={startVoice}
          className="w-full min-h-[40px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-xs cursor-pointer"
        >
          Set up voice verification
        </button>
        {voiceMessage && <p className="text-xs text-amber-300">{voiceMessage}</p>}
      </div>
      )}
    </div>
  );
};
