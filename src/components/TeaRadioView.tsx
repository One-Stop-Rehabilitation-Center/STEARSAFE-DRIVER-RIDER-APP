import React, { useState, useEffect } from 'react';
import { 
  Radio, 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Disc, 
  Signal, 
  Flame, 
  Sliders, 
  PhoneCall, 
  Tv, 
  Sparkles,
  Headphones,
  RadioTower
} from 'lucide-react';
import { teaAudioEngine } from './audioEngine';
import { TearsAdvertisingAndShoutouts } from './TearsAdvertisingAndShoutouts';

interface TeaRadioViewProps {
  onSwitchToTv: () => void;
  onOpenStudio?: () => void;
  speakText: (text: string) => void;
}

interface RadioStation {
  id: 'motown' | 'jazz' | 'gospel' | 'talk';
  freq: string;
  name: string;
  genre: string;
  currentTrack: string;
  artist: string;
  streamTag: string;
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
    streamTag: 'Online Stream',
    description: 'Original independent Detroit soul and community radio streaming 24/7 in every STEARSafe cabin.'
  },
  {
    id: 'jazz',
    freq: 'Stream 2 · 24/7 Online',
    name: 'STEARSafe Late Night Jazz Lounge',
    genre: 'Smooth Jazz / Neo-Soul',
    currentTrack: 'Woodward Avenue Midnight Cruise',
    artist: 'Detroit Jazz All-Stars',
    streamTag: 'Online Stream',
    description: 'Relaxing ambient grooves curated specifically for safe, stress-free road travel and night shifts.'
  },
  {
    id: 'gospel',
    freq: 'Stream 3 · 24/7 Online',
    name: 'Sunday Morning Detroit Inspiration',
    genre: 'Gospel & Spiritual Soul',
    currentTrack: 'Going Up Yonder',
    artist: 'Detroit Community Mass Choir',
    streamTag: 'Online Stream',
    description: 'Uplifting choir harmonies, community inspiration, and faith broadcasts across Wayne County.'
  },
  {
    id: 'talk',
    freq: 'Stream 4 · 24/7 Online',
    name: 'Community Voices & Safety Radar',
    genre: 'Live Talk & Traffic',
    currentTrack: 'Detroit Mobility & Road Safety Townhall',
    artist: 'T.E.A.R.S. Detroit Studio',
    streamTag: 'Online Stream',
    description: 'Road weather updates, transit policy discussions, and community shout-outs.'
  }
];

export const TeaRadioView: React.FC<TeaRadioViewProps> = ({ onSwitchToTv, onOpenStudio, speakText }) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(0.5);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentStationIdx, setCurrentStationIdx] = useState<number>(0);
  const [activeEq, setActiveEq] = useState<'surround' | 'bass' | 'clarity' | 'night'>('surround');
  const [likesCount, setLikesCount] = useState<number>(0);
  const [callInRequested, setCallInRequested] = useState<boolean>(false);

  const activeStation = STATIONS[currentStationIdx];

  // Start audio on mount
  useEffect(() => {
    if (isPlaying && !isMuted) {
      teaAudioEngine.setStation(activeStation.id);
      teaAudioEngine.setVolume(volume);
      teaAudioEngine.start();
    } else {
      teaAudioEngine.stop();
    }
    return () => {
      teaAudioEngine.stop();
    };
  }, [isPlaying, isMuted, activeStation.id]);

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
    speakText(`Tuned to ${STATIONS[idx].name} on ${STATIONS[idx].freq}`);
  };

  return (
    <div className="space-y-6">
      
      {/* Top Banner Header */}
      <div className="p-4 sm:p-6 bg-gradient-to-r from-orange-950/40 via-[#0d1629] to-[#070b16] border border-orange-500/30 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-orange-500 to-red-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-orange-500/20">
            <Radio className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-white tracking-wide">
                TEA Radio Digital Broadcast Network
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-mono font-bold tracking-wider animate-pulse uppercase">
                ● ON AIR 24/7
              </span>
            </div>
            <p className="text-xs text-neutral-300 mt-0.5">
              24/7 Digital Online Audio Stream • Detroit, MI Community Radio
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenStudio && (
            <button
              onClick={onOpenStudio}
              className="px-4 py-2.5 rounded-2xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 hover:text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md active:scale-95"
            >
              <RadioTower className="w-4 h-4 text-amber-400" />
              <span>Broadcaster Studio (My Channel)</span>
            </button>
          )}

          <button
            onClick={onSwitchToTv}
            className="px-4 py-2.5 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 hover:text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md active:scale-95"
          >
            <Tv className="w-4 h-4" />
            <span>T.E.A.R.S. TV</span>
          </button>
        </div>
      </div>

      {/* Main Broadcast Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Vinyl Turntable & Audio Player Controls (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          
          <div className="p-6 sm:p-8 bg-gradient-to-br from-orange-950/25 via-[#0d1527] to-[#120a05] border border-orange-500/30 rounded-3xl relative overflow-hidden flex flex-col items-center text-center shadow-xl">
            
            {/* Visualizer bars */}
            <div className="absolute inset-x-0 bottom-0 h-20 opacity-20 pointer-events-none flex items-end justify-center gap-1.5 px-4">
              {[...Array(32)].map((_, i) => (
                <div 
                  key={i} 
                  className={`w-1.5 rounded-t bg-orange-400 transition-all ${isPlaying ? 'animate-pulse' : 'h-1'}`} 
                  style={{ 
                    height: isPlaying ? `${Math.max(12, ((i * 19) % 72) + 12)}px` : '4px',
                    animationDuration: `${0.35 + (i % 6) * 0.12}s` 
                  }} 
                />
              ))}
            </div>

            {/* Spinning Vinyl Record */}
            <div className="relative mb-6">
              <div 
                className={`w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-gradient-to-tr from-orange-600 via-amber-400 to-red-600 p-2 shadow-2xl shadow-orange-500/30 ${
                  isPlaying ? 'animate-spin' : ''
                }`}
                style={{ animationDuration: '8s' }}
              >
                <div className="w-full h-full rounded-full bg-neutral-950 flex items-center justify-center border-4 border-[#151515] relative overflow-hidden">
                  <div className="absolute inset-2 border border-white/5 rounded-full" />
                  <div className="absolute inset-6 border border-white/5 rounded-full" />
                  <div className="absolute inset-10 border border-white/5 rounded-full" />
                  <div className="absolute inset-14 border border-white/5 rounded-full" />
                  
                  {/* Center Label */}
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-orange-500 via-amber-500 to-red-500 flex flex-col items-center justify-center text-neutral-950 p-1.5 border-2 border-white/40 shadow-inner">
                    <span className="text-[9px] font-black uppercase tracking-tighter">TEA RADIO</span>
                    <Disc className="w-5 h-5 text-neutral-950 my-0.5" />
                    <span className="text-[8px] font-bold font-mono">{activeStation.freq}</span>
                  </div>
                </div>
              </div>

              {/* Tonearm */}
              <div className={`absolute -top-3 -right-5 w-14 h-24 transition-transform origin-top-right duration-500 pointer-events-none ${isPlaying ? 'rotate-12' : '-rotate-12'}`}>
                <div className="w-2 h-20 bg-neutral-400 rounded-full shadow" />
                <div className="w-4 h-4 bg-red-500 rounded-sm" />
              </div>
            </div>

            {/* Now Playing Title & Artist */}
            <div className="relative z-10 space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono font-bold">
                <Signal className="w-3.5 h-3.5 animate-pulse" />
                <span>{activeStation.freq} • {activeStation.genre}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-wide">
                {activeStation.currentTrack}
              </h2>
              
              <p className="text-sm text-neutral-300 font-semibold">
                {activeStation.artist}
              </p>

              <div className="text-xs text-neutral-400 font-mono flex items-center justify-center gap-3 pt-2">
                <span>Web Audio Online Stream</span>
                <span>•</span>
                <span className="text-emerald-400">{activeStation.streamTag}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={handleTogglePlay}
                className="w-14 h-14 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-400 hover:brightness-110 text-neutral-950 flex items-center justify-center shadow-xl shadow-orange-500/30 transition-all cursor-pointer active:scale-95 font-bold"
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>

              <button
                onClick={handleToggleMute}
                className="p-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-200 hover:text-white border border-white/10 transition-colors cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
              </button>

              <div className="flex items-center gap-2 bg-neutral-900/80 px-4 py-3 rounded-2xl border border-white/10">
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
                <span className="text-[10px] font-mono text-orange-400 w-8 text-right">
                  {isMuted ? '0%' : `${Math.round(volume * 100)}%`}
                </span>
              </div>

              <button
                onClick={() => setLikesCount(prev => prev + 1)}
                className="px-4 py-3 rounded-2xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-orange-300 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer active:scale-90"
              >
                <Flame className="w-4 h-4 text-orange-400" />
                <span>{likesCount}</span>
              </button>
            </div>

          </div>

        </div>

        {/* Right Column: Station Selector & Studio EQ (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          
          {/* Station Selection Strip */}
          <div className="p-5 bg-neutral-900/70 border border-white/10 rounded-3xl space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-300">
              <span>Select Frequency</span>
              <span className="text-orange-400 font-mono">4 Detroit Stations</span>
            </div>

            <div className="space-y-2">
              {STATIONS.map((st, idx) => (
                <button
                  key={st.id}
                  onClick={() => handleSelectStation(idx)}
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    currentStationIdx === idx
                      ? 'bg-orange-500/20 border-orange-400 text-white shadow-lg shadow-orange-500/10 ring-1 ring-orange-400/40'
                      : 'bg-neutral-950 border-white/5 text-neutral-400 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0 font-bold font-mono text-xs">
                    {st.freq.split(' ')[0]}
                  </div>
                  <div className="overflow-hidden flex-1">
                    <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
                      <span className="text-orange-400 font-bold">{st.freq} • {st.genre}</span>
                      <span className="text-neutral-500">{st.streamTag}</span>
                    </div>
                    <div className="text-xs font-bold text-white truncate">{st.name}</div>
                    <div className="text-[11px] text-neutral-400 truncate mt-0.5">{st.currentTrack}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Equalizer DSP */}
          <div className="p-4 rounded-3xl bg-neutral-900/70 border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-neutral-300">
              <span className="flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-orange-400" />
                <span>In-Cabin Sound & Equalizer Presets</span>
              </span>
              <span className="text-[10px] font-mono text-cyan-400">STEARSafe DSP</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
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

          {/* Request Hotline Box */}
          <div className="p-4 rounded-3xl bg-neutral-950 border border-orange-500/30 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0">
                <PhoneCall className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="font-bold text-white">TEA Radio Requests &amp; Inquiries</div>
                <div className="text-[11px] text-neutral-400">support@tearschannel.online • Free shout-outs below</div>
              </div>
            </div>

            <button
              onClick={() => setCallInRequested(!callInRequested)}
              className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-neutral-950 font-bold text-xs transition-all cursor-pointer shrink-0"
            >
              {callInRequested ? '✓ Noted' : 'Request Track'}
            </button>
          </div>

        </div>

      </div>

      {/* Price-Free T.E.A.R.S. Advertising Inquiry & Moderated Community Shout-Outs */}
      <TearsAdvertisingAndShoutouts defaultChannel="radio" speakText={speakText} />

    </div>
  );
};
