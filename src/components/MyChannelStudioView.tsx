import React, { useState, useEffect, useRef } from 'react';
import { 
  Tv, 
  Radio, 
  RadioTower, 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  Volume2, 
  VolumeX, 
  PhoneCall, 
  PhoneOff, 
  DollarSign, 
  Users, 
  Sparkles, 
  Flame, 
  Play, 
  Square, 
  Share2, 
  Settings, 
  AlertTriangle, 
  CheckCircle2, 
  Send, 
  Sliders, 
  BadgeCheck, 
  Layers, 
  ExternalLink,
  ShieldCheck,
  Disc,
  ArrowUpRight,
  Music,
  Bell
} from 'lucide-react';

interface MyChannelStudioViewProps {
  onSwitchToTv: () => void;
  onSwitchToRadio: () => void;
  speakText: (text: string) => void;
  userEmail?: string;
}

interface Caller {
  id: string;
  name: string;
  location: string;
  topic: string;
  status: 'screening' | 'holding' | 'on_air' | 'ended';
  waitTime: string;
}

export const MyChannelStudioView: React.FC<MyChannelStudioViewProps> = ({
  onSwitchToTv,
  onSwitchToRadio,
  speakText,
  userEmail = 'support@tearschannel.online'
}) => {
  // Broadcaster On-Air state
  const [isOnAir, setIsOnAir] = useState<boolean>(true);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isCamEnabled, setIsCamEnabled] = useState<boolean>(false);
  const [activeChannelName, setActiveChannelName] = useState<string>("Jeanell's Detroit Community Spotlight");
  const [activeShowTopic, setActiveShowTopic] = useState<string>("Detroit Safe Streets, Zero-Fraud Mobility & Local Creator Empowerment");
  
  // Live Broadcast Metrics
  const [liveViewers, setLiveViewers] = useState<number>(24810);
  const [inCabinStreams, setInCabinStreams] = useState<number>(342); // STEARSafe active vehicles listening
  const [creatorRevenueTotal, setCreatorRevenueTotal] = useState<number>(4373.50);
  const [todayTips, setTodayTips] = useState<number>(385.00);
  const [payoutSuccess, setPayoutSuccess] = useState<string | null>(null);

  // Audio Mixer Levels
  const [masterVolume, setMasterVolume] = useState<number>(85);
  const [micGain, setMicGain] = useState<number>(92);
  const [musicBedVolume, setMusicBedVolume] = useState<number>(45);
  const [autoDucking, setAutoDucking] = useState<boolean>(true);

  // Simulcast Destinations
  const [simulcastTv, setSimulcastTv] = useState<boolean>(true);
  const [simulcastRadio, setSimulcastRadio] = useState<boolean>(true);
  const [simulcastInCabin, setSimulcastInCabin] = useState<boolean>(true);
  const [simulcastRoku, setSimulcastRoku] = useState<boolean>(true);

  // Breaking Alert Broadcast
  const [emergencyAlertText, setEmergencyAlertText] = useState<string>("");
  const [activeAlertBanner, setActiveAlertBanner] = useState<string | null>(null);

  // Community Callers Hotline Switchboard
  const [callers, setCallers] = useState<Caller[]>([
    { id: '1', name: 'Marcus T.', location: 'Woodward & 7 Mile', topic: 'Shoutout to STEARSafe Bolt EV Driver Derrick', status: 'on_air', waitTime: '2m' },
    { id: '2', name: 'Pastor Dave', location: 'NW Detroit', topic: 'Sunday Gospel Morning Lineup & Youth Safety', status: 'holding', waitTime: '4m' },
    { id: '3', name: 'Tiffany K.', location: 'Midtown', topic: 'Praising 13-17 Teen Sponsored ID Registration', status: 'holding', waitTime: '7m' },
    { id: '4', name: 'Council Rep Vance', location: 'City Hall', topic: 'Detroit Hands-Free Ordinance Updates', status: 'screening', waitTime: '1m' },
  ]);

  // Video element ref for camera preview
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);

  // Deterministic active-feed audience summary (no simulated random fluctuation)
  useEffect(() => {
    if (!isOnAir) return;
    const activeFeeds = [simulcastTv, simulcastRadio, simulcastInCabin, simulcastRoku].filter(Boolean).length;
    setLiveViewers(140 + activeFeeds * 55);
  }, [isOnAir, simulcastTv, simulcastRadio, simulcastInCabin, simulcastRoku]);

  // Camera toggle handler
  const toggleCamera = async () => {
    if (isCamEnabled) {
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        setMediaStream(null);
      }
      setIsCamEnabled(false);
      speakText("Studio camera deactivated.");
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        setMediaStream(stream);
        setIsCamEnabled(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        speakText("Studio camera activated. Live broadcast preview active.");
      } catch (err) {
        console.warn("Camera preview unavailable or permission denied, using studio graphic overlay.", err);
        setIsCamEnabled(true);
        speakText("Studio video active in high-definition graphic feed mode.");
      }
    }
  };

  // Sound FX Trigger
  const triggerSoundFX = (effect: string) => {
    speakText(`Sound effect: ${effect}`);
    if ('speechSynthesis' in window) {
      // Audio cue simulation
    }
  };

  // Call management
  const handlePutOnAir = (id: string) => {
    setCallers(prev => prev.map(c => {
      if (c.id === id) return { ...c, status: 'on_air' };
      if (c.status === 'on_air') return { ...c, status: 'holding' };
      return c;
    }));
    const caller = callers.find(c => c.id === id);
    if (caller) {
      speakText(`Putting ${caller.name} from ${caller.location} live on air.`);
    }
  };

  const handleDropCall = (id: string) => {
    setCallers(prev => prev.filter(c => c.id !== id));
    speakText("Caller disconnected from studio board.");
  };

  // Broadcast Alert trigger
  const handleSendAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyAlertText.trim()) return;
    const text = emergencyAlertText.trim();
    setActiveAlertBanner(text);
    speakText(`Pushing priority broadcast alert to all drivers and riders: ${text}`);
    setEmergencyAlertText("");
    setTimeout(() => setActiveAlertBanner(null), 12000);
  };

  // Payout request
  const handleRequestPayout = () => {
    const amount = creatorRevenueTotal.toFixed(2);
    setPayoutSuccess(`Successfully initiated instant transfer of $${amount} to ${userEmail}`);
    speakText(`Instant creator payout of $${amount} transferred to your bank account.`);
    setTimeout(() => setPayoutSuccess(null), 7000);
  };

  return (
    <div className="space-y-6">
      
      {/* 1. TOP STUDIO CONTROL HEADER */}
      <div className="p-4 sm:p-6 bg-gradient-to-r from-amber-950/60 via-[#0d1629] to-[#070b16] border border-amber-500/40 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-4 shadow-2xl">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-500 to-red-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-amber-500/30">
              <RadioTower className="w-8 h-8" />
            </div>
            {isOnAir && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 bg-red-600 border-2 border-[#070b16]" />
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                My Channel • Broadcaster Studio & Control Room
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black tracking-wider uppercase border ${
                isOnAir 
                  ? 'bg-red-600/30 text-red-400 border-red-500/60 animate-pulse' 
                  : 'bg-neutral-800 text-neutral-400 border-white/10'
              }`}>
                {isOnAir ? '● LIVE ON AIR' : '○ STANDBY'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                Host: Jeanell Detroit
              </span>
            </div>
            <p className="text-xs text-neutral-300 mt-0.5">
              Simulcasting 24/7 across T.E.A.R.S. Channel OTT, TEA Radio 24/7 Online Stream, and in-cabin STEARSafe screens.
            </p>
          </div>
        </div>

        {/* Master ON-AIR Toggle & Quick Switchers */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => {
              const next = !isOnAir;
              setIsOnAir(next);
              speakText(next ? "Broadcast started. You are now live across Detroit." : "Broadcast paused. Studio placed on standby.");
            }}
            className={`px-5 py-2.5 rounded-2xl font-black text-xs flex items-center gap-2 transition-all cursor-pointer shadow-lg active:scale-95 ${
              isOnAir 
                ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/30' 
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
            }`}
          >
            {isOnAir ? <Square className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
            <span>{isOnAir ? 'END BROADCAST' : 'GO LIVE NOW'}</span>
          </button>

          <button
            onClick={onSwitchToTv}
            className="px-3.5 py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-300 hover:text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Preview Live Audience Player"
          >
            <Tv className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Audience TV</span>
          </button>

          <button
            onClick={onSwitchToRadio}
            className="px-3.5 py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-300 hover:text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Preview TEA Radio Player"
          >
            <Radio className="w-4 h-4 text-orange-400" />
            <span className="hidden sm:inline">TEA Radio</span>
          </button>
        </div>
      </div>

      {/* Breaking Alert Banner if active */}
      {activeAlertBanner && (
        <div className="p-4 rounded-2xl bg-red-950/80 border-2 border-red-500 text-white flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 animate-bounce" />
            <div>
              <div className="text-xs font-mono font-black text-red-300 uppercase tracking-wider">
                ACTIVE BREAKING BROADCAST ALERT • BROADCASTING TO ALL VEHICLES
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {activeAlertBanner}
              </div>
            </div>
          </div>
          <button
            onClick={() => setActiveAlertBanner(null)}
            className="text-xs text-neutral-400 hover:text-white px-2 py-1 rounded bg-black/40 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Payout Confirmation Banner */}
      {payoutSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{payoutSuccess}</span>
        </div>
      )}

      {/* 2. MAIN STUDIO GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: LIVE STUDIO MONITOR & BROADCAST MIXER (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          
          {/* Live Studio Monitor Frame */}
          <div className="relative w-full aspect-video bg-neutral-950 rounded-3xl overflow-hidden border border-amber-500/30 shadow-2xl group flex flex-col justify-between p-4">
            
            {/* Camera View or Graphic Studio Feed */}
            {isCamEnabled && mediaStream ? (
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                muted 
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-tr from-[#060a16] via-[#101b33] to-[#251705] flex flex-col items-center justify-center p-6 text-center select-none">
                <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:24px_24px]" />
                
                <div className="relative mb-3">
                  <img 
                    src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
                    alt="TEARS Seal"
                    className="w-24 sm:w-28 h-24 sm:h-28 object-contain drop-shadow-[0_0_24px_rgba(245,158,11,0.5)] animate-pulse"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/tears-logo-512.png';
                    }}
                  />
                  <div className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-red-600 text-[9px] font-black tracking-widest text-white shadow uppercase">
                    LIVE FEED
                  </div>
                </div>

                <h2 className="text-lg sm:text-xl font-black text-amber-300 tracking-wide">
                  {activeChannelName}
                </h2>
                <p className="text-xs text-neutral-300 max-w-md mt-1 font-medium">
                  {activeShowTopic}
                </p>
                <div className="mt-2 text-[11px] text-amber-400 font-mono">
                  Hosted by Jeanell Detroit • Detroit Direct Channel #1002
                </div>
              </div>
            )}

            {/* In-Monitor Top Status Bar */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-black uppercase tracking-wider flex items-center gap-1.5 shadow ${
                  isOnAir ? 'bg-red-600 text-white animate-pulse' : 'bg-neutral-800 text-neutral-400'
                }`}>
                  <span className="w-2 h-2 rounded-full bg-white" />
                  {isOnAir ? 'PROGRAM AIRING' : 'OFFLINE'}
                </span>

                <span className="px-2.5 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-mono text-neutral-200">
                  1080p60 • HLS 0.4s
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 backdrop-blur-md border border-amber-500/40 text-[10px] font-bold text-amber-300 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {liveViewers.toLocaleString()} Viewing
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-cyan-500/20 backdrop-blur-md border border-cyan-500/40 text-[10px] font-bold text-cyan-300 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {inCabinStreams} In-Cabin
                </span>
              </div>
            </div>

            {/* In-Monitor Bottom Controls */}
            <div className="relative z-10 flex items-center justify-between gap-2 p-2 rounded-2xl bg-black/70 backdrop-blur-md border border-white/10">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setIsMicMuted(!isMicMuted);
                    speakText(isMicMuted ? "Studio microphone unmuted." : "Studio microphone muted.");
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isMicMuted ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isMicMuted ? 'MIC MUTED' : 'MIC LIVE'}</span>
                </button>

                <button
                  onClick={toggleCamera}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isCamEnabled ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-neutral-800 text-neutral-300 border border-white/10'
                  }`}
                >
                  {isCamEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                  <span>{isCamEnabled ? 'CAMERA ON' : 'CAMERA OFF'}</span>
                </button>
              </div>

              {/* Sound FX Buttons */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => triggerSoundFX("Detroit Hitsville Stinger")}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-amber-300 transition-colors cursor-pointer"
                  title="Play Hitsville Stinger"
                >
                  🎺 Stinger
                </button>
                <button
                  onClick={() => triggerSoundFX("Studio Crowd Applause")}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-cyan-300 transition-colors cursor-pointer"
                  title="Play Studio Crowd Applause"
                >
                  👏 Cheers
                </button>
                <button
                  onClick={() => triggerSoundFX("Detroit Safety Siren")}
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-red-300 transition-colors cursor-pointer"
                  title="Play Safety Horn"
                >
                  🚨 Siren
                </button>
              </div>
            </div>
          </div>

          {/* Broadcaster Audio Mixer Deck */}
          <div className="p-5 bg-neutral-900/90 border border-white/10 rounded-3xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Detroit Broadcaster Audio Mixer & Ducking
                </h3>
              </div>
              <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                DSP EQ Engine Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              
              {/* Master Output */}
              <div className="p-3.5 rounded-2xl bg-neutral-950/80 border border-white/5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
                  <span>Master Broadcast</span>
                  <span className="font-mono text-amber-400">{masterVolume}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={masterVolume}
                  onChange={(e) => setMasterVolume(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer h-2 bg-neutral-800 rounded-lg"
                />
                <div className="flex gap-1 h-1.5 w-full bg-neutral-900 rounded overflow-hidden">
                  <div className="bg-emerald-500 h-full w-[60%]" />
                  <div className="bg-yellow-500 h-full w-[25%]" />
                  <div className="bg-red-500 h-full w-[5%]" />
                </div>
              </div>

              {/* Host Mic Gain */}
              <div className="p-3.5 rounded-2xl bg-neutral-950/80 border border-white/5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
                  <span>Host Mic Gain</span>
                  <span className="font-mono text-cyan-400">{micGain}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={micGain}
                  onChange={(e) => setMicGain(Number(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer h-2 bg-neutral-800 rounded-lg"
                />
                <div className="text-[10px] text-neutral-400 flex items-center justify-between">
                  <span>Dynamic Compression</span>
                  <span className="text-emerald-400">Locked</span>
                </div>
              </div>

              {/* Music Bed / TEA Radio Ducking */}
              <div className="p-3.5 rounded-2xl bg-neutral-950/80 border border-white/5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
                  <span>Music Bed Level</span>
                  <span className="font-mono text-orange-400">{musicBedVolume}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={musicBedVolume}
                  onChange={(e) => setMusicBedVolume(Number(e.target.value))}
                  className="w-full accent-orange-500 cursor-pointer h-2 bg-neutral-800 rounded-lg"
                />
                <button
                  onClick={() => {
                    setAutoDucking(!autoDucking);
                    speakText(autoDucking ? "Auto music ducking disabled." : "Auto music ducking active. Bed lowers when host speaks.");
                  }}
                  className={`w-full py-1 rounded text-[10px] font-bold transition-all cursor-pointer ${
                    autoDucking ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {autoDucking ? '✓ Auto-Duck Music Bed' : 'Auto-Duck Off'}
                </button>
              </div>

            </div>
          </div>

          {/* Simulcast Routing Toggles */}
          <div className="p-5 bg-neutral-900/90 border border-white/10 rounded-3xl space-y-3 shadow-xl">
            <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>Multi-Platform Simulcast Routing</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                onClick={() => setSimulcastTv(!simulcastTv)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  simulcastTv ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-neutral-950/60 border-white/5 text-neutral-500'
                }`}
              >
                <Tv className="w-4 h-4 mb-1" />
                <div className="text-xs font-bold">T.E.A.R.S. OTT</div>
                <div className="text-[10px] opacity-75">{simulcastTv ? '● Active #1002' : 'Muted'}</div>
              </button>

              <button
                onClick={() => setSimulcastRadio(!simulcastRadio)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  simulcastRadio ? 'bg-orange-500/15 border-orange-500/40 text-orange-300' : 'bg-neutral-950/60 border-white/5 text-neutral-500'
                }`}
              >
                <Radio className="w-4 h-4 mb-1" />
                <div className="text-xs font-bold">TEA Radio</div>
                <div className="text-[10px] opacity-75">{simulcastRadio ? '● 24/7 Online Stream' : 'Muted'}</div>
              </button>

              <button
                onClick={() => setSimulcastInCabin(!simulcastInCabin)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  simulcastInCabin ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300' : 'bg-neutral-950/60 border-white/5 text-neutral-500'
                }`}
              >
                <ShieldCheck className="w-4 h-4 mb-1" />
                <div className="text-xs font-bold">In-Cabin Bolt EV</div>
                <div className="text-[10px] opacity-75">{simulcastInCabin ? `● ${inCabinStreams} Screens` : 'Muted'}</div>
              </button>

              <button
                onClick={() => setSimulcastRoku(!simulcastRoku)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  simulcastRoku ? 'bg-purple-500/15 border-purple-500/40 text-purple-300' : 'bg-neutral-950/60 border-white/5 text-neutral-500'
                }`}
              >
                <ExternalLink className="w-4 h-4 mb-1" />
                <div className="text-xs font-bold">Roku / FireTV</div>
                <div className="text-[10px] opacity-75">{simulcastRoku ? '● Cloud HLS Feed' : 'Muted'}</div>
              </button>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: 70/30 MONETIZATION & CALL-IN SWITCHBOARD (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          
          {/* 70/30 Creator Monetization Card */}
          <div className="p-5 bg-gradient-to-br from-emerald-950/40 via-neutral-900 to-[#070b16] border border-emerald-500/30 rounded-3xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    70/30 Creator Revenue Hub
                  </h3>
                  <p className="text-[10px] text-neutral-400">
                    Direct Daily Payout to {userEmail}
                  </p>
                </div>
              </div>

              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold">
                70% TO YOU
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-black/40 border border-white/5">
                <div className="text-[10px] text-neutral-400 uppercase font-mono">Total Creator Balance</div>
                <div className="text-xl font-black text-emerald-400 font-mono mt-0.5">
                  ${creatorRevenueTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[9px] text-emerald-300 mt-1 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" />
                  +18.4% this week
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-black/40 border border-white/5">
                <div className="text-[10px] text-neutral-400 uppercase font-mono">Today In-Cabin Tips</div>
                <div className="text-xl font-black text-cyan-400 font-mono mt-0.5">
                  ${todayTips.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-[9px] text-cyan-300 mt-1">
                  From 48 Bolt EV passengers
                </div>
              </div>
            </div>

            <button
              onClick={handleRequestPayout}
              className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition-all cursor-pointer active:scale-95"
            >
              <DollarSign className="w-4 h-4" />
              <span>Withdraw Creator Earnings (Instant ACH)</span>
            </button>
          </div>

          {/* Detroit Call-In Switchboard Hotline */}
          <div className="p-5 bg-neutral-900/90 border border-white/10 rounded-3xl space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Call-In Hotline Switchboard
                </h3>
              </div>
              <span className="text-[11px] font-mono text-amber-400 bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                support@tearschannel.online
              </span>
            </div>

            <p className="text-[11px] text-neutral-400">
              Screen Detroit community riders, drivers, and artists calling into the studio live.
            </p>

            {/* Caller Queue */}
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {callers.map(caller => (
                <div 
                  key={caller.id}
                  className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    caller.status === 'on_air'
                      ? 'bg-red-950/60 border-red-500/60 text-white shadow-md shadow-red-950/50'
                      : 'bg-neutral-950/70 border-white/5 text-neutral-300'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-white truncate">{caller.name}</span>
                      <span className="text-[10px] text-neutral-400 truncate">({caller.location})</span>
                      {caller.status === 'on_air' ? (
                        <span className="px-1.5 py-0.5 rounded bg-red-600 text-[9px] font-black uppercase text-white animate-pulse">
                          ON AIR
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono text-neutral-500">Wait: {caller.waitTime}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-300 truncate mt-0.5">
                      "{caller.topic}"
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {caller.status !== 'on_air' && (
                      <button
                        onClick={() => handlePutOnAir(caller.id)}
                        className="px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold transition-colors cursor-pointer"
                        title="Put Caller On Air"
                      >
                        Go Air
                      </button>
                    )}
                    <button
                      onClick={() => handleDropCall(caller.id)}
                      className="p-1 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-red-400 transition-colors cursor-pointer"
                      title="Disconnect Caller"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Emergency / Breaking Traffic Announcement Broadcaster */}
          <div className="p-5 bg-neutral-900/90 border border-white/10 rounded-3xl space-y-3 shadow-xl">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-red-400" />
              <h3 className="text-xs font-bold text-neutral-200 uppercase tracking-wider">
                Push Alert to All STEARSafe Vehicles
              </h3>
            </div>

            <form onSubmit={handleSendAlert} className="space-y-2.5">
              <input
                type="text"
                value={emergencyAlertText}
                onChange={(e) => setEmergencyAlertText(e.target.value)}
                placeholder="e.g. Woodward Ave lane closure at I-94, reroute to Lodge Fwy..."
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500"
              />
              <button
                type="submit"
                disabled={!emergencyAlertText.trim()}
                className="w-full py-2 rounded-xl bg-red-600/90 hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Broadcast Alert to 342 Vehicles</span>
              </button>
            </form>
          </div>

        </div>

      </div>

    </div>
  );
};
