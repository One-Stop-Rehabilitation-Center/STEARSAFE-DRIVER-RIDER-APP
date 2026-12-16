import React from 'react';
import { Shield } from 'lucide-react';
import { resolveDriverPublicIdentity } from '../utils/driverPrivacyIdentity';

interface DriverSafetyBadgeProps {
  driverName: string;
  stateCode?: string;
  zipLast3?: string;
  showPrivacyHint?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const DriverSafetyBadge: React.FC<DriverSafetyBadgeProps> = ({
  driverName,
  stateCode = 'MI',
  zipLast3 = '201',
  showPrivacyHint = false,
  size = 'sm',
  className = '',
}) => {
  const identity = resolveDriverPublicIdentity(driverName, stateCode, zipLast3);
  const isMd = size === 'md';

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <span
        className={`font-bold text-white tracking-tight ${isMd ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'}`}
        title="Driver privacy active: First Name + Last Initial only (T.E.A.R.S.afe Safety Standard)"
      >
        {identity.publicName}
      </span>

      <span
        className={`inline-flex items-center gap-1.5 rounded-md border font-mono font-bold uppercase tracking-wider ${identity.badgeClass} ${
          isMd ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
        }`}
        title={`Local State & Last-3 ZIP Safety Code: ${identity.colorName} ${identity.zoneCode} (Full last name & street address hidden)`}
      >
        <span
          className={`inline-block rounded-sm shrink-0 ${identity.dotClass} ${
            isMd ? 'w-2.5 h-2.5' : 'w-2 h-2'
          }`}
        />
        <span>{identity.colorName}</span>
        <span className="opacity-60">·</span>
        <span>{identity.zoneCode}</span>
      </span>

      {showPrivacyHint && (
        <span className="inline-flex items-center gap-1 text-[10px] text-neutral-400">
          <Shield className="w-3 h-3 text-emerald-400 shrink-0" />
          <span>First + Last Initial &amp; State/ZIP-3 Code only</span>
        </span>
      )}
    </span>
  );
};
