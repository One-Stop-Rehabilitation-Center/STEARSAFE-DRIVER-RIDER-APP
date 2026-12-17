// Suggestion box for every Jeanell Land brand. No reward or payment is offered.
// Sent by the person's own email app to support; STEARSafe's servers store nothing.
import React, { useState } from 'react';

export const SUPPORT_EMAIL = 'support@tearschannel.online';
export const BRANDS = ['STEARSafe', 'T.E.A.R.S. Channel', 'TEA Radio', 'TEARSafe', 'The Jeanell Land Odyssey', 'Something else'] as const;
export const SUGGESTION_NOTE = [
  'Thank you for helping us improve.',
  'Suggestions are voluntary and unpaid. Please don’t send anything you need kept private or secret.',
  'Your message goes from your own email app. STEARSafe doesn’t store it in the app.',
];

export const SuggestIdea: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [brand, setBrand] = useState<string>(BRANDS[0]);
  const [title, setTitle] = useState('');
  const [idea, setIdea] = useState('');
  const ready = idea.trim().length >= 10;
  const href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Suggestion for ${brand}: ${title.trim() || 'New suggestion'}`)}&body=${encodeURIComponent(idea.trim())}`;
  if (!open) return <button onClick={() => setOpen(true)} className="w-full min-h-[48px] rounded-xl bg-neutral-900 text-left px-4 text-sm font-semibold">Suggestion box</button>;
  return (
    <div className="w-full rounded-xl bg-neutral-900 px-4 py-3 text-sm space-y-2">
      <p className="font-semibold">Suggestion box</p>
      <ul className="text-xs text-neutral-400 list-disc pl-4 space-y-1">{SUGGESTION_NOTE.map((p) => <li key={p}>{p}</li>)}</ul>
      <label className="block text-xs text-neutral-400">Which one is it for?
        <select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Which brand" className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-3 text-sm text-white">
          {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </label>
      <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="Short title (optional)" aria-label="Suggestion title" className="w-full min-h-[44px] rounded-xl bg-neutral-800 px-3" />
      <textarea value={idea} onChange={(e) => setIdea(e.target.value.slice(0, 3000))} placeholder="What would make it better?" aria-label="Your suggestion" rows={5} className="w-full rounded-xl bg-neutral-800 p-3" />
      <a href={ready ? href : undefined} aria-disabled={!ready} className={`block text-center min-h-[44px] leading-[44px] rounded-xl font-bold ${ready ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-800 text-neutral-500'}`}>Send with my email app</a>
      <button onClick={() => setOpen(false)} className="text-xs underline text-neutral-400">Close</button>
    </div>
  );
};
