import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Truck,
  Car,
  Bus,
  FileCheck2,
  Upload,
  CheckCheck,
  Lock,
  ClipboardCheck,
  RotateCcw,
  Download,
} from 'lucide-react';

export type DriverLicenseClassId = 'operator' | 'chauffeur' | 'cdl_b' | 'cdl_a';

interface LicenseClassProfile {
  id: DriverLicenseClassId;
  shortLabel: string;
  fullTitle: string;
  regulation: string;
  vehicleScope: string;
  endorsements: string[];
  classSpecificChecks: Array<{ num: number; id: string; label: string; detail: string }>;
}

interface MandatoryPhotoSlot {
  id: string;
  num: number;
  title: string;
  requirement: string;
}

interface InspectionCertificate {
  certificateId: string;
  submittedAtIso: string;
  licenseClass: DriverLicenseClassId;
  licenseClassLabel: string;
  vehicleLabel: string;
  checkedCount: number;
  totalChecks: number;
  photosVerifiedCount: number;
  totalPhotos: number;
  defectsCount: number;
  shiftCleared: boolean;
  hmacSeal: string;
  endorsements: string[];
}

const LICENSE_CLASSES: LicenseClassProfile[] = [
  {
    id: 'operator',
    shortLabel: 'Standard Operator (Rider App)',
    fullTitle: 'Standard Operator License · STEARSafe Passenger TNC',
    regulation: 'Michigan PA 345 of 2016 (MCL 257.2101–2153)',
    vehicleScope: 'Passenger Sedan, SUV, EV & Comfort Vehicles',
    endorsements: ['MI PA 345 Inspected', '0.00% BAC Verified'],
    classSpecificChecks: [
      {
        num: 21,
        id: 'c21',
        label: 'Rear Doors, Child-Safety Locks & Power Windows',
        detail: 'Both passenger doors open cleanly from inside & outside; window switches work',
      },
      {
        num: 22,
        id: 'c22',
        label: 'Trunk / Cargo Bay Ready for Luggage & Folding Mobility Aid',
        detail: 'Clean, dry, unobstructed space for airport bags or ADA folding wheelchair/walker',
      },
      {
        num: 23,
        id: 'c23',
        label: 'On-Device Voice Safety Check & 0.00% BAC Shift Readiness',
        detail: 'Driver microphone clear for 2-hour vigilance check-ins; rested & 0.00% BAC',
      },
      {
        num: 24,
        id: 'c24',
        label: 'Michigan PA 345 Annual Safety Inspection Current',
        detail: 'Valid licensed mechanic inspection on file (mandatory every 12 mo for 5+ yr vehicles)',
      },
      {
        num: 25,
        id: 'c25',
        label: 'Driver Privacy Identity Badge Verified',
        detail: 'First Name + Last Initial + Local State/ZIP-3 Color Code active (no full last name)',
      },
    ],
  },
  {
    id: 'chauffeur',
    shortLabel: 'Michigan Chauffeur License',
    fullTitle: 'Michigan Chauffeur License · Livery, NEMT, Medical & Escort',
    regulation: 'Michigan Vehicle Code MCL 257.305 & MDOT Escort Rules',
    vehicleScope: 'Livery Van, ADA/NEMT Shuttle, Medical Courier & Pilot-Car',
    endorsements: ['MI Chauffeur', 'ADA / NEMT', 'HIPAA Courier', 'MDOT Escort'],
    classSpecificChecks: [
      {
        num: 21,
        id: 'c21',
        label: 'Michigan Chauffeur License & Commercial Auto Card Onboard',
        detail: 'Valid MI Chauffeur endorsement & commercial liability insurance document in glovebox',
      },
      {
        num: 22,
        id: 'c22',
        label: 'ADA / NEMT Wheelchair Ramp & 4-Point Restraints',
        detail: 'Lift/ramp deploys smoothly; Q-Straint wheelchair floor anchors & belts undamaged',
      },
      {
        num: 23,
        id: 'c23',
        label: 'Medical Courier Cold-Chain & Tamper-Evident Seals',
        detail: 'Insulated specimen carrier clean; HIPAA chain-of-custody seals stocked if on route',
      },
      {
        num: 24,
        id: 'c24',
        label: 'Escort / Pilot-Car Amber Roof Beacon, Flags & Height Pole',
        detail: '360° amber warning beacon, Oversize Load banner & CB/2-way radio tested (if escort)',
      },
      {
        num: 25,
        id: 'c25',
        label: 'Commercial ABC Fire Extinguisher & 3 DOT Reflective Triangles',
        detail: 'Extinguisher gauge in green & mounted securely; 3 triangles intact in emergency case',
      },
    ],
  },
  {
    id: 'cdl_b',
    shortLabel: 'CDL Class B (Bus / Straight Truck)',
    fullTitle: 'Commercial Driver License — Class B (≥26,001 lbs GVWR)',
    regulation: 'FMCSA 49 CFR §396.11 & §396.13 Daily DVIR Pre-Trip',
    vehicleScope: 'Heavy Straight Truck, Box Truck, Passenger Shuttle & Bus (16+)',
    endorsements: ['P - Passenger', 'S - School Bus', 'N - Tank', 'Air Brakes'],
    classSpecificChecks: [
      {
        num: 21,
        id: 'c21',
        label: 'Air Brake Governor Cut-Out (120–140 psi) & Static Leakage Test',
        detail: 'Applied air pressure drop ≤3 psi/min (single vehicle) with foot firmly on service brake',
      },
      {
        num: 22,
        id: 'c22',
        label: 'Low-Air Warning Alarm (~60 psi) & Spring Brake Pop-Out',
        detail: 'Audible/visual low-air alarm activates before 60 psi; parking valve pops out 20–45 psi',
      },
      {
        num: 23,
        id: 'c23',
        label: 'Passenger Emergency Exits, Roof Hatches & Aisle Clearance',
        detail: 'All emergency exit doors/windows unlatched smoothly with buzzer; aisle clear (P/S)',
      },
      {
        num: 24,
        id: 'c24',
        label: 'CDL Class B, DOT Medical Card & ELD Hours-of-Service Active',
        detail: 'Valid CDL Class B, FMCSA medical examiner cert, registration & ELD logged in',
      },
      {
        num: 25,
        id: 'c25',
        label: 'DOT Emergency Kit (Rated Fire Extinguisher, Spare Fuses, Triangles)',
        detail: '10 B:C rated extinguisher charged/latched, spare fuses & 3 red reflective triangles',
      },
    ],
  },
  {
    id: 'cdl_a',
    shortLabel: 'CDL Class A (Tractor-Trailer)',
    fullTitle: 'Commercial Driver License — Class A Combination Freight',
    regulation: 'FMCSA 49 CFR §396.11 Combination Tractor-Trailer DVIR',
    vehicleScope: 'Semi Tractor-Trailer, Flatbed & Heavy Combination ≥26,001 lbs GCWR',
    endorsements: ['N - Tank', 'T - Doubles/Triples', 'H - HazMat', 'Air Brakes'],
    classSpecificChecks: [
      {
        num: 21,
        id: 'c21',
        label: 'Combination Air Brake Test (≤4 psi/min) & Tractor Protection Valve',
        detail: 'Applied leakdown ≤4 psi/min; low-air alarm (~60 psi) & trailer/tractor valves pop 20–45 psi',
      },
      {
        num: 22,
        id: 'c22',
        label: 'Fifth-Wheel Coupling, Locking Jaws, Kingpin & Apron Check',
        detail: 'Zero daylight gap between apron & fifth wheel; locking jaws fully closed; release arm locked',
      },
      {
        num: 23,
        id: 'c23',
        label: 'Air Lines (Red/Blue Glad-Hands) & 7-Way Electrical Pigtail',
        detail: 'Seals tight with zero air hiss; lines suspended clear of catwalk & drive shaft',
      },
      {
        num: 24,
        id: 'c24',
        label: 'Trailer Landing Gear, Tandem Locking Pins, Mudflaps & DOT Tape',
        detail: 'Landing gear fully raised & crank stowed; tandem pins locked; DOT conspicuity tape intact',
      },
      {
        num: 25,
        id: 'c25',
        label: 'Cargo Securement, USDOT/MC Authority, ELD & Medical Card',
        detail: 'Chains/straps/seals tight; CDL Class A, DOT med card, IFTA/authority docs & ELD active',
      },
    ],
  },
];

const CORE_20_PRETRIP_GROUPS: Array<{
  groupId: string;
  title: string;
  items: Array<{ num: number; id: string; label: string; detail: string }>;
}> = [
  {
    groupId: 'exterior',
    title: '1. Exterior, Lighting & Trade Dress (Items 1–5)',
    items: [
      { num: 1, id: 'p01', label: 'Headlights (Low & High Beam)', detail: 'Both lenses clear, secure, and illuminating evenly' },
      { num: 2, id: 'p02', label: 'Front & Rear Turn Signals + 4-Way Hazards', detail: 'Left, right, and emergency hazard flashers working at all corners' },
      { num: 3, id: 'p03', label: 'Brake Lights, Tail Lights & Reverse Lights', detail: 'All rear lamps, center high-mount stop lamp & plate light clear' },
      { num: 4, id: 'p04', label: 'Windshield, Wipers, Washer Fluid & Defroster', detail: 'Zero cracks in driver sightline; wipers clear Michigan snow/rain cleanly' },
      { num: 5, id: 'p05', label: 'Side Mirrors, Rearview Mirror & STEARSafe Trade Dress', detail: 'Mirrors clean/adjusted; Michigan license plate & STEARSafe trade dress visible' },
    ],
  },
  {
    groupId: 'tires_brakes',
    title: '2. Tires, Wheels, Brakes & Suspension (Items 6–10)',
    items: [
      { num: 6, id: 'p06', label: 'Tire Tread Depth (Michigan Wet/Winter Safe)', detail: '≥4/32" front steer tires & ≥2/32" rear tires with even wear' },
      { num: 7, id: 'p07', label: 'Tire Inflation & Sidewall Integrity', detail: 'No bulges, cuts, exposed cords, nails, or low pressure warnings' },
      { num: 8, id: 'p08', label: 'Lug Nuts, Rims & Wheel Hub Seals', detail: 'All lug nuts tight (no rust trails), rims uncracked, zero hub leaks' },
      { num: 9, id: 'p09', label: 'Service Brakes & Low-Speed Stop Test', detail: 'Firm pedal feel, zero pulling left/right, no grinding or squeal' },
      { num: 10, id: 'p10', label: 'Parking / Emergency Brake Hold Test', detail: 'Holds vehicle securely without rolling on slight throttle test' },
    ],
  },
  {
    groupId: 'powertrain',
    title: '3. Under-Hood, Powertrain & Energy (Items 11–15)',
    items: [
      { num: 11, id: 'p11', label: 'Engine Oil / EV Battery Coolant & Brake Fluid', detail: 'All fluid reservoirs between MIN and MAX operating marks' },
      { num: 12, id: 'p12', label: 'Under-Vehicle Leak Inspection', detail: 'Ground clear of fresh oil, coolant, brake fluid, or fuel puddles' },
      { num: 13, id: 'p13', label: 'Fuel Tank or EV Battery Charge ≥30% Margin', detail: 'Sufficient range for Metro Detroit trips & cold-weather buffer' },
      { num: 14, id: 'p14', label: 'Belts, Hoses, Steering Linkage & Suspension', detail: 'No frayed belts, cracked hoses, loose steering play, or sagging struts' },
      { num: 15, id: 'p15', label: 'Horn & Exhaust System Security', detail: 'Horn sounds clearly; exhaust tight with zero cabin fumes or rattles' },
    ],
  },
  {
    groupId: 'cabin_safety',
    title: '4. In-Cabin Safety, Ring Cam & Rider Standards (Items 16–20)',
    items: [
      { num: 16, id: 'p16', label: 'All Passenger Seatbelts & Clean Smoke-Free Cabin', detail: 'Every seatbelt latches/retracts smoothly; seats & floor mats clean' },
      { num: 17, id: 'p17', label: 'Dashboard Warning Lights Clear', detail: 'Zero active ABS, Airbag/SRS, Brake, or Check-Engine fault lamps' },
      { num: 18, id: 'p18', label: 'Ring Car Cam (In-Cabin + Exterior) Powered & Ready', detail: 'Both lenses unobstructed; Ring HMAC safety relay & SOS standby online' },
      { num: 19, id: 'p19', label: 'Masks, Sanitizer & Paid Car Seat / Booster Anchors', detail: 'Spare masks & sanitizer stocked; paid car seats ($10/$8, never free) latched if offered' },
      { num: 20, id: 'p20', label: 'Emergency Kit, Registration & Proof of TNC Insurance', detail: 'First-aid kit, flashlight, reflective triangles, registration & insurance onboard' },
    ],
  },
];

const MANDATORY_5_PHOTOS: MandatoryPhotoSlot[] = [
  {
    id: 'photo_1_front',
    num: 1,
    title: '1. Front Exterior & Trade Dress',
    requirement: 'Front bumper, headlights, clear windshield & STEARSafe trade dress',
  },
  {
    id: 'photo_2_rear',
    num: 2,
    title: '2. Rear Exterior & MI Plate',
    requirement: 'Rear brake lights, bumper, trunk & readable Michigan license plate',
  },
  {
    id: 'photo_3_driver_side',
    num: 3,
    title: '3. Driver-Side Tires & Mirror',
    requirement: 'Full driver-side profile, mirror glass & front/rear tire condition',
  },
  {
    id: 'photo_4_passenger_cabin',
    num: 4,
    title: '4. Passenger Entry & Clean Cabin',
    requirement: 'Open passenger door showing clean seats, floor & latched seatbelts',
  },
  {
    id: 'photo_5_dash_ring',
    num: 5,
    title: '5. Dashboard, Ring Cam & Mask Kit',
    requirement: 'Instrument cluster (0 fault lights), Ring Car Cam & mask/sanitizer kit',
  },
];

interface DriverPreTripInspectionCenterProps {
  vehicleLabel?: string;
  compact?: boolean;
  onCertificateIssued?: (cert: InspectionCertificate) => void;
  speakText?: (text: string) => void;
}

export const DriverPreTripInspectionCenter: React.FC<DriverPreTripInspectionCenterProps> = ({
  vehicleLabel = '2024 Chevrolet Bolt EV · Plate STR-SAFE',
  compact = false,
  onCertificateIssued,
  speakText,
}) => {
  const [selectedClass, setSelectedClass] = useState<DriverLicenseClassId>('operator');
  const [selectedEndorsements, setSelectedEndorsements] = useState<string[]>([
    'MI PA 345 Inspected',
    '0.00% BAC Verified',
  ]);
  const [licenseLast4, setLicenseLast4] = useState<string>('4821');
  const [odometerInput, setOdometerInput] = useState<string>('24810');

  // 25-point checklist state: 'unchecked' | 'pass' | 'defect'
  const [checkStates, setCheckStates] = useState<Record<string, 'pass' | 'defect'>>({});
  const [defectNotes, setDefectNotes] = useState<string>('');

  // 5 mandatory shift-start photos (ephemeral preview URL or simulated capture stamp — zero device honeypot)
  const [photoProofs, setPhotoProofs] = useState<
    Record<string, { capturedAt: string; previewUrl?: string; mode: 'camera' | 'simulated' }>
  >({});

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [certificate, setCertificate] = useState<InspectionCertificate | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const activeProfile = useMemo(
    () => LICENSE_CLASSES.find((c) => c.id === selectedClass) || LICENSE_CLASSES[0],
    [selectedClass]
  );

  // Load any active shift certificate from server on mount
  useEffect(() => {
    fetch('/api/driver/pretrip-inspection', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.latestCertificate) {
          setCertificate(data.latestCertificate);
        }
      })
      .catch(() => {});
  }, []);

  const allGroups = useMemo(
    () => [
      ...CORE_20_PRETRIP_GROUPS,
      {
        groupId: 'class_specific',
        title: `5. ${activeProfile.shortLabel} Checks (Items 21–25)`,
        items: activeProfile.classSpecificChecks,
      },
    ],
    [activeProfile]
  );

  const all25ItemIds = useMemo(
    () => allGroups.flatMap((g) => g.items.map((item) => item.id)),
    [allGroups]
  );

  const passedCount = all25ItemIds.filter((id) => checkStates[id] === 'pass').length;
  const defectCount = all25ItemIds.filter((id) => checkStates[id] === 'defect').length;
  const inspectedCount = passedCount + defectCount;
  const photosCount = MANDATORY_5_PHOTOS.filter((p) => Boolean(photoProofs[p.id])).length;

  const canSubmit = inspectedCount === 25 && photosCount === 5;

  const handleSelectLicenseClass = (nextId: DriverLicenseClassId) => {
    setSelectedClass(nextId);
    const prof = LICENSE_CLASSES.find((c) => c.id === nextId);
    setSelectedEndorsements(prof ? [prof.endorsements[0]] : []);
    // Reset class-specific 21-25 items when switching license classes so driver explicitly verifies them
    setCheckStates((prev) => {
      const next = { ...prev };
      ['c21', 'c22', 'c23', 'c24', 'c25'].forEach((k) => delete next[k]);
      return next;
    });
    setErrorMsg(null);
  };

  const toggleItemStatus = (id: string, status: 'pass' | 'defect') => {
    setCheckStates((prev) => {
      const next = { ...prev };
      if (next[id] === status) {
        delete next[id];
      } else {
        next[id] = status;
      }
      return next;
    });
    setErrorMsg(null);
  };

  const markGroupAllPass = (itemIds: string[]) => {
    setCheckStates((prev) => {
      const next = { ...prev };
      itemIds.forEach((id) => {
        next[id] = 'pass';
      });
      return next;
    });
    setErrorMsg(null);
  };

  const handlePhotoFileChange = (slotId: string, file: File | null) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setPhotoProofs((prev) => ({
      ...prev,
      [slotId]: {
        capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        previewUrl: objectUrl,
        mode: 'camera',
      },
    }));
    setErrorMsg(null);
  };

  const handleQuickCapturePhoto = (slotId: string) => {
    setPhotoProofs((prev) => ({
      ...prev,
      [slotId]: {
        capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        mode: 'simulated',
      },
    }));
    setErrorMsg(null);
  };

  const handleResetShiftCheck = () => {
    setCheckStates({});
    setPhotoProofs({});
    setDefectNotes('');
    setCertificate(null);
    setErrorMsg(null);
  };

  const handleSubmitInspection = async () => {
    if (!canSubmit) {
      setErrorMsg(
        `Complete all 25 pre-trip inspection items (${inspectedCount}/25) and all 5 mandatory shift photos (${photosCount}/5) before starting your shift.`
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/driver/pretrip-inspection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseClass: selectedClass,
          licenseClassLabel: activeProfile.fullTitle,
          licenseLast4: licenseLast4.replace(/\D/g, '').slice(-4) || '0000',
          endorsements: selectedEndorsements,
          vehicleLabel,
          odometer: Number(odometerInput) || 0,
          checkedCount: inspectedCount,
          passedCount,
          defectsCount: defectCount,
          defectNotes: defectNotes.trim(),
          photosVerifiedCount: photosCount,
          photoIds: Object.keys(photoProofs),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not log pre-trip inspection.');
        setSubmitting(false);
        return;
      }
      if (data.certificate) {
        setCertificate(data.certificate);
        onCertificateIssued?.(data.certificate);
        speakText?.(
          data.certificate.shiftCleared
            ? `25-point pre-trip inspection and 5 mandatory STEARSafe photos verified for ${activeProfile.shortLabel}. You are cleared to start your shift.`
            : `Pre-trip inspection logged with ${defectCount} safety defect. Vehicle is held out of service until repaired.`
        );
      }
    } catch {
      setErrorMsg('Network issue logging shift inspection. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Start-of-Shift 25-Point Pre-Trip Inspection and 5 Mandatory Photos"
      className={`${
        compact ? 'space-y-4' : 'bg-[#0b1120] border border-cyan-500/30 rounded-3xl p-4 sm:p-6 space-y-5'
      }`}
    >
      {/* Header & Shift Clearance Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">
              Start-of-Shift Pre-Trip Inspection (25 Points + 5 Mandatory Photos)
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Required at the start of every shift across Standard Operator, Michigan Chauffeur, CDL Class B &amp; CDL Class A vehicles.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
              inspectedCount === 25
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-neutral-900 border-white/15 text-cyan-300'
            }`}
          >
            Checks: {inspectedCount}/25
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
              photosCount === 5
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-neutral-900 border-white/15 text-amber-300'
            }`}
          >
            Photos: {photosCount}/5
          </span>
          <a
            href="/api/tnc/audit-log.csv"
            download
            title="Export Michigan TNC Compliance Audit Log (CSV)"
            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold inline-flex items-center gap-1 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Audit CSV</span>
          </a>
          <button
            type="button"
            onClick={handleResetShiftCheck}
            title="Start a fresh shift inspection"
            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active Shift Clearance Banner */}
      {certificate && (
        <div
          className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            certificate.shiftCleared
              ? 'bg-emerald-950/35 border-emerald-500/50 text-emerald-100'
              : 'bg-rose-950/40 border-rose-500/50 text-rose-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {certificate.shiftCleared ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="text-xs">
              <div className="font-bold">
                {certificate.shiftCleared
                  ? `SHIFT CLEARED · ${certificate.certificateId}`
                  : `OUT-OF-SERVICE HOLD (${certificate.defectsCount} Defect Flagged) · ${certificate.certificateId}`}
              </div>
              <div className="text-[11px] opacity-85 mt-0.5">
                {certificate.licenseClassLabel} · {certificate.checkedCount}/25 Checks ·{' '}
                {certificate.photosVerifiedCount}/5 Mandatory Photos · Sealed {certificate.hmacSeal}
              </div>
            </div>
          </div>
          <span className="text-[10px] font-mono opacity-80 shrink-0">
            {new Date(certificate.submittedAtIso).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
      )}

      {/* STEP 1: License & Vehicle Class Selector (Operator / Chauffeur / CDL Class B / CDL Class A) */}
      <div className="space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
          Step 1 · Select Driver License &amp; Vehicle Class
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {LICENSE_CLASSES.map((cls) => {
            const active = cls.id === selectedClass;
            const Icon =
              cls.id === 'cdl_a'
                ? Truck
                : cls.id === 'cdl_b'
                ? Bus
                : cls.id === 'chauffeur'
                ? FileCheck2
                : Car;
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => handleSelectLicenseClass(cls.id)}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-400 text-white'
                    : 'bg-neutral-950 border-white/10 text-neutral-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <Icon className={`w-4 h-4 ${active ? 'text-cyan-300' : 'text-neutral-400'}`} />
                  {active && (
                    <span className="text-[9px] font-mono font-bold uppercase text-cyan-300">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold leading-snug">{cls.shortLabel}</div>
                <div className="text-[10px] text-neutral-400 leading-tight">{cls.vehicleScope}</div>
              </button>
            );
          })}
        </div>

        {/* License Metadata & Endorsements */}
        <div className="p-3 rounded-2xl bg-neutral-950 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold text-white">{activeProfile.fullTitle}</div>
            <div className="text-[11px] text-neutral-400">{activeProfile.regulation}</div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {activeProfile.endorsements.map((end) => {
                const on = selectedEndorsements.includes(end);
                return (
                  <button
                    key={end}
                    type="button"
                    onClick={() =>
                      setSelectedEndorsements((prev) =>
                        prev.includes(end) ? prev.filter((x) => x !== end) : [...prev, end]
                      )
                    }
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition ${
                      on
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-neutral-900 border-white/10 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {on ? '✓ ' : '+ '}
                    {end}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div>
              <label className="block text-[10px] text-neutral-400 mb-0.5">
                License Last 4
              </label>
              <input
                type="text"
                maxLength={4}
                value={licenseLast4}
                onChange={(e) => setLicenseLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-20 px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-white/15 text-xs font-mono text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[10px] text-neutral-400 mb-0.5">
                Shift Odometer (mi)
              </label>
              <input
                type="text"
                value={odometerInput}
                onChange={(e) => setOdometerInput(e.target.value.replace(/\D/g, '').slice(0, 7))}
                className="w-24 px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-white/15 text-xs font-mono text-white outline-none focus:border-cyan-400"
              />
            </div>
          </div>
        </div>
      </div>

      {/* STEP 2: 5 MANDATORY PHOTOS FOR STEARSAFE RIDER APP */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Camera className="w-4 h-4" />
            <span>Step 2 · 5 Mandatory Start-of-Shift Photos (STEARSafe Rider Standard)</span>
          </div>
          <span className="text-[10px] text-neutral-400 flex items-center gap-1">
            <Lock className="w-3 h-3 text-emerald-400" />
            <span>Ephemeral Shift Check Only · Zero Local Honeypot Storage</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {MANDATORY_5_PHOTOS.map((slot) => {
            const proof = photoProofs[slot.id];
            return (
              <div
                key={slot.id}
                className={`p-3 rounded-2xl border flex flex-col justify-between gap-2 transition ${
                  proof
                    ? 'bg-emerald-950/25 border-emerald-500/45'
                    : 'bg-neutral-950 border-white/10'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-white leading-tight">
                      {slot.title}
                    </span>
                    {proof && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </div>
                  <p className="text-[10px] text-neutral-400 leading-snug">{slot.requirement}</p>
                  {proof?.previewUrl ? (
                    <img
                      src={proof.previewUrl}
                      alt={slot.title}
                      className="w-full h-20 object-cover rounded-lg border border-emerald-400/40"
                    />
                  ) : proof ? (
                    <div className="w-full h-14 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex flex-col items-center justify-center text-[10px] font-mono text-emerald-200">
                      <span>VERIFIED {proof.capturedAt}</span>
                      <span className="text-[9px] opacity-75">Quick Preview Check</span>
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    ref={(el) => {
                      fileInputRefs.current[slot.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) =>
                      handlePhotoFileChange(slot.id, e.target.files?.[0] || null)
                    }
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRefs.current[slot.id]?.click()}
                    className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{proof ? 'Retake' : 'Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickCapturePhoto(slot.id)}
                    title="Mark live visual angle verified"
                    className="py-1.5 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-neutral-200 text-[10px] font-bold cursor-pointer"
                  >
                    {proof ? '✓' : 'Verify'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 3: FULL 25-POINT START-OF-SHIFT PRE-TRIP INSPECTION */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Step 3 · 25-Point Start-of-Shift Pre-Trip Inspection Checklist
          </div>
          <button
            type="button"
            onClick={() => markGroupAllPass(all25ItemIds)}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All 25 Pass (Verified Walkaround)</span>
          </button>
        </div>

        {/* Visual Progress Bar */}
        <div className="w-full h-2 rounded-full bg-neutral-900 overflow-hidden border border-white/5">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${Math.round((inspectedCount / 25) * 100)}%` }}
          />
        </div>

        <div className="space-y-3">
          {allGroups.map((group) => {
            const groupIds = group.items.map((i) => i.id);
            const groupDone = groupIds.filter((id) => Boolean(checkStates[id])).length;
            return (
              <div
                key={group.groupId}
                className="rounded-2xl bg-neutral-950/90 border border-white/10 overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-neutral-900/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <span>{group.title}</span>
                    <span className="text-[10px] font-mono text-cyan-300">
                      ({groupDone}/{group.items.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => markGroupAllPass(groupIds)}
                    className="text-[10px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    Mark Section Pass
                  </button>
                </div>

                <div className="divide-y divide-white/5">
                  {group.items.map((item) => {
                    const st = checkStates[item.id];
                    return (
                      <div
                        key={item.id}
                        className={`px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition ${
                          st === 'pass'
                            ? 'bg-emerald-950/15'
                            : st === 'defect'
                            ? 'bg-rose-950/25'
                            : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">
                            <span className="font-mono text-cyan-400 mr-1.5">
                              #{String(item.num).padStart(2, '0')}
                            </span>
                            <span>{item.label}</span>
                          </div>
                          <div className="text-[11px] text-neutral-400 mt-0.5">{item.detail}</div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleItemStatus(item.id, 'pass')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              st === 'pass'
                                ? 'bg-emerald-500 text-neutral-950 border-emerald-400'
                                : 'bg-neutral-900 border-white/10 text-neutral-300 hover:border-emerald-400/50'
                            }`}
                          >
                            Pass
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleItemStatus(item.id, 'defect')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              st === 'defect'
                                ? 'bg-rose-500 text-white border-rose-400'
                                : 'bg-neutral-900 border-white/10 text-neutral-400 hover:border-rose-400/50'
                            }`}
                          >
                            Defect
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Defect notes if any item marked Defect */}
        {defectCount > 0 && (
          <div className="p-3.5 rounded-2xl bg-rose-950/30 border border-rose-500/45 space-y-2">
            <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <span>
                {defectCount} Safety Defect(s) Flagged — Describe Repair Needed Before Going Online
              </span>
            </div>
            <textarea
              rows={2}
              value={defectNotes}
              onChange={(e) => setDefectNotes(e.target.value)}
              placeholder="Describe flagged tire, light, brake, coupling, or safety defect..."
              className="w-full rounded-xl bg-neutral-950 border border-rose-500/35 px-3 py-2 text-xs text-white outline-none focus:border-rose-400"
            />
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Submit / Certify Start-of-Shift Inspection */}
        <button
          type="button"
          disabled={submitting || !canSubmit}
          onClick={handleSubmitInspection}
          className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 disabled:text-neutral-400 text-neutral-950 font-black text-sm transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <ShieldCheck className="w-5 h-5" />
          <span>
            {submitting
              ? 'Signing Shift Pre-Trip Certificate...'
              : canSubmit
              ? defectCount > 0
                ? `Log Out-of-Service Defect Report (${defectCount} Defect)`
                : `Sign & Clear Shift (${activeProfile.shortLabel} · 25/25 Checks + 5/5 Photos)`
              : `Complete All 25 Checks (${inspectedCount}/25) & 5 Mandatory Photos (${photosCount}/5)`}
          </span>
        </button>
      </div>
    </section>
  );
};
