// The STEARSafe Detroit billboard: the brand's home-screen hero (welcome screen and top of home).
import React from 'react';

// Vite's base URL ('/' on the website, './' inside the phone app or the preview).
const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export const HomeBillboard: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <figure className={`relative overflow-hidden rounded-2xl border border-cyan-400/30 shadow-[0_0_40px_rgba(34,211,238,0.15)] ${compact ? '' : 'mb-2'}`}>
    <img
      src={`${base}billboard-home.jpg`}
      srcSet={`${base}billboard-home-sm.jpg 688w, ${base}billboard-home.jpg 1376w`}
      sizes="(max-width: 700px) 100vw, 672px"
      alt="STEARSafe billboard over a Detroit freeway at dusk: Transportation & Safety, www.stearsafe.com, on Android and iOS."
      width={1376}
      height={768}
      className="w-full h-auto block"
      loading="eager"
      decoding="async"
    />
    {!compact && (
      <figcaption className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 to-transparent text-xs text-neutral-200">
        Detroit-built. Safe rides, freight, escorts and medical courier in one app.
      </figcaption>
    )}
  </figure>
);
