import React, { useState, useEffect } from 'react';
import { 
  Radio, 
  X, 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Disc, 
  Music, 
  Signal, 
  Sparkles, 
  Tv, 
  Sliders, 
  PhoneCall, 
  Share2, 
  Flame, 
  Heart, 
  Award,
  Headphones,
  Maximize2
} from 'lucide-react';
import { teaAudioEngine } from './audioEngine';

interface TeaRadioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTv?: () => void;
}

interface RadioStation {
  id: 'motown' | 'jazz' | 'gospel' | 'talk';
  freq: string;
  name: string;
  genre: string;
  currentTrack: string;
  artist: string;
  listeners: string;
  description: string;
}

const STATIONS: RadioStation[] = [
  {
    id: 'motown',
    freq: 'Stream 1 · 24/7 Online',
    name: 'Detroit Indie Soul & Groove',
    genre: 'Detroit Soul / R&B',
    currentTrack: 'Detroit Evening Groove',
    artist: 'T.E.A.R.S. Detroit Indie Collective',
    listeners: '42.8K Online',
    description: 'Original independent Detroit soul and community radio streaming 24/7 in every STEARSafe cabin.'
  },
  {
    id: 'jazz',
    freq: 'Stream 2 · 24/7 Online',
    name: 'STEARSafe Late Night Jazz Lounge',
    genre: 'Smooth Jazz / Neo-Soul',
    currentTrack: 'Woodward Avenue Midnight Cruise',
    artist: 'Detroit Jazz All-Stars',
    listeners: '29.1K Online',
    description: 'Relaxing ambient grooves curated specifically for safe, stress-free road travel and night shifts.'
  },
  {
    id: 'gospel',
    freq: 'Stream 3 · 24/7 Online',
    name: 'Sunday Morning Detroit Inspiration',
    genre: 'Gospel & Spiritual Soul',
    currentTrack: 'Going Up Yonder',
    artist: 'Detroit Community Mass Choir',
    listeners: '34.6K Online',
    description: 'Uplifting choir harmonies, community inspiration, and faith broadcasts across Wayne County.'
  },
  {
    id: 'talk',
    freq: 'Stream 4 · 24/7 Online',
    name: 'Community Voices & Safety Radar',
    genre: 'Live Talk & Traffic',
    currentTrack: 'Detroit Mobility & Anti-Drunk Driver Townhall',
    artist: 'Live Dispatch Studio with Jeanell',
    listeners: '18.4K Online',
    description: 'Real-time road weather alerts, transit policy discussions, and driver-passenger call-ins.'
  }
];

export const TeaRadioModal: React.FC<TeaRadioModalProps> = ({ isOpen, onClose, onOpenTv }) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(0.5);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentStationIdx, setCurrentStationIdx] = useState<number>(0);
  const [activeEq, setActiveEq] = useState<'surround' | 'bass' | 'clarity' | 'night'>('surround');
  const [likesCount, setLikesCount] = useState<number>(3942);
  const [callInRequested, setCallInRequested] = useState<boolean>(false);

  const activeStation = STATIONS[currentStationIdx];

  // Start audio on mount if open
  useEffect(() => {
    if (isOpen && isPlaying && !isMuted) {
      teaAudioEngine.setStation(activeStation.id);
      teaAudioEngine.setVolume(volume);
      teaAudioEngine.start();
    } else {
      teaAudioEngine.stop();
    }
    return () => {
      teaAudioEngine.stop();
    };
  }, [isOpen, isPlaying, isMuted, activeStation.id]);

  const handleTogglePlay = () => {
    const next = !isPlaying;
    setIsPlaying(next);
    if (next) {
      teaAudioEngine.setStation(activeStation.id);
      teaAudioEngine.setVolume(isMuted ? 0 : volume);
      teaAudioEngine.start();
    } else {
      teaAudioEngine.stop();
    }
  };

  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    teaAudioEngine.setVolume(nextMute ? 0 : volume);
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    if (isMuted) setIsMuted(false);
    teaAudioEngine.setVolume(newVol);
  };

  const handleSelectStation = (idx: number) => {
    setCurrentStationIdx(idx);
    teaAudioEngine.setStation(STATIONS[idx].id);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#080d1a] border border-orange-500/40 rounded-3xl overflow-hidden shadow-2xl flex flex-col my-auto max-h-[94vh]">
        
        {/* Header Bar */}
        <div className="px-5 py-4 bg-gradient-to-r from-orange-950/40 via-red-950/20 to-[#080d1a] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-red-600 flex items-center justify-center text-white font-black shadow-lg shadow-orange-500/20">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white tracking-wide">
                  TEA Radio Digital Broadcast Network
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-mono font-bold tracking-wider animate-pulse uppercase">
                  ● ON AIR 24/7
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                TEA Radio 24/7 Online Radio Stream • 320kbps HD Audio • Detroit Studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenTv && (
              <button
                onClick={() => {
                  onClose();
                  onOpenTv();
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Switch to T.E.A.R.S. Channel 24/7 TV"
              >
                <Tv className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">T.E.A.R.S. Channel TV</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Studio Turntable & Broadcast Deck */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[78vh]">
          
          <div className="p-6 bg-gradient-to-br from-orange-950/25 via-[#0d1527] to-[#120a05] border border-orange-500/30 rounded-3xl relative overflow-hidden flex flex-col items-center text-center shadow-xl">
            
            {/* Ambient Background Audio Visualizer Bars */}
            <div className="absolute inset-x-0 bottom-0 h-16 opacity-20 pointer-events-none flex items-end justify-center gap-1.5 px-4">
              {[...Array(28)].map((_, i) => (
                <div 
                  key={i} 
                  className={`w-1.5 rounded-t bg-orange-400 transition-all ${isPlaying ? 'animate-pulse' : 'h-1'}`} 
                  style={{ 
                    height: isPlaying ? `${Math.max(12, ((i * 17) % 64) + 12)}px` : '4px',
                    animationDuration: `${0.4 + (i % 5) * 0.15}s` 
                  }} 
                />
              ))}
            </div>

            {/* Vinyl Turntable Display */}
            <div className="relative mb-4">
              <div 
                className={`w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-gradient-to-tr from-orange-600 via-amber-400 to-red-600 p-1.5 shadow-2xl shadow-orange-500/30 ${
                  isPlaying ? 'animate-spin' : ''
                }`}
                style={{ animationDuration: '8s' }}
              >
                {/* Vinyl Grooves Body */}
                <div className="w-full h-full rounded-full bg-neutral-950 flex items-center justify-center border-4 border-[#121212] relative overflow-hidden">
                  <div className="absolute inset-2 border border-white/5 rounded-full" />
                  <div className="absolute inset-6 border border-white/5 rounded-full" />
                  <div className="absolute inset-10 border border-white/5 rounded-full" />
                  
                  {/* Center Record Label */}
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-500 via-amber-500 to-red-500 flex flex-col items-center justify-center text-neutral-950 p-1 border-2 border-white/40 shadow-inner">
                    <span className="text-[8px] font-black uppercase tracking-tighter">TEA RADIO</span>
                    <Disc className="w-4 h-4 text-neutral-950 my-0.5" />
                    <span className="text-[7px] font-bold font-mono">{activeStation.freq}</span>
                  </div>
                </div>
              </div>

              {/* Tonearm Simulation */}
              <div className={`absolute -top-2 -right-4 w-12 h-20 transition-transform origin-top-right duration-500 pointer-events-none ${isPlaying ? 'rotate-12' : '-rotate-12'}`}>
                <div className="w-1.5 h-16 bg-neutral-400 rounded-full shadow" />
                <div className="w-3 h-3 bg-red-500 rounded-sm" />
              </div>
            </div>

            {/* Now Playing Title & Freq */}
            <div className="relative z-10 space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono font-bold">
                <Signal className="w-3 h-3 animate-pulse" />
                <span>{activeStation.freq} • {activeStation.genre}</span>
              </div>

              <h3 className="text-xl sm:text-2xl font-black text-white tracking-wide">
                {activeStation.currentTrack}
              </h3>
              
              <p className="text-xs sm:text-sm text-neutral-300 font-semibold">
                {activeStation.artist}
              </p>

              <div className="text-[11px] text-neutral-400 font-mono flex items-center justify-center gap-3 pt-1">
                <span>Audio: 320kbps HD AudioContext</span>
                <span>•</span>
                <span className="text-emerald-400">{activeStation.listeners}</span>
              </div>
            </div>

            {/* Playback & Volume Deck */}
            <div className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-4">
              
              {/* Play / Pause Primary Button */}
              <button
                onClick={handleTogglePlay}
                className="w-14 h-14 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-400 hover:brightness-110 text-neutral-950 flex items-center justify-center shadow-xl shadow-orange-500/30 transition-all cursor-pointer active:scale-95 font-bold"
                title={isPlaying ? "Pause Broadcast" : "Play Broadcast"}
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>

              {/* Mute Button */}
              <button
                onClick={handleToggleMute}
                className="p-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-200 hover:text-white border border-white/10 transition-colors cursor-pointer"
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
              </button>

              {/* Volume Slider */}
              <div className="flex items-center gap-2 bg-neutral-900/80 px-3.5 py-2.5 rounded-2xl border border-white/10">
                <span className="text-[10px] font-mono text-neutral-400">VOL</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  className="w-24 accent-orange-500 cursor-pointer"
                />
                <span className="text-[10px] font-mono text-orange-400 w-7 text-right">
                  {isMuted ? '0%' : `${Math.round(volume * 100)}%`}
                </span>
              </div>

              {/* Like / Cheer Button */}
              <button
                onClick={() => setLikesCount(prev => prev + 1)}
                className="px-3.5 py-2.5 rounded-2xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-orange-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-90"
              >
                <Flame className="w-4 h-4 text-orange-400" />
                <span>{likesCount}</span>
              </button>

            </div>

          </div>

          {/* Station Selector Strip */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-300 px-1">
              <span>Select TEA Radio Frequency</span>
              <span className="text-orange-400 font-mono">4 Detroit Feeds Live</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STATIONS.map((st, idx) => (
                <button
                  key={st.id}
                  onClick={() => handleSelectStation(idx)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    currentStationIdx === idx
                      ? 'bg-orange-500/20 border-orange-400 text-white shadow-lg shadow-orange-500/10 ring-1 ring-orange-400/40'
                      : 'bg-neutral-900/60 border-white/5 text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0 font-bold font-mono text-xs">
                    {st.freq.split(' ')[0]}
                  </div>
                  <div className="overflow-hidden">
                    <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
                      <span className="text-orange-400 font-bold">{st.freq} • {st.genre}</span>
                      <span className="text-neutral-500">{st.listeners}</span>
                    </div>
                    <div className="text-xs font-bold text-white truncate">{st.name}</div>
                    <div className="text-[11px] text-neutral-400 truncate mt-0.5">{st.currentTrack}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Equalizer & In-Cabin Presets */}
          <div className="p-4 rounded-2xl bg-neutral-900/60 border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-300">
              <span className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-orange-400" />
                <span>In-Cabin Sound & Equalizer Presets</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-400">STEARSafe DSP</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'surround' as const, label: 'Cabin Surround', sub: '3D Spatial Audio' },
                { id: 'bass' as const, label: 'Detroit Bass Boost', sub: 'Sub-Woofer Punch' },
                { id: 'clarity' as const, label: 'Voice Clarity', sub: 'Enhanced Vocals' },
                { id: 'night' as const, label: 'Night Drive', sub: 'Mellow Ambient' }
              ].map(eq => (
                <button
                  key={eq.id}
                  onClick={() => setActiveEq(eq.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    activeEq === eq.id
                      ? 'bg-orange-500/20 border-orange-400 text-white font-bold'
                      : 'bg-neutral-950 border-white/5 text-neutral-400 hover:text-white'
                  }`}
                >
                  <div className="text-xs">{eq.label}</div>
                  <div className="text-[10px] text-neutral-500">{eq.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Studio Hotline & Request Line */}
          <div className="p-4 rounded-2xl bg-neutral-950 border border-orange-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0">
                <PhoneCall className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="font-bold text-white">TEA Radio Request Line & Call-In Studio</div>
                <div className="text-[11px] text-neutral-400">Call (313) 555-TEAR to request a Motown track or shoutout.</div>
              </div>
            </div>

            <button
              onClick={() => setCallInRequested(!callInRequested)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-neutral-950 font-bold text-xs transition-all cursor-pointer shrink-0"
            >
              {callInRequested ? '✓ Request Submitted' : 'Request Song'}
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
