import React, { useEffect, useRef, useState } from 'react';
import { setNowPlaying } from '../../shared/family/bluetooth';
import { ArrowLeft, ExternalLink, Play, Radio, Square, Tv, Volume2, Car } from 'lucide-react';
import { teaAudioEngine } from '../components/audioEngine';
import { TEARS_FEED_URL, cleanFeed, tearsLink, type SharedFeed, type SharedFeedItem } from '../../shared/family/apps';

// T.E.A.R.S. Channel TV and TEA Radio inside STEARSafe.
// Live channels and radio come from the T.E.A.R.S. feed (the same one the TV apps read), so whatever is on air
// in T.E.A.R.S. Channel is on air here too. Settings (optional):
//   VITE_TEARS_FEED_URL        the feed (default https://tearschannel.online/api/feed.json)
//   VITE_TEARS_CHANNEL_STREAM  a fallback live video if the feed can't be reached
//   VITE_TEA_RADIO_STREAM      a fallback live radio stream
//   VITE_TEARS_CHANNEL_YOUTUBE channel page, used when nothing is on air
// Safety: video locks whenever hands-free mode is on (an active ride, or the car moving). A parked driver waiting
// for rides can watch; the video stops by itself the moment a ride is accepted or the car moves. Audio keeps playing.

type Env = Record<string, string | undefined>;
const env: Env = ((import.meta as unknown as { env?: Env }).env ?? {}) as Env;
const base = (env.BASE_URL ?? '/').replace(/\/?$/, '/');
const resolve = (u?: string) => (!u ? '' : /^https?:|^blob:|^data:/.test(u) ? u : base + u.replace(/^\.?\//, ''));
const FEED_URL = env.VITE_TEARS_FEED_URL || TEARS_FEED_URL;
const TV_URL = resolve(env.VITE_TEARS_CHANNEL_STREAM);
const RADIO_URL = resolve(env.VITE_TEA_RADIO_STREAM);
const YOUTUBE_URL = env.VITE_TEARS_CHANNEL_YOUTUBE || 'https://www.youtube.com/@T.E.A.R.S.Channel-h3u';

export const BUILT_IN_STATIONS = [
  { id: 'motown', name: 'Detroit Soul & Motown', sub: 'Warm soul chords' },
  { id: 'jazz', name: 'Late Night Jazz Lounge', sub: 'Mellow jazz loop' },
  { id: 'gospel', name: 'Sunday Inspiration', sub: 'Uplifting chords' },
  { id: 'talk', name: 'Calm Ride', sub: 'Soft ambient, no beat' },
] as const;

/** True when this browser can play the stream address natively. */
export function canPlayNatively(url: string, probe: (type: string) => string): boolean {
  if (!url) return false;
  if (/\.m3u8(\?|$)/i.test(url)) return probe('application/vnd.apple.mpegurl') !== '';
  return true;
}

const probe = (t: string) => (typeof document === 'undefined' ? '' : document.createElement('video').canPlayType(t));

/** Loads the T.E.A.R.S. feed. Gives null while loading or when it can't be reached (the screen then uses its fallbacks). */
function useTearsFeed(): SharedFeed | null {
  const [feed, setFeed] = useState<SharedFeed | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => ctrl.abort(), 8000);
    fetch(FEED_URL, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setFeed(cleanFeed(j)))
      .catch(() => setFeed(null))
      .finally(() => window.clearTimeout(t));
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, []);
  return feed;
}

/** Card on the home screen that opens Watch & Listen. */
export type LauncherMode = 'rider' | 'driver_waiting' | 'driving';
const LAUNCHER: Record<LauncherMode, { title: string; sub: string }> = {
  rider: { title: 'T.E.A.R.S. Channel & TEA Radio', sub: 'Watch or listen free during your ride.' },
  driver_waiting: { title: 'T.E.A.R.S. Channel while you wait', sub: 'Watch while you’re parked. Video stops when you accept a ride or start driving.' },
  driving: { title: 'TEA Radio', sub: 'Audio only while you drive. Free.' },
};
export const MediaLauncher: React.FC<{ mode: LauncherMode; onOpen: () => void }> = ({ mode, onOpen }) => (
  <button
    onClick={onOpen}
    className="w-full p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 to-fuchsia-500/10 border border-amber-400/40 flex items-center gap-3 text-left min-h-[64px]"
  >
    <span className="w-11 h-11 rounded-xl bg-amber-400 text-neutral-950 flex items-center justify-center shrink-0">
      {mode === 'driving' ? <Radio className="w-5 h-5" /> : <Tv className="w-5 h-5" />}
    </span>
    <span className="min-w-0">
      <span className="block font-black">{LAUNCHER[mode].title}</span>
      <span className="block text-xs text-neutral-300">{LAUNCHER[mode].sub}</span>
    </span>
  </button>
);

type Station = { id: string; name: string; sub: string; url?: string };

export const MediaScreen: React.FC<{ onBack: () => void; videoLocked: boolean; driverMode: boolean; rideRequests?: number; speak?: (t: string) => void }> = ({
  onBack,
  videoLocked,
  driverMode,
  rideRequests = 0,
  speak,
}) => {
  const driver = videoLocked;
  // New ride request while a waiting driver watches: pause the video and say so.
  const lastRequests = useRef(rideRequests);
  useEffect(() => {
    if (driverMode && rideRequests > lastRequests.current) {
      document.querySelectorAll('video').forEach((v) => v.pause());
      speak?.(rideRequests === 1 ? 'New ride request.' : `${rideRequests} ride requests waiting.`);
    }
    lastRequests.current = rideRequests;
  }, [rideRequests, driverMode, speak]);
  const feed = useTearsFeed();
  const liveOnAir: SharedFeedItem[] = (feed?.live ?? []).filter((c) => c.onAir && c.url);
  const [tab, setTab] = useState<'tv' | 'radio'>(driver ? 'radio' : 'tv');
  const [channelId, setChannelId] = useState<string | null>(null);
  const [station, setStation] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const [tvFailed, setTvFailed] = useState(false);
  const [radioProblem, setRadioProblem] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const channel = liveOnAir.find((c) => c.id === channelId) ?? liveOnAir[0] ?? null;
  const tvUrl = channel?.url || TV_URL;
  const tvPlayable = !tvFailed && canPlayNatively(tvUrl, probe);

  // Radio stations: live ones from T.E.A.R.S. first, then the built-in ones that work with no signal.
  const feedStations: Station[] = (feed?.radio ?? []).filter((r) => r.onAir && r.url).map((r) => ({ id: `feed:${r.id}`, name: r.title, sub: 'Live from T.E.A.R.S.', url: r.url }));
  const stations: Station[] = [
    ...feedStations,
    ...(RADIO_URL && !feedStations.length ? [{ id: 'live', name: 'TEA Radio Live', sub: 'Live from Detroit', url: RADIO_URL }] : []),
    ...BUILT_IN_STATIONS.map((s) => ({ ...s })),
  ];

  useEffect(() => {
    if (driver) {
      setTab('radio');
      videoRef.current?.pause();
      try {
        if (document.fullscreenElement) void document.exitFullscreen();
      } catch {
        /* not in fullscreen */
      }
    }
  }, [driver]);

  useEffect(() => setTvFailed(false), [tvUrl]);

  // Stop all sound when leaving the screen.
  useEffect(
    () => () => {
      teaAudioEngine.stop();
      audioRef.current?.pause();
    },
    []
  );

  useEffect(() => {
    teaAudioEngine.setVolume(volume);
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const stopAll = () => {
    teaAudioEngine.stop();
    audioRef.current?.pause();
    setPlaying(false);
  };

  const play = (s: Station) => {
    stopAll();
    videoRef.current?.pause();
    setStation(s.id);
    setRadioProblem(null);
    if (s.url) {
      const el = audioRef.current;
      if (!el) return;
      el.src = s.url;
      el.volume = volume;
      el.play()
        .then(() => setPlaying(true))
        .catch(() => setRadioProblem(`${s.name} can’t play right now. Try a built-in station.`));
    } else {
      teaAudioEngine.setStation(s.id);
      teaAudioEngine.setVolume(volume);
      teaAudioEngine.start();
      setPlaying(true);
    }
  };

  // Bluetooth car stereo / headphones: show the station on the car display; steering-wheel buttons play, pause and skip.
  const current = stations.find((s) => s.id === station) ?? null;
  useEffect(() => {
    if (!current) return setNowPlaying(null);
    const step = (dir: 1 | -1) => {
      const i = stations.findIndex((s) => s.id === current.id);
      play(stations[(i + dir + stations.length) % stations.length]);
    };
    return setNowPlaying({ title: current.name, artist: 'TEA Radio', album: 'STEARSafe' }, {
      play: () => play(current),
      pause: stopAll,
      stop: stopAll,
      nexttrack: () => step(1),
      previoustrack: () => step(-1),
    });
  }, [current?.id, stations.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const openInTears = tearsLink(channel ? { play: channel.id } : {}, 'stearsafe');

  return (
    <section className="space-y-4" aria-label="Watch and listen">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-neutral-900">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-lg font-black leading-tight">Watch & Listen</h2>
          <p className="text-xs text-neutral-400">T.E.A.R.S. Channel TV and TEA Radio, free in STEARSafe</p>
        </div>
      </div>

      {driverMode && rideRequests > 0 && (
        <div className="p-3 rounded-2xl bg-cyan-500/15 border border-cyan-400 flex items-center justify-between gap-3" role="alert">
          <span className="text-sm font-bold">{rideRequests === 1 ? '1 new ride request' : `${rideRequests} ride requests waiting`}</span>
          <button onClick={onBack} className="min-h-[44px] px-4 rounded-xl bg-cyan-500 text-neutral-950 font-black text-sm shrink-0">See requests</button>
        </div>
      )}

      <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-900 border border-white/10" role="tablist" aria-label="Media">
        <button role="tab" aria-selected={tab === 'tv'} onClick={() => setTab('tv')} className={`min-h-[44px] rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 ${tab === 'tv' ? 'bg-amber-400 text-neutral-950' : 'text-neutral-300'}`}>
          <Tv className="w-4 h-4" /> T.E.A.R.S. Channel
        </button>
        <button role="tab" aria-selected={tab === 'radio'} onClick={() => setTab('radio')} className={`min-h-[44px] rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 ${tab === 'radio' ? 'bg-amber-400 text-neutral-950' : 'text-neutral-300'}`}>
          <Radio className="w-4 h-4" /> TEA Radio
        </button>
      </div>

      {tab === 'tv' && driver && (
        <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
          <div className="flex items-center gap-2 font-bold"><Car className="w-5 h-5 text-amber-300" /> Video paused while you drive</div>
          <p className="text-sm text-neutral-300">
            For safety, T.E.A.R.S. Channel video stops during a ride and whenever the car is moving. TEA Radio keeps playing, audio only. Video comes back when you’re parked with no active ride.
          </p>
          <button onClick={() => setTab('radio')} className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-neutral-950 font-bold text-sm">Open TEA Radio</button>
        </div>
      )}

      {tab === 'tv' && !driver && (
        <div className="space-y-3">
          {tvUrl && tvPlayable ? (
            <div className="rounded-2xl overflow-hidden border border-amber-400/30 bg-black">
              <video
                ref={videoRef}
                key={tvUrl}
                src={tvUrl}
                controls
                playsInline
                preload="metadata"
                poster={channel?.thumbnail || `${base}tears-logo-512.png`}
                className="w-full aspect-video bg-black"
                onPlay={stopAll}
                onError={() => setTvFailed(true)}
              />
              <div className="px-3 py-2 text-xs text-neutral-300 flex items-center justify-between gap-2">
                <span className="font-bold text-amber-300 truncate">{channel ? `${channel.number ? channel.number + ' · ' : ''}${channel.title}` : 'T.E.A.R.S. Channel'}</span>
                <span className="shrink-0">{driverMode ? 'Stops when you accept a ride or start driving' : 'Use headphones, or ask your driver first'}</span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-neutral-900 border border-amber-400/30 space-y-3 text-center">
              <img src={`${base}tears-logo-512.png`} alt="T.E.A.R.S. Channel logo" width={96} height={96} className="mx-auto w-24 h-24 rounded-2xl" />
              <p className="text-sm text-neutral-300">
                {tvUrl ? 'This live channel opens in the T.E.A.R.S. Channel app on this phone.' : 'Live T.E.A.R.S. channels play here when they’re on air.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {tvUrl && (
                  <a href={openInTears} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-amber-400 text-neutral-950 font-bold text-sm">
                    Watch in T.E.A.R.S. Channel <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                <a href={YOUTUBE_URL} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl font-bold text-sm ${tvUrl ? 'bg-neutral-800 text-white' : 'bg-amber-400 text-neutral-950'}`}>
                  Watch on YouTube <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          )}

          {liveOnAir.length > 1 && (
            <ul className="space-y-2" aria-label="Live channels">
              {liveOnAir.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setChannelId(c.id)}
                    aria-current={c.id === channel?.id ? 'true' : undefined}
                    className={`w-full min-h-[56px] px-4 rounded-2xl border flex items-center gap-3 text-left ${c.id === channel?.id ? 'bg-amber-400/15 border-amber-400' : 'bg-neutral-900 border-white/10'}`}
                  >
                    <span className="font-black text-amber-300 w-10">{c.number}</span>
                    <span className="min-w-0">
                      <span className="block font-bold truncate">{c.title}</span>
                      <span className="block text-xs text-neutral-400 truncate">{c.now ? `Now: ${c.now}` : 'Live'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <a href={tearsLink({}, 'stearsafe')} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-neutral-900 border border-white/10 text-sm font-semibold">
            Open the full T.E.A.R.S. Channel: shows, videos and more <ExternalLink className="w-4 h-4 shrink-0" />
          </a>
        </div>
      )}

      {tab === 'radio' && (
        <div className="space-y-3">
          <audio ref={audioRef} preload="none" onEnded={() => setPlaying(false)} onError={() => station?.startsWith('feed:') || station === 'live' ? setRadioProblem('The live station dropped. Try again or pick a built-in station.') : undefined} />
          <ul className="space-y-2">
            {stations.map((s) => {
              const on = playing && station === s.id;
              return (
                <li key={s.id}>
                  <button
                    onClick={() => (on ? stopAll() : play(s))}
                    aria-pressed={on}
                    className={`w-full min-h-[60px] px-4 rounded-2xl border flex items-center gap-3 text-left ${on ? 'bg-amber-400/15 border-amber-400' : 'bg-neutral-900 border-white/10'}`}
                  >
                    <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${on ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-800'}`}>
                      {on ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold">{s.name}</span>
                      <span className="block text-xs text-neutral-400">{on ? 'Playing' : s.sub}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {radioProblem && <p className="text-sm text-amber-200" role="status">{radioProblem}</p>}
          <label className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-900 border border-white/10">
            <Volume2 className="w-5 h-5 text-neutral-300" />
            <span className="sr-only">Volume</span>
            <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="flex-1 accent-amber-400" />
          </label>
          <p className="text-xs text-neutral-500">
            {feedStations.length ? 'Live stations come straight from T.E.A.R.S. Channel. ' : ''}
            The built-in stations are music loops made on your phone, so they work even with no signal.
            {driverMode ? ' Keep your eyes on the road: set a station before you drive.' : ''}
          </p>
        </div>
      )}
    </section>
  );
};
