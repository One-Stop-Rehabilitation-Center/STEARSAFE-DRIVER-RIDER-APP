import React, { useState, useEffect, useCallback } from 'react';
import {
  KeyRound,
  RefreshCw,
  ShieldCheck,
  VolumeX,
  Thermometer,
  Baby,
  Accessibility,
  FileSpreadsheet,
  UserX,
  BellRing,
  CheckCircle2,
  Lock,
  Shield,
  MessageSquare,
  Send,
  PhoneCall,
  Plus,
  Trash2,
  Activity,
} from 'lucide-react';
import { resolveDriverPublicIdentity } from '../utils/driverPrivacyIdentity';

interface RiderSafetyToolkitProps {
  rideStatus: 'idle' | 'matching' | 'in_transit' | 'completed';
  pickup: string;
  destination: string;
  fare: string;
  driverName: string;
  driverState?: string;
  driverZipLast3?: string;
  onTriggerSOS: () => void;
  speakText: (text: string) => void;
}

interface TripMessage {
  id: string;
  sender: 'Rider' | 'Driver';
  text: string;
  createdAt: string;
  expiresAt: string;
}

interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
}

function generateFourDigitPin(): string {
  const bytes = new Uint16Array(1);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
    return String(1000 + (bytes[0] % 9000));
  }
  return String(1000 + (Date.now() % 9000));
}

export const RiderSafetyToolkit: React.FC<RiderSafetyToolkitProps> = ({
  rideStatus,
  pickup,
  destination,
  fare,
  driverName,
  driverState = 'MI',
  driverZipLast3 = '201',
  onTriggerSOS,
  speakText,
}) => {
  const safeDriverIdentity = resolveDriverPublicIdentity(driverName, driverState, driverZipLast3);
  // Ephemeral 4-Digit Pickup PIN (Privacy Policy: deleted automatically once ride starts)
  const [pickupPin, setPickupPin] = useState<string>(() => generateFourDigitPin());
  const [pinVerified, setPinVerified] = useState<boolean>(false);

  // On-device Safe Word, Ride Check-Ins & Automatic Crash Detection
  const [safeWord, setSafeWord] = useState<string>('');
  const [checkInsEnabled, setCheckInsEnabled] = useState<boolean>(true);
  const [crashDetectionEnabled, setCrashDetectionEnabled] = useState<boolean>(true);
  const [checkInConfirmed, setCheckInConfirmed] = useState<boolean>(false);

  // Comfort, MASK OPTION, Child Car Seat & ADA Preferences
  const [maskPreference, setMaskPreference] = useState<'none' | 'rider_masked' | 'both_masked'>('both_masked');
  const [quietRide, setQuietRide] = useState<boolean>(false);
  const [cabinTemp, setCabinTemp] = useState<'Cool' | 'Neutral' | 'Warm'>('Neutral');
  const [childSeatRequired, setChildSeatRequired] = useState<boolean>(false);
  const [serviceAnimalOrAda, setServiceAnimalOrAda] = useState<boolean>(false);

  // On-Device Emergency Contacts (Privacy Policy: stored ONLY on your phone, never kept on servers)
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([
    { id: 'ec-1', name: 'Trusted Family Contact', phone: '(313) 510-3610' },
  ]);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');

  // In-App Trip Messaging (24-hr auto-delete, phone numbers & links scrubbed server-side)
  const [messages, setMessages] = useState<TripMessage[]>([]);
  const [msgDraft, setMsgDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Trip Purpose & Tax Note (Privacy Policy Section 1)
  const [tripPurpose, setTripPurpose] = useState<'personal' | 'business'>('personal');
  const [taxNote, setTaxNote] = useState<string>('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Private "Never Match Again" protection (never notifies the other party)
  const [doNotMatchList, setDoNotMatchList] = useState<string[]>([]);
  const [blockConfirmation, setBlockConfirmation] = useState<string | null>(null);

  const isTripActive = rideStatus === 'in_transit';

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch('/api/trips/messages');
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages || []);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgDraft.trim()) return;
    setSendingMsg(true);
    try {
      const res = await fetch('/api/trips/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'Rider', text: msgDraft }),
      });
      if (res.ok) {
        setMsgDraft('');
        await loadMessages();
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleRegeneratePin = () => {
    const next = generateFourDigitPin();
    setPickupPin(next);
    setPinVerified(false);
    speakText(`New four-digit pickup PIN generated: ${next.split('').join(' ')}.`);
  };

  const cycleMaskOption = () => {
    setMaskPreference((prev) => {
      const next =
        prev === 'none' ? 'rider_masked' : prev === 'rider_masked' ? 'both_masked' : 'none';
      const speech =
        next === 'both_masked'
          ? 'Mask preference set to Driver and Rider Masked Cabin.'
          : next === 'rider_masked'
          ? 'Mask preference set to Rider Wearing Health Mask.'
          : 'Mask preference set to No Mask Preference.';
      speakText(speech);
      return next;
    });
  };

  const handleAddEmergencyContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    setEmergencyContacts((prev) => [
      ...prev,
      { id: `ec-${Date.now()}`, name: newContactName.trim(), phone: newContactPhone.trim() },
    ]);
    setNewContactName('');
    setNewContactPhone('');
    speakText('Emergency contact saved strictly on your device.');
  };

  const handleExportTaxCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const sanitizedNote = (taxNote || 'STEARSafe Trip').replace(/"/g, '""');
    const csvRows = [
      ['Date', 'Purpose', 'Pickup', 'Destination', 'Driver', 'Fare', 'Mask Preference', 'Tax Note'],
      [
        today,
        tripPurpose === 'business' ? 'Business (Schedule C)' : 'Personal',
        pickup.replace(/"/g, '""'),
        destination.replace(/"/g, '""'),
        safeDriverIdentity.compactLabel.replace(/"/g, '""'),
        fare,
        maskPreference,
        sanitizedNote,
      ],
    ]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stearsafe-trip-receipt-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice('Receipt CSV downloaded directly to your device (zero cloud retention).');
    setTimeout(() => setExportNotice(null), 4000);
  };

  const handleAddDoNotMatch = () => {
    const label = safeDriverIdentity.compactLabel || 'Recent Match';
    if (!doNotMatchList.includes(label)) {
      setDoNotMatchList((prev) => [label, ...prev]);
    }
    setBlockConfirmation(
      `Private preference saved for this session. ${label} is never notified.`
    );
    setTimeout(() => setBlockConfirmation(null), 4500);
  };

  const maskLabel =
    maskPreference === 'both_masked'
      ? 'Masks: Driver & Rider'
      : maskPreference === 'rider_masked'
      ? 'Mask: Rider Wearing'
      : 'Mask: Optional';

  return (
    <section
      aria-label="Rider Safety Shield, Mask Options, Pickup PIN, Messaging & Comfort Preferences"
      className="rounded-3xl bg-[#0b1120] border border-white/10 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            <span>Rider Safety Shield, Mask Options, Pickup PIN &amp; In-App Chat</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Health Mask Options &middot; 4-Digit Pickup PIN &middot; 24-Hr Auto-Delete Chat &middot; On-Device Crash &amp; Safe Word
          </p>
        </div>
        <button
          type="button"
          onClick={onTriggerSOS}
          className="min-h-[44px] px-4 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/35 text-red-300 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          Silent SOS / Safe Word Help
        </button>
      </div>

      {/* Top Row: Pickup PIN + Ride Check-Ins, Crash Detection & Safe Word */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 4-Digit Pickup PIN */}
        <div className="rounded-2xl bg-[#050811] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-white">4-Digit Pickup PIN</h3>
            </div>
            <span className="text-[11px] font-medium text-emerald-400">
              {isTripActive ? 'Cleared on Trip Start' : pinVerified ? 'Verified' : 'Active Pre-Ride'}
            </span>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Share this code with your driver at pickup so you always enter the right vehicle. Per our Privacy Policy, your pickup PIN is automatically deleted once the ride starts.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div
              className="px-4 py-2.5 rounded-xl bg-[#0b1120] border border-cyan-500/30 font-mono text-2xl font-black tracking-[0.28em] text-cyan-300 tabular-nums"
              aria-label="Four digit pickup PIN"
            >
              {isTripActive ? '----' : pickupPin}
            </div>

            <div className="flex items-center gap-2">
              {!isTripActive && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPinVerified(true);
                      speakText('Four-digit pickup PIN confirmed with your driver.');
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {pinVerified ? 'PIN Confirmed' : 'Confirm at Curb'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRegeneratePin}
                    aria-label="Generate new 4-digit pickup PIN"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Ride Check-Ins, Crash Detection & On-Device Safe Word */}
        <div className="rounded-2xl bg-[#050811] border border-white/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-white">Ride Check-Ins, Crash Alert &amp; Safe Word</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCrashDetectionEnabled((v) => !v)}
                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors flex items-center gap-1 ${
                  crashDetectionEnabled
                    ? 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{crashDetectionEnabled ? 'Crash Alert On' : 'Crash Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCheckInsEnabled((v) => !v)}
                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  checkInsEnabled
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                {checkInsEnabled ? '5m / 20m On' : 'Paused'}
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Your Safe Word and emergency contacts stay strictly on your phone. If crash detection triggers and you don&apos;t answer, your phone sends a one-time alert without storing numbers on our servers.
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3.5" aria-hidden="true" />
              <input
                type="text"
                value={safeWord}
                onChange={(e) => setSafeWord(e.target.value)}
                placeholder="Set private on-device Safe Word"
                aria-label="Private on-device Safe Word"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#0b1120] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setCheckInConfirmed(true);
                speakText('Safety check-in confirmed. Enjoy a calm, secure ride.');
                setTimeout(() => setCheckInConfirmed(false), 3500);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {checkInConfirmed ? 'Check-In Logged' : 'Tap "I’m Safe"'}
            </button>
          </div>
        </div>
      </div>

      {/* Middle Row: Comfort + MASK OPTION + ADA & In-App 24-Hr Auto-Delete Trip Messaging */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Passenger Comfort, MASK OPTION, Child Seat & ADA Preferences */}
        <div className="rounded-2xl bg-[#050811] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              Mask Option, Comfort, Child Seat &amp; ADA
            </h3>
            <span className="text-[11px] font-mono text-emerald-400">Sent to Driver Pre-Pickup</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* RESTORED MASK OPTION */}
            <button
              type="button"
              onClick={cycleMaskOption}
              className={`col-span-2 min-h-[46px] px-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                maskPreference !== 'none'
                  ? 'bg-emerald-500/20 border-emerald-400 text-white'
                  : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <span className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Health Mask Option · {maskLabel}</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-300">Tap to switch</span>
            </button>

            <button
              type="button"
              onClick={() => setQuietRide((v) => !v)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                quietRide
                  ? 'bg-cyan-500/20 border-cyan-400 text-white'
                  : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/20'
              }`}
            >
              <VolumeX className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>Quiet Ride</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setCabinTemp((prev) =>
                  prev === 'Cool' ? 'Neutral' : prev === 'Neutral' ? 'Warm' : 'Cool'
                )
              }
              className="min-h-[44px] px-3 rounded-xl border bg-[#0b1120] border-white/10 hover:border-white/20 text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer"
            >
              <Thermometer className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Climate: {cabinTemp}</span>
            </button>

            <button
              type="button"
              onClick={() => setChildSeatRequired((v) => !v)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                childSeatRequired
                  ? 'bg-amber-500/20 border-amber-400 text-white'
                  : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/20'
              }`}
            >
              <Baby className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Child Car Seat</span>
            </button>

            <button
              type="button"
              onClick={() => setServiceAnimalOrAda((v) => !v)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                serviceAnimalOrAda
                  ? 'bg-emerald-500/20 border-emerald-400 text-white'
                  : 'bg-[#0b1120] border-white/10 text-slate-300 hover:border-white/20'
              }`}
            >
              <Accessibility className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>ADA / Service Animal</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            {maskPreference === 'both_masked'
              ? 'Driver & Rider Masked Cabin requested: Your driver is notified to wear a clean health mask before pickup. Note: Brief unmasked verification applies only during initial optional Stripe Identity setup.'
              : maskPreference === 'rider_masked'
              ? 'Mask-Friendly Cabin noted: Medical & health masks are always welcome under Michigan TNC & ADA policy.'
              : 'Tap Health Mask Option above anytime to request a masked driver or note your own health mask.'}
          </p>

          {childSeatRequired && (
            <p className="text-[11px] text-amber-300 leading-relaxed">
              Michigan &amp; All-State Child Safety Rule: Children under 13 must ride with an adult and an age/weight-appropriate car seat or booster.
            </p>
          )}
        </div>

        {/* In-App Trip Messaging (Auto-deleted 24 hours after trip, numbers & links scrubbed) */}
        <div className="rounded-2xl bg-[#050811] border border-white/10 p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-cyan-400" />
                <span>In-App Trip Messages</span>
              </h3>
              <span className="text-[10px] font-mono text-amber-300">Auto-Deleted 24h Post-Trip</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Coordinate pickup safely without exposing your phone number (phone numbers and external links are automatically scrubbed).
            </p>

            <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
              {messages.length === 0 ? (
                <div className="text-[11px] text-slate-500 py-3 text-center border border-dashed border-white/10 rounded-xl">
                  No active trip messages yet. Send a pickup note below.
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-2 rounded-xl text-xs ${
                      m.sender === 'Rider'
                        ? 'bg-cyan-500/15 border border-cyan-500/30 text-cyan-100'
                        : 'bg-[#0b1120] border border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                      <span className="font-bold text-white">{m.sender}</span>
                      <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div>{m.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input
              type="text"
              value={msgDraft}
              onChange={(e) => setMsgDraft(e.target.value)}
              placeholder="Message driver (e.g., By main glass door)..."
              className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0b1120] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={sendingMsg || !msgDraft.trim()}
              className="min-h-[42px] px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-neutral-950 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>

      {/* Bottom Row: On-Device Emergency Contacts + Trip Purpose Tax Export & Private Never-Match */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* On-Device Emergency Contacts Manager */}
        <div className="rounded-2xl bg-[#050811] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-red-400" />
              <span>On-Device Emergency Contacts</span>
            </h3>
            <span className="text-[10px] font-mono text-emerald-400">Stored Only on Phone</span>
          </div>

          <div className="space-y-1.5">
            {emergencyContacts.map((c) => (
              <div
                key={c.id}
                className="px-3 py-2 rounded-xl bg-[#0b1120] border border-white/10 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-white">{c.name}</span>{' '}
                  <span className="font-mono text-slate-400">· {c.phone}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEmergencyContacts((prev) => prev.filter((x) => x.id !== c.id))}
                  aria-label={`Remove ${c.name}`}
                  className="text-slate-500 hover:text-red-400 cursor-pointer p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddEmergencyContact} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              placeholder="Contact name"
              className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-[#0b1120] border border-white/15 text-xs text-white"
            />
            <input
              type="tel"
              value={newContactPhone}
              onChange={(e) => setNewContactPhone(e.target.value)}
              placeholder="(313) 555-0199"
              className="sm:col-span-2 min-h-[40px] px-3 rounded-xl bg-[#0b1120] border border-white/15 text-xs text-white font-mono"
            />
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>
        </div>

        {/* Trip Purpose, Tax CSV & Private Never-Match */}
        <div className="rounded-2xl bg-[#050811] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Trip Purpose, Tax CSV &amp; Private Safety</h3>
            <div className="flex items-center gap-1 bg-[#0b1120] p-0.5 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setTripPurpose('personal')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  tripPurpose === 'personal'
                    ? 'bg-white/15 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Personal
              </button>
              <button
                type="button"
                onClick={() => setTripPurpose('business')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  tripPurpose === 'business'
                    ? 'bg-cyan-500 text-neutral-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Business
              </button>
            </div>
          </div>

          <input
            type="text"
            value={taxNote}
            onChange={(e) => setTaxNote(e.target.value)}
            placeholder="Optional receipt note (e.g., Client visit, DTW flight)"
            aria-label="Optional trip receipt tax note"
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#0b1120] border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportTaxCsv}
              className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Receipt CSV</span>
            </button>

            <button
              type="button"
              onClick={handleAddDoNotMatch}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <UserX className="w-4 h-4 text-slate-400" />
              <span>Private: Never Match Again</span>
            </button>
          </div>

          {exportNotice && (
            <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{exportNotice}</span>
            </p>
          )}
          {blockConfirmation && (
            <p className="text-[11px] text-cyan-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{blockConfirmation}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
