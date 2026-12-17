// Emergency contacts: at least 1 is required, up to 5. Kept on this phone only; numbers are sent to
// STEARSafe only at the moment of an SOS, crash or medical alert, to text them, and are never stored.
import React, { useState } from 'react';
import { loadContacts, saveContacts, MIN_CONTACTS, MAX_CONTACTS, type EmergencyContact } from '../components/SOSEmergencyAlert';

export const needsContacts = () => loadContacts().length < MIN_CONTACTS;
export const CONTACTS_NEEDED_MSG = 'Add at least one emergency contact first: Settings → Emergency contacts.';

export const EmergencyContacts: React.FC = () => {
  const [list, setList] = useState<EmergencyContact[]>(loadContacts);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const save = (l: EmergencyContact[]) => { saveContacts(l); setList(l); };
  const add = () => {
    const digits = phone.replace(/[^\d+]/g, '');
    if (!name.trim() || digits.replace('+', '').length < 10) { setErr('Enter a name and a full phone number.'); return; }
    if (list.length >= MAX_CONTACTS) { setErr(`You can have up to ${MAX_CONTACTS} emergency contacts.`); return; }
    save([...list, { id: `c-${Date.now()}`, name: name.trim().slice(0, 60), phone: digits }]);
    setName(''); setPhone(''); setErr(null);
  };
  return (
    <div className="w-full rounded-xl bg-neutral-900 px-4 py-3 text-sm space-y-2">
      <p className="font-semibold">Emergency contacts ({list.length}/{MAX_CONTACTS})</p>
      <p className="text-xs text-neutral-400">At least one is required to ride or drive. They get a text with your location if you press SOS, a crash is detected, or you don’t answer a medical check. Kept on this phone only.</p>
      {list.length === 0 && <p role="alert" className="text-amber-300">Add at least one person you trust.</p>}
      {list.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-2">
          <span>{c.name} <span className="text-neutral-400">{c.phone}</span></span>
          <button
            onClick={() => { if (list.length <= MIN_CONTACTS && !window.confirm('You need at least one emergency contact to ride or drive. Remove anyway?')) return; save(list.filter((x) => x.id !== c.id)); }}
            className="text-red-300 underline text-xs min-h-[36px]"
          >Remove</button>
        </div>
      ))}
      {list.length < MAX_CONTACTS && (
        <div className="grid grid-cols-1 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Contact name" className="min-h-[44px] rounded-xl bg-neutral-800 px-3" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile number" inputMode="tel" aria-label="Contact mobile number" className="min-h-[44px] rounded-xl bg-neutral-800 px-3" />
          <button onClick={add} className="min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold">Add contact</button>
        </div>
      )}
      {err && <p role="alert" className="text-red-300">{err}</p>}
    </div>
  );
};
