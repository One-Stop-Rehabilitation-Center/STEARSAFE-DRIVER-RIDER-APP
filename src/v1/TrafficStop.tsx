// Traffic-stop help for drivers: calm, hands-visible steps, and the STEARSafe driver QR an officer can scan to see
// that the driver is verified (same signed code as the window sign). Nothing is recorded by STEARSafe.
import React, { useEffect } from 'react';
import { ArrowLeft, QrCode } from 'lucide-react';

export const TrafficStopScreen: React.FC<{ onBack: () => void; onShowQr: () => void; speak: (t: string) => void }> = ({ onBack, onShowQr, speak }) => {
  useEffect(() => {
    speak('Traffic stop. Pull over safely, turn off the engine, turn on your interior light if it is dark, and keep your hands on the steering wheel. Tell the officer before you reach for anything.');
  }, [speak]);
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-2xl font-black">Traffic stop</h2>
      <ol className="space-y-3 text-lg">
        <li><strong>1.</strong> Pull over safely, engine off, interior light on if it's dark.</li>
        <li><strong>2.</strong> Hands on the steering wheel. Ask your passenger to keep their hands visible too.</li>
        <li><strong>3.</strong> Tell the officer you drive for STEARSafe and say where your license, registration and insurance are <em>before</em> you reach for them.</li>
        <li><strong>4.</strong> If the officer asks, show your STEARSafe driver code. It proves you're a verified STEARSafe driver.</li>
        <li><strong>5.</strong> Stay calm and polite. If you feel unsafe, you can ask for a supervisor; report problems to STEARSafe afterwards.</li>
      </ol>
      <button onClick={onShowQr} className="w-full min-h-[56px] rounded-xl bg-cyan-500 text-neutral-950 text-lg font-black flex items-center justify-center gap-2"><QrCode className="w-6 h-6" /> Show my STEARSafe driver code</button>
      <p className="text-xs text-neutral-400">Michigan law requires you to show your license, registration and proof of insurance when asked. This screen is guidance, not legal advice.</p>
    </div>
  );
};
