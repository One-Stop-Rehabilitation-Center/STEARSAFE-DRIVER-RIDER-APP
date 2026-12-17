import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ShieldCheck,
  QrCode,
  Download,
  CheckCircle2,
  CreditCard,
  Package,
  Truck,
  Building2,
  Eye,
  FileText,
  Lock,
  AlertCircle,
  Sparkles,
  Copy,
  Check,
  Gift,
  Heart,
  Users,
  ExternalLink,
  Printer,
} from 'lucide-react';
import {
  DriverPublicIdentity,
  resolveDriverPublicIdentity,
} from '../utils/driverPrivacyIdentity';
import { DriverSafetyBadge } from './DriverSafetyBadge';
import { WindowEmblemBatchPdfPanel } from './WindowEmblemBatchPdfPanel';
import { generateWindowEmblemBatchPdf } from '../utils/windowEmblemBatchPdf';

interface QrReferralAttribution {
  attributionId: string;
  scannedAtIso: string;
  driverId: string;
  driverPublicName: string;
  zoneCode: string;
  zoneColorName: string;
  referralCode: string;
  scanType: 'new_rider_referral' | 'new_driver_referral' | 'existing_rider_favorite';
  actorPublicLabel: string;
  driverBonusUsd: number;
  riderWelcomeCreditUsd: number;
  bonusStatus: 'matched_pending_first_trip' | 'earned_paid_to_wallet' | 'favorite_driver_linked';
  preAddedFavoriteDriver: boolean;
}

interface QrReferralSummary {
  totalQrScans: number;
  newRiderReferrals: number;
  newDriverReferrals: number;
  favoritePreferredRiders: number;
  earnedBonusUsd: number;
  pendingBonusUsd: number;
}

const STATE_APPROVED_EMBLEM_SRC = '/assets/aistudio/Billboard_for_STEARSafe__eb8def0e.png';
const STATE_APPROVED_SPEC_PDF = '/assets/aistudio/STEARSafe_billboards__b072ab73.pdf';

interface BackgroundCheckPackage {
  id: 'pa345_standard' | 'pa345_commercial_cdl' | 'already_prepaid';
  label: string;
  priceUsd: number;
  turnaround: string;
  includes: string[];
}

interface EmblemKitOption {
  id: 'window_cling_2pk' | 'vinyl_weatherproof_2pk' | 'illuminated_dash_kit';
  label: string;
  priceUsd: number;
  spec: string;
}

interface DriverBackgroundEmblemOrder {
  orderId: string;
  createdAtIso: string;
  driverId: string;
  driverPublicName: string;
  stateCode: string;
  zipLast3: string;
  zoneCode: string;
  zoneColorName: string;
  zoneColorHex: string;
  vehicleLabel: string;
  vehiclePlate: string;
  backgroundPackageId: BackgroundCheckPackage['id'];
  backgroundPackageLabel: string;
  backgroundFeeUsd: number;
  emblemKitId: EmblemKitOption['id'];
  emblemKitLabel: string;
  emblemUnitPriceUsd: number;
  quantity: number;
  qrLayout: 'side_attached' | 'stacked_decal';
  fulfillmentMethod: 'ship_usps' | 'detroit_hub_pickup';
  shippingFeeUsd: number;
  deliveryDestination: string;
  totalUsd: number;
  backgroundCheckStatus: 'prepaid_checkr_queued' | 'already_active_cleared';
  emblemProductionStatus: 'queued_for_qr_imprint';
  stateApprovedEmblemAsset: string;
  qrVerificationUrl: string;
  hmacSeal: string;
  checkoutMode: 'driver_hub_prepay_demo';
}

const FALLBACK_BG_PACKAGES: BackgroundCheckPackage[] = [
  {
    id: 'pa345_standard',
    label: 'MI PA 345 Criminal + 7-Yr MVR Check (Checkr)',
    priceUsd: 39.0,
    turnaround: '24–72 hrs via Checkr · Required annually under MCL 257.2131',
    includes: [
      'Multi-state criminal & sex-offender registry screening',
      '7-year Michigan Secretary of State MVR driving history',
      'Zero-honeypot Stripe Identity match (no local ID storage)',
    ],
  },
  {
    id: 'pa345_commercial_cdl',
    label: 'Chauffeur / CDL Class A & B + FMCSA Clearinghouse',
    priceUsd: 64.0,
    turnaround: '24–72 hrs · Includes DOT medical card & CDL verification',
    includes: [
      'Full MI PA 345 criminal + 7-year commercial MVR check',
      'FMCSA Drug & Alcohol Clearinghouse compliance query',
      'Michigan Chauffeur / CDL Class A & B endorsement audit',
    ],
  },
  {
    id: 'already_prepaid',
    label: 'Background Check Already Pre-Paid (Spare Emblem Only)',
    priceUsd: 0.0,
    turnaround: 'Active annual screening on file · Emblem print only',
    includes: [
      'Links directly to your active PA 345 screening record',
      'Re-issues personalized QR window emblem for replacement or second vehicle',
    ],
  },
];

const FALLBACK_EMBLEM_KITS: EmblemKitOption[] = [
  {
    id: 'window_cling_2pk',
    label: '2-Pack State-Approved Static-Cling Window Emblems + Driver QR',
    priceUsd: 18.0,
    spec: '8.5" × 2.5" UV interior static cling (front & rear passenger glass) · removable & residue-free',
  },
  {
    id: 'vinyl_weatherproof_2pk',
    label: '2-Pack Exterior Reflective Vinyl Window Emblems + Laminated QR',
    priceUsd: 24.0,
    spec: '9.5" × 2.8" Michigan winter-grade weatherproof vinyl · high-contrast night scan QR',
  },
  {
    id: 'illuminated_dash_kit',
    label: 'Illuminated LED Window Emblem Mount + 2 QR Static Clings',
    priceUsd: 42.0,
    spec: 'USB-C low-glare backlit trade dress mount + 2 scannable passenger window QR clings',
  },
];

interface DriverBackgroundAndEmblemHubProps {
  driverId?: string;
  driverRawName?: string;
  driverState: string;
  driverZipLast3: string;
  vehicleLabel?: string;
  onSimulateRiderQrScan?: (payload: {
    driverId: string;
    referralCode: string;
    driverPublicName: string;
    zoneCode: string;
    plate: string;
  }) => void;
  speakText: (text: string) => void;
}

export const DriverBackgroundAndEmblemHub: React.FC<DriverBackgroundAndEmblemHubProps> = ({
  driverId = 'DRV-104',
  driverRawName = 'Jeanell Land',
  driverState,
  driverZipLast3,
  vehicleLabel = '2024 Chevrolet Bolt EV',
  onSimulateRiderQrScan,
  speakText,
}) => {
  const identity: DriverPublicIdentity = useMemo(
    () => resolveDriverPublicIdentity(driverRawName, driverState, driverZipLast3),
    [driverRawName, driverState, driverZipLast3]
  );

  const [bgPackages, setBgPackages] = useState<BackgroundCheckPackage[]>(FALLBACK_BG_PACKAGES);
  const [emblemKits, setEmblemKits] = useState<EmblemKitOption[]>(FALLBACK_EMBLEM_KITS);

  const [selectedBgId, setSelectedBgId] =
    useState<BackgroundCheckPackage['id']>('pa345_standard');
  const [selectedKitId, setSelectedKitId] =
    useState<EmblemKitOption['id']>('window_cling_2pk');
  const [quantity, setQuantity] = useState<number>(1);
  const [qrLayout, setQrLayout] = useState<'side_attached' | 'stacked_decal'>('side_attached');
  const [vehiclePlate, setVehiclePlate] = useState<string>('STR-SAFE');
  const [fulfillmentMethod, setFulfillmentMethod] =
    useState<'ship_usps' | 'detroit_hub_pickup'>('ship_usps');
  const [deliveryDestination, setDeliveryDestination] = useState<string>('Detroit, MI (Hub / Mailing City)');
  const [consentPa345, setConsentPa345] = useState<boolean>(true);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showRiderScanPreview, setShowRiderScanPreview] = useState<boolean>(false);
  const [isDownloadingPng, setIsDownloadingPng] = useState<boolean>(false);
  const [isDownloadingQuickPdf, setIsDownloadingQuickPdf] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<string>('not_prepaid');
  const [orders, setOrders] = useState<DriverBackgroundEmblemOrder[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [referralSummary, setReferralSummary] = useState<QrReferralSummary>({
    totalQrScans: 3,
    newRiderReferrals: 1,
    newDriverReferrals: 1,
    favoritePreferredRiders: 2,
    earnedBonusUsd: 15,
    pendingBonusUsd: 100,
  });
  const [referralAttributions, setReferralAttributions] = useState<QrReferralAttribution[]>([]);
  const [referralNotice, setReferralNotice] = useState<string | null>(null);
  const [isLoggingReferral, setIsLoggingReferral] = useState<boolean>(false);

  const cleanPlate = (vehiclePlate || 'STR-SAFE').trim().toUpperCase().slice(0, 12) || 'STR-SAFE';
  const referralCode = useMemo(
    () =>
      `STEARS-${identity.stateCode}${identity.zipLast3}-${driverId
        .replace(/[^A-Z0-9]/gi, '')
        .toUpperCase()}`,
    [identity.stateCode, identity.zipLast3, driverId]
  );

  const liveQrVerificationUrl = useMemo(() => {
    const params = new URLSearchParams({
      verify_driver: driverId,
      name: identity.publicName,
      zone: identity.zoneCode,
      color: identity.colorName,
      plate: cleanPlate,
      ref: referralCode,
      pref: '1',
    });
    return `https://app.stearsafe.com/?${params.toString()}`;
  }, [driverId, identity.publicName, identity.zoneCode, identity.colorName, cleanPlate, referralCode]);

  // Generate real scannable QR code data URL whenever masked identity or plate changes
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(liveQrVerificationUrl, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#050811',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [liveQrVerificationUrl]);

  // Load pricing catalog & ephemeral order status from server
  useEffect(() => {
    let active = true;
    fetch('/api/driver/background-emblem-order', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.backgroundCheckPackages) && data.backgroundCheckPackages.length > 0) {
          setBgPackages(data.backgroundCheckPackages);
        }
        if (Array.isArray(data.emblemKits) && data.emblemKits.length > 0) {
          setEmblemKits(data.emblemKits);
        }
        if (data.activeBackgroundStatus) {
          setActiveStatus(data.activeBackgroundStatus);
        }
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      })
      .catch(() => {});

    fetch(`/api/driver/qr-referrals?driverId=${encodeURIComponent(driverId)}`, {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.summary) setReferralSummary(data.summary);
        if (Array.isArray(data.attributions)) setReferralAttributions(data.attributions);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [driverId]);

  const handleCopyMarketingLink = async () => {
    try {
      await navigator.clipboard.writeText(liveQrVerificationUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      speakText(`Referral and preferred driver QR link copied for code ${referralCode}.`);
    } catch {
      setReferralNotice(`Shareable QR Link: ${liveQrVerificationUrl}`);
    }
  };

  const handleLogTestReferralScan = async (
    scanType: 'new_rider_referral' | 'new_driver_referral' | 'existing_rider_favorite'
  ) => {
    if (isLoggingReferral) return;
    setIsLoggingReferral(true);
    setReferralNotice(null);
    const sampleActor =
      scanType === 'new_driver_referral'
        ? 'Jordan M.'
        : scanType === 'existing_rider_favorite'
        ? 'Tasha W.'
        : 'Alex P.';
    try {
      const res = await fetch('/api/driver/qr-referrals/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId,
          referralCode,
          scanType,
          actorName: sampleActor,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.summary) setReferralSummary(data.summary);
        if (data.attribution) {
          setReferralAttributions((prev) => [data.attribution, ...prev].slice(0, 10));
        }
        setReferralNotice(data.message);
        speakText(data.message);
      }
    } catch {
      setReferralNotice('Could not log test QR scan.');
    } finally {
      setIsLoggingReferral(false);
    }
  };

  const selectedBg = bgPackages.find((p) => p.id === selectedBgId) || bgPackages[0];
  const selectedKit = emblemKits.find((k) => k.id === selectedKitId) || emblemKits[0];
  const shippingUsd = fulfillmentMethod === 'detroit_hub_pickup' ? 0 : 5.95;
  const totalUsd = Number(
    (selectedBg.priceUsd + selectedKit.priceUsd * quantity + shippingUsd).toFixed(2)
  );

  // Composite the exact State-approved STEARSafe emblem PNG + real scannable driver QR code onto a print-ready PNG
  const handleDownloadCompositePng = async () => {
    if (!qrDataUrl || isDownloadingPng) return;
    setIsDownloadingPng(true);
    setErrorMsg(null);
    try {
      const loadImg = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      const [emblemImg, qrImg] = await Promise.all([
        loadImg(STATE_APPROVED_EMBLEM_SRC),
        loadImg(qrDataUrl),
      ]);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      if (qrLayout === 'side_attached') {
        // Landscape die-cut window cling: 1400x400 state-approved emblem + 440px QR attachment panel
        canvas.width = 1880;
        canvas.height = 460;

        ctx.fillStyle = '#050811';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Outer metallic border
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

        // Draw State-approved emblem PNG on the left
        ctx.drawImage(emblemImg, 24, 30, 1400, 400);

        // Divider line
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(1442, 30);
        ctx.lineTo(1442, 430);
        ctx.stroke();

        // Right attached Driver QR Panel
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(1466, 36, 382, 388);

        // Zone Color Accent Header Bar
        ctx.fillStyle = identity.colorHex;
        ctx.fillRect(1466, 36, 382, 48);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${identity.colorName} · ${identity.zoneCode}`, 1657, 69);

        // Draw scannable QR code
        ctx.drawImage(qrImg, 1537, 96, 240, 240);

        // Masked Driver Name + Plate (NEVER full last name or full ZIP)
        ctx.fillStyle = '#050811';
        ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
        ctx.fillText(identity.publicName, 1657, 368);

        ctx.fillStyle = '#334155';
        ctx.font = 'bold 16px monospace';
        ctx.fillText(`PLATE ${cleanPlate} · REF ${referralCode}`, 1657, 396);
        ctx.fillStyle = '#0284c7';
        ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
        ctx.fillText('SCAN: VERIFY · JOIN BONUS · SAVE FAVORITE', 1657, 417);
      } else {
        // Stacked rear-glass window decal: State-approved emblem on top + Driver QR strip below
        canvas.width = 1448;
        canvas.height = 760;

        ctx.fillStyle = '#050811';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

        // State-approved emblem PNG across top
        ctx.drawImage(emblemImg, 24, 24, 1400, 400);

        // Bottom attached Driver QR & Verification Strip
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(24, 444, 1400, 290);
        ctx.strokeStyle = 'rgba(56,189,248,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(24, 444, 1400, 290);

        // White QR Card on left of bottom strip
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(52, 466, 246, 246);
        ctx.drawImage(qrImg, 64, 478, 222, 222);

        // Zone Color Tag + Privacy-Masked Driver Info
        ctx.fillStyle = identity.colorHex;
        ctx.fillRect(334, 474, 340, 52);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${identity.colorName} · ${identity.zoneCode}`, 504, 509);

        ctx.textAlign = 'left';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
        ctx.fillText(`Verified Driver: ${identity.publicName}`, 334, 586);

        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 26px monospace';
        ctx.fillText(`PLATE: ${cleanPlate}  ·  REFERRAL: ${referralCode}`, 334, 636);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '21px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          'SCAN QR TO VERIFY DRIVER, CLAIM $10 NEW-RIDER BONUS & PRE-ADD AS FAVORITE DRIVER',
          334,
          686
        );
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `STEARSafe-Window-Emblem-${identity.zoneCode}-${cleanPlate}-${qrLayout}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      speakText(
        `Print-ready state-approved window emblem with attached driver QR code downloaded for ${identity.publicName}.`
      );
    } catch {
      setErrorMsg('Could not generate composite PNG right now. Please try again.');
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleDownloadQuick2PackPdf = async () => {
    if (isDownloadingQuickPdf) return;
    setIsDownloadingQuickPdf(true);
    setErrorMsg(null);
    try {
      const result = await generateWindowEmblemBatchPdf(
        [
          {
            id: 'quick-front',
            driverId,
            driverRawName,
            driverState,
            driverZipLast3,
            vehiclePlate: cleanPlate,
            vehicleLabel,
            placement: 'Front Windshield (Lower Passenger)',
            copies: 1,
          },
          {
            id: 'quick-rear',
            driverId,
            driverRawName,
            driverState,
            driverZipLast3,
            vehiclePlate: cleanPlate,
            vehicleLabel,
            placement: 'Rear Window (Passenger Side)',
            copies: 1,
          },
        ],
        {
          qrLayout,
          sheetLayout: '2_per_page',
          includeCutMarks: true,
          mirrorForInsideGlass: false,
          includeAttachmentGuide: true,
        }
      );
      setSuccessMsg(
        `Downloaded ${result.filename} (2-pack Front + Rear window emblems on 1 US Letter page with cut guides).`
      );
      speakText(
        `Print-ready 2-pack PDF sheet downloaded for ${identity.publicName}. Print at 100 percent scale and trim along the dashed lines.`
      );
    } catch {
      setErrorMsg('Could not generate the 2-pack PDF right now. Please try again.');
    } finally {
      setIsDownloadingQuickPdf(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!consentPa345) {
      setErrorMsg('Please check the Michigan PA 345 screening & trade-dress authorization box.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/driver/background-emblem-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId,
          driverName: driverRawName,
          stateCode: driverState,
          zipLast3: driverZipLast3,
          vehicleLabel,
          vehiclePlate: cleanPlate,
          backgroundPackageId: selectedBgId,
          emblemKitId: selectedKitId,
          quantity,
          qrLayout,
          fulfillmentMethod,
          deliveryDestination,
          consentPa345,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit order.');
        return;
      }

      if (data.order) {
        setOrders((prev) => [data.order, ...prev].slice(0, 10));
        setActiveStatus(data.order.backgroundCheckStatus);
      }
      setSuccessMsg(data.message || 'Background check pre-pay and personalized QR window emblem order confirmed.');
      speakText(
        data.message ||
          'Background check pre-pay and personalized state-approved QR window emblem order confirmed.'
      );
    } catch {
      setErrorMsg('Network error submitting your Driver Hub order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Driver Hub Background Check Pre-Pay and Personalized State-Approved QR Code Window Emblem"
      className="bg-gradient-to-br from-[#0b1120] via-[#070c18] to-[#0f172a] border border-cyan-500/35 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <QrCode className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Background Check Pre-Pay &amp; Personalized State-Approved QR Window Emblems
            </h3>
          </div>
          <p className="text-xs text-neutral-400 max-w-3xl">
            Pre-pay your required Michigan PA 345 annual background &amp; MVR screening and order your official State-approved{' '}
            <strong className="text-white">S.T.E.A.R.S.AFE</strong> vehicle window emblem with your personalized scannable Driver QR Code attached directly onto the trade dress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border ${
              activeStatus === 'prepaid_checkr_queued' || activeStatus === 'already_active_cleared'
                ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/45 text-amber-300'
            }`}
          >
            {activeStatus === 'prepaid_checkr_queued'
              ? '● BG Pre-Paid · Checkr Queued'
              : activeStatus === 'already_active_cleared'
              ? '● BG Active · Emblem Ready'
              : '● Background Pre-Pay Ready'}
          </span>
          <a
            href={STATE_APPROVED_SPEC_PDF}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>State Spec PDF</span>
          </a>
        </div>
      </div>

      {/* LIVE PERSONALIZED STATE-APPROVED WINDOW EMBLEM + ATTACHED QR CODE STUDIO */}
      <div className="rounded-2xl bg-neutral-950/90 border border-cyan-500/30 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Live State-Approved Window Emblem Preview (With Attached Driver QR Code)</span>
            </div>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Privacy-Masked QR: encodes only <strong className="text-neutral-200">{identity.publicName}</strong> ·{' '}
              <strong className="text-neutral-200">{identity.colorName} {identity.zoneCode}</strong> · Plate{' '}
              <strong className="text-neutral-200">{cleanPlate}</strong> (never full last name or full ZIP).
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-neutral-900 p-1 border border-white/10 shrink-0 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setQrLayout('side_attached')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                qrLayout === 'side_attached'
                  ? 'bg-cyan-500 text-neutral-950'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Side-Attached Cling
            </button>
            <button
              type="button"
              onClick={() => setQrLayout('stacked_decal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                qrLayout === 'stacked_decal'
                  ? 'bg-cyan-500 text-neutral-950'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Stacked Rear Decal
            </button>
          </div>
        </div>

        {/* Physical Die-Cut Window Emblem Composite Preview */}
        <div className="rounded-2xl bg-[#050811] border-2 border-cyan-400/50 p-3 sm:p-4 shadow-inner overflow-hidden">
          {qrLayout === 'side_attached' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              {/* Exact State-Approved Emblem Artwork */}
              <div className="lg:col-span-9 rounded-xl bg-black border border-white/10 overflow-hidden flex items-center justify-center p-1.5">
                <img
                  src={STATE_APPROVED_EMBLEM_SRC}
                  alt="State-Approved STEARSafe Transportation & Safety Window Emblem"
                  className="w-full h-auto max-h-48 object-contain"
                />
              </div>

              {/* Attached Personalized Driver QR Code Panel */}
              <div className="lg:col-span-3 rounded-xl bg-white text-neutral-950 overflow-hidden flex flex-col justify-between border-2 border-white shadow-lg">
                <div
                  className="px-2.5 py-1.5 text-center text-[11px] font-black tracking-wider text-white"
                  style={{ backgroundColor: identity.colorHex }}
                >
                  {identity.colorName} · {identity.zoneCode}
                </div>
                <div className="p-2.5 flex flex-col items-center justify-center gap-1">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Driver QR code for ${identity.publicName} ${identity.zoneCode}`}
                      className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                    />
                  ) : (
                    <div className="w-28 h-28 bg-neutral-200 rounded animate-pulse" />
                  )}
                  <div className="text-xs font-black tracking-tight text-neutral-950 leading-tight">
                    {identity.publicName}
                  </div>
                  <div className="text-[9px] font-mono font-bold text-neutral-700">
                    PLATE {cleanPlate} · {referralCode}
                  </div>
                  <div className="text-[9px] font-extrabold text-sky-700 uppercase">
                    Verify · $10 Bonus · Save Favorite
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Top: Exact State-Approved Emblem Artwork */}
              <div className="rounded-xl bg-black border border-white/10 overflow-hidden flex items-center justify-center p-1.5">
                <img
                  src={STATE_APPROVED_EMBLEM_SRC}
                  alt="State-Approved STEARSafe Transportation & Safety Window Emblem"
                  className="w-full h-auto max-h-44 object-contain"
                />
              </div>

              {/* Bottom Attached Personalized Driver QR Strip */}
              <div className="rounded-xl bg-slate-900/95 border border-cyan-400/35 p-3 flex flex-col sm:flex-row items-center gap-4">
                <div className="bg-white p-2 rounded-xl shrink-0 shadow">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Driver QR code for ${identity.publicName} ${identity.zoneCode}`}
                      className="w-28 h-28 object-contain"
                    />
                  ) : (
                    <div className="w-28 h-28 bg-neutral-200 rounded animate-pulse" />
                  )}
                </div>
                <div className="space-y-1.5 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <DriverSafetyBadge
                      driverName={identity.publicName}
                      stateCode={driverState}
                      zipLast3={driverZipLast3}
                      size="md"
                    />
                    <span className="text-xs font-mono font-bold text-cyan-300">
                      PLATE {cleanPlate} · REF {referralCode}
                    </span>
                  </div>
                  <div className="text-xs text-neutral-300">
                    One QR code for safety verification, new-rider marketing ($10 credit + $15 driver referral bonus), new-driver recruiting ($100 bonus), and automatic Favorite/Preferred Driver pre-add.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Preview Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadQuick2PackPdf()}
              disabled={isDownloadingQuickPdf}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-neutral-950 font-black text-xs inline-flex items-center gap-2 cursor-pointer transition"
            >
              <Printer className="w-4 h-4" />
              <span>
                {isDownloadingQuickPdf
                  ? 'Building 2-Pack PDF...'
                  : 'Download 2-Pack Window PDF'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCompositePng}
              disabled={!qrDataUrl || isDownloadingPng}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-neutral-950 font-black text-xs inline-flex items-center gap-2 cursor-pointer transition"
            >
              <Download className="w-4 h-4" />
              <span>
                {isDownloadingPng
                  ? 'Rendering Print-Ready PNG...'
                  : 'Download Single Emblem PNG'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleCopyMarketingLink}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/35 text-emerald-300 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'Referral QR Link Copied!' : `Copy QR Link (${referralCode})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRiderScanPreview((v) => !v)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-neutral-200 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4 text-cyan-400" />
              <span>{showRiderScanPreview ? 'Hide Rider Scan View' : 'Preview Rider QR Scan'}</span>
            </button>
            {onSimulateRiderQrScan && (
              <button
                type="button"
                onClick={() =>
                  onSimulateRiderQrScan({
                    driverId,
                    referralCode,
                    driverPublicName: identity.publicName,
                    zoneCode: identity.zoneCode,
                    plate: cleanPlate,
                  })
                }
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/45 text-indigo-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Test Live Rider Scan &amp; Pre-Add</span>
              </button>
            )}
          </div>
          <span className="text-[11px] font-mono text-neutral-400">
            3-in-1 Trade Dress · Safety + Marketing + Favorite Driver
          </span>
        </div>

        {/* Optional Rider Scan Simulation Box */}
        {showRiderScanPreview && (
          <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/35 text-xs space-y-1.5">
            <div className="font-bold text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>What New &amp; Existing Riders Get When Scanning Your Window Emblem QR Code</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-neutral-200">
              <div className="p-2 rounded-lg bg-black/40 border border-white/10">
                <div className="text-neutral-400">1. Verified Privacy Badge</div>
                <div className="font-bold text-white">{identity.publicName}</div>
                <div className="text-emerald-300 font-mono">
                  {identity.colorName} · {identity.zoneCode} · Plate {cleanPlate}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-white/10">
                <div className="text-neutral-400">2. Auto Referral Bonus Match</div>
                <div className="font-bold text-amber-300">$15 Driver / $10 New Rider</div>
                <div className="text-neutral-300">$100 Bonus if new driver joins via QR</div>
              </div>
              <div className="p-2 rounded-lg bg-black/40 border border-white/10">
                <div className="text-neutral-400">3. Auto Favorite / Preferred</div>
                <div className="font-bold text-cyan-300">Pre-Added to Rider&apos;s Favorites</div>
                <div className="text-neutral-400">Priority direct request on future rides</div>
              </div>
            </div>
            <div className="text-[10px] font-mono text-neutral-400 break-all pt-1">
              Encoded QR Link: {liveQrVerificationUrl}
            </div>
          </div>
        )}

        {/* BATCH PDF GENERATOR FOR STATE-APPROVED QR WINDOW EMBLEMS */}
        <WindowEmblemBatchPdfPanel
          driverId={driverId}
          driverRawName={driverRawName}
          driverState={driverState}
          driverZipLast3={driverZipLast3}
          vehicleLabel={vehicleLabel}
          vehiclePlate={cleanPlate}
          qrLayout={qrLayout}
          onQrLayoutChange={setQrLayout}
          speakText={speakText}
        />

        {/* DUAL-PURPOSE QR MARKETING REFERRAL BONUS & FAVORITE DRIVER TRACKER */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/45 via-slate-950/80 to-emerald-950/35 border border-indigo-400/35 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-white flex items-center gap-2">
                <Gift className="w-4 h-4 text-amber-400" />
                <span>Same-QR Marketing Referral Bonuses &amp; Pre-Added Favorite Riders</span>
              </div>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Every scan of your window emblem QR code markets STEARSafe to new riders &amp; drivers, matches your referral bonus automatically, and pre-adds you as their Favorite / Preferred Driver.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-black/50 border border-cyan-400/30 text-[11px] font-mono font-bold text-cyan-300 shrink-0 self-start sm:self-center">
              Code: {referralCode}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-black/45 border border-emerald-500/25">
              <div className="text-[10px] uppercase font-mono text-neutral-400">Earned QR Bonuses</div>
              <div className="text-lg font-black font-mono text-emerald-400">
                ${referralSummary.earnedBonusUsd.toFixed(2)}
              </div>
              <div className="text-[10px] text-neutral-400">Paid to driver wallet</div>
            </div>
            <div className="p-3 rounded-xl bg-black/45 border border-amber-500/25">
              <div className="text-[10px] uppercase font-mono text-neutral-400">Pending Matched</div>
              <div className="text-lg font-black font-mono text-amber-300">
                ${referralSummary.pendingBonusUsd.toFixed(2)}
              </div>
              <div className="text-[10px] text-neutral-400">$15 rider / $100 driver</div>
            </div>
            <div className="p-3 rounded-xl bg-black/45 border border-pink-500/25">
              <div className="text-[10px] uppercase font-mono text-neutral-400 flex items-center gap-1">
                <Heart className="w-3 h-3 text-pink-400" />
                <span>Favorite Riders</span>
              </div>
              <div className="text-lg font-black font-mono text-pink-300">
                {referralSummary.favoritePreferredRiders}
              </div>
              <div className="text-[10px] text-neutral-400">Pre-added via window QR</div>
            </div>
            <div className="p-3 rounded-xl bg-black/45 border border-cyan-500/25">
              <div className="text-[10px] uppercase font-mono text-neutral-400 flex items-center gap-1">
                <Users className="w-3 h-3 text-cyan-400" />
                <span>Total QR Matches</span>
              </div>
              <div className="text-lg font-black font-mono text-cyan-300">
                {referralSummary.totalQrScans}
              </div>
              <div className="text-[10px] text-neutral-400">
                {referralSummary.newRiderReferrals} riders · {referralSummary.newDriverReferrals} drivers
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isLoggingReferral}
              onClick={() => handleLogTestReferralScan('new_rider_referral')}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer"
            >
              + Test New Rider Scan ($15 Bonus + Pre-Add Favorite)
            </button>
            <button
              type="button"
              disabled={isLoggingReferral}
              onClick={() => handleLogTestReferralScan('new_driver_referral')}
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer"
            >
              + Test New Driver Referral ($100 Bonus)
            </button>
            <button
              type="button"
              disabled={isLoggingReferral}
              onClick={() => handleLogTestReferralScan('existing_rider_favorite')}
              className="px-3 py-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-400/40 text-pink-200 text-[11px] font-bold cursor-pointer"
            >
              + Existing Rider Pre-Adds You as Favorite
            </button>
          </div>

          {referralNotice && (
            <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-400/40 text-[11px] text-emerald-200">
              {referralNotice}
            </div>
          )}

          {referralAttributions.length > 0 && (
            <div className="divide-y divide-white/10 rounded-xl bg-black/40 border border-white/10 overflow-hidden">
              {referralAttributions.slice(0, 4).map((att) => (
                <div
                  key={att.attributionId}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{att.actorPublicLabel}</span>
                    {att.preAddedFavoriteDriver && (
                      <span className="px-1.5 py-0.5 rounded bg-pink-500/20 border border-pink-400/35 text-pink-200 text-[10px] font-bold">
                        ★ Pre-Added Favorite
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    {att.driverBonusUsd > 0 ? (
                      <span
                        className={
                          att.bonusStatus === 'earned_paid_to_wallet'
                            ? 'text-emerald-400 font-bold'
                            : 'text-amber-300 font-bold'
                        }
                      >
                        +${att.driverBonusUsd.toFixed(2)}{' '}
                        {att.bonusStatus === 'earned_paid_to_wallet' ? 'Earned' : 'Matched'}
                      </span>
                    ) : (
                      <span className="text-cyan-300 font-semibold">Preferred Linked</span>
                    )}
                    <span className="text-neutral-500">{att.attributionId}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* COMBINED PRE-PAY & ORDER FORM */}
      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Step 1 (Background Check Pre-Pay) + Step 2 (Window Emblem Kit) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Step 1: Background Check Pre-Pay */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <span>Step 1 · Pre-Pay Background &amp; MVR Screening (MI PA 345)</span>
            </div>
            <div className="space-y-2">
              {bgPackages.map((pkg) => {
                const selected = selectedBgId === pkg.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedBgId(pkg.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                      selected
                        ? 'bg-emerald-950/35 border-emerald-400/70 shadow-lg shadow-emerald-500/10'
                        : 'bg-neutral-950/70 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold text-white">{pkg.label}</div>
                        <div className="text-[11px] text-neutral-400">{pkg.turnaround}</div>
                      </div>
                      <div className="text-sm font-black font-mono text-emerald-400 shrink-0">
                        ${pkg.priceUsd.toFixed(2)}
                      </div>
                    </div>
                    <ul className="mt-2 space-y-1 text-[11px] text-neutral-300">
                      {pkg.includes.map((line) => (
                        <li key={line} className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Personalized QR Window Emblem Kit */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-cyan-400" />
              <span>Step 2 · Select State-Approved QR Window Emblem Kit</span>
            </div>
            <div className="space-y-2">
              {emblemKits.map((kit) => {
                const selected = selectedKitId === kit.id;
                return (
                  <button
                    key={kit.id}
                    type="button"
                    onClick={() => setSelectedKitId(kit.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                      selected
                        ? 'bg-cyan-950/35 border-cyan-400/70 shadow-lg shadow-cyan-500/10'
                        : 'bg-neutral-950/70 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold text-white">{kit.label}</div>
                        <div className="text-[11px] text-neutral-400">{kit.spec}</div>
                      </div>
                      <div className="text-sm font-black font-mono text-cyan-300 shrink-0">
                        ${kit.priceUsd.toFixed(2)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Step 3 (Vehicle Plate, Delivery & Transparent Checkout Summary) */}
        <div className="lg:col-span-5">
          <div className="p-4 sm:p-5 rounded-2xl bg-neutral-950 border border-white/10 space-y-4 sticky top-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white">
              Step 3 · Personalize &amp; Pre-Pay Order
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
                <span>Vehicle Plate (Printed on QR)</span>
                <input
                  type="text"
                  maxLength={12}
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                  placeholder="STR-SAFE"
                  className="rounded-xl bg-neutral-900 border border-white/15 px-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-cyan-400"
                />
              </label>

              <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
                <span>Emblem Kit Quantity</span>
                <select
                  aria-label="Emblem Kit Quantity"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="rounded-xl bg-neutral-900 border border-white/15 px-3 py-2 text-xs font-bold text-white outline-none focus:border-cyan-400"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Kit' : 'Kits'}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Fulfillment choice */}
            <div className="space-y-2">
              <div className="text-[11px] text-neutral-400">Emblem Fulfillment</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFulfillmentMethod('ship_usps')}
                  className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                    fulfillmentMethod === 'ship_usps'
                      ? 'bg-cyan-500/15 border-cyan-400 text-white'
                      : 'bg-neutral-900 border-white/10 text-neutral-400'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-cyan-400" />
                    <span>USPS Mail</span>
                  </div>
                  <div className="text-[10px] font-mono text-neutral-400 mt-0.5">$5.95 · 2–4 days</div>
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentMethod('detroit_hub_pickup')}
                  className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                    fulfillmentMethod === 'detroit_hub_pickup'
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : 'bg-neutral-900 border-white/10 text-neutral-400'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Detroit Hub</span>
                  </div>
                  <div className="text-[10px] font-mono text-emerald-300 mt-0.5">FREE Pickup</div>
                </button>
              </div>
              {fulfillmentMethod === 'ship_usps' && (
                <input
                  type="text"
                  maxLength={100}
                  value={deliveryDestination}
                  onChange={(e) => setDeliveryDestination(e.target.value)}
                  placeholder="City & State for USPS Dispatch (e.g. Detroit, MI)"
                  className="w-full rounded-xl bg-neutral-900 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
              )}
            </div>

            {/* Itemized Total */}
            <div className="p-3.5 rounded-xl bg-neutral-900/90 border border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between text-neutral-300">
                <span className="truncate pr-2">{selectedBg.label}</span>
                <span className="font-mono font-bold text-white">${selectedBg.priceUsd.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-neutral-300">
                <span className="truncate pr-2">
                  {quantity}× {selectedKit.label}
                </span>
                <span className="font-mono font-bold text-white">
                  ${(selectedKit.priceUsd * quantity).toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-neutral-400">
                <span>
                  {fulfillmentMethod === 'detroit_hub_pickup'
                    ? 'Detroit Hub Pickup'
                    : 'USPS Tracked Shipping'}
                </span>
                <span className="font-mono">
                  {shippingUsd === 0 ? 'FREE' : `$${shippingUsd.toFixed(2)}`}
                </span>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center justify-between text-sm font-black">
                <span className="text-white">Pre-Pay Order Total</span>
                <span className="font-mono text-emerald-400">${totalUsd.toFixed(2)}</span>
              </div>
            </div>

            {/* PA 345 Authorization Checkbox */}
            <label className="flex items-start gap-2.5 text-[11px] text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={consentPa345}
                onChange={(e) => setConsentPa345(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-emerald-500 shrink-0"
              />
              <span>
                I authorize STEARSafe to initiate my Michigan PA 345 background/MVR screening via Checkr and imprint my privacy-masked Driver QR Code (
                <strong className="text-white">{identity.publicName} · {identity.zoneCode}</strong>) onto the State-approved window emblem.
              </span>
            </label>

            <div className="text-[11px] text-blue-300/90 flex items-start gap-1.5 bg-blue-950/30 border border-blue-500/25 rounded-xl p-2.5">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>Driver Hub Pre-Pay Demo Checkout:</strong> Logs your order &amp; generates your signed QR seal ephemerally without storing SSNs, driver&apos;s licenses, or card numbers on your device.
              </span>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-950/45 border border-emerald-500/45 text-xs text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:brightness-110 disabled:opacity-50 text-neutral-950 font-black text-xs sm:text-sm cursor-pointer shadow-lg shadow-emerald-500/20 transition"
            >
              {isSubmitting
                ? 'Confirming Pre-Pay & QR Emblem...'
                : selectedBgId === 'already_prepaid'
                ? `ORDER QR WINDOW EMBLEM · $${totalUsd.toFixed(2)}`
                : `PRE-PAY BACKGROUND CHECK & ORDER EMBLEM · $${totalUsd.toFixed(2)}`}
            </button>
          </div>
        </div>
      </form>

      {/* RECENT BACKGROUND PRE-PAY & QR EMBLEM ORDERS */}
      {orders.length > 0 && (
        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-neutral-300">
            Recent Driver Hub Background Pre-Pay &amp; QR Emblem Orders
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {orders.slice(0, 4).map((ord) => (
              <div
                key={ord.orderId}
                className="p-3.5 rounded-2xl bg-neutral-950/80 border border-emerald-500/30 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-emerald-300">{ord.orderId}</span>
                  <span className="font-mono font-black text-white">${ord.totalUsd.toFixed(2)}</span>
                </div>
                <div className="text-neutral-200 font-semibold">
                  {ord.driverPublicName} · {ord.zoneColorName} {ord.zoneCode} · Plate {ord.vehiclePlate}
                </div>
                <div className="text-[11px] text-neutral-400">
                  {ord.backgroundPackageLabel} + {ord.quantity}× {ord.emblemKitLabel}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-mono text-cyan-300">
                  <span>{ord.deliveryDestination}</span>
                  <span>Seal: {ord.hmacSeal}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
