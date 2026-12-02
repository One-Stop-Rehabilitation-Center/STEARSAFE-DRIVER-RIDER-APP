import React, { useState } from 'react';
import { 
  X, 
  Smartphone, 
  Globe, 
  Download, 
  CheckCircle2, 
  ShieldCheck, 
  Tv, 
  ExternalLink, 
  Copy, 
  Check, 
  Package, 
  Terminal, 
  Sparkles,
  Zap
} from 'lucide-react';

interface CrossPlatformGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CrossPlatformGuideModal: React.FC<CrossPlatformGuideModalProps> = ({ isOpen, onClose }) => {
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  if (!isOpen) return null;

  const DEV_URL = 'https://ais-dev-3u7bq5xl4hpn6mz6k6jmej-401364820245.us-west2.run.app';
  const PREVIEW_URL = 'https://ais-pre-3u7bq5xl4hpn6mz6k6jmej-401364820245.us-west2.run.app';
  const PWABUILDER_DEV = `https://www.pwabuilder.com/reportcard?site=${DEV_URL}`;
  const PWABUILDER_PRE = `https://www.pwabuilder.com/reportcard?site=${PREVIEW_URL}`;
  const APP_ID = 'com.stearsafe.rider.driver.portal';

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(label);
    setTimeout(() => setCopiedLink(null), 3000);
  };

  const downloadManifestJson = () => {
    const data = {
      id: APP_ID,
      name: "S.T.E.A.R.S.afe Rider & Driver Portal",
      short_name: "STEARSafe",
      description: "Anti-Drunk Drivers, Anti-Sleepy Drivers, Zero Account Fraud Claims and Hands Free App. Join at STEARSAFE.COM with 24/7 T.E.A.R.S. Channel TV.",
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait-primary",
      theme_color: "#050811",
      background_color: "#050811",
      lang: "en",
      categories: ["navigation", "travel", "business", "lifestyle", "entertainment"],
      icons: [
        { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
      ]
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'manifest.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadFeatureGraphic = () => {
    const a = document.createElement('a');
    a.href = '/feature-graphic.png';
    a.download = 'feature-graphic-1024x500.png';
    a.click();
  };

  const downloadStoreIcon = () => {
    const a = document.createElement('a');
    a.href = '/play-store-icon.png';
    a.download = 'play-store-icon-512x512.png';
    a.click();
  };

  const PRIVACY_URL = `${DEV_URL}/privacy.html`;
  const TERMS_URL = `${DEV_URL}/terms.html`;
  const ACCESSIBILITY_URL = `${DEV_URL}/accessibility.html`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#090d18] border border-cyan-500/40 rounded-3xl overflow-hidden shadow-2xl flex flex-col my-auto max-h-[92vh]">
        
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-cyan-950/50 via-blue-950/30 to-[#090d18] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-neutral-950 font-black shadow-lg shadow-cyan-500/20">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <span>STEARSafe PWA Package &amp; Play Console Hub</span>
              </h2>
              <p className="text-xs text-neutral-400 font-mono">
                App ID: <span className="text-cyan-400 font-bold">{APP_ID}</span> · Support: (313) 510-3610
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Developer Hub"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[75vh]">
          
          {/* FASTEST 1-CLICK PATH: DIRECT PWABUILDER LINKS */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/15 via-[#0d1629] to-neutral-950 border border-cyan-500/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Zap className="w-4 h-4 text-cyan-400" />
                <span>Fresh STEARSafe PWA Package Links (PWABuilder)</span>
              </div>
              <span className="text-xs font-mono text-cyan-400">Ready for Dev Build</span>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              Use the link below to generate a fresh Android AAB/APK, iOS WebClip, or Windows MSIX package for STEARSafe (with T.E.A.R.S. TV &amp; TEA Radio shortcuts included). When uploading store graphics to Google Play Console, select only your clean high-resolution approved screenshots and icons without copyrighted third-party logos.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <a
                href={PWABUILDER_DEV}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] p-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-black text-xs flex items-center justify-between transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <ExternalLink className="w-4 h-4" />
                  <span>Package Dev PWA (PWABuilder)</span>
                </div>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-black/20">Open &rarr;</span>
              </a>

              <a
                href={PWABUILDER_PRE}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] p-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 text-white font-black text-xs flex items-center justify-between transition-all shadow-md shadow-blue-500/20 cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <ExternalLink className="w-4 h-4" />
                  <span>Package Shared Production URL</span>
                </div>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-black/20">Open &rarr;</span>
              </a>
            </div>

            {/* Copyable URL shortcuts */}
            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs font-mono">
              <button
                onClick={() => copyToClipboard(DEV_URL, 'devUrl')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-white/10 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedLink === 'devUrl' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'devUrl' ? 'Copied Dev URL!' : 'Copy Dev URL'}</span>
              </button>

              <button
                onClick={() => copyToClipboard(PWABUILDER_DEV, 'pwaLink')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-white/10 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedLink === 'pwaLink' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'pwaLink' ? 'Copied PWABuilder Link!' : 'Copy PWABuilder Link'}</span>
              </button>
            </div>
          </div>

          {/* GOOGLE PLAY CONSOLE COMPLIANCE URLS */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-neutral-900 to-neutral-950 border border-emerald-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Google Play Console Compliance URLs &amp; Store Assets</span>
              </div>
            </div>

            {/* Accessibility URL Box */}
            <div className="p-3 rounded-xl bg-black/60 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="overflow-hidden">
                <div className="text-xs font-bold text-amber-300">Official STEARSafe Accessibility URL (WCAG 2.1 AA):</div>
                <div className="text-xs font-mono text-neutral-300 truncate">{ACCESSIBILITY_URL}</div>
              </div>
              <button
                onClick={() => copyToClipboard(ACCESSIBILITY_URL, 'accessibilityUrl')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                {copiedLink === 'accessibilityUrl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'accessibilityUrl' ? 'Copied Accessibility URL!' : 'Copy Accessibility URL'}</span>
              </button>
            </div>

            {/* Privacy Policy Box */}
            <div className="p-3 rounded-xl bg-black/60 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="overflow-hidden">
                <div className="text-xs font-bold text-emerald-300">Official Privacy Policy URL:</div>
                <div className="text-xs font-mono text-neutral-300 truncate">{PRIVACY_URL}</div>
              </div>
              <button
                onClick={() => copyToClipboard(PRIVACY_URL, 'privacyUrl')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                {copiedLink === 'privacyUrl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'privacyUrl' ? 'Copied Privacy URL!' : 'Copy Privacy URL'}</span>
              </button>
            </div>

            {/* Terms of Service Box */}
            <div className="p-3 rounded-xl bg-black/60 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="overflow-hidden">
                <div className="text-xs font-bold text-cyan-300">Official Terms of Service URL:</div>
                <div className="text-xs font-mono text-neutral-300 truncate">{TERMS_URL}</div>
              </div>
              <button
                onClick={() => copyToClipboard(TERMS_URL, 'termsUrl')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                {copiedLink === 'termsUrl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink === 'termsUrl' ? 'Copied Terms URL!' : 'Copy Terms URL'}</span>
              </button>
            </div>

            {/* Download Play Store Assets (Icon & Feature Graphic) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                onClick={downloadStoreIcon}
                className="p-2.5 rounded-xl bg-neutral-950 border border-white/10 hover:border-emerald-400 text-left transition-all cursor-pointer flex items-center justify-between group"
              >
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-emerald-300 flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" />
                    <span>Store Icon</span>
                  </div>
                  <div className="text-[10px] text-neutral-400">512×512 PNG</div>
                </div>
                <span className="text-[10px] font-mono text-neutral-500">PNG</span>
              </button>

              <button
                onClick={downloadFeatureGraphic}
                className="p-2.5 rounded-xl bg-neutral-950 border border-white/10 hover:border-emerald-400 text-left transition-all cursor-pointer flex items-center justify-between group"
              >
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-emerald-300 flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" />
                    <span>Feature Graphic</span>
                  </div>
                  <div className="text-[10px] text-neutral-400">1024×500 PNG</div>
                </div>
                <span className="text-[10px] font-mono text-neutral-500">PNG</span>
              </button>

              <button
                onClick={downloadManifestJson}
                className="p-2.5 rounded-xl bg-neutral-950 border border-white/10 hover:border-cyan-400 text-left transition-all cursor-pointer flex items-center justify-between group"
              >
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-cyan-300 flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" />
                    <span>Manifest</span>
                  </div>
                  <div className="text-[10px] text-neutral-400">manifest.json</div>
                </div>
                <span className="text-[10px] font-mono text-neutral-500">JSON</span>
              </button>
            </div>
          </div>

          {/* STEP-BY-STEP COMPLETE PLAYBOOK (UNDER 3 MINUTES) */}
          <div className="p-4 rounded-2xl bg-neutral-900/50 border border-white/10 space-y-3 text-xs text-neutral-300">
            <div className="font-bold text-white flex items-center gap-2 text-sm">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <span>Step-by-Step Store Publishing Guide</span>
            </div>

            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-neutral-950 border border-white/5 space-y-1">
                <div className="font-bold text-cyan-300">Step 1: Open PWABuilder with the applet URL</div>
                <p className="text-[11px] text-neutral-400">
                  Click the <strong>Package Dev Applet URL</strong> button above. PWABuilder evaluates your 100% compliant manifest, service worker, and 512×512 icons.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-neutral-950 border border-white/5 space-y-1">
                <div className="font-bold text-cyan-300">Step 2: Choose Your Target Platform</div>
                <p className="text-[11px] text-neutral-400">
                  Select <strong>Android</strong> (for Google Play Store AAB/APK), <strong>iOS</strong> (for Apple App Store / WebClip), or <strong>Windows</strong> (for Microsoft Store MSIX).
                </p>
              </div>

              <div className="p-3 rounded-xl bg-neutral-950 border border-white/5 space-y-1">
                <div className="font-bold text-cyan-300">Step 3: Confirm Package ID</div>
                <p className="text-[11px] text-neutral-400">
                  Package Name is pre-configured to: <code className="text-white font-mono">{APP_ID}</code>.
                  App Name: <code className="text-white font-mono">S.T.E.A.R.S.afe Rider &amp; Driver Portal</code>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-neutral-950 border border-white/5 space-y-1">
                <div className="font-bold text-cyan-300">Step 4: Download Signed Bundle</div>
                <p className="text-[11px] text-neutral-400">
                  Click <strong>Download Package</strong>. You will receive a ready-to-upload zip containing the APK/AAB and digital asset link files for immediate developer console upload.
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-neutral-950 border-t border-white/10 flex items-center justify-between">
          <div className="text-[11px] text-neutral-400 font-mono">
            STEARSafe Ecosystem • Detroit Woodward Ave HQ
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs transition-colors cursor-pointer"
          >
            Close Hub
          </button>
        </div>

      </div>
    </div>
  );
};
