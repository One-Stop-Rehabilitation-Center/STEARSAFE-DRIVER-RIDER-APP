import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  Mail,
  Megaphone,
  MessageSquareHeart,
  ShieldCheck,
} from 'lucide-react';
import {
  AdChannelTarget,
  AdPackageId,
  TEARSAFE_MEETING_PORTAL_URL,
  TEARS_AD_CONTACT_EMAIL,
  buildAdRequestMailto,
  getSafeAdPackages,
  hasBlockedDollarPrice,
  validateShoutoutText,
} from '../utils/tearsMediaRules';

interface TearsAdvertisingAndShoutoutsProps {
  defaultChannel: AdChannelTarget;
  speakText?: (text: string) => void;
}

interface PendingShoutout {
  id: string;
  sender: string;
  message: string;
  submittedAt: string;
  status: 'pending_approval';
}

export const TearsAdvertisingAndShoutouts: React.FC<TearsAdvertisingAndShoutoutsProps> = ({
  defaultChannel,
  speakText,
}) => {
  const safePackages = getSafeAdPackages();

  // Ad request form state (zero prices anywhere)
  const [packageId, setPackageId] = useState<AdPackageId>('spot_30s');
  const [customPackageName, setCustomPackageName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [channel, setChannel] = useState<AdChannelTarget>(defaultChannel);
  const [meetingTimes, setMeetingTimes] = useState('');
  const [notes, setNotes] = useState('');
  const [adFeedback, setAdFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [lastDraftBody, setLastDraftBody] = useState<string | null>(null);

  // Free community shout-outs state (280 chars max, no links/phones, approval required)
  const [shoutoutSender, setShoutoutSender] = useState('');
  const [shoutoutText, setShoutoutText] = useState('');
  const [shoutoutError, setShoutoutError] = useState<string | null>(null);
  const [pendingShoutouts, setPendingShoutouts] = useState<PendingShoutout[]>([]);

  const priceDetectedInForm =
    hasBlockedDollarPrice(customPackageName) || hasBlockedDollarPrice(notes);

  const handleOpenEmailRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const res = buildAdRequestMailto({
      packageId,
      customPackageName,
      businessName,
      contactName,
      contactEmail,
      contactPhone,
      channel,
      meetingTimes,
      notes,
    });

    if (!res.ok || !res.mailtoUrl) {
      setAdFeedback({ kind: 'err', text: res.error || 'Please check the form fields.' });
      return;
    }

    setLastDraftBody(`To: ${TEARS_AD_CONTACT_EMAIL}\nSubject: ${res.subject}\n\n${res.body}`);
    setAdFeedback({
      kind: 'ok',
      text: `Email draft opened for ${TEARS_AD_CONTACT_EMAIL}. We will reply to set up your meeting.`,
    });
    speakText?.('Opened your email app with your advertising inquiry for T.E.A.R.S. Channel.');
    window.location.href = res.mailtoUrl;
  };

  const handleCopyDraft = async () => {
    if (!lastDraftBody) return;
    try {
      await navigator.clipboard.writeText(lastDraftBody);
      setAdFeedback({
        kind: 'ok',
        text: `Copied inquiry draft. Paste and send to ${TEARS_AD_CONTACT_EMAIL}.`,
      });
    } catch {
      setAdFeedback({
        kind: 'ok',
        text: `Send your inquiry to ${TEARS_AD_CONTACT_EMAIL}.`,
      });
    }
  };

  const handleSubmitShoutout = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateShoutoutText(shoutoutText);
    if (!check.ok) {
      setShoutoutError(check.error || 'Shout-out could not be submitted.');
      return;
    }
    setShoutoutError(null);
    const entry: PendingShoutout = {
      id: `SHOUT-${Date.now()}`,
      sender: shoutoutSender.trim() || 'Community Listener',
      message: check.cleaned,
      submittedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'pending_approval',
    };
    setPendingShoutouts((prev) => [entry, ...prev].slice(0, 6));
    setShoutoutText('');
    speakText?.('Shout-out received for review. Nothing airs until approved by T.E.A.R.S. Channel.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* LEFT: Advertise on T.E.A.R.S. (Price-Free Custom Inquiry) */}
      <section className="lg:col-span-7 p-5 rounded-3xl bg-[#0b1120] border border-amber-500/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-amber-400" />
              <span>Advertise on T.E.A.R.S. Channel &amp; TEA Radio</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              Choose a spot type and send your details directly to{' '}
              <span className="text-amber-300 font-mono">{TEARS_AD_CONTACT_EMAIL}</span>. All sponsorship terms are discussed one-on-one—no preset prices are listed in the app.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[11px] font-semibold text-amber-300 shrink-0">
            Custom Quote Only
          </span>
        </div>

        {/* Package Selector (verified price-free) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {safePackages.map((pkg) => {
            const active = packageId === pkg.id;
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setPackageId(pkg.id)}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-white'
                    : 'bg-neutral-950 border-white/10 text-neutral-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold">{pkg.label}</div>
                <div className="text-[10px] text-neutral-400 mt-0.5 line-clamp-2">{pkg.summary}</div>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleOpenEmailRequest} className="space-y-3">
          {packageId === 'custom' && (
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Describe Your Custom Package (no dollar amounts)
              </label>
              <input
                type="text"
                maxLength={100}
                value={customPackageName}
                onChange={(e) => setCustomPackageName(e.target.value)}
                placeholder="e.g., Weekend community event sponsorship"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Business or Organization Name *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Detroit Local Business"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Your Name *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Contact full name"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                maxLength={100}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@yourbusiness.com"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                maxLength={30}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="(313) 000-0000"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Where Would You Like to Air?
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'tv', label: 'TV' },
                    { id: 'radio', label: 'Radio' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChannel(opt.id)}
                    className={`min-h-[38px] rounded-xl border text-xs font-bold transition cursor-pointer ${
                      channel === opt.id
                        ? 'bg-amber-400 text-neutral-950 border-amber-300'
                        : 'bg-neutral-950 text-neutral-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Good Days &amp; Times to Meet
              </label>
              <input
                type="text"
                maxLength={120}
                value={meetingTimes}
                onChange={(e) => setMeetingTimes(e.target.value)}
                placeholder="e.g., Tue/Thu afternoons EST"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
              Campaign Goals or Notes (Optional — no dollar figures)
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tell us about your business or community announcement..."
              className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400 resize-none"
            />
          </div>

          {priceDetectedInForm && (
            <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/45 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>
                <strong>Price content check triggered:</strong> Dollar amounts are blocked from T.E.A.R.S. ad packages. Remove any price figures to continue.
              </span>
            </div>
          )}

          {adFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                adFeedback.kind === 'ok'
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/40 border-red-500/40 text-red-200'
              }`}
            >
              {adFeedback.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <span>{adFeedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={priceDetectedInForm}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-neutral-950 font-bold text-xs flex items-center gap-2 cursor-pointer transition"
            >
              <Mail className="w-4 h-4" />
              <span>Open Email to {TEARS_AD_CONTACT_EMAIL}</span>
            </button>

            {lastDraftBody && (
              <button
                type="button"
                onClick={handleCopyDraft}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Draft</span>
              </button>
            )}

            {TEARSAFE_MEETING_PORTAL_URL ? (
              <a
                href={TEARSAFE_MEETING_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 font-bold text-xs flex items-center gap-1.5"
              >
                <Calendar className="w-4 h-4" />
                <span>Schedule a Meeting</span>
              </a>
            ) : (
              <span className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                <span>We&apos;ll reply to your email to set up the meeting.</span>
              </span>
            )}
          </div>
        </form>
      </section>

      {/* RIGHT: Free Community Shout-Outs (280 chars max, no links/phones, moderated) */}
      <section className="lg:col-span-5 p-5 rounded-3xl bg-[#0b1120] border border-cyan-500/30 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <MessageSquareHeart className="w-5 h-5 text-cyan-400" />
                <span>Free Community Shout-Outs</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Send a free birthday wish, driver thank-you, or community hello. Max 280 characters—no links or phone numbers.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300 shrink-0">
              FREE
            </span>
          </div>

          <form onSubmit={handleSubmitShoutout} className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-neutral-300 block mb-1">
                Your First Name or City (Optional)
              </label>
              <input
                type="text"
                maxLength={50}
                value={shoutoutSender}
                onChange={(e) => setShoutoutSender(e.target.value)}
                placeholder="e.g., Denise from Detroit"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-neutral-300">
                  Your Shout-Out Message
                </label>
                <span
                  className={`text-[11px] font-mono ${
                    shoutoutText.length > 260 ? 'text-amber-300' : 'text-neutral-400'
                  }`}
                >
                  {shoutoutText.length} / 280
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={280}
                value={shoutoutText}
                onChange={(e) => {
                  setShoutoutText(e.target.value);
                  if (shoutoutError) setShoutoutError(null);
                }}
                placeholder="Happy birthday to Aunt Brenda in Midtown! Stay safe out there!"
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 resize-none"
              />
            </div>

            {shoutoutError && (
              <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{shoutoutError}</span>
              </div>
            )}

            <div className="p-2.5 rounded-xl bg-neutral-950 border border-white/10 text-[11px] text-neutral-400 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-neutral-200">Moderation rule:</strong> Nothing airs until reviewed and approved by T.E.A.R.S. Channel. Links and phone numbers are automatically blocked.
              </span>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs transition cursor-pointer"
            >
              Submit Free Shout-Out for Approval
            </button>
          </form>
        </div>

        {pendingShoutouts.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-white/10">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Your Submitted Shout-Outs (Pending Review)
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {pendingShoutouts.map((s) => (
                <div
                  key={s.id}
                  className="p-2.5 rounded-xl bg-neutral-950 border border-white/10 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-white">{s.sender}</span>
                    <span className="text-amber-300 font-mono">Pending Approval · {s.submittedAt}</span>
                  </div>
                  <p className="text-neutral-300 leading-relaxed">{s.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
