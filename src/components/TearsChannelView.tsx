import React, { useState } from 'react';
import { 
  Tv, 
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
  Clock, 
  MessageSquare,
  Share2,
  RadioTower
} from 'lucide-react';

interface TearsChannelViewProps {
  onSwitchToRadio: () => void;
  onOpenStudio?: () => void;
  speakText: (text: string) => void;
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

export const TearsChannelView: React.FC<TearsChannelViewProps> = ({ onSwitchToRadio, onOpenStudio, speakText }) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedChannelIdx, setSelectedChannelIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'chat' | 'epg' | 'creators'>('chat');
  const [userChatInput, setUserChatInput] = useState('');
  const [reactionCounter, setReactionCounter] = useState(1892);
  const [streamQuality, setStreamQuality] = useState<'1080p' | '720p' | 'audio'>('1080p');

  const [comments, setComments] = useState([
    { id: '1', user: 'Marcus T. (Detroit)', avatar: 'MT', badge: 'Certified Rider', text: 'Watching live on PWA while in my STEARSafe Bolt EV heading to DTW! Crystal clear stream!', time: '12:04 PM' },
    { id: '2', user: 'Derrick B. (Wayne Co.)', avatar: 'DB', badge: 'Elite Driver', text: 'The anti-sleepy eye vigilance alert literally helped my shift yesterday. 100% respect.', time: '12:05 PM' },
    { id: '3', user: 'Councilwoman K. Evans', avatar: 'KE', badge: 'Official', text: 'STEARSafe and T.E.A.R.S. Channel represent the future of Detroit tech and culture.', time: '12:06 PM' },
    { id: '4', user: 'Aaliyah R.', avatar: 'AR', badge: 'Passenger', text: 'Love that the T.E.A.R.S. Channel is free in the back seat! Great indie cinema!', time: '12:07 PM' }
  ]);

  const activeProgram = PROGRAM_SCHEDULE[selectedChannelIdx];

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userChatInput.trim()) return;
    setComments(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        user: 'You (Verified Rider)',
        avatar: 'ME',
        badge: 'Live PWA Viewer',
        text: userChatInput.trim(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setUserChatInput('');
    setReactionCounter(prev => prev + 1);
  };

  return (
    <div className="space-y-6">
      
      {/* Top OTT Banner Header */}
      <div className="p-4 sm:p-6 bg-gradient-to-r from-amber-950/40 via-[#0d1629] to-[#070b16] border border-amber-500/30 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <img 
            src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
            alt="T.E.A.R.S. Channel Chrome Seal"
            className="w-14 h-14 object-contain drop-shadow-[0_0_16px_rgba(245,158,11,0.5)] shrink-0"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/tears-logo-512.png';
            }}
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-white tracking-wide">
                T.E.A.R.S. Channel 24/7 Live OTT Television
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-mono font-bold tracking-wider animate-pulse uppercase">
                ● LIVE
              </span>
            </div>
            <p className="text-xs text-neutral-300 mt-0.5">
              Detroit's Premier Community Broadcast Network • Roku, Amazon Fire, Apple TV & PWA Mobile App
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
            onClick={onSwitchToRadio}
            className="px-4 py-2.5 rounded-2xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 hover:text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md active:scale-95"
          >
            <Radio className="w-4 h-4" />
            <span>TEA Radio Network</span>
          </button>
        </div>
      </div>

      {/* Main Broadcast Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Video Screen & Player Controls (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          
          {/* Main OTT Video Player Frame */}
          <div className="relative w-full aspect-video bg-neutral-950 rounded-3xl overflow-hidden border border-amber-500/30 shadow-2xl group">
            
            {/* Visual Stream Simulation Layer */}
            <div className="absolute inset-0 bg-gradient-to-tr from-[#050811] via-[#0b1222] to-[#1a1204] flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden">
              <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:20px_20px]" />
              
              {/* Center Medallion with Glow */}
              <div className="relative mb-3">
                <img 
                  src="/assets/aistudio/512_512_tears_logo_dd2c59df.png" 
                  alt="TEARS" 
                  className="w-24 sm:w-32 h-24 sm:h-32 object-contain drop-shadow-[0_0_28px_rgba(245,158,11,0.5)] animate-pulse"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/tears-logo-512.png';
                  }}
                />
                <div className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-red-600 text-[9px] font-black tracking-widest text-white shadow-lg uppercase">
                  ON AIR
                </div>
              </div>

              <div className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-100 to-yellow-400 tracking-wider">
                T.E.A.R.S. CHANNEL OTT NETWORK
              </div>
              
              <div className="text-xs sm:text-sm font-semibold text-neutral-200 mt-1 max-w-lg">
                {activeProgram.show}
              </div>

              <div className="text-[11px] text-amber-400 font-mono mt-0.5">
                {activeProgram.host}
              </div>

              {/* Status Pills */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
                <span className="px-3 py-1 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  Ultra-Low Latency HLS (0.4s)
                </span>
                <span className="px-3 py-1 rounded-full bg-neutral-900/80 text-neutral-300 border border-white/10">
                  {streamQuality === '1080p' ? '1080p60 FHD' : streamQuality === '720p' ? '720p HD' : 'Audio Stream'}
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {activeProgram.viewers}
                </span>
              </div>
            </div>

            {/* In-Video Bottom Overlay */}
            <div className="absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-black via-black/80 to-transparent flex items-center justify-between text-white z-10">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="p-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-neutral-950 transition-all cursor-pointer font-bold shadow-lg shadow-amber-500/20 active:scale-95"
                >
                  {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                </button>

                <button
                  onClick={() => setIsMuted(!isMuted)}
                  className="p-2.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-200 hover:text-white transition-colors cursor-pointer border border-white/10"
                >
                  {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
                </button>

                <div className="hidden sm:flex flex-col text-left">
                  <span className="text-xs font-bold text-white">{activeProgram.name}</span>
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
                  className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-90"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>{reactionCounter}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Broadcast Channels Selector Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-neutral-400 font-bold px-1">
              <span>Select T.E.A.R.S. Channel Feed</span>
              <span className="text-amber-400 font-mono">4 Broadcast Feeds Active</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PROGRAM_SCHEDULE.map((prog, idx) => (
                <button
                  key={prog.channel}
                  onClick={() => setSelectedChannelIdx(idx)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedChannelIdx === idx
                      ? 'bg-amber-500/20 border-amber-400 text-white shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/50'
                      : 'bg-neutral-900/60 border-white/5 text-neutral-400 hover:text-white hover:bg-neutral-800/60'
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

        </div>

        {/* Right Column: Live Chat & TV Guide Tabs (4 cols) */}
        <div className="lg:col-span-4 bg-[#070b16] border border-white/10 rounded-3xl overflow-hidden flex flex-col h-[520px]">
          
          {/* Tabs Bar */}
          <div className="flex border-b border-white/10 bg-neutral-950/80">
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
              <span>TV Guide</span>
            </button>
            <button
              onClick={() => setActiveTab('creators')}
              className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
                activeTab === 'creators' 
                  ? 'border-amber-400 text-amber-400 bg-amber-500/10' 
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>70/30 Cinema</span>
            </button>
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            
            {activeTab === 'chat' && (
              <div className="flex flex-col h-full justify-between space-y-3">
                <div className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
                  {comments.map(c => (
                    <div key={c.id} className="p-2.5 rounded-xl bg-neutral-900/60 border border-white/5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-md bg-amber-500/20 text-amber-400 font-bold flex items-center justify-center text-[9px]">
                            {c.avatar}
                          </span>
                          <span className="font-bold text-white">{c.user}</span>
                          <span className="text-[9px] px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-300 font-mono">
                            {c.badge}
                          </span>
                        </div>
                        <span className="text-[10px] text-neutral-500">{c.time}</span>
                      </div>
                      <p className="text-xs text-neutral-300 pl-6 leading-relaxed">{c.text}</p>
                    </div>
                  ))}
                </div>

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
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}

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
                    <div className="text-xs font-bold text-white">{p.show}</div>
                    <div className="text-[11px] text-neutral-400 mt-1">{p.description}</div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'creators' && (
              <div className="space-y-3 text-xs text-neutral-300">
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-amber-400 font-bold">
                    <Film className="w-4 h-4" />
                    <span>70/30 Community Royalty Model</span>
                  </div>
                  <p className="text-neutral-400 leading-relaxed text-[11px]">
                    70% of pay-per-view cinema and in-cabin entertainment revenue is directly distributed to local Detroit creators, indie filmmakers, and podcast hosts.
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-neutral-900 border border-white/10 space-y-1 text-[11px] text-neutral-400">
                  <div className="text-white font-bold">Submit Your Content:</div>
                  <div>• Video Formats: 1080p / 4K ProRes & HLS</div>
                  <div>• Creator Portal: Available in "My Apps" (APP-02)</div>
                  <div>• Copyright Compliance: Protected via STEARSafe ID</div>
                </div>
              </div>
            )}

          </div>

        </div>

      </div>

    </div>
  );
};
