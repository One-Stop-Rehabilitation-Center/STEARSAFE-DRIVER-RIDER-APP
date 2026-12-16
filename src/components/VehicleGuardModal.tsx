import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  ShieldCheck,
  Lock,
  Unlock,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Car,
  Plus,
  History,
  Info,
} from 'lucide-react';

interface VehicleGuardModalProps {
  isOpen: boolean;
  onClose: () => void;
  speakText: (text: string) => void;
}

interface GuardVehicle {
  id: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  plate: string;
  compatibilityTier: string;
  hardwarePaired: boolean;
  lockStatus: 'unlocked' | 'stationary_lock_queued' | 'locked_parked';
  stolenReportActive: boolean;
  startLocation: { label: string; lat: number; lng: number; timestamp: string };
  lastParkedLocation: { label: string; lat: number; lng: number; timestamp: string };
  lenderEmergencyOverridesLeft: number;
}

interface PartnerConsent {
  insurerOptIn: boolean;
  lenderOptIn: boolean;
  lenderWrittenDisclosureSigned: boolean;
  policeStolenAccessOnly: boolean;
}

interface AccessAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  outcome: 'allowed' | 'blocked';
  note: string;
}

const COMPATIBILITY_MATRIX = [
  {
    brand: 'Tesla (Model 3 / Y / S / X / Cybertruck)',
    method: 'Bluetooth Digital Key & PIN to Drive',
    lockSupport: 'Yes — Stationary-Only Lock (No Extra Hardware)',
    status: 'Available via Bluetooth Key Pairing',
    badgeClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
  },
  {
    brand: 'Ford (Recent Connected Vehicles)',
    method: 'FordPass / Ford Pro Start Inhibit',
    lockSupport: 'Planned — Stationary Start Inhibit Only',
    status: 'Planned with Ford API Partnership',
    badgeClass: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
  },
  {
    brand: 'GM Vehicles with OnStar',
    method: 'OnStar Remote Ignition Block (Parked Only)',
    lockSupport: 'Planned — Blocks Restart Only Once Engine Is Off',
    status: 'Planned with GM Partnership',
    badgeClass: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
  },
  {
    brand: '39+ Vehicle Brands (2015+ Connected)',
    method: 'Smartcar Connected Vehicle API',
    lockSupport: 'Location & Door Lock/Unlock ONLY (No Engine Disable)',
    status: 'GPS & Door Status Supported',
    badgeClass: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  },
  {
    brand: 'All Other Vehicles (Gas, Hybrid, EV)',
    method: 'STEARSafe Guard BT / Guard LTE Module',
    lockSupport: 'Stationary-Only Starter Relay + Physical Emergency Override',
    status: 'Requires Professional Installation & Hardware Certification',
    badgeClass: 'text-neutral-300 bg-neutral-800 border-white/15',
  },
];

export const VehicleGuardModal: React.FC<VehicleGuardModalProps> = ({
  isOpen,
  onClose,
  speakText,
}) => {
  const [activeTab, setActiveTab] = useState<'guard' | 'consent' | 'compatibility'>('guard');
  const [vehicles, setVehicles] = useState<GuardVehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [consent, setConsent] = useState<PartnerConsent>({
    insurerOptIn: false,
    lenderOptIn: false,
    lenderWrittenDisclosureSigned: false,
    policeStolenAccessOnly: true,
  });
  const [auditLog, setAuditLog] = useState<AccessAuditEntry[]>([]);
  const [testSpeedMph, setTestSpeedMph] = useState<number>(0);
  const [testEngineOff, setTestEngineOff] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // New vehicle form
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [vin, setVin] = useState('');
  const [year, setYear] = useState('2024');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [plate, setPlate] = useState('');

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/vehicle-guard/state');
      if (!res.ok) return;
      const data = await res.json();
      setVehicles(data.vehicles || []);
      if (data.vehicles?.length && !selectedVehicleId) {
        setSelectedVehicleId(data.vehicles[0].id);
      }
      if (data.consent) setConsent(data.consent);
      setAuditLog(data.auditLog || []);
    } catch {
      // keep existing UI state if offline
    }
  }, [selectedVehicleId]);

  useEffect(() => {
    if (isOpen) {
      loadState();
    }
  }, [isOpen, loadState]);

  if (!isOpen) return null;

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];

  const handleLockAction = async (action: 'lock' | 'unlock') => {
    if (!selectedVehicle) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/vehicle-guard/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: selectedVehicle.id,
          action,
          speedMph: testSpeedMph,
          engineOff: testEngineOff,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Stationary-only safety rule blocked this request.' });
        speakText(data.error || 'Safety rule blocked lock request while vehicle is moving.');
      } else {
        setFeedback({ type: 'ok', text: data.message });
        speakText(data.message);
      }
      await loadState();
    } catch {
      setFeedback({ type: 'err', text: 'Unable to reach Vehicle Guard service.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStolen = async () => {
    if (!selectedVehicle) return;
    setLoading(true);
    setFeedback(null);
    try {
      const nextStolen = !selectedVehicle.stolenReportActive;
      const res = await fetch('/api/vehicle-guard/stolen-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: selectedVehicle.id,
          active: nextStolen,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedback({ type: 'ok', text: data.message });
        speakText(data.message);
        await loadState();
      } else {
        setFeedback({ type: 'err', text: data.error || 'Could not update stolen report.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error updating stolen report.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateConsent = async (patch: Partial<PartnerConsent>) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/vehicle-guard/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...consent, ...patch }),
      });
      const data = await res.json();
      if (res.ok) {
        setConsent(data.consent);
        setFeedback({ type: 'ok', text: data.message });
        await loadState();
      } else {
        setFeedback({ type: 'err', text: data.error || 'Could not update partner consent.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error updating consent.' });
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/vehicle-guard/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vin,
          year: Number(year),
          make,
          model,
          plate,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedback({ type: 'ok', text: `Vehicle ${make} ${model} registered to Vehicle Guard.` });
        setVin('');
        setMake('');
        setModel('');
        setPlate('');
        setShowAddForm(false);
        await loadState();
        if (data.vehicle?.id) setSelectedVehicleId(data.vehicle.id);
      } else {
        setFeedback({ type: 'err', text: data.error || 'Please check VIN, make, model, and plate.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Unable to register vehicle.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-neutral-950 border border-emerald-500/35 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-950/60 via-neutral-900 to-neutral-950 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Lock className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  STEARSafe Vehicle Guard · Stationary-Only Lock &amp; Consent Portal
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  Patent Pending (U.S. App. No. 19/767,352)
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Never stops a moving vehicle · Locks ONLY at 0 mph with engine off · Full owner access audit log
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Vehicle Guard"
            className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 pb-2 bg-neutral-900/60 border-b border-white/10 flex flex-wrap gap-2">
          {[
            { id: 'guard' as const, label: 'Vehicle Guard & 0 mph Lock' },
            { id: 'consent' as const, label: 'Owner Consent & Access Log' },
            { id: 'compatibility' as const, label: 'Compatible Vehicles' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'bg-emerald-500 text-neutral-950'
                  : 'bg-neutral-950 text-neutral-300 border border-white/10 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {feedback && (
            <div
              role="status"
              className={`p-3.5 rounded-2xl border text-xs font-medium flex items-start gap-2.5 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/40 border-red-500/40 text-red-200'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* TAB 1: GUARD & 0 MPH STATIONARY-ONLY LOCK */}
          {activeTab === 'guard' && (
            <div className="space-y-5">
              {/* Vehicle Picker + Add Vehicle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {vehicles.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVehicleId(v.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        selectedVehicle?.id === v.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-neutral-900 border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {v.year} {v.make} {v.model} ({v.plate})
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm((s) => !s)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Register Vehicle (VIN)</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleRegisterVehicle}
                  className="p-4 rounded-2xl bg-neutral-900 border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-5 gap-3"
                >
                  <input
                    required
                    value={vin}
                    onChange={(e) => setVin(e.target.value)}
                    placeholder="17-char VIN"
                    maxLength={17}
                    className="sm:col-span-2 bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="Year"
                    type="number"
                    min={1995}
                    max={2028}
                    className="bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    placeholder="Make (e.g. Tesla)"
                    className="bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Model (e.g. Model Y)"
                    className="bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    placeholder="License Plate"
                    className="sm:col-span-2 bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="sm:col-span-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-black cursor-pointer"
                  >
                    Save Vehicle to Guard Registry
                  </button>
                </form>
              )}

              {selectedVehicle && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Vehicle Details + Start/Parked GPS */}
                  <div className="lg:col-span-6 p-4 rounded-2xl bg-neutral-900/80 border border-white/10 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-2">
                          <Car className="w-4 h-4 text-cyan-400" />
                          <span>
                            {selectedVehicle.year} {selectedVehicle.make} {selectedVehicle.model}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400 mt-0.5">
                          VIN: {selectedVehicle.vin} · Plate: {selectedVehicle.plate}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${
                          selectedVehicle.lockStatus === 'unlocked'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        {selectedVehicle.lockStatus === 'unlocked'
                          ? 'UNLOCKED'
                          : 'STATIONARY LOCK QUEUED'}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 text-xs space-y-2">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-neutral-400 text-[11px]">Start Location</div>
                          <div className="text-white font-semibold">{selectedVehicle.startLocation.label}</div>
                          <div className="text-[10px] font-mono text-neutral-500">
                            {selectedVehicle.startLocation.lat.toFixed(4)}, {selectedVehicle.startLocation.lng.toFixed(4)} ·{' '}
                            {selectedVehicle.startLocation.timestamp}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-start gap-2 pt-2 border-t border-white/5">
                        <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-neutral-400 text-[11px]">Last-Parked Location</div>
                          <div className="text-white font-semibold">{selectedVehicle.lastParkedLocation.label}</div>
                          <div className="text-[10px] font-mono text-neutral-500">
                            {selectedVehicle.lastParkedLocation.lat.toFixed(4)},{' '}
                            {selectedVehicle.lastParkedLocation.lng.toFixed(4)} ·{' '}
                            {selectedVehicle.lastParkedLocation.timestamp}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-[11px] text-neutral-300 flex items-start gap-2">
                      <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-amber-300">Hardware Status:</strong>{' '}
                        {selectedVehicle.hardwarePaired
                          ? 'Paired via Bluetooth key.'
                          : 'Hardware Pairing Required for Physical Starter Lock (Tesla Bluetooth Key or Professionally Installed Guard BT/LTE Module).'}
                      </span>
                    </div>
                  </div>

                  {/* Stationary-Only Lock Safety Rule Enforcement Console */}
                  <div className="lg:col-span-6 p-4 rounded-2xl bg-neutral-900/80 border border-emerald-500/30 space-y-4">
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>Server-Enforced 0 mph Stationary-Only Lock Rule</span>
                      </div>
                      <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                        STEARSafe NEVER cuts power to a moving car. Our server rejects any lock request unless vehicle speed is <strong>0 mph</strong> AND the engine is <strong>OFF</strong>.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-1.5">
                        <label className="text-neutral-400 block font-semibold">Vehicle Speed (mph)</label>
                        <div className="flex gap-1.5">
                          {[0, 25].map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => setTestSpeedMph(spd)}
                              className={`flex-1 py-1.5 rounded-lg font-mono font-bold border cursor-pointer ${
                                testSpeedMph === spd
                                  ? spd === 0
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                    : 'bg-red-500/20 border-red-400 text-red-300'
                                  : 'bg-neutral-900 border-white/10 text-neutral-400'
                              }`}
                            >
                              {spd} mph
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-1.5">
                        <label className="text-neutral-400 block font-semibold">Ignition State</label>
                        <div className="flex gap-1.5">
                          {[
                            { val: true, label: 'Engine OFF' },
                            { val: false, label: 'Running' },
                          ].map((st) => (
                            <button
                              key={String(st.val)}
                              type="button"
                              onClick={() => setTestEngineOff(st.val)}
                              className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer ${
                                testEngineOff === st.val
                                  ? st.val
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                    : 'bg-red-500/20 border-red-400 text-red-300'
                                  : 'bg-neutral-900 border-white/10 text-neutral-400'
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleLockAction('lock')}
                        className="min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-4 h-4" />
                        <span>Queue 0 mph Lock</span>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleLockAction('unlock')}
                        className="min-h-[44px] py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white border border-white/15 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Unlock className="w-4 h-4" />
                        <span>Release Lock</span>
                      </button>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-neutral-400">
                        Stolen Vehicle Police Access:{' '}
                        <strong className={selectedVehicle.stolenReportActive ? 'text-red-400' : 'text-neutral-200'}>
                          {selectedVehicle.stolenReportActive ? 'ACTIVE (Owner Reported)' : 'BLOCKED'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleToggleStolen}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          selectedVehicle.stolenReportActive
                            ? 'bg-neutral-800 border-white/15 text-neutral-200'
                            : 'bg-red-600/20 border-red-500/40 text-red-300 hover:bg-red-600/30'
                        }`}
                      >
                        {selectedVehicle.stolenReportActive ? 'Clear Stolen Report' : 'Report Vehicle Stolen'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: OWNER-CONSENTED PARTNER SHARING & ACCESS AUDIT LOG */}
          {activeTab === 'consent' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Insurer */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
                  <div className="text-sm font-bold text-white">1. Insurance Carrier</div>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Share verified safe-driving &amp; theft-guard compliance ONLY when you opt in. Zero third-party data broker sales.
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleUpdateConsent({ insurerOptIn: !consent.insurerOptIn })}
                    className={`w-full min-h-[42px] rounded-xl text-xs font-bold border cursor-pointer ${
                      consent.insurerOptIn
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-neutral-950 border-white/10 text-neutral-300'
                    }`}
                  >
                    {consent.insurerOptIn ? 'Insurer Access: OPTED IN (Revoke)' : 'Insurer Access: OFF (Opt In)'}
                  </button>
                </div>

                {/* Auto Lender */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
                  <div className="text-sm font-bold text-white">2. Auto Lender Protections</div>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Requires written loan disclosure, <strong>48-hour advance notice</strong>, and <strong>two 24-hour emergency overrides</strong> (matching strict Nevada/California rules). Never stops a moving vehicle.
                  </p>
                  <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consent.lenderWrittenDisclosureSigned}
                      onChange={(e) =>
                        handleUpdateConsent({
                          lenderWrittenDisclosureSigned: e.target.checked,
                          lenderOptIn: e.target.checked ? consent.lenderOptIn : false,
                        })
                      }
                      className="accent-cyan-400"
                    />
                    <span>Written lender disclosure acknowledged</span>
                  </label>
                  <button
                    type="button"
                    disabled={loading || !consent.lenderWrittenDisclosureSigned}
                    onClick={() => handleUpdateConsent({ lenderOptIn: !consent.lenderOptIn })}
                    className={`w-full min-h-[42px] rounded-xl text-xs font-bold border disabled:opacity-40 cursor-pointer ${
                      consent.lenderOptIn
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-neutral-950 border-white/10 text-neutral-300'
                    }`}
                  >
                    {consent.lenderOptIn ? 'Lender Consent: ACTIVE (Revoke)' : 'Lender Consent: OFF'}
                  </button>
                </div>

                {/* City / Law Enforcement */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
                  <div className="text-sm font-bold text-white">3. City &amp; Police Access</div>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Strictly locked by default. Police receive last-parked location ONLY when YOU file a stolen vehicle report or present a verified court order.
                  </p>
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-emerald-500/30 text-xs text-emerald-300 font-semibold flex items-center gap-2">
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>Zero-Warrantless Access Enforced</span>
                  </div>
                </div>
              </div>

              {/* Owner Access Audit Log */}
              <div className="bg-neutral-900/70 border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <History className="w-4 h-4 text-cyan-400" />
                    <span>Owner Access &amp; Safety Rule Audit Log</span>
                  </div>
                  <span className="text-[11px] font-mono text-neutral-400">{auditLog.length} Logged Events</span>
                </div>
                <div className="divide-y divide-white/5 max-h-60 overflow-y-auto">
                  {auditLog.map((entry) => (
                    <div key={entry.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div>
                        <span className="font-bold text-white">{entry.actor}</span>{' '}
                        <span className="text-neutral-400">· {entry.action}</span>
                        <div className="text-[11px] text-neutral-400">{entry.note}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                            entry.outcome === 'allowed'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          {entry.outcome}
                        </span>
                        <span className="text-[10px] font-mono text-neutral-500">
                          {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FACT-CHECKED COMPATIBLE VEHICLES */}
          {activeTab === 'compatibility' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/30 text-xs text-neutral-300 leading-relaxed">
                <strong className="text-cyan-300">Honest Compatibility Guarantee:</strong> We list only real, verified vehicle capabilities—never exaggerated CarPlay or unverified automaker claims. Physical starter locks require either Tesla Bluetooth Key pairing, an official automaker partnership, or a professionally installed STEARSafe Guard module.
              </div>
              <div className="space-y-2.5">
                {COMPATIBILITY_MATRIX.map((row) => (
                  <div
                    key={row.brand}
                    className="p-4 rounded-2xl bg-neutral-900 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-white">{row.brand}</div>
                      <div className="text-xs text-cyan-300 font-semibold">{row.method}</div>
                      <div className="text-xs text-neutral-400">{row.lockSupport}</div>
                    </div>
                    <span className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border shrink-0 self-start md:self-center ${row.badgeClass}`}>
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
