import React, { useEffect, useState } from 'react';
import {
  X,
  Globe,
  Award,
  Lightbulb,
  Download,
  CheckCircle2,
  ShieldCheck,
  Send,
  Lock,
  Sparkles,
} from 'lucide-react';

interface SuggestionEntry {
  id: string;
  author: string;
  category: string;
  message: string;
  createdAt: string;
}

interface RiderExtrasHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'language' | 'loyalty' | 'suggestions' | 'privacy';
  userName?: string;
  userRole?: string;
  selectedLanguage: string;
  onLanguageChange: (lang: string) => void;
  translatorPassActive: boolean;
  onToggleTranslatorPass: (active: boolean) => void;
  onDownloadMyData: () => void;
}

const LANGUAGES = [
  { code: 'en', label: 'English (US)', greeting: 'Welcome to STEARSafe — Your ride is verified.' },
  { code: 'es', label: 'Español', greeting: 'Bienvenido a STEARSafe — Tu viaje está verificado.' },
  { code: 'ar', label: 'العربية (Detroit / Dearborn)', greeting: 'مرحباً بك في STEARSafe — رحلتك موثّقة وآمنة.' },
  { code: 'fr', label: 'Français (Windsor / Detroit)', greeting: 'Bienvenue sur STEARSafe — Votre trajet est vérifié.' },
];

const PHRASE_CARDS = [
  { en: 'Please keep cabin masks on', es: 'Por favor mantenga las mascarillas puestas', ar: 'يرجى إبقاء الكمامات في السيارة', fr: 'Veuillez garder les masques en cabine' },
  { en: 'Is the temperature comfortable?', es: '¿Está cómoda la temperatura?', ar: 'هل درجة الحرارة مريحة؟', fr: 'La température vous convient-elle ?' },
  { en: 'Approaching DTW Airport Terminal', es: 'Llegando a la terminal del aeropuerto DTW', ar: 'نقترب من مبنى مطار ديترويت DTW', fr: 'Approche du terminal de l’aéroport DTW' },
];

export const RiderExtrasHubModal: React.FC<RiderExtrasHubModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'language',
  userName = 'STEARSafe Member',
  userRole = 'rider',
  selectedLanguage,
  onLanguageChange,
  translatorPassActive,
  onToggleTranslatorPass,
  onDownloadMyData,
}) => {
  const [activeTab, setActiveTab] = useState<'language' | 'loyalty' | 'suggestions' | 'privacy'>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [suggestions, setSuggestions] = useState<SuggestionEntry[]>([]);
  const [authorName, setAuthorName] = useState(userName);
  const [category, setCategory] = useState('Safety Improvement');
  const [suggestionText, setSuggestionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  useEffect(() => {
    if (isOpen && activeTab === 'suggestions') {
      fetch('/api/community/suggestions')
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data) => {
          if (Array.isArray(data.suggestions)) setSuggestions(data.suggestions);
        })
        .catch(() => {});
    }
  }, [isOpen, activeTab]);

  if (!isOpen) return null;

  const activeLangObj = LANGUAGES.find((l) => l.code === selectedLanguage) || LANGUAGES[0];

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestionText.trim()) return;
    setSubmitting(true);
    setSubmitNotice(null);
    try {
      const res = await fetch('/api/community/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: authorName.trim() || 'Community Member',
          category,
          message: suggestionText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.suggestion) {
        setSuggestions((prev) => [data.suggestion, ...prev]);
        setSuggestionText('');
        setSubmitNotice('Suggestion logged for the STEARSafe Detroit safety & product team.');
      }
    } catch {
      setSubmitNotice('Could not submit suggestion right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportClick = () => {
    onDownloadMyData();
    setDownloadedNotice(true);
    setTimeout(() => setDownloadedNotice(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Language, Translator Pass, Loyalty Tiers, Suggestions, and Data Privacy Vault"
    >
      <div className="relative w-full max-w-3xl bg-slate-950 border border-indigo-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-950 border-b border-indigo-500/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Language, Safety Loyalty &amp; Privacy Vault
              </h2>
              <p className="text-xs text-indigo-200/80">
                Multilingual Support · Rider Loyalty · Community Ideas · Download My Data
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition"
            aria-label="Close Rider Extras Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap border-b border-slate-800 bg-slate-950 px-6 pt-3 gap-2">
          {[
            { id: 'language' as const, label: 'Language & Translator Pass', icon: Globe },
            { id: 'loyalty' as const, label: 'Safety Loyalty Tiers', icon: Award },
            { id: 'suggestions' as const, label: 'Suggestions & Ideas', icon: Lightbulb },
            { id: 'privacy' as const, label: 'Download My Data', icon: Download },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === tab.id
                    ? 'border-indigo-400 text-indigo-300 bg-slate-900'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
          {activeTab === 'language' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => onLanguageChange(lang.code)}
                    className={`p-3.5 rounded-2xl border text-left transition ${
                      selectedLanguage === lang.code
                        ? 'bg-indigo-500/20 border-indigo-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-xs">{lang.label}</div>
                    <div className="text-[11px] text-slate-400 mt-1">{lang.greeting}</div>
                  </button>
                ))}
              </div>

              {/* $25/day Vacation & Business Translator Day Pass */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-950/60 to-slate-900 border border-indigo-500/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      Optional Travel &amp; Visitor Translator Day Pass ($25/day)
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Instant cabin phrase cards for Detroit Metro Airport (DTW), Windsor cross-border visitors, and multilingual rides.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleTranslatorPass(!translatorPassActive)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
                      translatorPassActive
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-indigo-500 hover:bg-indigo-400 text-white'
                    }`}
                  >
                    {translatorPassActive ? 'Day Pass Active ($25/day)' : 'Preview / Enable Pass'}
                  </button>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                    Quick In-Cabin Phrase Cards ({activeLangObj.label})
                  </div>
                  {PHRASE_CARDS.map((card) => (
                    <div
                      key={card.en}
                      className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <span className="text-slate-400">{card.en}</span>
                      <span className="font-bold text-white">
                        {selectedLanguage === 'es'
                          ? card.es
                          : selectedLanguage === 'ar'
                          ? card.ar
                          : selectedLanguage === 'fr'
                          ? card.fr
                          : card.en}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'loyalty' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-300">
                STEARSafe rewards consistent safety habits—not surge chasing. Tiers are earned transparently through verified account checks and mutual 5-star respect.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    tier: 'Bronze Safety Member',
                    req: 'Verified Account + Trusted Guardian Added',
                    perks: ['4-Digit Pickup PIN Protection', 'Saved Health Mask Preference', 'Full Upfront Fare Breakdown'],
                    accent: 'border-amber-700/60 bg-amber-950/20 text-amber-300',
                  },
                  {
                    tier: 'Silver Safety Member',
                    req: '5+ Completed Safety-Standard Rides',
                    perks: ['Priority DTW Airport Queue Matching', 'Saved Scheduled Ride Templates', 'Free T.E.A.R.S. Channel TV & TEA Radio'],
                    accent: 'border-slate-500/60 bg-slate-900 text-slate-200',
                  },
                  {
                    tier: 'Gold Safety Member',
                    req: '10+ Mutual 5.0★ Rides',
                    perks: ['Matched First with 5.0★ (85% Share) Drivers', 'Complimentary Translator Day Pass Previews', 'Direct Priority Support Line'],
                    accent: 'border-amber-400/70 bg-amber-500/10 text-amber-200',
                  },
                ].map((card) => (
                  <div key={card.tier} className={`p-4 rounded-2xl border space-y-2 ${card.accent}`}>
                    <div className="font-black text-sm text-white">{card.tier}</div>
                    <div className="text-[11px] font-semibold opacity-90">{card.req}</div>
                    <ul className="space-y-1 pt-2 border-t border-white/10 text-[11px] text-slate-300">
                      {card.perks.map((p) => (
                        <li key={p} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'suggestions' && (
            <div className="space-y-4">
              <form onSubmit={handleSubmitSuggestion} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="text-xs font-bold text-white">
                  Submit a Safety Feature Idea or Bug Report
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="Your Name or Handle"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
                  />
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
                  >
                    <option value="Safety Improvement">Safety Improvement</option>
                    <option value="TEARSafe">TEARSafe (Meetings, Badges &amp; Portal)</option>
                    <option value="Rider Comfort / Accessibility">Rider Comfort / Accessibility</option>
                    <option value="Driver Payouts & Taxes">Driver Payouts &amp; Taxes</option>
                    <option value="Bug Report">Bug Report</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  maxLength={400}
                  required
                  placeholder="Tell us what feature or safety control would make STEARSafe even better in your city…"
                  value={suggestionText}
                  onChange={(e) => setSuggestionText(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400 resize-none"
                />
                {submitNotice && (
                  <div className="text-xs text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {submitNotice}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? 'Sending…' : 'Submit Community Suggestion'}
                </button>
              </form>

              <div className="space-y-2">
                <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Recent Community Submissions ({suggestions.length})
                </div>
                {suggestions.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No submissions yet in this session.</p>
                ) : (
                  suggestions.map((s) => (
                    <div key={s.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-white">{s.author}</span>
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-semibold">
                          {s.category}
                        </span>
                      </div>
                      <p className="text-slate-300">{s.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-2 text-xs text-slate-200">
                <div className="font-black text-sm text-emerald-300 flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Zero-Honeypot Privacy &amp; Data Export (Privacy Policy Sec. 4)
                </div>
                <p>
                  STEARSafe never sells your data, never stores driver voice recordings, never stores government ID or face images (Stripe Identity returns only pass/fail), keeps nothing about split-fare friends, and wipes trip messages &amp; food order drop-off spots 24 hours after completion. Note: if live airport flight tracking (<code className="text-emerald-300">FLIGHT_API_KEY</code>) is turned on, list FlightAware in your published privacy policy first.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-white">Export My Session &amp; Safety Record (JSON)</div>
                    <div className="text-slate-400 text-[11px]">
                      Account: {userName} ({userRole}) · Includes your language, mask settings, emergency contacts stored locally, and session trip summaries.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportClick}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    Download My Data
                  </button>
                </div>
                {downloadedNotice && (
                  <div className="text-xs text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    JSON privacy export downloaded directly to your device.
                  </div>
                )}
                <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                  To request full server account deletion or correction, email{' '}
                  <a href="mailto:support@tearschannel.online" className="text-indigo-300 underline">
                    support@tearschannel.online
                  </a>{' '}
                  or review our{' '}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="text-indigo-300 underline">
                    Privacy Policy
                  </a>.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
