import React, { useState, useEffect } from 'react';
import { 
  Car, 
  Tv, 
  Radio, 
  Layers, 
  ShieldCheck, 
  Navigation, 
  MapPin, 
  Volume2, 
  VolumeX, 
  Bot, 
  CreditCard, 
  Building2, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles, 
  HeartPulse, 
  Zap, 
  Eye, 
  UserCheck, 
  Smartphone,
  ExternalLink,
  ChevronRight,
  Info,
  BadgeCheck,
  RadioTower,
  FileText
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TearsChannelModal } from './components/TearsChannelModal';
import { TeaRadioModal } from './components/TeaRadioModal';
import { CorporateAuthModal } from './components/CorporateAuthModal';
import { FinancialProjectionsModal } from './components/FinancialProjectionsModal';
import { AppSuiteSelectorModal, ALL_APPS } from './components/AppSuiteSelectorModal';
import { DriverPortalView } from './components/DriverPortalView';
import { CrossPlatformGuideModal } from './components/CrossPlatformGuideModal';
import { IdentityRegistrationModal, UserProfile } from './components/IdentityRegistrationModal';
import { BillboardShowcase } from './components/BillboardShowcase';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TearsChannelView } from './components/TearsChannelView';
import { TeaRadioView } from './components/TeaRadioView';
import { MyChannelStudioView } from './components/MyChannelStudioView';
import { CommercialContractModal } from './components/CommercialContractModal';

interface RideBooking {
  pickup: string;
  destination: string;
  vehicleType: 'human' | 'autonomous';
  serviceType: 'standard' | 'ev' | 'wheelchair_nemt' | 'delivery';
  paymentMethod: 'personal_card' | 'corporate_account' | 'cash_wallet';
  corporatePurpose: 'business' | 'personal';
  isCorporateAuthorized: boolean;
  status: 'idle' | 'matching' | 'in_transit' | 'completed';
  price: string;
  driverName: string;
  driverRating: number;
  vehicleModel: string;
  eta: string;
}

export default function App() {
  // Top-Level PWA Destination View Switcher
  const [pwaMode, setPwaMode] = useState<'mobility' | 'tears_tv' | 'tea_radio' | 'my_channel'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (view === 'tv') return 'tears_tv';
      if (view === 'radio') return 'tea_radio';
      if (view === 'mychannel' || view === 'channel' || view === 'studio') return 'my_channel';
    }
    return 'mobility';
  });

  // Navigation & Role Modes within Mobility
  const [isDriverMode, setIsDriverMode] = useState<boolean>(false);
  const [activeVoiceAssistance, setActiveVoiceAssistance] = useState<boolean>(true);
  
  // Modals state
  const [showTearsTvModal, setShowTearsTvModal] = useState<boolean>(false);
  const [showTeaRadioModal, setShowTeaRadioModal] = useState<boolean>(false);
  const [showAppSuiteModal, setShowAppSuiteModal] = useState<boolean>(false);
  const [showCorpAuthModal, setShowCorpAuthModal] = useState<boolean>(false);
  const [showProjectionsModal, setShowProjectionsModal] = useState<boolean>(false);
  const [showPlatformModal, setShowPlatformModal] = useState<boolean>(false);
  const [showRegistrationModal, setShowRegistrationModal] = useState<boolean>(false);
  const [showContractModal, setShowContractModal] = useState<boolean>(false);

  // User Identity & Registration State
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('stearsafe_user_profile');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fallback
      }
    }
    return {
      isRegistered: true,
      fullName: 'Jeanell Detroit',
      email: 'jeanelldetroit37@gmail.com',
      phone: '(313) 555-0188',
      dob: '1992-06-15',
      age: 34,
      isAdult: true,
      accountType: 'adult_independent',
      govtIdType: 'driver_license',
      govtIdNumber: 'M-482-990-128',
      faceVerified: true,
      govtIdVerified: true,
      verifiedAt: new Date().toISOString()
    };
  });

  // Booking & Ride State
  const [rideState, setRideState] = useState<RideBooking>({
    pickup: 'STEARSafe Detroit HQ (Woodward Ave)',
    destination: 'Detroit Metro Airport (DTW)',
    vehicleType: 'human',
    serviceType: 'standard',
    paymentMethod: 'personal_card',
    corporatePurpose: 'business',
    isCorporateAuthorized: false,
    status: 'idle',
    price: '$24.50',
    driverName: 'Jeanell (STEARSafe Elite Pilot)',
    driverRating: 5.0,
    vehicleModel: '2024 Chevrolet Bolt EV (Plate: STR-SAFE)',
    eta: '4 mins'
  });

  const [notification, setNotification] = useState<string | null>(null);

  // MediaSession API integration for car Bluetooth, lockscreen & PWA background media
  useEffect(() => {
    if ('mediaSession' in navigator) {
      if (pwaMode === 'tea_radio') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Signed, Sealed, Delivered (I’m Yours)',
          artist: 'Stevie Wonder • TEA Radio 98.7 FM',
          album: 'T.E.A.R.S. Network Detroit',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      } else if (pwaMode === 'tears_tv') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Detroit Community Spotlight & Mobility Hour',
          artist: 'T.E.A.R.S. Channel 24/7 OTT (#1002)',
          album: 'T.E.A.R.S. Broadcast Network',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      } else if (pwaMode === 'my_channel') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: "Jeanell's Detroit Broadcaster Control Room",
          artist: 'T.E.A.R.S. Channel & TEA Radio Master Feed',
          album: 'T.E.A.R.S. Network Detroit',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
    }
  }, [pwaMode]);

  // Friendly 1.0x Voice Narrator
  const speakText = (text: string) => {
    if (!activeVoiceAssistance || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.lang = 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('Speech synthesis not available:', e);
    }
  };

  const showToast = (msg: string, voice = true) => {
    setNotification(msg);
    if (voice) speakText(msg);
    setTimeout(() => setNotification(null), 5000);
  };

  // Initial welcome greeting
  useEffect(() => {
    const timer = setTimeout(() => {
      speakText("Welcome to the T.E.A.R.S. Channel, TEA Radio, and STEARSafe Progressive Web App.");
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  // Handle ride request action
  const handleRequestRide = () => {
    if (!userProfile?.isRegistered || !userProfile?.faceVerified || !userProfile?.govtIdVerified) {
      setShowRegistrationModal(true);
      showToast("Identity verification required: Passengers must register with Government ID and 3D FaceMatch.", true);
      return;
    }

    if (rideState.paymentMethod === 'corporate_account' && rideState.corporatePurpose === 'personal' && !rideState.isCorporateAuthorized) {
      setShowCorpAuthModal(true);
      showToast("Prior authorization is required for personal rides on corporate accounts.", true);
      return;
    }

    setRideState(prev => ({ ...prev, status: 'matching' }));
    showToast("Connecting to nearest certified STEARSafe driver...", true);

    setTimeout(() => {
      setRideState(prev => ({ ...prev, status: 'in_transit' }));
      showToast(`Driver ${rideState.driverName} is on the way in a ${rideState.vehicleModel}. ETA is ${rideState.eta}.`, true);
    }, 3000);
  };

  const handleCancelRide = () => {
    setRideState(prev => ({ ...prev, status: 'idle' }));
    showToast("Ride cancelled safely.", true);
  };

  // Handle My Apps selection
  const handleSelectApp = (appId: string) => {
    if (appId === 'APP-02') {
      setPwaMode('tears_tv');
      speakText("Switching to T.E.A.R.S. Channel 24/7 Live Television.");
    } else if (appId === 'APP-03') {
      setPwaMode('tea_radio');
      speakText("Switching to TEA Radio Network.");
    } else if (appId === 'APP-10') {
      setShowProjectionsModal(true);
    } else {
      const app = ALL_APPS.find(a => a.id === appId);
      showToast(`Opening ${app?.name || appId} in standalone mode.`, true);
    }
  };

  return (
    <div className="min-h-screen bg-[#050811] text-white flex flex-col font-sans selection:bg-cyan-500 selection:text-black">
      
      {/* 1. TOP BRAND NAVIGATION & PWA CORE MODES HEADER */}
      <header className="sticky top-0 z-40 bg-[#070b16]/95 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          
          {/* Logo & Identity */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <img 
                src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
                alt="TEARS" 
                className="w-10 h-10 object-contain drop-shadow-[0_0_12px_rgba(245,158,11,0.5)] cursor-pointer"
                onClick={() => setPwaMode('tears_tv')}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/tears-logo-512.png';
                }}
              />
              <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-red-500 border-2 border-[#070b16] rounded-full animate-ping" />
              <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-red-500 border-2 border-[#070b16] rounded-full" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black tracking-wider text-white">T.E.A.R.S. & STEARSafe</span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 text-[10px] font-mono font-bold">
                  PWA 2026
                </span>
              </div>
              <p className="text-[10px] text-neutral-400 hidden sm:block">
                24/7 Live OTT Television • TEA Radio Broadcast • Hands-Free Mobility
              </p>
            </div>
          </div>

          {/* PRIMARY PWA MODE SELECTOR: TV | RADIO | MOBILITY */}
          <div className="flex items-center gap-1.5 bg-neutral-900/90 p-1 rounded-2xl border border-white/10">
            <button
              onClick={() => {
                setPwaMode('tears_tv');
                speakText("Tuned to T.E.A.R.S. Channel 24/7 Live Television Stream.");
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                pwaMode === 'tears_tv'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-neutral-950 font-black shadow-md shadow-amber-500/20'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Watch T.E.A.R.S. Channel 24/7 Live OTT Television"
            >
              <Tv className="w-3.5 h-3.5" />
              <span>T.E.A.R.S. TV</span>
            </button>

            <button
              onClick={() => {
                setPwaMode('tea_radio');
                speakText("Tuned to TEA Radio Digital Broadcast Network.");
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                pwaMode === 'tea_radio'
                  ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white font-black shadow-md shadow-orange-500/20'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Listen to TEA Radio Digital Broadcast Network"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>TEA Radio</span>
            </button>

            <button
              onClick={() => {
                setPwaMode('my_channel');
                speakText("Opened My Channel Broadcaster Studio and Control Room.");
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                pwaMode === 'my_channel'
                  ? 'bg-gradient-to-r from-red-600 via-amber-600 to-yellow-500 text-white font-black shadow-md shadow-red-600/30'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="My Channel Broadcaster Studio & Control Room (Jeanell Detroit)"
            >
              <RadioTower className="w-3.5 h-3.5 text-amber-400" />
              <span>My Channel</span>
            </button>

            <button
              onClick={() => {
                setPwaMode('mobility');
                speakText("Switched to STEARSafe Mobility & Safety Portal.");
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                pwaMode === 'mobility'
                  ? 'bg-cyan-500 text-neutral-950 font-black shadow-md shadow-cyan-500/20'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Open STEARSafe Safe Mobility & Ride Booking"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Mobility Portal</span>
            </button>
          </div>

          {/* Quick Controls: My Apps, PWA Install, Store Hub, Voice */}
          <div className="flex items-center gap-2">
            
            {/* My Apps Suite Button */}
            <button
              onClick={() => setShowAppSuiteModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Open My Apps Suite (15 Specialized Portals)"
            >
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden xl:inline">My Apps</span>
            </button>

            {/* B2B Contracts & SLA Generator Button */}
            <button
              onClick={() => setShowContractModal(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 font-bold text-xs transition-colors cursor-pointer"
              title="Open Commercial Delivery Contracts (Food, Medical, GameStop, Home Depot)"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              <span>Contracts SLA</span>
            </button>

            {/* PWA Links & Developer Hub Button */}
            <button
              onClick={() => setShowPlatformModal(true)}
              className="hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-white/10 hover:border-cyan-500/50 text-xs font-mono text-cyan-300 transition-colors cursor-pointer"
              title="Open 1-Click Store Packaging & PWABuilder Links"
            >
              <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
              <span>PWA Links</span>
            </button>

            {/* Voice Narrator Speed Toggle */}
            <button
              onClick={() => {
                setActiveVoiceAssistance(!activeVoiceAssistance);
                showToast(activeVoiceAssistance ? "Voice Narrator Muted." : "Friendly 1.0x Voice Narrator Active.", !activeVoiceAssistance);
              }}
              className="p-2 rounded-xl bg-neutral-900 border border-white/10 hover:border-white/20 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              title={activeVoiceAssistance ? "Voice Narrator: 1.0x Normal Speed Active" : "Voice Narrator Muted"}
            >
              {activeVoiceAssistance ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-neutral-500" />}
            </button>

            {/* In-App PWA Install Prompt Button */}
            <PWAInstallButton />
          </div>

        </div>
      </header>

      {/* 2. TOAST NOTIFICATION BANNER */}
      {notification && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#090e1d] border border-cyan-500/50 text-white px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4">
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-semibold">{notification}</span>
        </div>
      )}

      {/* 3. MAIN PWA VIEW CONTAINER */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 space-y-6">
        
        {/* VIEW 1: T.E.A.R.S. CHANNEL 24/7 LIVE OTT TELEVISION */}
        {pwaMode === 'tears_tv' && (
          <TearsChannelView
            onSwitchToRadio={() => setPwaMode('tea_radio')}
            onOpenStudio={() => setPwaMode('my_channel')}
            speakText={speakText}
          />
        )}

        {/* VIEW 2: TEA RADIO DIGITAL BROADCAST NETWORK */}
        {pwaMode === 'tea_radio' && (
          <TeaRadioView
            onSwitchToTv={() => setPwaMode('tears_tv')}
            onOpenStudio={() => setPwaMode('my_channel')}
            speakText={speakText}
          />
        )}

        {/* VIEW 3: MY CHANNEL BROADCASTER STUDIO & CONTROL ROOM */}
        {pwaMode === 'my_channel' && (
          <MyChannelStudioView
            onSwitchToTv={() => setPwaMode('tears_tv')}
            onSwitchToRadio={() => setPwaMode('tea_radio')}
            speakText={speakText}
            userEmail={userProfile?.email || 'jeanelldetroit37@gmail.com'}
          />
        )}

        {/* VIEW 3: STEARSAFE MOBILITY & SAFETY PORTAL */}
        {pwaMode === 'mobility' && (
          <div className="space-y-6">
            
            {/* Billboard Showcase */}
            <BillboardShowcase
              onOpenRegister={() => setShowRegistrationModal(true)}
              speakText={speakText}
            />

            {/* Rider vs Driver Mode Switcher */}
            <div className="flex flex-col sm:flex-row items-center justify-between p-2.5 bg-neutral-900/90 border border-white/10 rounded-2xl gap-3 shadow-md">
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <button
                  onClick={() => {
                    setIsDriverMode(false);
                    speakText("Switched to Rider Booking Hub.");
                  }}
                  className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    !isDriverMode 
                      ? 'bg-cyan-500 text-neutral-950 shadow-md shadow-cyan-500/20' 
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/50'
                  }`}
                >
                  <Car className="w-4 h-4" />
                  <span>RIDER PORTAL</span>
                </button>
                <button
                  onClick={() => {
                    setIsDriverMode(true);
                    speakText("Switched to Driver Shift Cockpit.");
                  }}
                  className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
                    isDriverMode 
                      ? 'bg-emerald-500 text-neutral-950 shadow-md shadow-emerald-500/20' 
                      : 'text-neutral-400 hover:text-white hover:bg-neutral-800/50'
                  }`}
                >
                  <Navigation className="w-4 h-4" />
                  <span>DRIVER PORTAL</span>
                </button>
              </div>

              {/* ID Verification Status Badge */}
              <button
                onClick={() => setShowRegistrationModal(true)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  userProfile?.isRegistered
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                    : 'bg-red-500/20 border-red-500/40 text-red-300 animate-pulse hover:bg-red-500/30'
                }`}
              >
                <UserCheck className="w-4 h-4 text-emerald-400" />
                <span>
                  {userProfile?.accountType === 'teen_sponsored'
                    ? `Teen: ${userProfile.fullName} (${userProfile.age})`
                    : `Verified: ${userProfile?.fullName || 'Register ID'}`}
                </span>
              </button>
            </div>

            {/* Driver Cockpit or Rider Booking Hub */}
            {isDriverMode ? (
              <DriverPortalView
                onOpenTearsTv={() => setPwaMode('tears_tv')}
                onOpenTeaRadio={() => setPwaMode('tea_radio')}
                onOpenAppSuite={() => setShowAppSuiteModal(true)}
                speakText={speakText}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Left Column: Interactive Map & Live Pilot HUD (7 cols) */}
                <section className="lg:col-span-7 flex flex-col gap-4">
                  <div className="relative w-full aspect-video sm:aspect-[16/10] bg-neutral-950 border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between p-5">
                    <div className="absolute inset-0 opacity-15 pointer-events-none" style={{
                      backgroundImage: 'radial-gradient(circle at 1px 1px, #06b6d4 1px, transparent 0)',
                      backgroundSize: '24px 24px'
                    }} />

                    <div className="relative z-10 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10">
                        <Navigation className="w-3.5 h-3.5 text-cyan-400 animate-spin" style={{ animationDuration: '8s' }} />
                        <span className="font-mono text-neutral-300">GPS Live • Woodward Corridor</span>
                      </div>
                      <div className="flex items-center gap-2 bg-emerald-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-emerald-500/30 text-emerald-400 font-bold font-mono">
                        <span>5G V2X Connected</span>
                      </div>
                    </div>

                    <div className="relative z-10 flex flex-col items-center justify-center my-auto">
                      <div className="relative">
                        <div className="w-16 h-16 rounded-full bg-cyan-500/20 border-2 border-cyan-400 animate-ping absolute inset-0" />
                        <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-600 border border-cyan-300 flex items-center justify-center text-white shadow-2xl relative">
                          {rideState.vehicleType === 'autonomous' ? <Bot className="w-8 h-8" /> : <Car className="w-8 h-8" />}
                        </div>
                      </div>
                      <div className="mt-3 text-center">
                        <div className="text-sm font-black text-white">{rideState.vehicleModel}</div>
                        <div className="text-xs text-neutral-400 font-mono">Pilot: {rideState.driverName} • {rideState.driverRating}★</div>
                        <div className="mt-1 flex items-center justify-center gap-1.5 text-[10px] text-emerald-400 font-mono">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Anti-Drunk & Anti-Sleepy Certified Pilot</span>
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 bg-neutral-900/90 backdrop-blur-md border border-white/10 rounded-2xl p-4 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-neutral-400 uppercase font-mono tracking-wider">Active Trip Status</div>
                        <div className="text-xs font-bold text-cyan-300 mt-0.5">
                          {rideState.status === 'idle' && 'Ready for Safe Dispatch'}
                          {rideState.status === 'matching' && 'Matching with verified driver...'}
                          {rideState.status === 'in_transit' && 'En Route to Destination'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-neutral-400 uppercase font-mono tracking-wider">Estimated Fare</div>
                        <div className="text-base font-black text-emerald-400">{rideState.price}</div>
                      </div>
                    </div>
                  </div>

                  {/* Dual Broadcast Live Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 bg-gradient-to-br from-neutral-900/90 via-amber-950/20 to-neutral-900/90 border border-amber-500/30 rounded-3xl flex flex-col justify-between gap-3 shadow-lg">
                      <div className="flex items-start gap-3">
                        <img 
                          src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
                          alt="TEARS" 
                          className="w-11 h-11 object-contain drop-shadow shrink-0" 
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/tears-logo-512.png';
                          }}
                        />
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-amber-400 mb-0.5">
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                            <span className="font-bold">CH #1002 • LIVE OTT</span>
                          </div>
                          <div className="text-xs font-bold text-white truncate">T.E.A.R.S. Channel 24/7 TV</div>
                          <div className="text-[11px] text-neutral-400 truncate mt-0.5">Community News & 70/30 Cinema</div>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setPwaMode('tears_tv');
                          speakText("Switching to T.E.A.R.S. Channel 24/7 Live Stream.");
                        }}
                        className="w-full py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:brightness-110 text-neutral-950 text-xs font-black rounded-xl transition-all cursor-pointer shadow-md shadow-amber-500/20 active:scale-98 flex items-center justify-center gap-1.5"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        <span>Watch Live OTT TV</span>
                      </button>
                    </div>

                    <div className="p-4 bg-gradient-to-br from-neutral-900/90 via-orange-950/20 to-neutral-900/90 border border-orange-500/30 rounded-3xl flex flex-col justify-between gap-3 shadow-lg">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-orange-500 to-red-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-orange-500/20">
                          <Radio className="w-6 h-6 animate-pulse" />
                        </div>
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono text-orange-400 mb-0.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span className="font-bold">98.7 FM • ON AIR</span>
                          </div>
                          <div className="text-xs font-bold text-white truncate">TEA Radio Network</div>
                          <div className="text-[11px] text-neutral-400 truncate mt-0.5">Motown Soul, Jazz & Safety Radar</div>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setPwaMode('tea_radio');
                          speakText("Switching to TEA Radio Network player.");
                        }}
                        className="w-full py-2 bg-gradient-to-r from-orange-500 via-red-500 to-amber-500 hover:brightness-110 text-white text-xs font-black rounded-xl transition-all cursor-pointer shadow-md shadow-orange-500/20 active:scale-98 flex items-center justify-center gap-1.5"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Listen to TEA Radio</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Right Column: Ride Booking & Corporate Controls (5 cols) */}
                <section className="lg:col-span-5 flex flex-col gap-4">
                  <div className="p-5 bg-neutral-900/70 border border-white/10 rounded-3xl space-y-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-white tracking-wide flex items-center gap-2">
                        <Car className="w-4 h-4 text-cyan-400" />
                        <span>Book Your Safe Ride</span>
                      </h3>
                      {userProfile?.isRegistered && (
                        <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
                          <BadgeCheck className="w-3 h-3" />
                          <span>{userProfile.accountType === 'teen_sponsored' ? 'Teen Verified' : 'Gov ID Verified'}</span>
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-emerald-400 absolute left-3 top-3" />
                        <input
                          type="text"
                          value={rideState.pickup}
                          onChange={(e) => setRideState(prev => ({ ...prev, pickup: e.target.value }))}
                          placeholder="Pickup Location"
                          className="w-full pl-9 pr-3 py-2 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-medium"
                        />
                      </div>
                      <div className="relative">
                        <Navigation className="w-4 h-4 text-cyan-400 absolute left-3 top-3" />
                        <input
                          type="text"
                          value={rideState.destination}
                          onChange={(e) => setRideState(prev => ({ ...prev, destination: e.target.value }))}
                          placeholder="Destination"
                          className="w-full pl-9 pr-3 py-2 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-medium"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-neutral-300 block mb-1.5">Select Fleet Service</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'standard' as const, name: 'Standard Ride', price: '$24.50', icon: Car },
                          { id: 'ev' as const, name: 'Bolt EV Eco', price: '$26.00', icon: Zap },
                          { id: 'wheelchair_nemt' as const, name: 'Wheelchair NEMT', price: '$28.00', icon: HeartPulse },
                          { id: 'delivery' as const, name: 'Courier Box', price: '$18.00', icon: Sparkles }
                        ].map(srv => {
                          const Icon = srv.icon;
                          const isSel = rideState.serviceType === srv.id;
                          return (
                            <button
                              key={srv.id}
                              onClick={() => setRideState(prev => ({ ...prev, serviceType: srv.id, price: srv.price }))}
                              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                                isSel
                                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-sm'
                                  : 'bg-neutral-950 border-white/5 text-neutral-400 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <Icon className={`w-4 h-4 ${isSel ? 'text-cyan-400' : 'text-neutral-500'}`} />
                                <span className="text-xs font-black text-emerald-400">{srv.price}</span>
                              </div>
                              <div className="text-xs font-bold mt-1">{srv.name}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-3 bg-neutral-950 border border-white/10 rounded-2xl flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        {rideState.vehicleType === 'autonomous' ? (
                          <Bot className="w-5 h-5 text-cyan-400 animate-pulse" />
                        ) : (
                          <Car className="w-5 h-5 text-amber-400" />
                        )}
                        <div>
                          <div className="text-xs font-bold text-white">
                            {rideState.vehicleType === 'autonomous' ? '🤖 Autonomous Self-Driving AV' : '🧑‍✈️ Verified Human Driver'}
                          </div>
                          <div className="text-[10px] text-neutral-400">
                            {rideState.vehicleType === 'autonomous' ? '15% V2X Teleoperation discount' : 'STEARSafe background-checked pilot'}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          const next = rideState.vehicleType === 'autonomous' ? 'human' : 'autonomous';
                          setRideState(prev => ({ ...prev, vehicleType: next }));
                          speakText(next === 'autonomous' ? "Switched to Autonomous Self-Driving Vehicle." : "Switched to Verified Human Driver.");
                        }}
                        className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        Toggle
                      </button>
                    </div>

                    <div className="p-4 bg-neutral-950 border border-white/10 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Payment Method</span>
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400">
                          {rideState.paymentMethod === 'corporate_account' ? '🏢 Corporate Billing' : '💳 Standard Billing'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'personal_card' as const, label: 'Personal Card' },
                          { id: 'cash_wallet' as const, label: 'Wallet ($50)' },
                          { id: 'corporate_account' as const, label: '🏢 Corporate' }
                        ].map(p => (
                          <button
                            key={p.id}
                            onClick={() => setRideState(prev => ({ ...prev, paymentMethod: p.id }))}
                            className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                              rideState.paymentMethod === p.id
                                ? 'bg-purple-500/20 border-purple-400 text-purple-300'
                                : 'bg-neutral-900 border-white/5 text-neutral-400 hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      {rideState.paymentMethod === 'corporate_account' && (
                        <div className="p-3 bg-purple-950/40 border border-purple-500/30 rounded-xl space-y-2.5">
                          <div className="flex items-center justify-between text-[11px] text-purple-300 font-bold">
                            <span>Corporate Billing Policy:</span>
                            <span className="font-mono text-[10px]">#CORP-8849-DET</span>
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => setRideState(prev => ({ ...prev, corporatePurpose: 'business' }))}
                              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                rideState.corporatePurpose === 'business'
                                  ? 'bg-purple-600 text-white border-purple-400'
                                  : 'bg-purple-950/60 text-purple-300 border-purple-500/20'
                              }`}
                            >
                              💼 Business Travel
                            </button>
                            <button
                              onClick={() => setRideState(prev => ({ ...prev, corporatePurpose: 'personal' }))}
                              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                rideState.corporatePurpose === 'personal'
                                  ? 'bg-amber-500 text-neutral-950 border-amber-400'
                                  : 'bg-neutral-900 text-neutral-300 border-white/10'
                              }`}
                            >
                              👤 Personal Ride
                            </button>
                          </div>

                          {rideState.corporatePurpose === 'personal' && (
                            <div className="p-2.5 bg-black/60 border border-amber-500/40 rounded-lg space-y-2 text-xs">
                              <div className="flex items-start gap-2 text-neutral-300 text-[11px] leading-snug">
                                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                                <div>
                                  <strong className="text-amber-300 block">Prior Authorization Required</strong>
                                  Corporate policy requires verified manager authorization for personal transactions.
                                </div>
                              </div>

                              {rideState.isCorporateAuthorized ? (
                                <div className="flex items-center justify-between p-2 bg-emerald-950/60 border border-emerald-500/50 rounded-lg text-emerald-300 text-xs font-bold">
                                  <div className="flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                    <span>Authorization Verified (#8849)</span>
                                  </div>
                                  <button
                                    onClick={() => setRideState(prev => ({ ...prev, isCorporateAuthorized: false }))}
                                    className="text-[10px] text-neutral-400 hover:text-white underline"
                                  >
                                    Reset
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setShowCorpAuthModal(true)}
                                  className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-black rounded-lg transition-colors cursor-pointer"
                                >
                                  Verify Manager Prior Authorization
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {rideState.status === 'idle' ? (
                        <button
                          onClick={handleRequestRide}
                          className="w-full py-3.5 bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:brightness-110 text-white font-black text-sm rounded-2xl shadow-lg shadow-cyan-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                        >
                          <Car className="w-4 h-4" />
                          <span>Request Safe Ride • {rideState.price}</span>
                        </button>
                      ) : (
                        <button
                          onClick={handleCancelRide}
                          className="w-full py-3 bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 font-bold text-xs rounded-2xl transition-colors cursor-pointer"
                        >
                          Cancel Active Ride Request
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-gradient-to-r from-neutral-900 via-cyan-950/20 to-neutral-900 border border-cyan-500/30 rounded-3xl flex items-center justify-between gap-3 shadow-lg">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">Need other specialized tools?</div>
                        <div className="text-[11px] text-neutral-400">All 15 standalone apps are available in My Apps.</div>
                      </div>
                    </div>
                    <button
                      onClick={() => setShowAppSuiteModal(true)}
                      className="px-3.5 py-2 bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-black rounded-xl transition-all cursor-pointer shrink-0 shadow-md"
                    >
                      Open My Apps
                    </button>
                  </div>

                </section>
              </div>
            )}
          </div>
        )}

      </main>

      {/* 4. PWA OFFLINE INDICATOR */}
      <OfflineIndicator />

      {/* 5. MODALS */}
      <IdentityRegistrationModal
        isOpen={showRegistrationModal}
        onClose={() => setShowRegistrationModal(false)}
        onRegistered={(profile) => {
          setUserProfile(profile);
          showToast(`Welcome ${profile.fullName}! 100% Zero-Fraud Identity Verified.`);
        }}
        currentProfile={userProfile}
        speakText={speakText}
      />

      <TearsChannelModal
        isOpen={showTearsTvModal}
        onClose={() => setShowTearsTvModal(false)}
        onOpenRadio={() => {
          setShowTearsTvModal(false);
          setShowTeaRadioModal(true);
        }}
      />

      <TeaRadioModal
        isOpen={showTeaRadioModal}
        onClose={() => setShowTeaRadioModal(false)}
        onOpenTv={() => {
          setShowTeaRadioModal(false);
          setShowTearsTvModal(true);
        }}
      />

      <CorporateAuthModal
        isOpen={showCorpAuthModal}
        onClose={() => setShowCorpAuthModal(false)}
        onVerified={() => {
          setRideState(prev => ({ ...prev, isCorporateAuthorized: true }));
          showToast("Manager Prior Authorization Verified successfully.", true);
        }}
      />

      <FinancialProjectionsModal
        isOpen={showProjectionsModal}
        onClose={() => setShowProjectionsModal(false)}
      />

      <AppSuiteSelectorModal
        isOpen={showAppSuiteModal}
        onClose={() => setShowAppSuiteModal(false)}
        onSelectApp={handleSelectApp}
      />

      <CrossPlatformGuideModal
        isOpen={showPlatformModal}
        onClose={() => setShowPlatformModal(false)}
      />

      <CommercialContractModal
        isOpen={showContractModal}
        onClose={() => setShowContractModal(false)}
        speakText={speakText}
      />

    </div>
  );
}
