// STEARSafe app preview: the real v2.8 screens running on demo data in the browser.
import { installDemoServer, simulateDriverArrives, simulateRiderReady, endSimulatedPickup } from './demoServer';
installDemoServer();
// The preview has no real GPS: report the same fixed Campus Martius spot the demo uses, every 5 seconds.
try {
  const fix = () => ({ coords: { latitude: 42.3314, longitude: -83.0458, accuracy: 5, speed: 0 }, timestamp: Date.now() });
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (ok: (p: any) => void) => ok(fix()),
      watchPosition: (ok: (p: any) => void) => { ok(fix()); return window.setInterval(() => ok(fix()), 5000); },
      clearWatch: (id: number) => window.clearInterval(id),
    },
  });
} catch { /* leave the browser's own */ }

import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { V1App } from '../src/v1/V1App';
import { signOut, signInWithEmailAndPassword, getAuth } from './shims/firebase-auth';

const PreviewBar: React.FC = () => {
  const [signedIn, setSignedIn] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setSignedIn(!!getAuth().currentUser), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-400 text-neutral-950 text-xs font-bold">
      <span>Preview · STEARSafe v2.15.0 · demo data</span>
      <button
        className="px-2 py-1 rounded-md bg-neutral-950 text-amber-300"
        onClick={() => (signedIn ? signOut() : signInWithEmailAndPassword())}
      >
        {signedIn ? 'Show welcome screen' : 'Sign back in'}
      </button>
    </div>
  );
};

const Shell: React.FC = () => (
  <div className="preview-stage">
    <div className="preview-phone">
      <PreviewBar />
      <div className="preview-screen">
        <V1App />
      </div>
    </div>
    <aside className="preview-notes">
      <h2>STEARSafe v2.10.1 preview</h2>
      <p>These are the real app screens running on demo data. Nothing is sent anywhere, and no payments are taken.</p>
      <ul>
        <li>Switch between Rider and Driver at the top of the app.</li>
        <li>Rider: past trips have a Receipt (Michigan’s required trip receipt) and Rate &amp; tip. On a trip, Message your driver and Share my trip.</li>
        <li>Vehicle Sharing card: rent a car by the week, or list your own (recall check, insurance and Michigan’s car sharing terms first).</li>
        <li>
          Meet-up check (simulated):{' '}
          <button className="preview-sim" onClick={simulateDriverArrives}>Your driver arrives</button> shows the rider “Are you ready to ride STEARSafe?” in Rider mode.{' '}
          <button className="preview-sim" onClick={endSimulatedPickup}>Clear</button>{' '}
          In Driver mode, accept a job, then <button className="preview-sim" onClick={() => { if (!simulateRiderReady()) alert('Accept a job in Driver mode first.'); }}>Your rider says ready</button> to hear the driver message.
        </li>
        <li>Rider home → "Insurance for owners and renters": shows Coming soon until the agency license details are set on the server.</li>
        <li>Driver: accept a job and hands-free mode turns on by itself (green bar). It also turns on whenever the car moves in driver mode. Video, settings and editing pause until the ride is over and the car is parked; SOS always works.</li>
        <li>Tap the gold TV button (or the T.E.A.R.S. Channel card) to watch T.E.A.R.S. Channel or play TEA Radio. Drivers can watch while parked and waiting; video locks during a ride or while moving, and only radio plays. The video here is a short sample clip.</li>
        <li>Driver: tap Go online to see open jobs, accept one, then move it to Arrived, Started and Completed.</li>
        <li>Driver: the voice safety check, tax summary and Get paid cards sit below the job list.</li>
        <li>Settings → My vehicles shows the Guard module, the lock and partner access.</li>
        <li>Settings → Franchise territory shows the operator dashboard.</li>
        <li>Use "Show welcome screen" to see the sign-in page with the Detroit billboard.</li>
      </ul>
      <p className="muted">Icons are simplified in the preview. Microphone, Bluetooth and payments work only in the installed app.</p>
    </aside>
  </div>
);

createRoot(document.getElementById('root')!).render(<Shell />);
