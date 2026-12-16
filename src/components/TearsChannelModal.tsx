import React, { useState, useEffect, useRef } from 'react';
import { 
  Tv, 
  X, 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  Maximize2, 
  Radio, 
  Award, 
  Film, 
  Users, 
  ShieldCheck, 
  Send, 
  Sparkles, 
  Flame, 
  Heart, 
  Share2, 
  Clock, 
  Cast, 
  MessageSquare,
  AlertCircle
} from 'lucide-react';

interface TearsChannelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRadio?: () => void;
}

interface ChatComment {
  id: string;
  user: string;
  avatar: string;
  badge?: string;
  text: string;
  time: string;
}

const PROGRAM_SCHEDULE = [
  {
    channel: '1002',
    name: 'Detroit Community Spotlight',
    show: 'Mobility Innovation & Safe Streets Hour',
    host: 'Hosted by Jeanell & STEARSafe Engineering Team',
    status: 'LIVE NOW',
    time: '12:00 PM - 1:00 PM EST',
    viewers: '24.8K Watching',
    description: 'Live broadcast on zero-fraud rider safety, Patent Pending (U.S. App. No. 19/767,352) hands-free voice controls, and community economic empowerment across Detroit.'
  },
  {
    channel: '1003',
    name: 'STEARSafe Safety Radar',
    show: 'Anti-Drunk & Anti-Sleepy Driver Townhall',
    host: 'Live Dispatch & Vigilance Center',
    status: 'AIRING',
    time: '1:00 PM - 2:00 PM EST',
    viewers: '18.2K Watching',
    description: 'Real-time road safety monitoring, driver biometric vigilance sensors, and breathalyzer verification demonstration.'
  },
  {
    channel: '1004',
    name: '70/30 Creator Cinema',
    show: 'Detroit Indie Film Festival & PPV Showcase',
    host: 'Local Creative Arts Collective',
    status: 'UP NEXT',
    time: '2:00 PM - 4:00 PM EST',
    viewers: '31.5K Registered',
    description: 'Direct 70% revenue share to Detroit artists and filmmakers streamed live to in-cabin screens and home OTT.'
  },
  {
    channel: '1005',
    name: 'TEA In-Cabin Stream',
    show: 'Motown Beats & Driver Passenger Comedy Hour',
    host: 'TEA Radio Digital Simulcast',
    status: 'SCHEDULED',
    time: '4:00 PM - 6:00 PM EST',
    viewers: '12.4K Tuned In',
    description: 'Hands-free relaxing audio-visual lounge for riders in transit.'
  }
];

export const TearsChannelModal: React.FC<TearsChannelModalProps> = ({ isOpen, onClose, onOpenRadio }) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedChannelIdx, setSelectedChannelIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'epg' | 'chat' | 'info'>('chat');
  const [userChatInput, setUserChatInput] = useState('');
  const [reactionCounter, setReactionCounter] = useState(1482);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [streamQuality, setStreamQuality] = useState<'1080p' | '720p' | 'audio'>('1080p');
  
  // Real-time dynamic live chat
  const [comments, setComments] = useState<ChatComment[]>([
    { id: '1', user: 'Marcus T. (Detroit)', avatar: 'MT', badge: 'Certified Rider', text: 'Watching live while in my STEARSafe Bolt EV heading to DTW! Clean sound!', time: '12:04 PM' },
    { id: '2', user: 'Derrick B. (Wayne Co.)', avatar: 'DB', badge: 'Elite Driver', text: 'The anti-sleepy eye vigilance alert literally helped my shift yesterday. 100% respect.', time: '12:05 PM' },
    { id: '3', user: 'Councilwoman K. Evans', avatar: 'KE', badge: 'Official', text: 'STEARSafe represents the future of Detroit tech. True community protection.', time: '12:06 PM' },
    { id: '4', user: 'Aaliyah R.', avatar: 'AR', badge: 'Passenger', text: 'Love that the T.E.A.R.S. Channel is free in the back seat! Great indie cinema!', time: '12:07 PM' }
  ]);

  const activeProgram = PROGRAM_SCHEDULE[selectedChannelIdx];

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userChatInput.trim()) return;
    const newComment: ChatComment = {
      id: Date.now().toString(),
      user: 'You (Verified Rider)',
      avatar: 'ME',
      badge: 'Active Viewer',
      text: userChatInput.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setComments(prev => [...prev, newComment]);
    setUserChatInput('');
    setReactionCounter(prev => prev + 1);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-2 sm:p-4 md:p-6 overflow-y-auto">
      <div className={`w-full ${isFullscreen ? 'max-w-none h-full rounded-none' : 'max-w-5xl max-h-[94vh] rounded-3xl'} bg-[#070b16] border border-amber-500/30 overflow-hidden shadow-2xl flex flex-col transition-all duration-200`}>
        
        {/* Top Header Bar with Official Chrome Medallion */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-amber-950/40 via-neutral-900 to-[#070b16] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative">
              <img 
                src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
                alt="T.E.A.R.S. Channel Logo" 
                className="w-10 h-10 object-contain drop-shadow-[0_0_12px_rgba(245,158,11,0.5)]"
                onError={(e) => {
                  // Fallback to local copy if needed
                  (e.target as HTMLImageElement).src = '/tears-logo-512.png';
                }}
              />
              <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-red-500 border-2 border-[#070b16] rounded-full animate-ping" />
              <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-red-500 border-2 border-[#070b16] rounded-full" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white tracking-wide flex items-center gap-1.5">
                  T.E.A.R.S. Channel 24/7 Live TV
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-mono font-bold tracking-wider animate-pulse uppercase">
                  ● OTT LIVE
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[10px] font-mono">
                  CH #{activeProgram.channel}
                </span>
              </div>
              <p className="text-xs text-neutral-400 hidden sm:block">
                Detroit's 24/7 Community Broadcast Network • Roku, Amazon Fire, Apple TV & Mobile App
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenRadio && (
              <button
                onClick={() => {
                  onClose();
                  onOpenRadio();
                }}
                className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Switch to TEA Radio Digital Network"
              >
                <Radio className="w-3.5 h-3.5" />
                <span className="hidden md:inline">TEA Radio Network</span>
              </button>
            )}
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen OTT"}
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              title="Close Player"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Player & Interactive Hub */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-3 gap-0">
          
          {/* Video Player Display (2 cols on lg) */}
          <div className="lg:col-span-2 p-3 sm:p-5 flex flex-col justify-between bg-black/60 border-b lg:border-b-0 lg:border-r border-white/10 space-y-4">
            
            {/* The Screen Display */}
            <div className="relative w-full aspect-video bg-neutral-950 rounded-2xl overflow-hidden border border-amber-500/30 shadow-2xl group">
              
              {/* Broadcast Visual Simulation Layer */}
              <div className="absolute inset-0 bg-gradient-to-tr from-[#050811] via-[#0d1527] to-[#150f04] flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden">
                
                {/* Background Ambient Glow & Scanlines */}
                <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:16px_16px]" />
                <div className="absolute -top-24 -left-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

                {/* Big Center Chrome Logo Medallion */}
                <div className="relative mb-3">
                  <img 
                    src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
                    alt="T.E.A.R.S. Channel Chrome Seal"
                    className="w-24 sm:w-28 h-24 sm:h-28 object-contain drop-shadow-[0_0_24px_rgba(245,158,11,0.6)] animate-pulse"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/tears-logo-512.png';
                    }}
                  />
                  <div className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-red-600 text-[9px] font-black tracking-widest text-white shadow-lg uppercase">
                    ON AIR
                  </div>
                </div>

                <div className="text-lg sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-100 to-yellow-400 tracking-wider">
                  T.E.A.R.S. CHANNEL 24/7 LIVE
                </div>
                
                <div className="text-xs sm:text-sm font-semibold text-neutral-300 mt-1 max-w-lg">
                  {activeProgram.show}
                </div>

                <div className="text-[11px] text-amber-400/90 font-mono mt-0.5">
                  {activeProgram.host}
                </div>

                {/* Live stream status badges */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[10px] sm:text-[11px] font-mono">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5 shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    Ultra-Low Latency HLS (0.4s)
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-neutral-900/80 text-neutral-300 border border-white/10">
                    {streamQuality === '1080p' ? '1080p60 FHD' : streamQuality === '720p' ? '720p HD' : 'Audio Stream'}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {activeProgram.viewers}
                  </span>
                </div>
              </div>

              {/* In-Video Overlay Controls */}
              <div className="absolute bottom-0 inset-x-0 p-3 sm:p-4 bg-gradient-to-t from-black via-black/80 to-transparent flex items-center justify-between text-white z-10">
                <div className="flex items-center gap-2 sm:gap-3">
                  <button
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="p-2 sm:p-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 transition-all cursor-pointer font-bold shadow-lg shadow-amber-500/20 active:scale-95"
                    title={isPlaying ? "Pause Stream" : "Resume Stream"}
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>

                  <button
                    onClick={() => setIsMuted(!isMuted)}
                    className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-200 hover:text-white transition-colors cursor-pointer border border-white/10"
                    title={isMuted ? "Unmute Audio" : "Mute Audio"}
                  >
                    {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <div className="hidden sm:flex flex-col text-left">
                    <span className="text-xs font-bold text-white leading-tight">{activeProgram.name}</span>
                    <span className="text-[10px] text-amber-400 font-mono">Channel #{activeProgram.channel}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex bg-neutral-900/90 rounded-xl p-0.5 border border-white/10 text-[10px] font-mono">
                    {(['1080p', '720p', 'audio'] as const).map(q => (
                      <button
                        key={q}
                        onClick={() => setStreamQuality(q)}
                        className={`px-2 py-1 rounded-lg transition-colors cursor-pointer uppercase ${
                          streamQuality === q ? 'bg-amber-500 text-black font-bold' : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setReactionCounter(prev => prev + 5)}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-90"
                    title="Send Live Claps / Cheers"
                  >
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                    <span>{reactionCounter}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Channel Selector Strip */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-neutral-400 font-semibold px-1">
                <span>Select T.E.A.R.S. Channel Feed</span>
                <span className="text-amber-400 font-mono">4 Streams Active</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PROGRAM_SCHEDULE.map((prog, idx) => (
                  <button
                    key={prog.channel}
                    onClick={() => setSelectedChannelIdx(idx)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedChannelIdx === idx
                        ? 'bg-amber-500/20 border-amber-400 text-white shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/50'
                        : 'bg-neutral-900/60 border-white/5 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                      <span className="font-bold text-amber-400">CH #{prog.channel}</span>
                      <span className="text-[9px] px-1 py-0.2 bg-red-500/20 text-red-400 rounded">LIVE</span>
                    </div>
                    <div className="text-xs font-bold text-white truncate">{prog.name}</div>
                    <div className="text-[10px] text-neutral-400 truncate mt-0.5">{prog.show}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Cross-Platform Ecosystem Banner */}
            <div className="p-3 bg-gradient-to-r from-neutral-900/90 via-[#0d1527] to-neutral-900/90 border border-white/10 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-neutral-300">
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Broadcasting to: Roku Store, Amazon Fire TV, Apple TV, & Android/iOS WebClip</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-cyan-400 bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-lg">
                  STEARSAFE.COM
                </span>
              </div>
            </div>

          </div>

          {/* Right Column: Live Chat, Program Guide, & Safety Info Tabs */}
          <div className="flex flex-col h-full bg-[#060a14] overflow-hidden">
            
            {/* Tabs Header */}
            <div className="flex border-b border-white/10 bg-neutral-950/60">
              <button
                onClick={() => setActiveTab('chat')}
                className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'chat' 
                    ? 'border-amber-400 text-amber-400 bg-amber-500/10' 
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Live Chat</span>
              </button>
              <button
                onClick={() => setActiveTab('epg')}
                className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'epg' 
                    ? 'border-amber-400 text-amber-400 bg-amber-500/10' 
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>TV Guide (EPG)</span>
              </button>
              <button
                onClick={() => setActiveTab('info')}
                className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'info' 
                    ? 'border-amber-400 text-amber-400 bg-amber-500/10' 
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Safety & 70/30</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              
              {/* TAB 1: LIVE CHAT */}
              {activeTab === 'chat' && (
                <div className="flex flex-col h-full justify-between space-y-3">
                  <div className="space-y-2.5 overflow-y-auto max-h-[380px] pr-1">
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300 flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>Welcome to the official T.E.A.R.S. Channel community stream. Keep messages respectful and community-focused.</span>
                    </div>

                    {comments.map(c => (
                      <div key={c.id} className="p-2.5 rounded-xl bg-neutral-900/60 border border-white/5 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-md bg-amber-500/20 text-amber-400 font-bold flex items-center justify-center text-[9px]">
                              {c.avatar}
                            </span>
                            <span className="font-bold text-white">{c.user}</span>
                            {c.badge && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 font-mono">
                                {c.badge}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-neutral-500">{c.time}</span>
                        </div>
                        <p className="text-xs text-neutral-300 pl-6 leading-relaxed">{c.text}</p>
                      </div>
                    ))}
                  </div>

                  {/* Message Input Box */}
                  <form onSubmit={handleSendComment} className="pt-2 border-t border-white/10 flex items-center gap-2">
                    <input 
                      type="text" 
                      value={userChatInput}
                      onChange={(e) => setUserChatInput(e.target.value)}
                      placeholder="Comment live as passenger / viewer..."
                      className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold transition-colors cursor-pointer"
                      title="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 2: TV GUIDE (EPG) */}
              {activeTab === 'epg' && (
                <div className="space-y-3">
                  <div className="text-xs font-bold text-neutral-300">Today's Broadcast Lineup</div>
                  {PROGRAM_SCHEDULE.map((p, idx) => (
                    <div 
                      key={p.channel}
                      onClick={() => setSelectedChannelIdx(idx)}
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                        selectedChannelIdx === idx 
                          ? 'bg-amber-500/20 border-amber-400 shadow-md' 
                          : 'bg-neutral-900/60 border-white/5 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1 font-mono">
                        <span className="text-amber-400 font-bold">CH #{p.channel} • {p.time}</span>
                        <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 text-[10px]">
                          {p.status}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white">{p.show}</div>
                      <div className="text-xs text-neutral-400 mt-1">{p.description}</div>
                      <div className="mt-2 text-[10px] text-amber-300 font-semibold flex items-center gap-1">
                        <span>{p.host}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 3: SAFETY & CREATOR ECONOMY */}
              {activeTab === 'info' && (
                <div className="space-y-3 text-xs text-neutral-300">
                  <div className="p-3 rounded-2xl bg-gradient-to-br from-amber-500/10 via-neutral-900 to-transparent border border-amber-500/20 space-y-2">
                    <div className="flex items-center gap-2 text-amber-400 font-bold">
                      <Film className="w-4 h-4" />
                      <span>70/30 Creator Cinema Revenue</span>
                    </div>
                    <p className="text-neutral-400 leading-relaxed text-[11px]">
                      T.E.A.R.S. Channel pays 70% direct royalties to local Detroit artists, directors, podcast creators, and educators featured in-app and on in-cabin screens.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 space-y-2">
                    <div className="flex items-center gap-2 text-cyan-400 font-bold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Patent Pending STEARSafe Protection (U.S. App. No. 19/767,352)</span>
                    </div>
                    <p className="text-neutral-400 leading-relaxed text-[11px]">
                      Live emergency driver-passenger communications are prioritized over all OTT media feeds in the event of an SOS or collision alert.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-neutral-900 border border-white/5 space-y-1.5 text-[11px] text-neutral-400">
                    <div className="text-white font-bold">FCC & Digital OTT Compliance:</div>
                    <div>• Broadcast Call Letters: TEARS-OTT-DTW</div>
                    <div>• Resolution: 1080p60 FHD with HLS Dynamic Fallback</div>
                    <div>• In-Cabin Closed Captioning (CC) Available</div>
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
