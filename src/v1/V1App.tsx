import React, { useCallback, useEffect, useState } from 'react';
import { getAccessPrefs, setAccessPrefs } from './accessibility';
import { VehicleCare } from './VehicleCare';
import { EmergencyContacts } from './EmergencyContacts';
import { SuggestIdea } from './SuggestIdea';
import { RingLinkCard, pendingRingLink } from './RingLinkCard';
import { SplitPayScreen } from './RideOptions';
import { CommunityDiscountSettings } from './CommunityDiscount';
import { FavoritesSettings } from './Favorites';
import { CarInviteCard, pendingCarInvite, clearCarInvite } from './FamilyDrivers';
import { BadgesScreen, badgeLinkInUrl } from './badges/BadgesScreen';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { ShieldCheck, Settings, X, Loader2, Car, Tv, Mic, MicOff, User as UserIcon } from 'lucide-react';
import { auth, firebaseConfigured } from './firebase';
import { useMyJobs, useOpenJobs, useProfile } from './data';
import { loadDriveTime } from '../lib/driveTime';
import { call, authFetch } from './api';
import { apiUrl } from '../lib/api';
import { AuthScreen } from './AuthScreen';
import { ProfileSetup } from './ProfileSetup';
import { RiderHome } from './RiderHome';
import { DriverHome } from './DriverHome';
import { SOSEmergencyAlert } from '../components/SOSEmergencyAlert';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { DriverPhotoSetup, OfflineNotice } from './TripExtras';
import { Capacitor } from '@capacitor/core';
import { UpcomingRideBanner } from './UpcomingRideBanner';
import { VehiclesScreen } from './VehiclesScreen';
import { PartnerScreen } from './PartnerScreen';
import { FranchiseScreen } from './FranchiseScreen';
import { HomeBillboard } from './HomeBillboard';
import { MediaScreen, MediaLauncher } from './MediaScreen';
import { InsuranceScreen, InsuranceLauncher } from './InsuranceScreen';
import { CarShareScreen, CarShareLauncher } from './CarShareScreen';
import { TranslatorScreen, TranslatorLauncher } from './TranslatorScreen';
import { RoadWatchScreen, RoadWatchLauncher } from './RoadWatchScreen';
import { GroupsScreen } from './GroupsScreen';
import { DriverSignScreen, DriverSignLauncher, VerifyDriverScreen } from './DriverSign';
import { AlertInviteScreen, AlertStopScreen } from './VehicleAlerts';
import { watchForMissingModule } from './guardModule';
import { HandoffCard } from './SafeWayHome';
import { SafeWordSetting, SpeedSetting, sendSilentSos, useSpeedAlert } from './TripSafety';
import { TrafficStopScreen } from './TrafficStop';
import { WellnessScreen, useStretchReminder } from './WellnessScreen';
import { CrashCountdown, MedicalCheck, useCrashDetection, crashDetectionOn, setCrashDetection } from './CrashDetection';
import { DriverPartnerLinks, LicensingAdminScreen } from './PartnersScreen';
import { LANGUAGES } from '../../shared/language/languages';
import { useHandsFree } from './useHandsFree';
import { handsFreeLabel } from '../../shared/safety/handsFree';
import { otherApps, tearsLink, odysseyLink, oneStopCard } from '../../shared/family/apps';
import { syncReminders } from './reminders';
import { useVoiceCommands } from './voice/useVoiceCommands';
import { installGamepadNav, setNowPlaying } from '../../shared/family/bluetooth';
import { langByCode } from '../../shared/language/languages';
import { currentLanguage, translateShort, useLanguage, setLanguage } from './language';
import { reply as voiceReply, travelLink, type VoiceResult } from '../../shared/voice/commands';

const MODE_KEY = 'stearsafe.mode';

/** Says a line in the user's language (translated when it isn't English). */
async function localizedSay(text: string) {
  const lang = currentLanguage();
  speakText(lang === 'en' ? text : await translateShort(text, lang, 'en'), lang);
}

function speakText(text: string, lang?: string) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = getAccessPrefs().speechRate;
    const l = langByCode(lang ?? currentLanguage());
    if (l) u.lang = l.speech;
    window.speechSynthesis.speak(u);
  } catch {
    /* ignore */
  }
}

export const V1App: React.FC = () => {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // A rider scanned a driver's window sign (?verifyDriver=…). Works signed in or not.
  const [verifyToken, setVerifyToken] = useState<string | null>(() => {
    try { return new URLSearchParams(window.location.search).get('verifyDriver'); } catch { return null; }
  });
  // A friend's split-fare link (?split=…). Works without an account.
  const [splitKey, setSplitKey] = useState<string | null>(() => {
    try { const q = new URLSearchParams(window.location.search); if (q.get('splitPaid') === '1') return 'paid'; const k = q.get('split'); return k && /^[\w-]{1,64}\.[0-9a-f]{32}$/.test(k) ? k : null; } catch { return null; }
  });
  // Vehicle alert-list invite (?alertInvite=…) and "stop alerts" (?alertStop=…) links. Work signed in or not.
  // Ring account linking: person arrives from Ring with ?ringLink=… and confirms after signing in.
  const [ringLinkId, setRingLinkId] = useState<string | null>(() => pendingRingLink());
  // Family/guest driver invite for someone's car (?carInvite=…), accepted after signing in.
  const [carInvite, setCarInvite] = useState<string | null>(() => pendingCarInvite());
  // "I don't feel well" medical check (button in the trip emergency panel, or the voice command).
  const [medicalOpen, setMedicalOpen] = useState(false);
  useEffect(() => {
    const open = () => setMedicalOpen(true);
    const care = () => setScreen('vehiclecare');
    window.addEventListener('stearsafe:medical', open);
    window.addEventListener('stearsafe:open-care', care);
    return () => { window.removeEventListener('stearsafe:medical', open); window.removeEventListener('stearsafe:open-care', care); };
  }, []);
  const [alertLink, setAlertLink] = useState<{ kind: 'invite' | 'stop'; token: string } | null>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const i = p.get('alertInvite'), st = p.get('alertStop');
      return i ? { kind: 'invite', token: i } : st ? { kind: 'stop', token: st } : null;
    } catch { return null; }
  });
  const [mode, setMode] = useState<'rider' | 'driver'>(() => {
    try {
      return localStorage.getItem(MODE_KEY) === 'driver' ? 'driver' : 'rider';
    } catch {
      return 'rider';
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screen, setScreen] = useState<'home' | 'vehicles' | 'partner' | 'franchise' | 'media' | 'insurance' | 'carshare' | 'translator' | 'roadwatch' | 'groups' | 'sign' | 'partners' | 'licensing' | 'trafficstop' | 'wellness' | 'vehiclecare' | 'badges'>(() => (badgeLinkInUrl() ? 'badges' : 'home'));
  const [editing, setEditing] = useState<null | 'profile' | 'become_driver'>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sosTrigger, setSosTrigger] = useState(0);
  const lang = useLanguage();
  const [voiceLink, setVoiceLink] = useState<{ href: string; label: string } | null>(null);
  const voice = useVoiceCommands((r: NonNullable<VoiceResult>) => {
    const a = r.action;
    setVoiceLink(null);
    void localizedSay(voiceReply(a));
    if (a.kind === 'sos') { setSettingsOpen(false); setSosTrigger((n) => n + 1); return; }
    if (a.kind === 'medical') { setSettingsOpen(false); setMedicalOpen(true); return; }
    if (a.kind === 'stop') { voice.stop(); return; }
    if (a.kind === 'media') { setSettingsOpen(false); setScreen('media'); return; }
    if (a.kind === 'book') {
      setSettingsOpen(false); setEditing(null); setScreen('home'); setMode('rider');
      // RiderHome picks this up and fills in the service and destination.
      setTimeout(() => window.dispatchEvent(new CustomEvent('stearsafe:book', { detail: { service: a.service, to: a.to } })), 0);
      return;
    }
    if (a.kind === 'travel') {
      const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
      // Phones block pages opened without a tap, so show a button instead of opening it.
      setVoiceLink({ href: travelLink(a.what, a.to, env.VITE_TRAVEL_BOOKING_URL || undefined), label: a.what === 'flight' ? `Open flights${a.to ? ` to ${a.to}` : ''}` : `Open places to stay${a.to ? ` in ${a.to}` : ''}` });
    }
    setBanner(voiceReply(a));
  });

  useEffect(() => {
    if (!firebaseConfigured) return;
    return onAuthStateChanged(auth(), (u) => setUser(u));
  }, []);

  // Bluetooth: controllers and remotes move around the screen; outside the radio screen, the headset or
  // steering-wheel button starts and stops listening for "Hey STEARSafe".
  useEffect(() => installGamepadNav(), []);
  useEffect(() => {
    if (screen === 'media') return;
    const toggle = () => (voice.on ? voice.stop() : voice.start());
    return setNowPlaying({ title: voice.on ? 'Listening for “Hey STEARSafe”' : 'STEARSafe', artist: 'Press play to talk' }, { play: toggle, pause: toggle });
  }, [screen, voice.on]); // eslint-disable-line react-hooks/exhaustive-deps

  // Messages after returning from Stripe Checkout / Stripe Identity.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('paid')) setBanner('Payment received. We’re finding your driver now.');
    else if (p.get('cancelled')) setBanner('Payment was cancelled. You can finish or cancel the request below.');
    else if (p.get('groupCard') === '1') setBanner('Group card saved. Group members can now bill rides to it.');
    else if (p.get('verified')) setBanner('Verification submitted. Tap “I’ve finished — check my result” to update your status.');
    if (p.toString()) window.history.replaceState({}, '', window.location.pathname);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  const uid = user?.uid ?? null;
  const profile = useProfile(uid);
  // Group invite links (?joinGroup=…) survive signing in, then open the Groups screen.
  const [joinToken, setJoinToken] = useState<string | null>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('joinGroup');
      if (t) sessionStorage.setItem('stearsafe-join-group', t);
      return t || sessionStorage.getItem('stearsafe-join-group');
    } catch { return null; }
  });
  // Partner company invite links (?joinPartner=…), same idea as group invites.
  const [partnerToken, setPartnerToken] = useState<string | null>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('joinPartner');
      if (t) sessionStorage.setItem('stearsafe-join-partner', t);
      return t || sessionStorage.getItem('stearsafe-join-partner');
    } catch { return null; }
  });
  const clearPartnerToken = () => { setPartnerToken(null); try { sessionStorage.removeItem('stearsafe-join-partner'); } catch { /* ignore */ } };
  useEffect(() => {
    if (uid && profile && partnerToken) setScreen('partners');
  }, [uid, !!profile, partnerToken]); // eslint-disable-line react-hooks/exhaustive-deps
  // STEARSafe staff see the licensing screen (the server decides who is staff).
  const [isStaff, setIsStaff] = useState(false);
  useEffect(() => {
    if (!uid) return;
    call('/api/v1/admin/partners', undefined, 'GET').then(() => setIsStaff(true)).catch(() => setIsStaff(false));
  }, [uid]);
  useEffect(() => {
    if (uid && profile && joinToken) setScreen('groups');
  }, [uid, !!profile, joinToken]); // eslint-disable-line react-hooks/exhaustive-deps
  const riderJobs = useMyJobs(uid, 'riderId');
  const driverJobs = useMyJobs(uid, 'driverId');
  const isDriver = profile?.roles?.driver === true;
  const effectiveMode = isDriver ? mode : 'rider';
  // Drivers go hands-free automatically during an active ride or while the vehicle moves.
  const handsFree = useHandsFree({ isDriver, driverMode: effectiveMode === 'driver', driverJobs, speak: speakText });
  // Video is allowed for parked drivers waiting for rides; it locks in hands-free mode (active ride or moving).
  const videoLocked = handsFree.on;
  const launcherMode = handsFree.on ? 'driving' : effectiveMode === 'driver' ? 'driver_waiting' : 'rider';

  // While a waiting driver watches T.E.A.R.S., keep an eye on new ride requests so none are missed.
  const [driverOnline, setDriverOnline] = useState(false);
  useEffect(() => {
    if (effectiveMode !== 'driver') return setDriverOnline(false);
    const check = () => setDriverOnline(loadDriveTime().onlineSinceMs !== null);
    check();
    const t = window.setInterval(check, 5000);
    return () => window.clearInterval(t);
  }, [effectiveMode, screen]);
  // On the road: if the driver's own car is driven but its Guard module doesn't answer, alert its people.
  useEffect(() => {
    if (!uid || effectiveMode !== 'driver' || !driverOnline) return;
    let stop = () => undefined as void;
    let cancelled = false;
    call<{ vehicles: { id: string; guard: { paired: boolean } }[] }>('/api/v1/vehicles', undefined, 'GET')
      .then((r) => {
        const car = r.vehicles.find((x) => x.guard.paired);
        if (car && !cancelled) stop = watchForMissingModule(car.id, () => false);
      })
      .catch(() => undefined);
    return () => { cancelled = true; stop(); };
  }, [uid, effectiveMode, driverOnline]);
  const watchingRequests = useOpenJobs(profile?.approvedDriverTypes || [], effectiveMode === 'driver' && driverOnline && screen === 'media' && !!profile?.roles?.driver);
  const rideRequests = watchingRequests.filter((j) => j.riderId !== user?.uid).length;
  useEffect(() => {
    if (!handsFree.on) return;
    setSettingsOpen(false);
    setEditing(null);
    setScreen((s) => (s === 'vehicles' || s === 'partner' || s === 'franchise' || s === 'insurance' || s === 'carshare' || s === 'translator' ? 'home' : s));
  }, [handsFree.on]);

  // Keep phone reminders in step with scheduled trips (as rider and as driver).
  const reminderKey = [...riderJobs, ...driverJobs].map((j) => `${j.id}:${j.status}:${j.scheduledForMs ?? ''}`).join('|');
  useEffect(() => {
    if (!uid) return;
    syncReminders([...riderJobs, ...driverJobs]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, reminderKey]);

  const sosJob =
    (effectiveMode === 'rider' ? riderJobs : driverJobs).find((j) => ['accepted', 'arrived', 'in_progress'].includes(j.status)) ||
    null;
  const logSos = useCallback(
    (lat: number | null, lng: number | null) => {
      call('/api/v1/sos', { lat, lng, jobId: sosJob?.id }).catch(() => undefined);
    },
    [sosJob?.id]
  );

  // Automatic crash detection: drivers on duty, riders on a trip.
  const crashActive = !!uid && ((effectiveMode === 'driver' && driverOnline) || riderJobs.some((j) => j.status === 'in_progress'));
  const [crashPref, setCrashPref] = useState(crashDetectionOn);
  const crash = useCrashDetection(crashActive && crashPref);
  // Speed alerts for drivers on duty (posted limit + 5 mph).
  useSpeedAlert(!!uid && effectiveMode === 'driver' && driverOnline, speakText);
  // Stretch-stop reminder every 90 minutes on duty (circulation). Health data stays on the phone.
  useStretchReminder(!!uid && effectiveMode === 'driver' && driverOnline, speakText);
  // Safe word heard during a trip: quietly text emergency contacts. No sound, no banner.
  useEffect(() => {
    const onWord = () => { void sendSilentSos('safe_word', sosJob?.id ?? null).catch(() => undefined); };
    window.addEventListener('stearsafe:safe-word', onWord);
    return () => window.removeEventListener('stearsafe:safe-word', onWord);
  }, [sosJob?.id]);

  // Safe way home → book a priority STEARSafe ride from where the car is parked.
  useEffect(() => {
    const go = (e: Event) => {
      const from = (e as CustomEvent<{ from: { lat: number; lng: number } | null }>).detail?.from ?? null;
      setSettingsOpen(false);
      setEditing(null);
      setMode('rider');
      setScreen('home');
      setTimeout(() => window.dispatchEvent(new CustomEvent('stearsafe:book', { detail: { service: 'ride', safeWayHome: true, from } })), 0);
    };
    window.addEventListener('stearsafe:safe-ride', go);
    return () => window.removeEventListener('stearsafe:safe-ride', go);
  }, []);

  if (!firebaseConfigured) {
    return (
      <div className="min-h-screen bg-[#050811] text-white flex items-center justify-center p-6 text-center">
        <div className="max-w-md space-y-2">
          <h1 className="text-xl font-black">STEARSafe is not connected yet</h1>
          <p className="text-sm text-neutral-400">Add the VITE_FIREBASE_* settings to .env and rebuild. See STEARSAFE_V1_SETUP.md.</p>
        </div>
      </div>
    );
  }

  if (user === undefined || (user && profile === undefined)) {
    return (
      <div className="min-h-screen bg-[#050811] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-cyan-300 animate-spin" aria-label="Loading" />
      </div>
    );
  }

  if (alertLink && user !== undefined) {
    const close = () => { setAlertLink(null); try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ } };
    return alertLink.kind === 'invite' ? <AlertInviteScreen token={alertLink.token} signedIn={!!user} onDone={close} /> : <AlertStopScreen token={alertLink.token} onDone={close} />;
  }
  if (splitKey) {
    return <SplitPayScreen splitKey={splitKey} onDone={() => { setSplitKey(null); try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ } }} />;
  }
  if (verifyToken) {
    return <VerifyDriverScreen token={verifyToken} onDone={() => { setVerifyToken(null); try { window.history.replaceState({}, '', window.location.pathname); } catch { /* ignore */ } }} />;
  }

  if (!user) return <AuthScreen />;

  const deleteAccount = async () => {
    if (!window.confirm('Permanently delete your STEARSafe account? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await call('/api/v1/account/delete');
      await signOut(auth());
    } catch (err) {
      window.alert((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050811] text-white" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <OfflineNotice />
      <header className="sticky top-0 z-30 bg-[#050811]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-black">
            <ShieldCheck className="w-6 h-6 text-cyan-300" /> STEARSafe
          </div>
          {isDriver && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-900 border border-white/10" role="tablist" aria-label="Mode">
              <button role="tab" aria-selected={mode === 'rider'} onClick={() => setMode('rider')} className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${mode === 'rider' ? 'bg-cyan-500 text-neutral-950' : 'text-neutral-300'}`}>
                <UserIcon className="w-3.5 h-3.5" /> Rider
              </button>
              <button role="tab" aria-selected={mode === 'driver'} onClick={() => setMode('driver')} className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${mode === 'driver' ? 'bg-cyan-500 text-neutral-950' : 'text-neutral-300'}`}>
                <Car className="w-3.5 h-3.5" /> Driver
              </button>
            </div>
          )}
          <div className="flex items-center">
          {profile && (
            <button
              onClick={() => (voice.on ? voice.stop() : voice.start())}
              aria-pressed={voice.on}
              aria-label={voice.on ? 'Voice commands on. Tap to turn off.' : 'Turn on voice commands (Hey STEARSafe)'}
              className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-neutral-900 ${voice.on ? 'text-emerald-300' : 'text-neutral-300'}`}>
              {voice.on ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>
          )}
          {profile && (
            <button onClick={() => setScreen('media')} aria-label="Watch and listen: T.E.A.R.S. Channel and TEA Radio" className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-neutral-900 text-amber-300">
              <Tv className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={() => (handsFree.on ? setBanner('Settings open when you’re parked and the ride is over. SOS always works.') : setSettingsOpen(true))}
            aria-disabled={handsFree.on}
            aria-label={handsFree.on ? 'Settings (available when parked)' : 'Settings'} className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-neutral-900">
            <Settings className="w-5 h-5" />
          </button>
          </div>
        </div>
      </header>

      {handsFree.on && (
        <div className="sticky top-14 z-20 bg-[#05261a] shadow-lg shadow-black/40 border-b border-emerald-400/40" role="status" aria-live="polite">
          <div className="max-w-2xl mx-auto px-4 py-2 flex items-start gap-2.5">
            <span className="mt-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-200">Hands-free mode on · {handsFreeLabel(handsFree.reason)}</p>
              <p className="text-xs text-emerald-100/80">Video, settings and editing pause until the ride is over and you’re parked. SOS always works.</p>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-2xl mx-auto px-4 py-5 space-y-4">
        {user && ringLinkId && <RingLinkCard linkId={ringLinkId} onDone={() => setRingLinkId(null)} />}
        {user && carInvite && <CarInviteCard inviteKey={carInvite} onDone={() => { clearCarInvite(); setCarInvite(null); }} />}
        {(voice.on || voice.error) && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/40 text-sm" role="status" aria-live="polite">
            {voice.error ? <p>{voice.error}</p> : (
              <>
                <p className="font-semibold text-emerald-200">Listening while the app is open</p>
                <p className="text-xs text-neutral-300">Say “Hey STEARSafe, take me to …”, “OK STEARSafe, medical courier to …”, “Hey STEARSafe, find a flight to …” or “Help STEARSafe” for SOS.</p>
                {voice.heard && <p className="text-xs text-neutral-400 mt-1">Heard: “{voice.heard}”</p>}
              </>
            )}
            {voiceLink && (
              <a href={voiceLink.href} target="_blank" rel="noreferrer" className="mt-2 inline-block min-h-[44px] leading-[44px] px-4 rounded-xl bg-cyan-500 text-neutral-950 font-bold">{voiceLink.label}</a>
            )}
          </div>
        )}

        {banner && (
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/40 text-sm flex items-start justify-between gap-2">
            <span>{banner}</span>
            <button onClick={() => setBanner(null)} aria-label="Dismiss"><X className="w-4 h-4" /></button>
          </div>
        )}

        {profile && !editing && screen === 'home' && <HomeBillboard compact />}

        {profile && !editing && screen === 'home' && (
          <MediaLauncher mode={launcherMode} onOpen={() => setScreen('media')} />
        )}

        {profile && !editing && screen === 'home' && !handsFree.on && effectiveMode === 'rider' && (
          <InsuranceLauncher onOpen={() => setScreen('insurance')} />
        )}

        {profile && !editing && screen === 'home' && !handsFree.on && (
          <RoadWatchLauncher onOpen={() => setScreen('roadwatch')} />
        )}

        {profile && !editing && screen === 'home' && !handsFree.on && effectiveMode === 'driver' && (
          <DriverSignLauncher onOpen={() => setScreen('sign')} />
        )}

        {profile && !editing && screen === 'home' && !handsFree.on && effectiveMode === 'rider' && (
          <TranslatorLauncher onOpen={() => setScreen('translator')} />
        )}

        {profile && !editing && screen === 'home' && !handsFree.on && (effectiveMode === 'driver' ? !driverJobs.some((j) => ['accepted', 'arrived', 'in_progress'].includes(j.status)) : true) && (
          <CarShareLauncher onOpen={() => setScreen('carshare')} />
        )}

        {profile && !editing && <UpcomingRideBanner jobs={effectiveMode === 'driver' ? driverJobs : riderJobs} />}
        {profile && !editing && <HandoffCard />}
        {crash.needsPermission && (
          <button onClick={crash.allowMotion} className="w-full min-h-[48px] rounded-xl bg-amber-500 text-neutral-950 text-sm font-bold">Turn on crash detection (allow motion sensors)</button>
        )}
        {medicalOpen && <MedicalCheck jobId={sosJob?.id ?? null} speak={speakText} onDone={() => setMedicalOpen(false)} />}
        {crash.alarm && <CrashCountdown alarm={crash.alarm} jobId={sosJob?.id ?? null} speak={speakText} onDone={crash.clear} />}

        {profile && !editing && screen === 'partners' ? (
          <DriverPartnerLinks token={partnerToken} onDone={clearPartnerToken} onBack={() => { clearPartnerToken(); setScreen('home'); }} />
        ) : profile && !editing && screen === 'licensing' && isStaff ? (
          <LicensingAdminScreen onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'wellness' ? (
          <WellnessScreen onBack={() => setScreen('home')} isDriver={isDriver} />
        ) : profile && !editing && screen === 'badges' ? (
          <BadgesScreen onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'vehiclecare' ? (
          <VehicleCare onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'trafficstop' ? (
          <TrafficStopScreen onBack={() => setScreen('home')} onShowQr={() => setScreen('sign')} speak={speakText} />
        ) : profile && !editing && screen === 'sign' ? (
          <DriverSignScreen onBack={() => setScreen('home')} firstName={String(profile.name || 'Driver').split(' ')[0]} vehicle={[profile.vehicle?.color, profile.vehicle?.make, profile.vehicle?.model].filter(Boolean).join(' ')} />
        ) : profile && !editing && screen === 'groups' && uid ? (
          <GroupsScreen myUid={uid} joinToken={joinToken} onBack={() => { setScreen('home'); setJoinToken(null); try { sessionStorage.removeItem('stearsafe-join-group'); } catch { /* ignore */ } }} />
        ) : profile && !editing && screen === 'roadwatch' ? (
          <RoadWatchScreen onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'translator' && !handsFree.on ? (
          <TranslatorScreen onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'insurance' && !handsFree.on ? (
          <InsuranceScreen onBack={() => setScreen('home')} defaultName={profile.name} defaultEmail={user?.email ?? undefined} />
        ) : profile && !editing && screen === 'media' ? (
          <MediaScreen onBack={() => setScreen('home')} videoLocked={videoLocked} driverMode={effectiveMode === 'driver'} rideRequests={rideRequests} speak={speakText} />
        ) : profile && !editing && screen === 'carshare' && !handsFree.on ? (
          <CarShareScreen onBack={() => setScreen('home')} isDriver={profile.driverStatus === 'approved'} />
        ) : profile && !editing && screen === 'vehicles' ? (
          <VehiclesScreen onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'partner' ? (
          <PartnerScreen onBack={() => setScreen('home')} />
        ) : profile && !editing && screen === 'franchise' ? (
          <FranchiseScreen onBack={() => setScreen('home')} />
        ) : !profile || editing ? (
          <ProfileSetup
            existing={profile ?? null}
            startAsDriver={editing === 'become_driver'}
            onDone={() => {
              if (editing === 'become_driver') setMode('driver');
              setEditing(null);
            }}
            onCancel={profile ? () => setEditing(null) : undefined}
          />
        ) : effectiveMode === 'driver' ? (
          <DriverHome profile={profile} myJobs={driverJobs} speak={speakText} onEditProfile={() => setEditing('profile')} uid={user?.uid} handsFree={handsFree.on} />
        ) : (
          <RiderHome jobs={riderJobs} teen={profile?.ageGroup === 'teen'} discountOn={profile?.communityDiscount?.on === true} />
        )}
      </main>

      {profile && (
        <SOSEmergencyAlert
          rideStatus={sosJob ? 'in_transit' : 'idle'}
          vehicleModel={sosJob?.driverVehicle || profile.vehicle?.model || 'Unknown vehicle'}
          driverName={sosJob?.driverName || (effectiveMode === 'driver' ? profile.name : 'Unknown driver')}
          pickup={sosJob?.pickup?.label || '—'}
          destination={sosJob?.dropoff?.label || '—'}
          speakText={speakText}
          externalTriggerCount={sosTrigger}
          onLog={logSos}
        />
      )}

      {settingsOpen && (
        <div className="fixed inset-0 z-40 bg-black/70 flex justify-end" onClick={() => setSettingsOpen(false)}>
          <div className="w-full max-w-sm h-full bg-neutral-950 border-l border-white/10 p-5 space-y-3 overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Settings</h2>
              <button onClick={() => setSettingsOpen(false)} aria-label="Close" className="min-w-[44px] min-h-[44px] flex items-center justify-center"><X className="w-5 h-5" /></button>
            </div>
            <div className="text-sm text-neutral-400">{user.email}</div>
            {profile && <DriverPhotoSetup profile={profile} />}
            {!Capacitor.isNativePlatform() && <div><PWAInstallButton /></div>}
            <button onClick={() => { setEditing('profile'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Edit profile</button>
            {!isDriver && (
              <button onClick={() => { setEditing('become_driver'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Drive with STEARSafe</button>
            )}
            <label className="block text-sm font-semibold">My language (app, voice commands and translated trip messages)
              <select value={lang} onChange={(e) => void setLanguage(e.target.value)} className="mt-1 w-full min-h-[48px] rounded-xl bg-neutral-900 px-3 text-sm">
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native} ({l.name})</option>)}
              </select>
            </label>
            <button onClick={() => { setScreen('partners'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Companies I drive for</button>
            {isStaff && <button onClick={() => { setScreen('licensing'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Staff: licensing, costs, cleanup</button>}
            <button onClick={() => { setScreen('groups'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Family & company groups</button>
            <button onClick={() => { setScreen('translator'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Translator ($25 a day)</button>
            <button onClick={() => { setScreen('media'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">T.E.A.R.S. Channel & TEA Radio</button>
            <button onClick={() => { setScreen('insurance'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Insurance for owners and renters</button>
            <button onClick={() => { setScreen('vehicles'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">My vehicles (Vehicle Guard)</button>
            <button onClick={() => { setScreen('wellness'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Health & wellness <span className="block text-xs font-normal text-neutral-400">Stretch breaks, water, eating well on the road, private health log</span></button>
            <EmergencyContacts />
            <SuggestIdea />
            <AccessibilitySettings />
            <SafeWordSetting />
            {isDriver && <SpeedSetting />}
            <button onClick={() => { setScreen('badges'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Badges: my badge, company badges, check a badge</button>
            {isDriver && <button onClick={() => { setScreen('vehiclecare'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">My car: service, fuel and range</button>}
            {isDriver && <button onClick={() => { setScreen('trafficstop'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Traffic stop help</button>}
            <label className="w-full min-h-[48px] rounded-xl bg-neutral-900 px-4 text-sm font-semibold flex items-center justify-between gap-3">
              <span>Crash detection <span className="block text-xs font-normal text-neutral-400">While driving on duty or riding: alerts your emergency contacts if you don't answer after a crash.</span></span>
              <input type="checkbox" checked={crashPref} onChange={(e) => { setCrashDetection(e.target.checked); setCrashPref(e.target.checked); }} aria-label="Crash detection" />
            </label>
            <button onClick={() => { setScreen('carshare'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Vehicle Sharing (rent or list a vehicle)</button>
            {profile?.franchiseId && (
              <button onClick={() => { setScreen('franchise'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Franchise territory</button>
            )}
            {profile?.partnerOrgId && (
              <button onClick={() => { setScreen('partner'); setSettingsOpen(false); }} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Partner portal</button>
            )}
            <div className="pt-2">
              <p className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-2">More from our family</p>
              <div className="space-y-2">
                {otherApps('stearsafe').map((a) =>
                  a.status === 'live' ? (
                    <a key={a.id} href={a.id === 'tears' ? tearsLink({}, 'stearsafe') : odysseyLink('stearsafe')} target="_blank" rel="noreferrer" className="block w-full rounded-xl bg-neutral-900 px-4 py-3">
                      <span className="block text-sm font-semibold">{a.name}</span>
                      <span className="block text-xs text-neutral-400">{a.tagline}</span>
                    </a>
                  ) : (
                    <div key={a.id} className="w-full rounded-xl bg-neutral-900/60 px-4 py-3" aria-disabled="true">
                      <span className="block text-sm font-semibold text-neutral-300">{a.name}</span>
                      <span className="block text-xs text-amber-300">Coming soon</span>
                    </div>
                  )
                )}
                {(() => { const c = oneStopCard('stearsafe'); return (
                  <a href={c.href} target="_blank" rel="noreferrer" className="block w-full rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-4 py-3">
                    <span className="block text-sm font-semibold text-emerald-200">{c.title}</span>
                    <span className="block text-xs text-neutral-300">{c.text}</span>
                    <span className="block mt-1 text-xs font-semibold text-emerald-300">{c.cta}</span>
                  </a>
                ); })()}
              </div>
            </div>
            <CommunityDiscountSettings on={profile?.communityDiscount?.on === true} />
            <FavoritesSettings />
            <a href="/privacy.html" className="block w-full min-h-[48px] leading-[48px] rounded-xl bg-neutral-900 px-4 text-sm font-semibold">Privacy Policy</a>
            <a href="/terms.html" className="block w-full min-h-[48px] leading-[48px] rounded-xl bg-neutral-900 px-4 text-sm font-semibold">Terms of Service</a>
            <a href="tel:3135103610" className="block w-full min-h-[48px] leading-[48px] rounded-xl bg-neutral-900 px-4 text-sm font-semibold">Call support (313) 510-3610</a>
            {(() => {
              // STEARSAFE LLC's Michigan TNC license (Jeanell, Dec 17 2026). VITE_MI_TNC_LICENSE can override it.
              const lic = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}).VITE_MI_TNC_LICENSE?.trim() || '5801020317';
              return lic ? <p className="text-xs text-neutral-400 px-1">STEARSAFE LLC · Michigan Transportation Network Company (TNC) license #{lic}</p> : null;
            })()}
            <button onClick={() => signOut(auth())} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Sign out</button>
            <button
              onClick={async () => {
                try {
                  const r = await authFetch(apiUrl('/api/v1/account/my-data'));
                  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Could not download your data.');
                  const url = URL.createObjectURL(await r.blob());
                  const a = document.createElement('a');
                  a.href = url; a.download = `STEARSafe-my-data-${new Date().toISOString().slice(0, 10)}.json`; a.click();
                  URL.revokeObjectURL(url);
                } catch (e) { window.alert((e as Error).message); }
              }}
              className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold"
            >
              Download my data <span className="block text-xs font-normal text-neutral-400">A copy of everything STEARSafe keeps for your account</span>
            </button>
            <button onClick={deleteAccount} disabled={deleting} className="w-full min-h-[48px] rounded-xl bg-red-950/60 border border-red-500/40 text-left px-4 text-sm font-semibold text-red-200">
              {deleting ? 'Deleting…' : 'Delete my account'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/** Large text, speaking speed, and noisy-car voice mode (kept on this phone). */
const AccessibilitySettings: React.FC = () => {
  const [p, setP] = useState(getAccessPrefs);
  const change = (next: Parameters<typeof setAccessPrefs>[0]) => setP(setAccessPrefs(next));
  return (
    <div className="w-full rounded-xl bg-neutral-900 px-4 py-3 text-sm space-y-3">
      <p className="font-semibold">Easier to see and hear</p>
      <label className="flex items-center justify-between gap-3 min-h-[44px]">
        <span>Large text and buttons</span>
        <input type="checkbox" checked={p.largeText} onChange={(e) => change({ largeText: e.target.checked })} aria-label="Large text and buttons" />
      </label>
      <label className="block">
        <span>How fast the app talks</span>
        <select
          value={String(p.speechRate)}
          onChange={(e) => {
            change({ speechRate: Number(e.target.value) });
            try {
              window.speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance('This is how fast I will talk.');
              u.rate = Number(e.target.value);
              window.speechSynthesis.speak(u);
            } catch { /* no speech */ }
          }}
          className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-3"
        >
          <option value="0.8">Slower</option>
          <option value="1">Normal</option>
          <option value="1.2">A little faster</option>
          <option value="1.4">Fast</option>
        </select>
      </label>
      <label className="flex items-center justify-between gap-3 min-h-[44px]">
        <span>Noisy car mode <span className="block text-xs font-normal text-neutral-400">Voice commands try harder to understand you over music, kids or road noise.</span></span>
        <input type="checkbox" checked={p.noisyCar} onChange={(e) => change({ noisyCar: e.target.checked })} aria-label="Noisy car mode" />
      </label>
      <label className="flex items-center justify-between gap-3 min-h-[44px]">
        <span>High contrast <span className="block text-xs font-normal text-neutral-400">Brighter text, black backgrounds and stronger outlines.</span></span>
        <input type="checkbox" checked={p.highContrast} onChange={(e) => change({ highContrast: e.target.checked })} aria-label="High contrast" />
      </label>
      <label className="flex items-center justify-between gap-3 min-h-[44px]">
        <span>Less motion <span className="block text-xs font-normal text-neutral-400">Turns off animations and moving effects.</span></span>
        <input type="checkbox" checked={p.reduceMotion} onChange={(e) => change({ reduceMotion: e.target.checked })} aria-label="Less motion" />
      </label>
    </div>
  );
};
