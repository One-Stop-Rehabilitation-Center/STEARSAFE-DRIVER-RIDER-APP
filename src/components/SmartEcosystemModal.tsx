import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Tv,
  Mic,
  ShieldCheck,
  Bell,
  Briefcase,
  CheckCircle2,
  Copy,
  Check,
  Volume2,
  Radio,
  Car,
  ShieldAlert,
  Sparkles,
  Package,
  AlertTriangle,
  Building2,
  KeyRound,
  Video,
  UserCheck,
  Lock,
  RefreshCw,
  FileCheck2,
  Image as ImageIcon,
  ExternalLink,
  Share2,
  Cpu,
} from 'lucide-react';
import type {
  BusinessCategory,
  RingChannel,
  RingEventStage,
  RingStatusResponse,
} from '../types/ringAndTrips';
import {
  getPwaCapabilitySnapshot,
  registerBackgroundSafetySync,
  shareStearSafeLink,
  type PwaCapabilitySnapshot,
} from '../utils/pwaCapabilities';

interface SmartEcosystemModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'tv_alexa' | 'ring' | 'adp' | 'store_kit';
  smartTvMode: boolean;
  onToggleSmartTvMode: () => void;
  onVoiceCommand: (command: string) => void;
  speakText: (text: string) => void;
}

type RingSubTab = 'network' | 'packages' | 'safety_zone' | 'business' | 'developer';

interface HmacSelfTestResult {
  allChecksPassed: boolean;
  usingConfiguredSecret: boolean;
  webhookHexCheck: { passed: boolean; headerPreview: string };
  accountLinkBase64UrlCheck: { passed: boolean; signaturePreview: string };
  tamperedPayloadRejected: boolean;
}

export const SmartEcosystemModal: React.FC<SmartEcosystemModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'tv_alexa',
  smartTvMode,
  onToggleSmartTvMode,
  onVoiceCommand,
  speakText,
}) => {
  const [activeTab, setActiveTab] = useState<'tv_alexa' | 'ring' | 'adp' | 'store_kit'>(initialTab);
  const [ringSubTab, setRingSubTab] = useState<RingSubTab>('network');
  const [isListening, setIsListening] = useState(false);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [alexaWebhookOutput, setAlexaWebhookOutput] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live backend Ring state (ephemeral, zero local-device storage)
  const [ringStatus, setRingStatus] = useState<RingStatusResponse | null>(null);
  const [loadingRingStatus, setLoadingRingStatus] = useState(false);
  const [ringActionMessage, setRingActionMessage] = useState<string | null>(null);
  const [ringError, setRingError] = useState<string | null>(null);
  const [hmacTestResult, setHmacTestResult] = useState<HmacSelfTestResult | null>(null);
  const [isRunningAction, setIsRunningAction] = useState(false);

  // Ring Camera & 4-Channel Network Controls (in-memory only)
  const [inCabinCamWatch, setInCabinCamWatch] = useState(true);
  const [exteriorRingCamWatch, setExteriorRingCamWatch] = useState(true);
  const [channelRide, setChannelRide] = useState(true);
  const [channelSearch, setChannelSearch] = useState(true);
  const [channelDelivery, setChannelDelivery] = useState(true);
  const [channelAppointments, setChannelAppointments] = useState(true);
  const [visitorIdEnabled, setVisitorIdEnabled] = useState(true);

  // Package Delegate PIN input map
  const [delegatePins, setDelegatePins] = useState<Record<string, string>>({});

  // Safety Zone Add-On controls
  const [safetyZoneFacility, setSafetyZoneFacility] = useState<'daycare' | 'school' | 'park'>('daycare');
  const [safetyZoneEnabled, setSafetyZoneEnabled] = useState(true);
  const [safetyZoneRoleRouting, setSafetyZoneRoleRouting] = useState(true);

  // Business Expansion enrollment form
  const [bizName, setBizName] = useState('');
  const [bizCategory, setBizCategory] = useState<BusinessCategory>('daycare');
  const [bizLocations, setBizLocations] = useState('2');
  const [bizRouting, setBizRouting] = useState<'role_based' | 'unified'>('role_based');
  const [bizSafetyAddon, setBizSafetyAddon] = useState(true);

  // ADP Workforce toggles
  const [adpDirectDeposit, setAdpDirectDeposit] = useState(true);
  const [adpTaxSync, setAdpTaxSync] = useState(true);
  const [adpCorpBilling, setAdpCorpBilling] = useState(true);
  const [adpSynced, setAdpSynced] = useState(false);
  const [pwaSnapshot, setPwaSnapshot] = useState<PwaCapabilitySnapshot | null>(null);
  const [pwaFeedback, setPwaFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen && activeTab === 'store_kit') {
      getPwaCapabilitySnapshot().then(setPwaSnapshot).catch(() => {});
    }
  }, [isOpen, activeTab]);

  const fetchRingStatus = useCallback(async () => {
    setLoadingRingStatus(true);
    setRingError(null);
    try {
      const res = await fetch('/api/ring/status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`Unable to fetch Ring backend status (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as RingStatusResponse;
      setRingStatus(data);
    } catch (err) {
      setRingError(
        err instanceof Error ? err.message : 'Unable to reach STEARSafe Ring gateway.'
      );
    } finally {
      setLoadingRingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeTab === 'ring') {
      fetchRingStatus();
    }
  }, [isOpen, activeTab, fetchRingStatus]);

  // Listen for Ring OAuth popup postMessage completion
  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      const isTrustedOrigin =
        event.origin === window.location.origin ||
        event.origin.endsWith('stearsafe.com') ||
        event.origin.endsWith('stearsaferiderdriverapp.com') ||
        event.origin.endsWith('.run.app') ||
        event.origin.includes('localhost');
      if (!isTrustedOrigin) {
        return;
      }
      if (event.data?.type === 'RING_OAUTH_SUCCESS') {
        setRingActionMessage('Ring OAuth account link verified securely.');
        fetchRingStatus();
      }
    };
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [fetchRingStatus]);

  if (!isOpen) return null;

  const copyValue = (key: string, value: string, spoken?: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    if (spoken) speakText(spoken);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const PROD_BASE =
    ringStatus?.ringConsoleUrls.homepage ||
    'https://app.stearsafe.com';

  const SHORT_DESCRIPTION =
    'Michigan Licensed TNC: Ring-verified safe rides, delivery security & Smart TV.';

  const LONG_DESCRIPTION = `S.T.E.A.R.S.afe™ (Security, Transportation, Emergency Alert, & Road System) is a State of Michigan Licensed TNC Operator (LARA · PA 345 of 2016) uniting verified rideshare, Ring-verified package delivery security, real-time visitor identification, Smart TV & Alexa voice control, and 24/7 community broadcasting into one all-ages safety platform—built from the ground up with Zero Local-Device Honeypot Storage.

• State of Michigan Licensed TNC Authority (PA 345 of 2016): Active commercial per-trip auto liability coverage, strict 0.00% BAC zero-tolerance enforcement, annual Michigan safety inspections for vehicles 5+ years old, and full ADA / NEMT non-discrimination compliance.
• Dual-Layer Ring Camera Protection: Monitor active rides via In-Cabin Ring Car Cam relay and verify curb arrivals & porch drop-offs through Exterior Ring Doorbell and security cameras—zero local device video or PII database stored.
• Ring Package Custody, Theft Alerts & STEARSafe Double-Check Claims: Instant Ring notifications on delivery or package pickup. Verify receipt in STEARSafe or Ring (or via Authorized Delegate PINs). Reporting theft or wrong-address delivery initiates an automated 3-point STEARSafe Double-Check claim with a tamper-evident Claim Verification Receipt.
• Unified STEARSafe Network Notifications & Visitor ID: Proactive Ring En Route & Arrived alerts across Rides, STEARSafe Search, Deliveries, and Scheduled Appointments.
• Anti-Drunk, Anti-Sleepy & Zero Account Fraud Mobility: 0.00% BAC checks, FICO® Drive Score (300–850) trip history, animated In-Transit stepper, and silent 30-second SOS Emergency Alert sharing continuous live GPS.
• Community Safety Zone Add-On & Business Expansion: Opt-in Ring perimeter monitoring for Daycares, Schools, Parks, Medical Clinics, and Storefronts with role-based routing.
• Smart TV, Alexa Voice Remote & All-Ages Accessibility: Fire TV, Roku, Apple TV & Google TV 2D D-Pad navigation, Large Text mode, Wheelchair NEMT, plus T.E.A.R.S. Channel 24/7 TV and TEA Radio Network.

Support: support@tearschannel.online · (313) 510-3610`;

  const alexaSkillManifest = JSON.stringify(
    {
      interactionModel: {
        languageModel: {
          invocationName: 'stear safe',
          intents: [
            {
              name: 'BookRideIntent',
              samples: [
                'book a safe ride',
                'request a ride to {destination}',
                'call a stearsafe driver',
              ],
            },
            {
              name: 'DriverStatusIntent',
              samples: [
                'check driver status',
                'open driver cockpit',
                'go online as driver',
              ],
            },
            {
              name: 'CheckTripHistoryIntent',
              samples: [
                'check my trip history',
                'what was my last fico drive score',
              ],
            },
            {
              name: 'WatchTearsChannelIntent',
              samples: ['watch tears channel', 'open tears tv', 'turn on live tv'],
            },
            {
              name: 'PlayTeaRadioIntent',
              samples: ['play tea radio', 'listen to tea radio detroit', 'play tea radio online'],
            },
            {
              name: 'TriggerEmergencySOSIntent',
              samples: ['help stearsafe', 'trigger sos emergency', 'alert my emergency contacts'],
            },
          ],
        },
      },
      endpoint: `${PROD_BASE}/api/alexa/webhook`,
    },
    null,
    2
  );

  const testAlexaWebhook = async (intentName: string) => {
    setIsRunningAction(true);
    setAlexaWebhookOutput(null);
    try {
      const res = await fetch('/api/alexa/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: '1.0',
          request: {
            type: 'IntentRequest',
            intent: { name: intentName },
          },
        }),
      });
      const data = await res.json();
      const speech = data?.response?.outputSpeech?.text || 'Alexa webhook responded cleanly.';
      setAlexaWebhookOutput(speech);
      speakText(speech);
    } catch {
      setAlexaWebhookOutput('Could not reach /api/alexa/webhook.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const startBrowserVoiceRemote = () => {
    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setLastTranscript('Voice Remote ready — tap any command below to test hands-free control.');
      speakText('Voice remote ready. Select a quick Alexa or Smart TV command below.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsListening(true);
      setLastTranscript('Listening for your voice remote command...');

      recognition.onresult = (event: any) => {
        const spoken: string = event.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        setLastTranscript(`Heard: "${spoken}"`);
        onVoiceCommand(spoken);
      };

      recognition.onerror = () => {
        setIsListening(false);
        setLastTranscript('Microphone shielded in browser preview — tap any quick command below.');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      setLastTranscript('Tap any Alexa / Voice Remote command below to execute immediately.');
    }
  };

  const dispatchRingEvent = async (
    channel: RingChannel,
    stage: RingEventStage,
    locationLabel: string,
    visitorLabel?: string
  ) => {
    setIsRunningAction(true);
    setRingError(null);
    try {
      const res = await fetch('/api/ring/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, stage, locationLabel, visitorLabel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed.');
      setRingActionMessage(data.event?.summary || 'Signed Ring event dispatched.');
      speakText(data.event?.summary || 'Ring safety notification dispatched.');
      await fetchRingStatus();
    } catch (err) {
      setRingError(err instanceof Error ? err.message : 'Unable to dispatch Ring event.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const handleVerifyPackage = async (
    packageId: string,
    verifiedVia: 'stearsafe_app' | 'ring_app' | 'delegate_pin'
  ) => {
    setIsRunningAction(true);
    setRingError(null);
    try {
      const res = await fetch('/api/ring/packages/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId,
          verifiedVia,
          delegatePin: delegatePins[packageId] || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Package verification failed.');
      setRingActionMessage(
        `Package ${packageId} confirmed received by the proper person (${verifiedVia.replace('_', ' ')}).`
      );
      speakText(`Package ${packageId} verified as received by the proper recipient.`);
      await fetchRingStatus();
    } catch (err) {
      setRingError(err instanceof Error ? err.message : 'Could not verify package receipt.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const handleOpenClaim = async (
    packageId: string,
    reason: 'porch_theft' | 'wrong_address'
  ) => {
    setIsRunningAction(true);
    setRingError(null);
    try {
      const res = await fetch('/api/ring/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Claim audit failed.');
      setRingActionMessage(
        `Claim ${data.claimAudit?.claimId} opened — STEARSafe Double-Check completed.`
      );
      speakText(`STEARSafe Double-Check completed for package ${packageId}. Claim opened.`);
      await fetchRingStatus();
    } catch (err) {
      setRingError(err instanceof Error ? err.message : 'Could not initiate claim.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const handleRunHmacSelfTest = async () => {
    setIsRunningAction(true);
    setRingError(null);
    try {
      const res = await fetch('/api/ring/test-hmac', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'HMAC self-test failed.');
      setHmacTestResult(data);
      setRingActionMessage(
        data.allChecksPassed
          ? 'Cryptographic HMAC-SHA256 self-test passed (Hex Webhook + Base64URL Account Link).'
          : 'HMAC self-test reported a verification warning.'
      );
      speakText('Ring HMAC cryptographic self-test passed.');
      await fetchRingStatus();
    } catch (err) {
      setRingError(err instanceof Error ? err.message : 'Unable to execute HMAC test.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const handleEnrollBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bizName.trim()) {
      setRingError('Enter a business, daycare, school, or park name to enroll.');
      return;
    }
    setIsRunningAction(true);
    setRingError(null);
    try {
      const channels: RingChannel[] = ['ride', 'search', 'delivery', 'appointment'];
      if (bizSafetyAddon) channels.push('safety_zone');
      const res = await fetch('/api/ring/business-enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: bizName.trim(),
          category: bizCategory,
          locationCount: Number(bizLocations) || 1,
          alertRoutingMode: bizRouting,
          enabledChannels: channels,
          visitorIdEnabled: true,
          packageCustodyClaimsEnabled: true,
          safetyZoneRegistryAddonEnabled: bizSafetyAddon,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Business enrollment failed.');
      setBizName('');
      setRingActionMessage(
        `Enrolled ${data.business?.businessName} into STEARSafe × Ring Business Network.`
      );
      speakText(`${data.business?.businessName} enrolled in STEARSafe and Ring.`);
      await fetchRingStatus();
    } catch (err) {
      setRingError(err instanceof Error ? err.message : 'Could not enroll business.');
    } finally {
      setIsRunningAction(false);
    }
  };

  const consoleRows = ringStatus
    ? [
        { key: 'app_name', label: 'App Name', value: 'STEARSafe Mobility & Curb Safety' },
        { key: 'support_email', label: 'Support Email', value: ringStatus.supportEmail },
        { key: 'support_phone', label: 'Support Phone', value: ringStatus.supportPhone },
        { key: 'homepage', label: 'App Homepage URL', value: ringStatus.ringConsoleUrls.homepage },
        { key: 'privacy', label: 'Privacy Policy URL', value: ringStatus.ringConsoleUrls.privacyPolicy },
        { key: 'terms', label: 'Terms of Service URL', value: ringStatus.ringConsoleUrls.termsOfService },
        {
          key: 'link_dev',
          label: 'Account Link URL (Staging)',
          value: ringStatus.ringConsoleUrls.accountLinkStaging,
        },
        {
          key: 'link_prod',
          label: 'Account Link URL (Production)',
          value: ringStatus.ringConsoleUrls.accountLinkProduction,
        },
        {
          key: 'token_dev',
          label: 'Token Exchange URL (Staging)',
          value: ringStatus.ringConsoleUrls.tokenExchangeStaging,
        },
        {
          key: 'token_prod',
          label: 'Token Exchange URL (Production)',
          value: ringStatus.ringConsoleUrls.tokenExchangeProduction,
        },
        {
          key: 'wh_dev',
          label: 'Webhook URL (Staging)',
          value: ringStatus.ringConsoleUrls.webhookStaging,
        },
        {
          key: 'wh_prod',
          label: 'Webhook URL (Production)',
          value: ringStatus.ringConsoleUrls.webhookProduction,
        },
      ]
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-eco-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-4xl bg-[#0a0f1d] border border-cyan-500/35 rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0d1528] border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h2 id="smart-eco-title" className="text-lg font-bold text-white">
              Smart TV, Alexa, Ring Security &amp; ADP Connect
            </h2>
            <p className="text-xs text-neutral-400">
              In-Cabin &amp; Exterior Ring Cameras · Package Custody &amp; Claims · Safety Zones · Business Expansion
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Smart Ecosystem Hub"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Tab Bar */}
        <div className="flex border-b border-white/10 bg-neutral-950/70 px-5 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('tv_alexa')}
            className={`min-h-[46px] px-4 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 cursor-pointer ${
              activeTab === 'tv_alexa'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Tv className="w-4 h-4" />
            <span>Smart TV &amp; Alexa Voice</span>
          </button>

          <button
            onClick={() => setActiveTab('ring')}
            className={`min-h-[46px] px-4 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 cursor-pointer ${
              activeTab === 'ring'
                ? 'border-blue-400 text-blue-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Ring Security &amp; Dev Hub</span>
          </button>

          <button
            onClick={() => setActiveTab('adp')}
            className={`min-h-[46px] px-4 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 cursor-pointer ${
              activeTab === 'adp'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>ADP Payroll &amp; Corp</span>
          </button>

          <button
            onClick={() => setActiveTab('store_kit')}
            className={`min-h-[46px] px-4 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 cursor-pointer ${
              activeTab === 'store_kit'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Store &amp; Press Kit</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-sm text-neutral-300">
          {/* TAB 1: SMART TV & ALEXA */}
          {activeTab === 'tv_alexa' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <Tv className="w-4 h-4 text-cyan-400" />
                    <span>Smart TV &amp; Large-Text Remote Mode (Fire TV, Roku, Apple TV)</span>
                  </div>
                  <p className="text-xs text-neutral-400">
                    Enables high-visibility focus rings and D-Pad arrow key navigation (↑ ↓ ← → Enter) for TV remotes and senior-friendly viewing.
                  </p>
                </div>
                <button
                  onClick={onToggleSmartTvMode}
                  className={`min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-xs whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    smartTvMode
                      ? 'bg-cyan-500 text-neutral-950'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white border border-white/15'
                  }`}
                >
                  {smartTvMode ? 'TV Mode: Active' : 'Enable TV Mode'}
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-neutral-950 border border-cyan-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <Mic className="w-4 h-4 text-cyan-400" />
                      <span>Alexa &amp; Voice Remote Listener</span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      Say or tap a command to control STEARSafe, T.E.A.R.S. TV, or TEA Radio hands-free.
                    </p>
                  </div>
                  <button
                    onClick={startBrowserVoiceRemote}
                    className={`min-h-[44px] px-4 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      isListening
                        ? 'bg-red-600 text-white'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-neutral-950'
                    }`}
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{isListening ? 'Listening...' : 'Press to Speak'}</span>
                  </button>
                </div>

                {lastTranscript && (
                  <div className="px-3.5 py-2 rounded-xl bg-neutral-900 border border-white/10 text-xs text-cyan-300">
                    {lastTranscript}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {[
                    { label: '"Alexa, book a STEARSafe ride"', cmd: 'book ride', icon: Car },
                    { label: '"Alexa, watch TEARS Channel"', cmd: 'watch tears tv', icon: Tv },
                    { label: '"Alexa, play TEA Radio Detroit"', cmd: 'play tea radio', icon: Radio },
                    { label: '"Alexa, trigger SOS emergency"', cmd: 'trigger sos', icon: ShieldAlert },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.cmd}
                        onClick={() => {
                          setLastTranscript(`Executed voice command: ${item.label}`);
                          onVoiceCommand(item.cmd);
                          onClose();
                        }}
                        className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-left text-xs font-medium text-white flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-neutral-900/60 border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-white block">
                      Amazon Alexa Developer Console Skill Schema &amp; Live Webhook
                    </span>
                    <span className="text-[11px] font-mono text-cyan-300 break-all">
                      {PROD_BASE}/api/alexa/webhook
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={isRunningAction}
                      onClick={() => testAlexaWebhook('DriverStatusIntent')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-neutral-950 cursor-pointer disabled:opacity-60"
                    >
                      Test Live Alexa Webhook
                    </button>
                    <button
                      onClick={() =>
                        copyValue(
                          'alexa_json',
                          alexaSkillManifest,
                          'Alexa Skill interaction model copied to clipboard.'
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'alexa_json' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'alexa_json' ? 'Copied JSON' : 'Copy Skill JSON'}</span>
                    </button>
                  </div>
                </div>

                {alexaWebhookOutput && (
                  <div className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs text-emerald-200">
                    <strong className="text-emerald-300">Live Alexa Response:</strong> {alexaWebhookOutput}
                  </div>
                )}

                <pre className="p-3 rounded-xl bg-black/70 border border-white/10 text-[11px] font-mono text-neutral-300 overflow-x-auto max-h-44">
                  {alexaSkillManifest}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: AMAZON RING SECURITY, CAMERAS, PACKAGE CLAIMS, SAFETY ZONES & DEV HUB */}
          {activeTab === 'ring' && (
            <div className="space-y-4">
              {/* Zero-Honeypot Banner & Sub-navigation */}
              <div className="p-4 rounded-2xl bg-[#0e172a] border border-blue-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>STEARSafe × Amazon Ring Dual-Camera &amp; Network Security</span>
                  </div>
                  <p className="text-xs text-neutral-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" />
                      Zero Local-Device Honeypot Database
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>In-Cabin Car Cam + Exterior Ring Cameras</span>
                    <span aria-hidden="true">·</span>
                    <span>HMAC-SHA256 Verified</span>
                  </p>
                </div>

                <button
                  onClick={fetchRingStatus}
                  disabled={loadingRingStatus}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${loadingRingStatus ? 'animate-spin' : ''}`} />
                  <span>Sync Live</span>
                </button>
              </div>

              {/* Ring Sub-Tabs */}
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Ring Security Sections">
                {[
                  { id: 'network' as const, label: 'Cameras & Alerts', icon: Video },
                  { id: 'packages' as const, label: 'Package Custody & Claims', icon: Package },
                  { id: 'safety_zone' as const, label: 'Daycare / School / Park', icon: ShieldAlert },
                  { id: 'business' as const, label: 'Business Expansion', icon: Building2 },
                  { id: 'developer' as const, label: 'Ring Dev Console', icon: KeyRound },
                ].map((sub) => {
                  const Icon = sub.icon;
                  const active = ringSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRingSubTab(sub.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-blue-500 text-neutral-950 border-blue-400'
                          : 'bg-neutral-950 text-neutral-300 border-white/10 hover:text-white hover:border-white/25'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Inline Status / Error Feedback */}
              {ringError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-xs text-red-200 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{ringError}</span>
                </div>
              )}

              {ringActionMessage && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{ringActionMessage}</span>
                </div>
              )}

              {/* SUB-TAB 1: IN-CABIN & EXTERIOR CAMERAS + 4 NETWORK CHANNELS + VISITOR ID */}
              {ringSubTab === 'network' && (
                <div className="space-y-4">
                  {/* Dual-Layer Ring Camera Watch */}
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-cyan-500/25 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-2">
                          <Video className="w-4 h-4 text-cyan-400" />
                          <span>Dual-Layer Ring Camera Protection (In-Cabin + Exterior)</span>
                        </div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Watch active rides in-cabin via Ring Car Cam and monitor curb/door deliveries through Ring exterior cameras—streamed ephemerally with zero local device storage.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#0b1120] border border-white/10 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-white">In-Cabin Ring Car Cam Watch</div>
                          <div className="text-[11px] text-neutral-400 mt-0.5">
                            Dual-facing ride &amp; courier cabin security relay during active trips.
                          </div>
                        </div>
                        <button
                          onClick={() => setInCabinCamWatch((v) => !v)}
                          className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                            inCabinCamWatch
                              ? 'bg-cyan-500 text-neutral-950'
                              : 'bg-neutral-800 text-neutral-400'
                          }`}
                        >
                          {inCabinCamWatch ? 'Active' : 'Off'}
                        </button>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0b1120] border border-white/10 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-white">Exterior Ring Doorbell &amp; Curb Cams</div>
                          <div className="text-[11px] text-neutral-400 mt-0.5">
                            Verifies driver pickup, package drop-off, and porch handoff live.
                          </div>
                        </div>
                        <button
                          onClick={() => setExteriorRingCamWatch((v) => !v)}
                          className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                            exteriorRingCamWatch
                              ? 'bg-blue-500 text-neutral-950'
                              : 'bg-neutral-800 text-neutral-400'
                          }`}
                        >
                          {exteriorRingCamWatch ? 'Active' : 'Off'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 4 Unified STEARSafe Network Channels + Visitor ID */}
                  <div className="divide-y divide-white/10 rounded-2xl bg-neutral-950 border border-white/10">
                    {[
                      {
                        title: 'Ride En-Route & Curb Arrival Alerts',
                        desc: 'Ring notifies you when your verified STEARSafe driver is on the way or has arrived outside.',
                        checked: channelRide,
                        toggle: () => setChannelRide((v) => !v),
                      },
                      {
                        title: 'STEARSafe Search Network Arrivals',
                        desc: 'Receive Ring alerts when a verified provider matched via STEARSafe Search approaches.',
                        checked: channelSearch,
                        toggle: () => setChannelSearch((v) => !v),
                      },
                      {
                        title: 'Delivery & Package Handoff Verification',
                        desc: 'Ring verifies STEARSafe courier drop-offs and alerts immediately if a package is picked up.',
                        checked: channelDelivery,
                        toggle: () => setChannelDelivery((v) => !v),
                      },
                      {
                        title: 'Scheduled Appointments Arrival Notice',
                        desc: 'Confirm verified home-care, repair, or business appointment arrivals at your Ring doorbell.',
                        checked: channelAppointments,
                        toggle: () => setChannelAppointments((v) => !v),
                      },
                      {
                        title: 'Ring Visitor Identification (Zero Local Biometric Store)',
                        desc: 'Matches arriving visitors against ephemeral active STEARSafe session tokens—never stored locally.',
                        checked: visitorIdEnabled,
                        toggle: () => setVisitorIdEnabled((v) => !v),
                      },
                    ].map((row) => (
                      <div key={row.title} className="p-3.5 sm:p-4 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs sm:text-sm font-semibold text-white">{row.title}</div>
                          <div className="text-xs text-neutral-400 mt-0.5">{row.desc}</div>
                        </div>
                        <button
                          onClick={row.toggle}
                          className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                            row.checked
                              ? 'bg-blue-500 text-neutral-950'
                              : 'bg-neutral-800 text-neutral-400'
                          }`}
                        >
                          {row.checked ? 'Enabled' : 'Off'}
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Live Signed Dispatch Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <button
                      disabled={isRunningAction}
                      onClick={() =>
                        dispatchRingEvent(
                          'ride',
                          'en_route',
                          'In-Cabin Car Cam + Curb Ring',
                          'STEARSafe Pilot #4082 (Dual-Cam Watch)'
                        )
                      }
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      Trigger Ride En-Route
                    </button>
                    <button
                      disabled={isRunningAction}
                      onClick={() =>
                        dispatchRingEvent(
                          'delivery',
                          'package_verified',
                          'Front Door Ring Cam',
                          'STEARSafe Courier #5510'
                        )
                      }
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      Verify Package Drop-Off
                    </button>
                    <button
                      disabled={isRunningAction}
                      onClick={() =>
                        dispatchRingEvent(
                          'appointment',
                          'visitor_identified',
                          'Main Entry Ring Doorbell',
                          'Verified STEARSafe Visitor #219'
                        )
                      }
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      Identify Visitor at Door
                    </button>
                    <button
                      disabled={isRunningAction}
                      onClick={() =>
                        dispatchRingEvent(
                          'search',
                          'arrived',
                          'Front Entry Ring Sensor',
                          'STEARSafe Search Pro #714'
                        )
                      }
                      className="min-h-[44px] px-3 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      Notify Search Arrival
                    </button>
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: PACKAGE CUSTODY, PICKUP/THEFT ALERTS & STEARSafe DOUBLE-CHECK CLAIMS */}
              {ringSubTab === 'packages' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <Package className="w-4 h-4 text-amber-400" />
                        <span>Ring Package Custody, Theft Alerts &amp; Automated Claim Double-Check</span>
                      </div>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Confirm packages via STEARSafe, Ring, or an Authorized Delegate PIN. Flagging theft or wrong-address delivery opens an automated claim and runs our 3-point STEARSafe Double-Check audit.
                      </p>
                    </div>
                    <button
                      disabled={isRunningAction}
                      onClick={() =>
                        dispatchRingEvent(
                          'delivery',
                          'package_pickup_alert',
                          'Front Porch Ring Cam · Woodward Corridor',
                          'Unverified Porch Motion'
                        )
                      }
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      Simulate Pickup Alert
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(ringStatus?.packages || []).map((pkg) => {
                      const isResolved = pkg.status === 'received_proper_person';
                      const hasClaim = Boolean(pkg.claimAudit);
                      return (
                        <div
                          key={pkg.packageId}
                          className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-mono font-bold text-white">{pkg.packageId}</span>
                                <span aria-hidden="true">·</span>
                                <span>{pkg.merchant}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-cyan-300">
                                  GPS Offset: {pkg.dropOffGpsOffsetMeters}m
                                </span>
                              </div>
                              <div className="text-xs text-neutral-300 mt-1">
                                {pkg.courierLabel} → {pkg.expectedAddress}
                              </div>
                            </div>

                            <div className="text-xs font-bold shrink-0">
                              {pkg.status === 'pickup_detected' && (
                                <span className="text-amber-400">
                                  Pickup Detected — Verify Proper Person
                                </span>
                              )}
                              {pkg.status === 'delivered_ring_verified' && (
                                <span className="text-blue-400">
                                  Delivered (Ring Verified) — Awaiting Confirmation
                                </span>
                              )}
                              {pkg.status === 'received_proper_person' && (
                                <span className="text-emerald-400">
                                  Verified Received ({pkg.verifiedVia.replace('_', ' ')})
                                </span>
                              )}
                              {pkg.status === 'claim_verified_theft' && (
                                <span className="text-rose-400">
                                  Claim Opened · Theft Double-Checked
                                </span>
                              )}
                              {pkg.status === 'claim_verified_wrong_address' && (
                                <span className="text-amber-300">
                                  Claim Opened · Wrong Address Confirmed
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Dual-App Proper Recipient Verification + Delegate PIN + Theft/Wrong Address Actions */}
                          {!isResolved && (
                            <div className="space-y-2.5 pt-2 border-t border-white/10">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  disabled={isRunningAction}
                                  onClick={() => handleVerifyPackage(pkg.packageId, 'stearsafe_app')}
                                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  Confirm Proper Person (STEARSafe)
                                </button>
                                <button
                                  disabled={isRunningAction}
                                  onClick={() => handleVerifyPackage(pkg.packageId, 'ring_app')}
                                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  Confirm via Ring App
                                </button>
                                <button
                                  disabled={isRunningAction}
                                  onClick={() => handleOpenClaim(pkg.packageId, 'porch_theft')}
                                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  Report Theft / Stolen
                                </button>
                                <button
                                  disabled={isRunningAction}
                                  onClick={() => handleOpenClaim(pkg.packageId, 'wrong_address')}
                                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  Report Wrong Address
                                </button>
                              </div>

                              {/* Authorized Household/Front-Desk Delegate PIN */}
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <label
                                  htmlFor={`pin-${pkg.packageId}`}
                                  className="text-neutral-400"
                                >
                                  {pkg.authorizedDelegateLabel}:
                                </label>
                                <input
                                  id={`pin-${pkg.packageId}`}
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={6}
                                  value={delegatePins[pkg.packageId] || ''}
                                  onChange={(e) =>
                                    setDelegatePins((prev) => ({
                                      ...prev,
                                      [pkg.packageId]: e.target.value,
                                    }))
                                  }
                                  placeholder={`PIN ${pkg.delegatePinHint}`}
                                  className="w-28 min-h-[38px] px-2.5 py-1 rounded-lg bg-[#0b1120] border border-white/15 text-white font-mono text-xs focus:outline-none focus:border-cyan-400"
                                />
                                <button
                                  disabled={isRunningAction}
                                  onClick={() => handleVerifyPackage(pkg.packageId, 'delegate_pin')}
                                  className="min-h-[38px] px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 font-semibold cursor-pointer"
                                >
                                  Verify Delegate PIN
                                </button>
                              </div>
                            </div>
                          )}

                          {/* STEARSafe 3-Point Double-Check Audit & Tamper-Evident Receipt */}
                          {hasClaim && pkg.claimAudit && (
                            <div className="p-3.5 rounded-xl bg-[#070d1c] border border-amber-500/35 space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                  <FileCheck2 className="w-4 h-4 shrink-0" />
                                  <span>
                                    {pkg.claimAudit.claimId} · {pkg.claimAudit.verdict}
                                  </span>
                                </div>
                                <button
                                  onClick={() =>
                                    copyValue(
                                      pkg.claimAudit!.claimId,
                                      JSON.stringify(
                                        {
                                          claimId: pkg.claimAudit!.claimId,
                                          packageId: pkg.packageId,
                                          merchant: pkg.merchant,
                                          verdict: pkg.claimAudit!.verdict,
                                          signedReceiptDigest: pkg.claimAudit!.signedReceiptDigest,
                                          doubleCheckSteps: pkg.claimAudit!.doubleCheckSteps,
                                        },
                                        null,
                                        2
                                      ),
                                      'Tamper-evident claim verification receipt copied.'
                                    )
                                  }
                                  className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer shrink-0"
                                >
                                  {copiedKey === pkg.claimAudit.claimId ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {copiedKey === pkg.claimAudit.claimId
                                      ? 'Copied Receipt'
                                      : 'Copy Claim Evidence Packet'}
                                  </span>
                                </button>
                              </div>

                              <ul className="space-y-1.5 text-xs">
                                {pkg.claimAudit.doubleCheckSteps.map((step) => (
                                  <li key={step.label} className="flex items-start gap-2">
                                    <span
                                      className={`font-mono font-bold shrink-0 ${
                                        step.status === 'passed'
                                          ? 'text-emerald-400'
                                          : 'text-amber-400'
                                      }`}
                                    >
                                      [{step.status === 'passed' ? 'PASS' : 'FLAG'}]
                                    </span>
                                    <span className="text-neutral-300">
                                      <strong className="text-white">{step.label}:</strong>{' '}
                                      {step.detail}
                                    </span>
                                  </li>
                                ))}
                              </ul>

                              <div className="text-[11px] font-mono text-neutral-400">
                                Signed Audit Digest: {pkg.claimAudit.signedReceiptDigest} · Zero local PII stored
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: COMMUNITY SAFETY ZONE ADD-ON (DAYCARES, SCHOOLS, PARKS) */}
              {ringSubTab === 'safety_zone' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/30 space-y-2">
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-400" />
                      <span>Community Safety Zone Add-On (Daycares, Schools &amp; Parks)</span>
                    </div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      Optional Ring perimeter monitoring add-on for child-centered and public facilities. Checks Ring perimeter events against authorized server-side public sex-offender registry screening feeds (NSOPW / state-compliant API) without storing any local honeypot database on site devices.
                    </p>
                    <div className="text-xs font-mono text-neutral-400">
                      Registry Adapter Status:{' '}
                      <span
                        className={
                          ringStatus?.credentialsConfigured.publicRegistryApiKey
                            ? 'text-emerald-400 font-bold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {ringStatus?.credentialsConfigured.publicRegistryApiKey
                          ? 'Live Server Registry API Key Configured'
                          : 'Signed Sandbox Mode (Add PUBLIC_REGISTRY_API_KEY in Settings → Secrets for live feed)'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'daycare' as const, label: 'Daycare Facility' },
                      { id: 'school' as const, label: 'K–12 School Campus' },
                      { id: 'park' as const, label: 'Public Park / Youth Center' },
                    ].map((zone) => (
                      <button
                        key={zone.id}
                        onClick={() => setSafetyZoneFacility(zone.id)}
                        className={`min-h-[46px] p-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          safetyZoneFacility === zone.id
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-neutral-950 border-white/10 text-neutral-300 hover:border-white/25'
                        }`}
                      >
                        {zone.label}
                      </button>
                    ))}
                  </div>

                  <div className="divide-y divide-white/10 rounded-2xl bg-neutral-950 border border-white/10">
                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Enable Public Registry Perimeter Screening Add-On
                        </div>
                        <div className="text-xs text-neutral-400 mt-0.5">
                          Stateless server-side check when Ring detects unverified perimeter visits near sensitive zones.
                        </div>
                      </div>
                      <button
                        onClick={() => setSafetyZoneEnabled((v) => !v)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer shrink-0 ${
                          safetyZoneEnabled
                            ? 'bg-amber-400 text-neutral-950'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {safetyZoneEnabled ? 'Active' : 'Off'}
                      </button>
                    </div>

                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Role-Based Escalation Routing
                        </div>
                        <div className="text-xs text-neutral-400 mt-0.5">
                          Routes verified deliveries &amp; parent pickups to Front Desk; escalates Safety Zone alerts directly to Site Director &amp; Security.
                        </div>
                      </div>
                      <button
                        onClick={() => setSafetyZoneRoleRouting((v) => !v)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer shrink-0 ${
                          safetyZoneRoleRouting
                            ? 'bg-emerald-500 text-neutral-950'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {safetyZoneRoleRouting ? 'Role-Based' : 'Unified'}
                      </button>
                    </div>
                  </div>

                  <button
                    disabled={isRunningAction || !safetyZoneEnabled}
                    onClick={() =>
                      dispatchRingEvent(
                        'safety_zone',
                        'perimeter_registry_alert',
                        `${safetyZoneFacility.toUpperCase()} Ring Perimeter Gate`,
                        'Stateless Public Registry Screening Check'
                      )
                    }
                    className="min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Test Signed Safety Zone Perimeter Check</span>
                  </button>
                </div>
              )}

              {/* SUB-TAB 4: STEARSafe × RING BUSINESS EXPANSION HUB */}
              {ringSubTab === 'business' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleEnrollBusiness}
                    className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-3"
                  >
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-cyan-400" />
                      <span>Enroll a Business or Community Site into STEARSafe × Ring</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label htmlFor="biz-name" className="text-xs text-neutral-400 block mb-1">
                          Business / Facility Name
                        </label>
                        <input
                          id="biz-name"
                          type="text"
                          value={bizName}
                          onChange={(e) => setBizName(e.target.value)}
                          placeholder="e.g., Woodward Bright Beginnings Daycare or Midtown Clinic"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0b1120] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label htmlFor="biz-cat" className="text-xs text-neutral-400 block mb-1">
                          Sector
                        </label>
                        <select
                          id="biz-cat"
                          value={bizCategory}
                          onChange={(e) => setBizCategory(e.target.value as BusinessCategory)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0b1120] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                        >
                          <option value="daycare">Daycare Center</option>
                          <option value="school">School Campus</option>
                          <option value="park">Public Park / Rec</option>
                          <option value="retail">Retail Storefront</option>
                          <option value="medical">Medical Clinic</option>
                          <option value="property_mgmt">Property Management</option>
                          <option value="delivery_hub">Commercial Delivery Hub</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label htmlFor="biz-locs" className="text-xs text-neutral-400 block mb-1">
                          Ring-Equipped Locations
                        </label>
                        <input
                          id="biz-locs"
                          type="number"
                          min={1}
                          max={500}
                          value={bizLocations}
                          onChange={(e) => setBizLocations(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0b1120] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label htmlFor="biz-routing" className="text-xs text-neutral-400 block mb-1">
                          Alert Routing
                        </label>
                        <select
                          id="biz-routing"
                          value={bizRouting}
                          onChange={(e) =>
                            setBizRouting(e.target.value as 'role_based' | 'unified')
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0b1120] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                        >
                          <option value="role_based">Role-Based (Front Desk + Security)</option>
                          <option value="unified">Unified Site Broadcast</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => setBizSafetyAddon((v) => !v)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                          bizSafetyAddon
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-[#0b1120] border-white/15 text-neutral-400'
                        }`}
                      >
                        {bizSafetyAddon ? 'Safety Zone Add-On: Included' : 'Safety Zone Add-On: Off'}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isRunningAction}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer disabled:opacity-60"
                    >
                      Enroll Partner &amp; Generate Ring Brief
                    </button>
                  </form>

                  {/* Enrolled Business Roster */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Active STEARSafe × Ring Partner Locations
                    </div>
                    {(ringStatus?.businesses || []).map((biz) => (
                      <div
                        key={biz.id}
                        className="p-3.5 rounded-2xl bg-neutral-950 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-white">{biz.businessName}</div>
                          <div className="text-xs text-neutral-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                            <span className="uppercase font-mono text-cyan-300">{biz.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {biz.locationCount} {biz.locationCount === 1 ? 'Location' : 'Locations'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {biz.alertRoutingMode === 'role_based'
                                ? 'Role-Based Routing'
                                : 'Unified Alerts'}
                            </span>
                            {biz.safetyZoneRegistryAddonEnabled && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-300 font-semibold">
                                  Safety Zone Add-On
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            copyValue(
                              biz.id,
                              `STEARSafe × Ring Business Deployment Brief\nPartner: ${biz.businessName}\nSector: ${biz.category}\nLocations: ${biz.locationCount}\nModules: In-Cabin + Exterior Ring Camera Watch, Visitor ID, Package Custody & Theft Claims${
                                biz.safetyZoneRegistryAddonEnabled
                                  ? ', Community Safety Zone Public Registry Screening Add-On'
                                  : ''
                              }\nPrivacy Architecture: Zero Local-Device Honeypot Database\nSupport: support@tearschannel.online | (313) 510-3610`,
                              `Deployment brief copied for ${biz.businessName}.`
                            )
                          }
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          {copiedKey === biz.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === biz.id ? 'Copied Brief' : 'Copy Partner Brief'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-TAB 5: AMAZON RING DEVELOPER CONSOLE, CREDENTIALS & HMAC SELF-TEST */}
              {ringSubTab === 'developer' && (
                <div className="space-y-4">
                  {/* Server Secret Readiness (Booleans Only — Zero Secrets Exposed) */}
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-blue-400" />
                        <span>Server-Side Ring Credential Readiness</span>
                      </div>
                      <button
                        disabled={isRunningAction}
                        onClick={handleRunHmacSelfTest}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        Run Cryptographic HMAC Self-Test
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      {[
                        {
                          name: 'RING_CLIENT_ID',
                          ready: ringStatus?.credentialsConfigured.clientId,
                        },
                        {
                          name: 'RING_CLIENT_SECRET',
                          ready: ringStatus?.credentialsConfigured.clientSecret,
                        },
                        {
                          name: 'RING_HMAC_SIGNING_KEY',
                          ready: ringStatus?.credentialsConfigured.hmacSigningKey,
                        },
                        {
                          name: 'PUBLIC_REGISTRY_API_KEY',
                          ready: ringStatus?.credentialsConfigured.publicRegistryApiKey,
                        },
                      ].map((item) => (
                        <div
                          key={item.name}
                          className="p-2.5 rounded-xl bg-[#0b1120] border border-white/10"
                        >
                          <div className="font-mono text-[11px] text-neutral-400 truncate">
                            {item.name}
                          </div>
                          <div
                            className={`text-xs font-bold mt-1 ${
                              item.ready ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {item.ready ? 'Configured' : 'Set in Secrets'}
                          </div>
                        </div>
                      ))}
                    </div>

                    {hmacTestResult && (
                      <div className="p-3 rounded-xl bg-[#070d1c] border border-emerald-500/35 text-xs space-y-1 font-mono">
                        <div className="text-emerald-400 font-bold">
                          HMAC-SHA256 Verification Suite: {hmacTestResult.allChecksPassed ? 'ALL PASSED' : 'CHECK WARNING'}
                        </div>
                        <div className="text-neutral-300">
                          Webhook (Hex): {hmacTestResult.webhookHexCheck.passed ? 'PASS' : 'FAIL'} ·{' '}
                          {hmacTestResult.webhookHexCheck.headerPreview}
                        </div>
                        <div className="text-neutral-300">
                          Account Link (Base64URL): {hmacTestResult.accountLinkBase64UrlCheck.passed ? 'PASS' : 'FAIL'} ·{' '}
                          {hmacTestResult.accountLinkBase64UrlCheck.signaturePreview}
                        </div>
                        <div className="text-neutral-300">
                          Tampered Payload Rejected (HTTP 401): {hmacTestResult.tamperedPayloadRejected ? 'PASS' : 'FAIL'}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Copy-Ready Amazon Ring Developer Console Fields */}
                  <div className="rounded-2xl bg-neutral-950 border border-white/10 divide-y divide-white/10">
                    {consoleRows.map((row) => (
                      <div
                        key={row.key}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-neutral-400">
                            {row.label}
                          </div>
                          <div className="text-xs font-mono text-white break-all">{row.value}</div>
                        </div>
                        <button
                          onClick={() => copyValue(row.key, row.value)}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
                        >
                          {copiedKey === row.key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === row.key ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Ephemeral Verified Ring Event Feed (Visible across Ring Sub-tabs) */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-400" />
                    <span>Live Verified Ring &amp; Visitor ID Stream (Ephemeral Server Feed)</span>
                  </span>
                  <span className="font-mono text-neutral-500">
                    {ringStatus?.recentEvents.length || 0} recent events
                  </span>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {(ringStatus?.recentEvents || []).slice(0, 6).map((evt) => (
                    <div
                      key={evt.id}
                      className="p-2.5 rounded-xl bg-[#0b1120] border border-white/5 text-xs space-y-0.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          {evt.visitorLabel} · <span className="text-cyan-300">{evt.channel.toUpperCase()}</span>
                        </span>
                        <span className="font-mono text-[11px] text-emerald-400">
                          {evt.hmacVerified ? `HMAC OK (${evt.hmacEncoding})` : 'Unverified'} · {evt.digestPreview}
                        </span>
                      </div>
                      <div className="text-neutral-300">{evt.summary}</div>
                      <div className="text-[11px] text-neutral-500">{evt.locationLabel}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ADP WORKFORCE & PAYROLL */}
          {activeTab === 'adp' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-1.5">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  <span>ADP Workforce Now® &amp; Driver Payroll Connector</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Synchronize STEARSafe driver 1099/W-2 earnings, IRS mileage deductions, and employer corporate ride accounts (#CORP-8849-DET) with ADP Marketplace.
                </p>
              </div>

              <div className="divide-y divide-white/10 rounded-2xl bg-neutral-950 border border-white/10">
                {[
                  {
                    title: 'Driver Direct Deposit & 1099-NEC Sync',
                    desc: 'Export daily 70/30 driver payouts and 1099 tax summaries directly into ADP RUN / Workforce Now.',
                    checked: adpDirectDeposit,
                    toggle: () => setAdpDirectDeposit((v) => !v),
                  },
                  {
                    title: 'Automated IRS Mileage & Tax Ledger',
                    desc: 'Sync verified shift mileage ($0.67/mi standard rate) to driver payroll statements.',
                    checked: adpTaxSync,
                    toggle: () => setAdpTaxSync((v) => !v),
                  },
                  {
                    title: 'Corporate Employee Commute Billing',
                    desc: 'Verify employee rosters via ADP SSO for pre-authorized corporate rides (#CORP-8849-DET).',
                    checked: adpCorpBilling,
                    toggle: () => setAdpCorpBilling((v) => !v),
                  },
                ].map((row) => (
                  <div key={row.title} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">{row.title}</div>
                      <div className="text-xs text-neutral-400 mt-0.5">{row.desc}</div>
                    </div>
                    <button
                      onClick={row.toggle}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                        row.checked
                          ? 'bg-emerald-500 text-neutral-950'
                          : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {row.checked ? 'Connected' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  onClick={() => {
                    setAdpSynced(true);
                    speakText('ADP Workforce payroll and corporate commute configuration synced.');
                    setTimeout(() => setAdpSynced(false), 4500);
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Sync ADP Connector Settings</span>
                </button>
                {adpSynced && (
                  <span className="text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ADP settings saved</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: COMPLETE STORE LISTING, ICONS, LOGOS, SCREENSHOTS & PRESS KIT */}
          {activeTab === 'store_kit' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-[#0e172a] border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-amber-400" />
                    <span>Complete Ready-to-Submit Store &amp; Press Kit</span>
                  </div>
                  <p className="text-xs text-neutral-300 mt-0.5">
                    Copy verified icons, logos, screenshots, slogans, and updated short/long descriptions for Amazon Ring, Alexa, Google Play, Fire TV, and B2B proposals.
                  </p>
                </div>
                <a
                  href="/press-kit.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 shrink-0"
                >
                  <span>Open /press-kit.html</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Slogans & Short/Long Descriptions */}
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">Official Slogans</span>
                    <button
                      onClick={() =>
                        copyValue(
                          'slogans',
                          `Primary: Safe Rides. Verified Doors. Zero Local Data Honeypots.\nMobility & Delivery: The World's Safest Rideshare & Delivery Security Network — Powered by STEARSafe × Ring.\nSmart TV: Hands-Free Safety on Every Screen — Phone, Car, Ring Doorbell & Smart TV.\nB2B: Protecting Families, Deliveries, Daycares, Schools, Parks & Local Businesses in Real Time.`,
                          'Official slogans copied.'
                        )
                      }
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'slogans' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'slogans' ? 'Copied' : 'Copy Slogans'}</span>
                    </button>
                  </div>
                  <ul className="text-xs text-neutral-300 space-y-1">
                    <li><strong className="text-white">Primary:</strong> Safe Rides. Verified Doors. Zero Local Data Honeypots.</li>
                    <li><strong className="text-white">Mobility &amp; Delivery:</strong> The World&apos;s Safest Rideshare &amp; Delivery Security Network — Powered by STEARSafe × Ring.</li>
                    <li><strong className="text-white">Smart TV:</strong> Hands-Free Safety on Every Screen — Phone, Car, Ring Doorbell &amp; Smart TV.</li>
                    <li><strong className="text-white">B2B &amp; Safety Zones:</strong> Protecting Families, Deliveries, Daycares, Schools, Parks &amp; Local Businesses in Real Time.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">Short Description (78 chars)</span>
                    <button
                      onClick={() => copyValue('short_desc', SHORT_DESCRIPTION, 'Short description copied.')}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'short_desc' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'short_desc' ? 'Copied' : 'Copy Short'}</span>
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-cyan-200">{SHORT_DESCRIPTION}</p>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">Full Long Description (Store &amp; Ring Console)</span>
                    <button
                      onClick={() => copyValue('long_desc', LONG_DESCRIPTION, 'Long description copied.')}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'long_desc' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'long_desc' ? 'Copied' : 'Copy Long'}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-black/60 border border-white/10 text-xs font-sans whitespace-pre-wrap text-neutral-300 max-h-44 overflow-y-auto">
                    {LONG_DESCRIPTION}
                  </pre>
                </div>
              </div>

              {/* PWA Service Worker & App Capabilities Verification Panel */}
              <div className="p-4 rounded-2xl bg-[#0e172a] border border-cyan-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-cyan-400" />
                      <span>Completed PWA Manifest, Service Worker &amp; App Capabilities</span>
                    </div>
                    <p className="text-xs text-neutral-300 mt-0.5">
                      Ready for PWABuilder, Google Play (TWA), Microsoft Store, Fire TV &amp; iOS Home Screen — with Zero Local-Device Honeypot API caching.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        const result = await shareStearSafeLink(
                          'S.T.E.A.R.S.afe™ Rider & Driver Portal',
                          'Safe Rides. Verified Doors. Zero Local Data Honeypots.',
                          PROD_BASE
                        );
                        setPwaFeedback(
                          result === 'shared'
                            ? 'Opened native Web Share sheet.'
                            : 'Copied live STEARSafe PWA link.'
                        );
                        setTimeout(() => setPwaFeedback(null), 3000);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share PWA Link</span>
                    </button>
                    <button
                      onClick={async () => {
                        await registerBackgroundSafetySync();
                        const snap = await getPwaCapabilitySnapshot();
                        setPwaSnapshot(snap);
                        setPwaFeedback(
                          snap.serviceWorkerRegistered
                            ? `Service Worker active (${snap.serviceWorkerState}) — zero API PII cached.`
                            : 'Service Worker ready for HTTPS deployment.'
                        );
                        setTimeout(() => setPwaFeedback(null), 4000);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-cyan-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Check SW &amp; Sync</span>
                    </button>
                  </div>
                </div>

                {pwaFeedback && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-medium">
                    {pwaFeedback}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {[
                    {
                      label: 'Service Worker (/sw.js)',
                      ok: Boolean(pwaSnapshot?.serviceWorkerRegistered),
                      detail: pwaSnapshot?.serviceWorkerState || 'ready',
                    },
                    {
                      label: 'Offline Fallback',
                      ok: Boolean(pwaSnapshot?.offlineFallbackReady),
                      detail: '/offline.html',
                    },
                    {
                      label: 'BG & Periodic Sync',
                      ok: Boolean(pwaSnapshot?.backgroundSyncSupported || pwaSnapshot?.periodicSyncSupported),
                      detail: 'sync + periodicsync',
                    },
                    {
                      label: 'Push Notifications',
                      ok: Boolean(pwaSnapshot?.pushNotificationsSupported),
                      detail: 'push + click',
                    },
                    {
                      label: 'Window Controls Overlay',
                      ok: true,
                      detail: 'display_override',
                    },
                    {
                      label: 'Share & File Targets',
                      ok: true,
                      detail: 'share + .stearsafe',
                    },
                    {
                      label: 'Protocol Handler',
                      ok: true,
                      detail: 'web+stearsafe://',
                    },
                    {
                      label: 'Wake Lock & App Badge',
                      ok: Boolean(pwaSnapshot?.wakeLockSupported || pwaSnapshot?.appBadgingSupported),
                      detail: 'In-Transit Active',
                    },
                  ].map((cap) => (
                    <div
                      key={cap.label}
                      className="p-2.5 rounded-xl bg-neutral-950/90 border border-white/10"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-white">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            cap.ok ? 'bg-emerald-400' : 'bg-cyan-400'
                          }`}
                        />
                        <span className="truncate">{cap.label}</span>
                      </div>
                      <div className="text-[10px] font-mono text-neutral-400 mt-1 truncate">
                        {cap.detail}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Google Play & Apple App Store Submission Graphics */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Google Play &amp; Apple App Store Submission Graphics (Exact Opaque PNG Specs)
                  </div>
                  <a
                    href="/feature-graphic.png"
                    download="STEARSafe-Google-Play-Feature-Graphic-1024x500.png"
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5"
                  >
                    <span>Download 1024&times;500 Feature Graphic</span>
                  </a>
                </div>

                {/* Feature Graphic Preview */}
                <div className="p-3 rounded-2xl bg-neutral-950 border border-emerald-500/25 space-y-2">
                  <img
                    src="/feature-graphic.png"
                    alt="STEARSafe Google Play Feature Graphic 1024x500"
                    className="w-full max-h-44 object-contain rounded-xl border border-white/10 bg-[#050811]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      Google Play Feature Graphic (1024&times;500 PNG &middot; Zero Third-Party Logos)
                    </span>
                    <button
                      onClick={() => copyValue('ss_fg', `${PROD_BASE}/feature-graphic.png`)}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-[11px] font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'ss_fg' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'ss_fg' ? 'Copied URL' : 'Copy URL'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      key: 'ss_phone1',
                      label: '1. Rider & 4-Digit PIN',
                      playPath: '/screenshots/play-phone-1-rider-pin.png',
                      applePath: '/screenshots/apple-iphone-67-1-rider-pin.png',
                      playLabel: 'Play 1080×1920',
                      appleLabel: 'iPhone 1290×2796',
                    },
                    {
                      key: 'ss_phone2',
                      label: '2. Driver Safety Cockpit',
                      playPath: '/screenshots/play-phone-2-driver-cockpit.png',
                      applePath: '/screenshots/apple-iphone-67-2-driver-cockpit.png',
                      playLabel: 'Play 1080×1920',
                      appleLabel: 'iPhone 1290×2796',
                    },
                    {
                      key: 'ss_phone3',
                      label: '3. Safety Shield & SOS',
                      playPath: '/screenshots/play-phone-3-safety-shield.png',
                      applePath: '/screenshots/apple-iphone-67-3-safety-shield.png',
                      playLabel: 'Play 1080×1920',
                      appleLabel: 'iPhone 1290×2796',
                    },
                    {
                      key: 'ss_tablet',
                      label: '4. Tablet / iPad Pro',
                      playPath: '/screenshots/play-tablet-10in-dashboard.png',
                      applePath: '/screenshots/apple-ipad-129-dashboard.png',
                      playLabel: 'Play 1920×1080',
                      appleLabel: 'iPad 2732×2048',
                    },
                  ].map((shot) => (
                    <div key={shot.key} className="p-2.5 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
                      <img
                        src={shot.playPath}
                        alt={shot.label}
                        className="w-full h-32 object-contain rounded-xl border border-white/10 bg-[#050811]"
                      />
                      <div className="text-xs font-semibold text-white truncate">{shot.label}</div>
                      <div className="flex flex-col gap-1.5">
                        <a
                          href={shot.playPath}
                          download
                          className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-[11px] font-semibold text-cyan-200 flex items-center justify-center"
                        >
                          Download {shot.playLabel}
                        </a>
                        <a
                          href={shot.applePath}
                          download
                          className="w-full min-h-[34px] px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-semibold text-emerald-200 flex items-center justify-center"
                        >
                          Download {shot.appleLabel}
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Ready Public Links for Icons, Logos, Service Worker & Store Policies */}
              <div className="rounded-2xl bg-neutral-950 border border-white/10 divide-y divide-white/10">
                {[
                  { key: 'kit_pwa_url', label: 'Primary PWA Link (Paste into PWABuilder)', url: PROD_BASE },
                  { key: 'kit_manifest', label: 'Completed Web App Manifest (with App Capabilities)', url: `${PROD_BASE}/manifest.json` },
                  { key: 'kit_sw', label: 'Full-Capability Service Worker', url: `${PROD_BASE}/sw.js` },
                  { key: 'kit_offline', label: 'Offline Fallback Safety Page', url: `${PROD_BASE}/offline.html` },
                  { key: 'kit_press', label: 'Public Press & Media Kit', url: `${PROD_BASE}/press-kit.html` },
                  { key: 'kit_icon_512', label: 'Store App Icon (512×512 PNG)', url: `${PROD_BASE}/play-store-icon.png` },
                  { key: 'kit_logo', label: 'STEARSafe Brand Logo (512×512 PNG)', url: `${PROD_BASE}/stearsafe-logo-512.png` },
                  { key: 'kit_mask', label: 'Maskable Icon (512×512 PNG)', url: `${PROD_BASE}/pwa-maskable-512x512.png` },
                  { key: 'kit_apple', label: 'Apple Touch / TV Icon (180×180 PNG)', url: `${PROD_BASE}/apple-touch-icon.png` },
                  { key: 'kit_feat', label: 'Feature Graphic Banner (1024×500 PNG)', url: `${PROD_BASE}/feature-graphic.png` },
                  { key: 'kit_tnc', label: 'Michigan TNC Compliance Status API', url: `${PROD_BASE}/api/tnc/status` },
                  { key: 'kit_alexa_wh', label: 'Alexa Skill Live Webhook', url: `${PROD_BASE}/api/alexa/webhook` },
                ].map((asset) => (
                  <div key={asset.key} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-neutral-400">{asset.label}</div>
                      <div className="text-xs font-mono text-white break-all">{asset.url}</div>
                    </div>
                    <button
                      onClick={() => copyValue(asset.key, asset.url)}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
                    >
                      {copiedKey === asset.key ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === asset.key ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-neutral-950 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-neutral-400">
            Support: (313) 510-3610 · support@tearschannel.online
          </span>
          <button
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
