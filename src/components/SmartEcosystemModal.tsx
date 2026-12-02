import React, { useState } from 'react';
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
} from 'lucide-react';

interface SmartEcosystemModalProps {
  isOpen: boolean;
  onClose: () => void;
  smartTvMode: boolean;
  onToggleSmartTvMode: () => void;
  onVoiceCommand: (command: string) => void;
  speakText: (text: string) => void;
}

export const SmartEcosystemModal: React.FC<SmartEcosystemModalProps> = ({
  isOpen,
  onClose,
  smartTvMode,
  onToggleSmartTvMode,
  onVoiceCommand,
  speakText,
}) => {
  const [activeTab, setActiveTab] = useState<'tv_alexa' | 'ring' | 'adp'>('tv_alexa');
  const [isListening, setIsListening] = useState(false);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [copiedAlexaJson, setCopiedAlexaJson] = useState(false);

  // Ring App toggles
  const [ringCurbAlert, setRingCurbAlert] = useState(true);
  const [ringPlateVerify, setRingPlateVerify] = useState(true);
  const [ringChimeNotify, setRingChimeNotify] = useState(true);
  const [ringTestSent, setRingTestSent] = useState(false);

  // ADP Workforce toggles
  const [adpDirectDeposit, setAdpDirectDeposit] = useState(true);
  const [adpTaxSync, setAdpTaxSync] = useState(true);
  const [adpCorpBilling, setAdpCorpBilling] = useState(true);
  const [adpSynced, setAdpSynced] = useState(false);

  if (!isOpen) return null;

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
              name: 'WatchTearsChannelIntent',
              samples: ['watch tears channel', 'open tears tv', 'turn on live tv'],
            },
            {
              name: 'PlayTeaRadioIntent',
              samples: ['play tea radio', 'listen to tea radio detroit', 'tune to 98.7'],
            },
            {
              name: 'TriggerEmergencySOSIntent',
              samples: ['help stearsafe', 'trigger sos emergency', 'alert my emergency contacts'],
            },
          ],
        },
      },
      endpoint: 'https://ais-dev-3u7bq5xl4hpn6mz6k6jmej-401364820245.us-west2.run.app',
    },
    null,
    2
  );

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

  const handleCopyAlexaJson = () => {
    navigator.clipboard.writeText(alexaSkillManifest);
    setCopiedAlexaJson(true);
    speakText('Alexa Skill interaction model copied to clipboard.');
    setTimeout(() => setCopiedAlexaJson(false), 3000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-eco-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-[#0a0f1d] border border-cyan-500/35 rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0d1528] border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h2 id="smart-eco-title" className="text-lg font-bold text-white">
              Smart TV, Alexa, Ring & ADP Connect
            </h2>
            <p className="text-xs text-neutral-400">
              Voice Remote D-Pad · Amazon Alexa Skill · Ring Porch Safety · ADP Payroll & Corporate Sync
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

        {/* Clean Tab Bar */}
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
            <span>Smart TV & Alexa Voice</span>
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
            <span>Ring App Safety</span>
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
            <span>ADP Payroll & Corp</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-sm text-neutral-300">
          {/* TAB 1: SMART TV & ALEXA */}
          {activeTab === 'tv_alexa' && (
            <div className="space-y-5">
              {/* Smart TV / D-Pad Remote Mode Toggle */}
              <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <Tv className="w-4 h-4 text-cyan-400" />
                    <span>Smart TV & Large-Text Remote Mode (Fire TV, Roku, Apple TV)</span>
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

              {/* Live Voice Remote & Alexa Command Bar */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-cyan-500/30 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <Mic className="w-4 h-4 text-cyan-400" />
                      <span>Alexa & Voice Remote Listener</span>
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

              {/* Alexa Skill Interaction Model Export */}
              <div className="p-4 rounded-2xl bg-neutral-900/60 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    Amazon Alexa Developer Console Skill Schema (JSON)
                  </span>
                  <button
                    onClick={handleCopyAlexaJson}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedAlexaJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedAlexaJson ? 'Copied JSON' : 'Copy Skill JSON'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-black/70 border border-white/10 text-[11px] font-mono text-neutral-300 overflow-x-auto max-h-40">
                  {alexaSkillManifest}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 2: RING APP INTEGRATION */}
          {activeTab === 'ring' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-blue-950/30 border border-blue-500/30 space-y-1.5">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                  <span>Ring App & Front-Door Arrival Verification</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Connect STEARSafe with your Ring Doorbell & Ring App so family members and seniors receive verified vehicle arrival alerts before stepping outside.
                </p>
              </div>

              <div className="divide-y divide-white/10 rounded-2xl bg-neutral-950 border border-white/10">
                {[
                  {
                    title: 'Ring Curbside Arrival Alert',
                    desc: 'Send driver name, photo, and vehicle plate directly to your Ring app when 2 minutes away.',
                    checked: ringCurbAlert,
                    toggle: () => setRingCurbAlert((v) => !v),
                  },
                  {
                    title: 'Porch Delivery OTP & FaceMatch Link',
                    desc: 'Pair STEARSafe 4-digit OTP delivery confirmation with Ring Front Door motion events.',
                    checked: ringPlateVerify,
                    toggle: () => setRingPlateVerify((v) => !v),
                  },
                  {
                    title: 'Alexa / Ring Chime Announcement',
                    desc: 'Announce "Your verified STEARSafe Bolt EV has arrived outside" on Echo & Ring Chime.',
                    checked: ringChimeNotify,
                    toggle: () => setRingChimeNotify((v) => !v),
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
                          ? 'bg-blue-500 text-neutral-950'
                          : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {row.checked ? 'Enabled' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  onClick={() => {
                    setRingTestSent(true);
                    speakText('Test arrival notification sent to Ring App and Echo devices.');
                    setTimeout(() => setRingTestSent(false), 4500);
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  <span>Send Test Ring Curb Alert</span>
                </button>
                {ringTestSent && (
                  <span className="text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Ring notification simulated</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ADP WORKFORCE & PAYROLL */}
          {activeTab === 'adp' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-1.5">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-400" />
                  <span>ADP Workforce Now® & Driver Payroll Connector</span>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Synchronize STEARSafe driver 1099/W-2 earnings, IRS mileage deductions, and employer corporate ride accounts (`#CORP-8849-DET`) with ADP Marketplace.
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

              <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 text-xs text-neutral-300 space-y-1.5">
                <div className="font-bold text-white">Do I need a new build for Alexa, Ring, and ADP?</div>
                <p className="leading-relaxed">
                  <strong>PWA Web App:</strong> No rebuild is needed for web users—this PWA updates automatically. <strong>External Stores & Partner Apps:</strong> Yes, register this web endpoint as a new Amazon Alexa Skill, apply for a Ring Partner / Alexa Routine trigger, and publish an ADP Marketplace Connector package (plus upload a refreshed AAB via PWABuilder for Google Play).
                </p>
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
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-neutral-950 border-t border-white/10 flex items-center justify-between gap-3">
          <span className="text-xs text-neutral-400">
            Support Line: (313) 510-3610 · jeanelldetroit37@gmail.com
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
