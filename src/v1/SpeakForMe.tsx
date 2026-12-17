// "Speak for me" (old build's Mute & Non-Verbal assistance): tap a phrase and the phone says it out loud,
// or show it in big letters to the driver. Runs on the phone only; nothing is recorded or sent.
import React, { useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { sayAloud } from './accessibility';

export const PHRASES: { text: string; group: string }[] = [
  { text: 'Hello! Nice to meet you.', group: 'Hello' },
  { text: 'I can’t speak, but I can hear you. I’ll answer by tapping my phone.', group: 'Hello' },
  { text: 'I’m deaf. Please type to me in the trip messages.', group: 'Hello' },
  { text: 'Could you make it a little cooler, please?', group: 'Comfort' },
  { text: 'Could you make it a little warmer, please?', group: 'Comfort' },
  { text: 'Could you turn the music down, please?', group: 'Comfort' },
  { text: 'Could you open the trunk, please?', group: 'Help' },
  { text: 'I need help getting out of the car.', group: 'Help' },
  { text: 'Please take your time. There’s no rush.', group: 'Help' },
  { text: 'Please drop me off here.', group: 'Stops' },
  { text: 'Please drop me off at the front door.', group: 'Stops' },
  { text: 'Please stop the car. I don’t feel well.', group: 'Urgent' },
  { text: 'Thank you for a safe ride!', group: 'Thanks' },
];

export const SpeakForMe: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const [noVoice, setNoVoice] = useState(false);
  const say = (t: string) => setNoVoice(!sayAloud(t));
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
        <Volume2 className="w-4 h-4" /> Speak for me
      </button>
    );
  }
  return (
    <div className="rounded-xl bg-neutral-900 p-3 space-y-2 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Speak for me</p>
        <button onClick={() => setOpen(false)} aria-label="Close" className="w-10 h-10 flex items-center justify-center"><X className="w-4 h-4" /></button>
      </div>
      <p className="text-xs text-neutral-400">Tap a phrase and your phone says it out loud. Tap “Show” to show it in big letters instead.</p>
      <ul className="space-y-1">
        {PHRASES.map((p) => (
          <li key={p.text} className="flex gap-2">
            <button onClick={() => say(p.text)} className={`flex-1 min-h-[44px] rounded-xl px-3 text-left ${p.group === 'Urgent' ? 'bg-red-900/60' : 'bg-neutral-800'}`}>{p.text}</button>
            <button onClick={() => setShown(p.text)} className="min-h-[44px] px-3 rounded-xl bg-neutral-800 text-xs font-semibold">Show</button>
          </li>
        ))}
      </ul>
      <label className="block text-xs">Your own words
        <textarea value={custom} onChange={(e) => setCustom(e.target.value.slice(0, 300))} rows={2} className="mt-1 w-full rounded-xl bg-neutral-950 border border-white/15 p-2 text-sm" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button disabled={!custom.trim()} onClick={() => say(custom.trim())} className="min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold disabled:opacity-50">Say it</button>
        <button disabled={!custom.trim()} onClick={() => setShown(custom.trim())} className="min-h-[44px] rounded-xl bg-neutral-800 font-semibold disabled:opacity-50">Show it</button>
      </div>
      {noVoice && <p className="text-xs text-amber-300">This phone can’t talk out loud. Use “Show” instead.</p>}
      {shown && (
        <div role="dialog" aria-label="Message for the driver" onClick={() => setShown(null)} className="fixed inset-0 z-[90] bg-white text-black flex items-center justify-center p-8">
          <p className="text-4xl font-black leading-tight text-center">{shown}</p>
          <span className="absolute bottom-6 text-sm text-neutral-600">Tap anywhere to close</span>
        </div>
      )}
    </div>
  );
};
