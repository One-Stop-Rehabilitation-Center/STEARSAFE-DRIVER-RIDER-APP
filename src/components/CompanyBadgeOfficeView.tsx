import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileKey2,
  KeyRound,
  Lock,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Upload,
  UserPlus,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  ALL_WEEKDAYS,
  BadgeEmploymentType,
  BadgeRenewalPolicy,
  BadgeVerificationResult,
  CompanyKeyBundle,
  CompanyWorkerRecord,
  LIVE_QR_ROTATION_SECONDS,
  SignedBadgePayload,
  WeekdayShort,
  buildRevocationListFile,
  computeExpiryIso,
  decryptCompanyVault,
  encryptCompanyVault,
  generateCompanyKeyBundle,
  sha256ShortHex,
  signLiveRotatingBadgeToken,
  signWorkerBadge,
  verifySignedBadgeToken,
} from '../utils/zeroHoneypotBadgeCrypto';

interface CompanyBadgeOfficeViewProps {
  speakText?: (text: string) => void;
  initialBadgeToken?: string;
}

type OfficeTab = 'employer' | 'worker_badge' | 'scanner';
type RosterFilter = 'all' | 'active' | 'revoked';

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'WR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatShortDateOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatLiveClock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function triggerFileDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function resizePhotoToDataUrl(file: File, maxDim = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function buildInitialsPortraitSvgDataUrl(name: string, accentHex: string): string {
  const initials = getInitials(name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="28" fill="#0f172a"/><circle cx="120" cy="96" r="46" fill="${accentHex}" fill-opacity="0.22"/><text x="120" y="136" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="72" font-weight="700" fill="${accentHex}">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const CompanyBadgeOfficeView: React.FC<CompanyBadgeOfficeViewProps> = ({
  speakText,
  initialBadgeToken,
}) => {
  const [activeTab, setActiveTab] = useState<OfficeTab>(
    initialBadgeToken ? 'scanner' : 'worker_badge'
  );

  // Company-owned identity & secret key (kept strictly in memory; backed up only to company's own cloud/device)
  const [companyName, setCompanyName] = useState<string>('Midtown Care & Field Services');
  const [revocationListUrl, setRevocationListUrl] = useState<string>(
    'https://midtowncare.example.com/revoked-badges.json'
  );
  const [keyBundle, setKeyBundle] = useState<CompanyKeyBundle | null>(null);
  const [workers, setWorkers] = useState<CompanyWorkerRecord[]>([]);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [errorNotice, setErrorNotice] = useState<string>('');

  // Employer Add Worker form
  const [newWorkerName, setNewWorkerName] = useState<string>('');
  const [newWorkerRole, setNewWorkerRole] = useState<string>('Field Technician');
  const [newBadgeType, setNewBadgeType] = useState<BadgeEmploymentType>('permanent');
  const [newRenewalPolicy, setNewRenewalPolicy] = useState<BadgeRenewalPolicy>('daily');
  const [newCustomExpiry, setNewCustomExpiry] = useState<string>('');
  const [newAllowedDays, setNewAllowedDays] = useState<WeekdayShort[]>([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
  ]);
  const [newShiftStart, setNewShiftStart] = useState<string>('07:00');
  const [newShiftEnd, setNewShiftEnd] = useState<string>('19:00');
  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState<string>('');
  const [isIssuing, setIsIssuing] = useState<boolean>(false);

  // Roster filter & search
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('all');

  // Encrypted Company Cloud Backup state
  const [backupPassphrase, setBackupPassphrase] = useState<string>('');
  const [restorePassphrase, setRestorePassphrase] = useState<string>('');
  const [pendingRestoreFileText, setPendingRestoreFileText] = useState<string>('');
  const [pendingRestoreFilename, setPendingRestoreFilename] = useState<string>('');

  // Worker Badge QR images (static for print/wallet + 30-second rotating anti-screenshot QR for live phone screen)
  const [selectedQrDataUrl, setSelectedQrDataUrl] = useState<string>('');
  const [liveClockMs, setLiveClockMs] = useState<number>(() => Date.now());
  const [liveRotatingToken, setLiveRotatingToken] = useState<string>('');
  const [liveQrDataUrl, setLiveQrDataUrl] = useState<string>('');
  const [copiedToken, setCopiedToken] = useState<boolean>(false);

  // Scanner state
  const [scannerInput, setScannerInput] = useState<string>(initialBadgeToken || '');
  const [scanResult, setScanResult] = useState<BadgeVerificationResult | null>(null);
  const [scanMatchedPhoto, setScanMatchedPhoto] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraMessage, setCameraMessage] = useState<string>('');
  const [ringDoorbellPreview, setRingDoorbellPreview] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scanLoopRef = useRef<number | null>(null);

  const announce = useCallback(
    (msg: string) => {
      setStatusNotice(msg);
      setErrorNotice('');
      if (speakText) speakText(msg);
    },
    [speakText]
  );

  // Build and sign a worker record using the company's local secret key
  const createSignedWorker = useCallback(
    async (
      bundle: CompanyKeyBundle,
      params: {
        badgeId: string;
        company: string;
        revocationUrl: string;
        workerName: string;
        role: string;
        badgeType: BadgeEmploymentType;
        allowedDays: WeekdayShort[];
        shiftStart: string;
        shiftEnd: string;
        renewalPolicy: BadgeRenewalPolicy;
        customExpiry?: string;
        photoDataUrl: string;
        revoked?: boolean;
      }
    ): Promise<CompanyWorkerRecord> => {
      const issuedAt = new Date().toISOString();
      const expiresAt = computeExpiryIso(
        params.renewalPolicy,
        params.shiftEnd,
        params.customExpiry
      );
      const photoHash = params.photoDataUrl
        ? await sha256ShortHex(params.photoDataUrl, 10)
        : undefined;

      const payload: SignedBadgePayload = {
        v: 1,
        badgeId: params.badgeId,
        companyName: params.company.trim() || 'Company Badge Office',
        companyKeyId: bundle.companyKeyId,
        workerName: params.workerName.trim(),
        role: params.role.trim(),
        badgeType: params.badgeType,
        allowedDays: params.allowedDays,
        shiftStart: params.shiftStart,
        shiftEnd: params.shiftEnd,
        renewalPolicy: params.renewalPolicy,
        issuedAt,
        expiresAt,
        revocationUrl: params.revocationUrl.trim() || undefined,
        photoHash,
      };

      const signedToken = await signWorkerBadge(payload, bundle);

      return {
        badgeId: params.badgeId,
        workerName: payload.workerName,
        role: payload.role,
        badgeType: payload.badgeType,
        allowedDays: payload.allowedDays,
        shiftStart: payload.shiftStart,
        shiftEnd: payload.shiftEnd,
        renewalPolicy: payload.renewalPolicy,
        photoDataUrl: params.photoDataUrl,
        issuedAt,
        expiresAt,
        revoked: Boolean(params.revoked),
        revokedAt: params.revoked ? issuedAt : undefined,
        signedToken,
      };
    },
    []
  );

  // Initialize company ECDSA P-256 key pair and two ready-to-test signed sample badges on mount
  useEffect(() => {
    let active = true;
    const bootstrapOffice = async () => {
      try {
        const bundle = await generateCompanyKeyBundle();
        if (!active) return;

        const w1 = await createSignedWorker(bundle, {
          badgeId: 'BDG-1042',
          company: 'Midtown Care & Field Services',
          revocationUrl: 'https://midtowncare.example.com/revoked-badges.json',
          workerName: 'Marcus T.',
          role: 'Home Health Nurse',
          badgeType: 'permanent',
          allowedDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          shiftStart: '00:00',
          shiftEnd: '23:59',
          renewalPolicy: 'daily',
          photoDataUrl: buildInitialsPortraitSvgDataUrl('Marcus T.', '#38bdf8'),
        });

        const w2 = await createSignedWorker(bundle, {
          badgeId: 'BDG-1089',
          company: 'Midtown Care & Field Services',
          revocationUrl: 'https://midtowncare.example.com/revoked-badges.json',
          workerName: 'Elena R.',
          role: 'HVAC Contractor (Temp)',
          badgeType: 'temporary',
          allowedDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          shiftStart: '08:00',
          shiftEnd: '17:00',
          renewalPolicy: 'shift',
          photoDataUrl: buildInitialsPortraitSvgDataUrl('Elena R.', '#34d399'),
        });

        if (!active) return;
        setKeyBundle(bundle);
        setWorkers([w1, w2]);
        setSelectedBadgeId(w1.badgeId);
      } catch {
        if (active) {
          setErrorNotice('Web Crypto API is required to generate on-device company keys.');
        }
      }
    };
    void bootstrapOffice();
    return () => {
      active = false;
    };
  }, [createSignedWorker]);

  const selectedWorker = useMemo(
    () => workers.find((w) => w.badgeId === selectedBadgeId) || workers[0] || null,
    [workers, selectedBadgeId]
  );

  const localRevokedIds = useMemo(
    () => new Set(workers.filter((w) => w.revoked).map((w) => w.badgeId)),
    [workers]
  );

  const filteredWorkers = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return workers.filter((w) => {
      if (rosterFilter === 'active' && w.revoked) return false;
      if (rosterFilter === 'revoked' && !w.revoked) return false;
      if (!q) return true;
      return (
        w.workerName.toLowerCase().includes(q) ||
        w.role.toLowerCase().includes(q) ||
        w.badgeId.toLowerCase().includes(q)
      );
    });
  }, [workers, rosterSearch, rosterFilter]);

  // Live 1-second clock for anti-screenshot progress bar and 30-second QR rotation slot
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveClockMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const rotationWindowMs = LIVE_QR_ROTATION_SECONDS * 1000;
  const currentRotStep = Math.floor(liveClockMs / rotationWindowMs);
  const elapsedInWindowMs = liveClockMs % rotationWindowMs;
  const secondsUntilRotation = Math.max(
    1,
    Math.ceil((rotationWindowMs - elapsedInWindowMs) / 1000)
  );
  const rotationProgressPct = Math.max(
    0,
    Math.min(100, ((rotationWindowMs - elapsedInWindowMs) / rotationWindowMs) * 100)
  );

  // Generate static scannable QR code for Printable CR80 Card & Phone Wallet Pass
  useEffect(() => {
    let active = true;
    if (!selectedWorker?.signedToken) {
      setSelectedQrDataUrl('');
      return;
    }
    QRCode.toDataURL(selectedWorker.signedToken, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#050811', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setSelectedQrDataUrl(url);
      })
      .catch(() => {
        if (active) setSelectedQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [selectedWorker?.signedToken]);

  // Generate cryptographically signed 30-second rotating QR code for the live phone badge
  useEffect(() => {
    let active = true;
    if (!selectedWorker || !keyBundle) {
      setLiveRotatingToken('');
      setLiveQrDataUrl('');
      return;
    }

    const buildRotatingQr = async () => {
      try {
        const { token } = await signLiveRotatingBadgeToken(
          selectedWorker,
          companyName,
          revocationListUrl,
          keyBundle,
          currentRotStep * rotationWindowMs
        );
        if (!active) return;
        setLiveRotatingToken(token);
        const qrUrl = await QRCode.toDataURL(token, {
          width: 420,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#050811', light: '#ffffff' },
        });
        if (active) setLiveQrDataUrl(qrUrl);
      } catch {
        if (active) {
          setLiveRotatingToken(selectedWorker.signedToken);
          setLiveQrDataUrl(selectedQrDataUrl);
        }
      }
    };

    void buildRotatingQr();
    return () => {
      active = false;
    };
  }, [
    selectedWorker,
    keyBundle,
    companyName,
    revocationListUrl,
    currentRotStep,
    rotationWindowMs,
    selectedQrDataUrl,
  ]);

  const runVerification = useCallback(
    async (token: string, photoHint?: string) => {
      const result = await verifySignedBadgeToken(token, {
        localRevokedIds,
        checkRemoteRevocation: false,
      });
      setScanResult(result);

      if (photoHint) {
        setScanMatchedPhoto(photoHint);
      } else if (result.payload?.badgeId) {
        const matched = workers.find((w) => w.badgeId === result.payload?.badgeId);
        setScanMatchedPhoto(
          matched?.photoDataUrl ||
            buildInitialsPortraitSvgDataUrl(result.payload.workerName, '#38bdf8')
        );
      } else {
        setScanMatchedPhoto('');
      }

      if (speakText) {
        speakText(result.headline);
      }
    },
    [localRevokedIds, workers, speakText]
  );

  // Verify initial badge token if opened via URL parameter
  useEffect(() => {
    if (initialBadgeToken) {
      void runVerification(initialBadgeToken);
    }
  }, [initialBadgeToken, runVerification]);

  // Clean up camera stream when leaving scanner tab or unmounting
  const stopCameraScanner = useCallback(() => {
    if (scanLoopRef.current !== null) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (activeTab !== 'scanner') {
      stopCameraScanner();
    }
    return () => stopCameraScanner();
  }, [activeTab, stopCameraScanner]);

  const startCameraScanner = async () => {
    setCameraMessage('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Camera access is not available in this browser. Paste a badge code or tap a test badge below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCameraMessage(
          'Camera is live for face comparison. Your browser does not support automatic QR decoding — paste a badge code or tap a worker badge below to verify.'
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      setCameraMessage('Point camera at any STEARSafe worker badge QR code...');

      const scanFrame = async () => {
        if (!videoRef.current || !mediaStreamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const found = codes.find((c) => c.rawValue && c.rawValue.includes('STEAR1.'));
          if (found?.rawValue) {
            setScannerInput(found.rawValue);
            stopCameraScanner();
            setCameraMessage('QR badge captured on-device. Cryptographic check complete.');
            await runVerification(found.rawValue);
            return;
          }
        } catch {
          // Continue scanning next frame
        }
        scanLoopRef.current = requestAnimationFrame(() => {
          void scanFrame();
        });
      };

      scanLoopRef.current = requestAnimationFrame(() => {
        void scanFrame();
      });
    } catch {
      setCameraMessage(
        'Camera permission was denied or no camera was detected. You can still verify any badge code below.'
      );
      stopCameraScanner();
    }
  };

  const toggleAllowedDay = (day: WeekdayShort) => {
    setNewAllowedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleWorkerPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizePhotoToDataUrl(file, 240);
      setNewPhotoDataUrl(dataUrl);
      setErrorNotice('');
    } catch {
      setErrorNotice('Could not read that photo. Choose a JPG, PNG, or WebP image.');
    }
  };

  const handleIssueWorkerBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyBundle) return;
    const cleanName = newWorkerName.trim();
    const cleanRole = newWorkerRole.trim();
    if (!cleanName || !cleanRole) {
      setErrorNotice('Enter both a worker name and role to sign a badge.');
      return;
    }
    if (newAllowedDays.length === 0) {
      setErrorNotice('Select at least one allowed workday.');
      return;
    }

    setIsIssuing(true);
    try {
      const badgeId = `BDG-${Math.floor(1000 + Math.random() * 9000)}`;
      const portrait =
        newPhotoDataUrl || buildInitialsPortraitSvgDataUrl(cleanName, '#38bdf8');

      const record = await createSignedWorker(keyBundle, {
        badgeId,
        company: companyName,
        revocationUrl: revocationListUrl,
        workerName: cleanName,
        role: cleanRole,
        badgeType: newBadgeType,
        allowedDays: newAllowedDays,
        shiftStart: newShiftStart,
        shiftEnd: newShiftEnd,
        renewalPolicy: newRenewalPolicy,
        customExpiry: newCustomExpiry || undefined,
        photoDataUrl: portrait,
      });

      setWorkers((prev) => [record, ...prev]);
      setSelectedBadgeId(record.badgeId);
      setNewWorkerName('');
      setNewPhotoDataUrl('');
      announce(
        `Signed badge ${record.badgeId} for ${record.workerName} on this device. Nothing was sent to STEARSafe.`
      );
    } catch {
      setErrorNotice('Unable to sign badge on this device.');
    } finally {
      setIsIssuing(false);
    }
  };

  const handleToggleRevokeWorker = (badgeId: string) => {
    setWorkers((prev) =>
      prev.map((w) => {
        if (w.badgeId !== badgeId) return w;
        const nextRevoked = !w.revoked;
        announce(
          nextRevoked
            ? `Badge ${w.badgeId} (${w.workerName}) turned off. Download your updated turned-off list to push instant shut-off to scanners.`
            : `Badge ${w.badgeId} (${w.workerName}) reactivated.`
        );
        return {
          ...w,
          revoked: nextRevoked,
          revokedAt: nextRevoked ? new Date().toISOString() : undefined,
        };
      })
    );
  };

  const handleRenewWorkerBadge = async (worker: CompanyWorkerRecord) => {
    if (!keyBundle) return;
    const renewed = await createSignedWorker(keyBundle, {
      badgeId: worker.badgeId,
      company: companyName,
      revocationUrl: revocationListUrl,
      workerName: worker.workerName,
      role: worker.role,
      badgeType: worker.badgeType,
      allowedDays: worker.allowedDays,
      shiftStart: worker.shiftStart,
      shiftEnd: worker.shiftEnd,
      renewalPolicy: worker.renewalPolicy,
      photoDataUrl: worker.photoDataUrl,
      revoked: worker.revoked,
    });
    setWorkers((prev) => prev.map((w) => (w.badgeId === worker.badgeId ? renewed : w)));
    announce(
      `Renewed short-life badge ${renewed.badgeId} until ${formatShortDateTime(renewed.expiresAt)}.`
    );
  };

  const handleRenewAllActiveBadges = async () => {
    if (!keyBundle) return;
    const updated = await Promise.all(
      workers.map(async (w) => {
        if (w.revoked) return w;
        return createSignedWorker(keyBundle, {
          badgeId: w.badgeId,
          company: companyName,
          revocationUrl: revocationListUrl,
          workerName: w.workerName,
          role: w.role,
          badgeType: w.badgeType,
          allowedDays: w.allowedDays,
          shiftStart: w.shiftStart,
          shiftEnd: w.shiftEnd,
          renewalPolicy: w.renewalPolicy,
          photoDataUrl: w.photoDataUrl,
          revoked: false,
        });
      })
    );
    setWorkers(updated);
    announce(`Renewed all ${updated.filter((w) => !w.revoked).length} active short-life badges.`);
  };

  const handleRotateCompanyKey = async () => {
    const newBundle = await generateCompanyKeyBundle();
    const reSigned = await Promise.all(
      workers.map((w) =>
        createSignedWorker(newBundle, {
          badgeId: w.badgeId,
          company: companyName,
          revocationUrl: revocationListUrl,
          workerName: w.workerName,
          role: w.role,
          badgeType: w.badgeType,
          allowedDays: w.allowedDays,
          shiftStart: w.shiftStart,
          shiftEnd: w.shiftEnd,
          renewalPolicy: w.renewalPolicy,
          photoDataUrl: w.photoDataUrl,
          revoked: w.revoked,
        })
      )
    );
    setKeyBundle(newBundle);
    setWorkers(reSigned);
    announce(`Generated fresh company secret key ${newBundle.companyKeyId} and re-signed roster.`);
  };

  const handleExportEncryptedBackup = async () => {
    if (!keyBundle) return;
    try {
      const encrypted = await encryptCompanyVault(
        {
          version: 1,
          companyName,
          revocationListUrl,
          keyBundle,
          workers,
          exportedAtIso: new Date().toISOString(),
        },
        backupPassphrase
      );
      const blob = new Blob([JSON.stringify(encrypted, null, 2)], {
        type: 'application/json',
      });
      const safeSlug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      triggerFileDownload(blob, `${safeSlug || 'company'}.stearsafe-badge-vault.json`);
      announce(
        'Encrypted backup downloaded. Save this file to your own Google Drive, iCloud, OneDrive, or company computer.'
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Backup encryption failed.');
    }
  };

  const handleSelectRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPendingRestoreFileText(String(reader.result || ''));
      setPendingRestoreFilename(file.name);
      setErrorNotice('');
    };
    reader.readAsText(file);
  };

  const handleRestoreEncryptedBackup = async () => {
    if (!pendingRestoreFileText) {
      setErrorNotice('Choose a .stearsafe-badge-vault.json backup file first.');
      return;
    }
    try {
      const vault = await decryptCompanyVault(pendingRestoreFileText, restorePassphrase);
      setCompanyName(vault.companyName);
      setRevocationListUrl(vault.revocationListUrl || '');
      setKeyBundle(vault.keyBundle);
      setWorkers(vault.workers || []);
      setSelectedBadgeId(vault.workers?.[0]?.badgeId || '');
      setPendingRestoreFileText('');
      setPendingRestoreFilename('');
      setRestorePassphrase('');
      announce(
        `Restored ${vault.workers.length} worker badges and secret key ${vault.keyBundle.companyKeyId} from your encrypted backup.`
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Could not decrypt backup file.');
    }
  };

  const handleDownloadRevocationList = () => {
    if (!keyBundle) return;
    const fileObj = buildRevocationListFile(keyBundle.companyKeyId, workers);
    const blob = new Blob([JSON.stringify(fileObj, null, 2)], {
      type: 'application/json',
    });
    triggerFileDownload(blob, 'revoked-badges.json');
    announce(
      `Downloaded revoked-badges.json (${fileObj.revokedBadgeIds.length} badge numbers, zero names or photos). Host this on your own website or cloud storage.`
    );
  };

  const handleDownloadPrintableCard = async (worker: CompanyWorkerRecord) => {
    if (!selectedQrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1012; // Standard CR80 ID card aspect ratio at 300 DPI
    canvas.height = 638;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clean dark card background
    ctx.fillStyle = '#090f1f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top structural header band
    ctx.fillStyle = '#111b33';
    ctx.fillRect(0, 0, canvas.width, 118);
    ctx.strokeStyle = 'rgba(56,189,248,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 118);
    ctx.lineTo(canvas.width, 118);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(companyName.slice(0, 34), 44, 62);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `STEARSafe Self-Proving Badge  ·  ${worker.badgeType === 'permanent' ? 'Permanent Staff' : 'Temporary Contractor'}`,
      44,
      96
    );

    // Worker photo
    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    try {
      const portraitImg = await loadImg(worker.photoDataUrl);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(44, 156, 220, 220, 20);
      ctx.clip();
      ctx.drawImage(portraitImg, 44, 156, 220, 220);
      ctx.restore();
    } catch {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(44, 156, 220, 220);
    }

    // Worker identity & schedule text
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(worker.workerName, 294, 206);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(worker.role, 294, 248);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 20px monospace';
    ctx.fillText(`Badge ID: ${worker.badgeId}`, 294, 300);
    ctx.fillText(`Days: ${worker.allowedDays.join(', ')}`, 294, 336);
    ctx.fillText(`Hours: ${worker.shiftStart} – ${worker.shiftEnd}`, 294, 372);

    // Bottom verification line
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Expires: ${formatShortDateTime(worker.expiresAt)}`, 44, 434);
    ctx.fillText(
      `Company Key: ${keyBundle?.companyKeyId || 'Local ECDSA P-256'}  ·  Zero STEARSafe Storage`,
      44,
      468
    );

    ctx.fillStyle = worker.revoked ? '#f87171' : '#34d399';
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      worker.revoked ? 'STATUS: TURNED OFF / REVOKED' : 'SCAN QR WITH ANY PHONE TO VERIFY ON THE SPOT',
      44,
      584
    );

    // Right-side scannable ECDSA QR code
    try {
      const qrImg = await loadImg(selectedQrDataUrl);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(654, 156, 314, 314, 18);
      ctx.fill();
      ctx.drawImage(qrImg, 668, 170, 286, 286);
    } catch {
      // Skip if QR unavailable
    }

    canvas.toBlob((blob) => {
      if (blob) {
        triggerFileDownload(blob, `${worker.badgeId}-printable-id-card.png`);
        announce(`Downloaded printable CR80 ID card for ${worker.workerName}.`);
      }
    }, 'image/png');
  };

  const handleDownloadWalletPass = async (worker: CompanyWorkerRecord) => {
    if (!selectedQrDataUrl) return;

    // 1. Render vertical Phone Wallet / Lock-Screen Pass PNG (750 x 1200)
    const canvas = document.createElement('canvas');
    canvas.width = 750;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#070c18';
      ctx.fillRect(0, 0, 750, 1200);

      ctx.fillStyle = '#111b33';
      ctx.fillRect(0, 0, 750, 180);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(companyName.slice(0, 28), 48, 86);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('STEARSafe Worker Wallet Pass', 48, 132);

      const loadImg = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      try {
        const portraitImg = await loadImg(worker.photoDataUrl);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(48, 224, 180, 180, 24);
        ctx.clip();
        ctx.drawImage(portraitImg, 48, 224, 180, 180);
        ctx.restore();
      } catch {
        // Fallback already covered
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 42px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(worker.workerName, 256, 286);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(worker.role, 256, 330);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 22px monospace';
      ctx.fillText(`${worker.badgeId} · ${worker.badgeType}`, 256, 376);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`Schedule: ${worker.allowedDays.join(', ')} (${worker.shiftStart}–${worker.shiftEnd})`, 48, 466);
      ctx.fillText(`Valid until: ${formatShortDateTime(worker.expiresAt)}`, 48, 508);

      try {
        const qrImg = await loadImg(selectedQrDataUrl);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(145, 570, 460, 460, 28);
        ctx.fill();
        ctx.drawImage(qrImg, 170, 595, 410, 410);
      } catch {
        // Skip QR if missing
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Signed on company device · Zero STEARSafe data stored', 375, 1110);

      canvas.toBlob((blob) => {
        if (blob) {
          triggerFileDownload(blob, `${worker.badgeId}-phone-wallet-pass.png`);
        }
      }, 'image/png');
    }

    // 2. Also export Apple/Google Wallet pass JSON definition
    const passManifest = {
      formatVersion: 1,
      passType: 'STEARSafe-ZeroHoneypot-WorkerPass',
      organizationName: companyName,
      serialNumber: worker.badgeId,
      description: `${worker.workerName} — ${worker.role}`,
      barcode: {
        format: 'PKBarcodeFormatQR',
        message: worker.signedToken,
        messageEncoding: 'iso-8859-1',
      },
      expirationDate: worker.expiresAt,
      fields: {
        workerName: worker.workerName,
        role: worker.role,
        badgeType: worker.badgeType,
        schedule: `${worker.allowedDays.join(', ')} ${worker.shiftStart}-${worker.shiftEnd}`,
      },
    };
    triggerFileDownload(
      new Blob([JSON.stringify(passManifest, null, 2)], { type: 'application/json' }),
      `${worker.badgeId}-wallet-pass.json`
    );
    announce(`Downloaded phone wallet pass image and pass file for ${worker.workerName}.`);
  };

  const handleCopySignedToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      setErrorNotice('Could not copy to clipboard.');
    }
  };

  const handleTestBadgeInScanner = async (worker: CompanyWorkerRecord, useLiveRotating = true) => {
    setActiveTab('scanner');
    const tokenToTest =
      useLiveRotating && worker.badgeId === selectedWorker?.badgeId && liveRotatingToken
        ? liveRotatingToken
        : worker.signedToken;
    setScannerInput(tokenToTest);
    await runVerification(tokenToTest, worker.photoDataUrl);
  };

  const handleSimulateStaleScreenshot = async () => {
    const source = selectedWorker || workers[0];
    if (!source || !keyBundle) return;
    // Sign a rotating live QR token from 2 minutes ago to prove stale screenshots are rejected
    const twoMinutesAgoMs = Date.now() - 120_000;
    const { token } = await signLiveRotatingBadgeToken(
      source,
      companyName,
      revocationListUrl,
      keyBundle,
      twoMinutesAgoMs
    );
    setActiveTab('scanner');
    setScannerInput(token);
    await runVerification(token, source.photoDataUrl);
  };

  const handleSimulateTamperedBadge = async () => {
    const source = selectedWorker || workers[0];
    if (!source) return;
    // Flip a character inside the ECDSA signature segment so cryptographic verification rejects it
    const parts = source.signedToken.split('.');
    if (parts.length !== 4) return;
    const origSig = parts[2];
    const flippedChar = origSig[0] === 'A' ? 'B' : 'A';
    const tampered = `${parts[0]}.${parts[1]}.${flippedChar}${origSig.slice(1)}.${parts[3]}`;
    setScannerInput(tampered);
    await runVerification(tampered, source.photoDataUrl);
  };

  const activeCount = workers.filter((w) => !w.revoked).length;
  const revokedCount = workers.filter((w) => w.revoked).length;

  return (
    <div className="space-y-8">
      {/* Header & Workspace Mode Switcher */}
      <div className="border-b border-white/10 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-cyan-400">
            STEARSafe Verified Badges · Zero-Honeypot Architecture
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
            STEARSafe Badges
          </h1>
          <p className="text-sm text-neutral-300 leading-relaxed">
            Everything stays on this device. STEARSafe never receives names, photos, background
            checks, or tax forms.
          </p>
        </div>

        {/* Plain-English 3-Tab Segmented Control */}
        <div
          role="tablist"
          aria-label="Badge Office Sections"
          className="inline-flex items-center gap-1 p-1 bg-[#0b1120] border border-white/10 rounded-xl self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'worker_badge'}
            onClick={() => setActiveTab('worker_badge')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
              activeTab === 'worker_badge'
                ? 'bg-cyan-500 text-neutral-950'
                : 'text-neutral-300 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>My Badge</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'employer'}
            onClick={() => setActiveTab('employer')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
              activeTab === 'employer'
                ? 'bg-cyan-500 text-neutral-950'
                : 'text-neutral-300 hover:text-white'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Company</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'scanner'}
            onClick={() => setActiveTab('scanner')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
              activeTab === 'scanner'
                ? 'bg-cyan-500 text-neutral-950'
                : 'text-neutral-300 hover:text-white'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>Check a Badge</span>
          </button>
        </div>
      </div>

      {/* Quiet Unboxed Key Metrics Line */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-neutral-400">
        <span>
          Company Key:{' '}
          <strong className="font-mono tabular-nums text-white">
            {keyBundle?.companyKeyId || 'Generating...'}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Active Badges:{' '}
          <strong className="font-mono tabular-nums text-emerald-400">{activeCount}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Turned Off:{' '}
          <strong className="font-mono tabular-nums text-rose-400">{revokedCount}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>Server Storage: <strong className="text-white">0 bytes at STEARSafe</strong></span>
      </div>

      {/* Inline Feedback Notices */}
      {statusNotice && (
        <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-sm text-emerald-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice('')}
            className="text-xs text-emerald-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorNotice && (
        <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/30 text-sm text-rose-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice('')}
            className="text-xs text-rose-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: EMPLOYER BADGE OFFICE                                        */}
      {/* =================================================================== */}
      {activeTab === 'employer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Add Worker + Company Setup & Encrypted Backup */}
          <div className="lg:col-span-5 space-y-6">
            {/* Add Worker & Sign Badge */}
            <form
              onSubmit={handleIssueWorkerBadge}
              className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-white">Add Worker &amp; Sign Badge</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Signed locally with your company key. Nothing leaves this device.
                  </p>
                </div>
                <UserPlus className="w-5 h-5 text-cyan-400 shrink-0" />
              </div>

              {/* Photo Picker */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-neutral-900 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                  {newPhotoDataUrl ? (
                    <img
                      src={newPhotoDataUrl}
                      alt="Worker badge preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-sm font-semibold text-cyan-300">
                      {getInitials(newWorkerName || 'New Worker')}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <label className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-medium text-white cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Upload Worker Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleWorkerPhotoUpload}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-[11px] text-neutral-400">
                    Stays on your device for face-to-face badge checks.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Worker Name</span>
                  <input
                    type="text"
                    required
                    value={newWorkerName}
                    onChange={(e) => setNewWorkerName(e.target.value)}
                    placeholder="e.g. Jordan S."
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Role / Job Title</span>
                  <input
                    type="text"
                    required
                    value={newWorkerRole}
                    onChange={(e) => setNewWorkerRole(e.target.value)}
                    placeholder="e.g. Delivery Driver"
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                </label>
              </div>

              {/* Permanent vs Temporary */}
              <div className="space-y-1.5">
                <span className="text-xs text-neutral-300 block">Worker Type</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['permanent', 'temporary'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setNewBadgeType(type)}
                      className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        newBadgeType === type
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#050811] border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {type === 'permanent' ? 'Permanent Staff' : 'Temporary / Contractor'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Allowed Days */}
              <div className="space-y-1.5">
                <span className="text-xs text-neutral-300 block">Approved Workdays</span>
                <div className="grid grid-cols-7 gap-1.5">
                  {ALL_WEEKDAYS.map((day) => {
                    const selected = newAllowedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleAllowedDay(day)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-cyan-500 text-neutral-950 border-cyan-400'
                            : 'bg-[#050811] text-neutral-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shift Hours + Short-Life Renewal */}
              <div className="grid grid-cols-2 gap-4">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Shift Start</span>
                  <input
                    type="time"
                    value={newShiftStart}
                    onChange={(e) => setNewShiftStart(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Shift End</span>
                  <input
                    type="time"
                    value={newShiftEnd}
                    onChange={(e) => setNewShiftEnd(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-neutral-300 block">
                  Short-Life Auto-Expiry (Built-in Safety Shut-Off)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'daily' as const, label: 'Daily (24h)' },
                    { id: 'shift' as const, label: 'End of Shift' },
                    { id: 'custom' as const, label: 'Custom Date' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewRenewalPolicy(opt.id)}
                      className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        newRenewalPolicy === opt.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#050811] border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {newRenewalPolicy === 'custom' && (
                  <input
                    type="datetime-local"
                    value={newCustomExpiry}
                    onChange={(e) => setNewCustomExpiry(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={isIssuing || !keyBundle}
                className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-neutral-950 font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isIssuing ? 'Signing on Device...' : 'Sign & Issue Worker Badge'}</span>
              </button>
            </form>

            {/* Encrypted Company Cloud Backup & Instant-Off Controls */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Company-Owned Backup &amp; Instant-Off List
                </h2>
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                  If this device is lost without a backup, STEARSafe cannot recover your badge
                  records because STEARSafe never held them. Save an encrypted backup to your own
                  Google Drive, iCloud, or OneDrive.
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-white/10">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Company Name on Badges</span>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Your Company Turned-Off List URL (Optional)</span>
                  <input
                    type="url"
                    value={revocationListUrl}
                    onChange={(e) => setRevocationListUrl(e.target.value)}
                    placeholder="https://yourcompany.com/revoked-badges.json"
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadRevocationList}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-rose-400" />
                    <span>Download revoked-badges.json ({revokedCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateCompanyKey}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Rotate Secret Key</span>
                  </button>
                </div>
              </div>

              {/* AES-256-GCM Encrypted Export */}
              <div className="space-y-3 pt-4 border-t border-white/10">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Save Encrypted Backup to Your Cloud</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={backupPassphrase}
                    onChange={(e) => setBackupPassphrase(e.target.value)}
                    placeholder="Create backup passphrase (6+ chars)"
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={handleExportEncryptedBackup}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Download Backup
                  </button>
                </div>
              </div>

              {/* Restore Encrypted Backup */}
              <div className="space-y-3 pt-4 border-t border-white/10">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <FileKey2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Restore From Your Cloud Backup</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-medium text-neutral-200 cursor-pointer inline-flex items-center gap-2">
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{pendingRestoreFilename || 'Choose Backup File'}</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleSelectRestoreFile}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="password"
                    value={restorePassphrase}
                    onChange={(e) => setRestorePassphrase(e.target.value)}
                    placeholder="Backup passphrase"
                    className="flex-1 min-w-[140px] min-h-[40px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={handleRestoreEncryptedBackup}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Restore
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Company Worker Roster & Direct External Compliance */}
          <div className="lg:col-span-7 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-white">Company Badge Roster</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Renew short-life badges daily or turn off any badge immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRenewAllActiveBadges}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Renew All Active</span>
                </button>
              </div>

              {/* Search + Filter Controls */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Search worker name, role, or badge number..."
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="inline-flex items-center gap-1 p-1 bg-[#050811] border border-white/10 rounded-lg self-start">
                  {(
                    [
                      { id: 'all', label: `All (${workers.length})` },
                      { id: 'active', label: `Active (${activeCount})` },
                      { id: 'revoked', label: `Turned Off (${revokedCount})` },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRosterFilter(item.id)}
                      className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        rosterFilter === item.id
                          ? 'bg-neutral-800 text-white'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Worker Rows */}
              {filteredWorkers.length === 0 ? (
                <div className="py-12 text-center border-t border-white/10 space-y-2">
                  <p className="text-sm font-medium text-neutral-300">No matching worker badges</p>
                  <p className="text-xs text-neutral-500">
                    Add a worker on the left or clear your search filter.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/10 border-t border-white/10">
                  {filteredWorkers.map((worker) => {
                    const isExpired = new Date(worker.expiresAt).getTime() < Date.now();
                    return (
                      <div
                        key={worker.badgeId}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <img
                            src={worker.photoDataUrl}
                            alt={worker.workerName}
                            className="w-12 h-12 rounded-xl object-cover bg-neutral-900 border border-white/10 shrink-0"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-sm font-semibold text-white truncate">
                                {worker.workerName}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-neutral-400">
                                {worker.badgeId}
                              </span>
                              <span aria-hidden="true" className="text-neutral-600">
                                ·
                              </span>
                              <span
                                className={`text-xs font-semibold ${
                                  worker.revoked
                                    ? 'text-rose-400'
                                    : isExpired
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                                }`}
                              >
                                {worker.revoked
                                  ? 'Turned Off'
                                  : isExpired
                                  ? 'Expired'
                                  : 'Active'}
                              </span>
                            </div>
                            <p className="text-xs text-neutral-300">
                              {worker.role} ·{' '}
                              {worker.badgeType === 'permanent' ? 'Permanent' : 'Temporary'}
                            </p>
                            <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
                              {worker.allowedDays.join(', ')} ({worker.shiftStart}–{worker.shiftEnd}) ·
                              Expires {formatShortDateTime(worker.expiresAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBadgeId(worker.badgeId);
                              setActiveTab('worker_badge');
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Open Badge
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRenewWorkerBadge(worker)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-neutral-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Renew
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleRevokeWorker(worker.badgeId)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                              worker.revoked
                                ? 'bg-emerald-950/50 hover:bg-emerald-900/50 border-emerald-500/30 text-emerald-300'
                                : 'bg-rose-950/50 hover:bg-rose-900/50 border-rose-500/30 text-rose-300'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{worker.revoked ? 'Turn On' : 'Turn Off'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Direct-to-Employer Background Checks & Payroll Privacy Guarantee */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                How STEARSafe Stays Zero-Honeypot
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-neutral-400 leading-relaxed pt-1">
                <div>
                  <p className="font-semibold text-white mb-1">Background Checks</p>
                  <p>
                    Checkr sends screening reports directly to the employer. STEARSafe never views,
                    routes, or stores reports.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-white mb-1">Payroll &amp; Tax Forms</p>
                  <p>
                    W-2s, 1099s, and Social Security numbers stay inside the company&apos;s own
                    payroll provider.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-white mb-1">Revocation Privacy</p>
                  <p>
                    Your hosted <span className="font-mono text-neutral-200">revoked-badges.json</span>{' '}
                    holds badge numbers only — zero worker names or photos.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: MY BADGE (LIVE ANTI-SCREENSHOT PHONE CARD, WALLET & PRINT)   */}
      {/* =================================================================== */}
      {activeTab === 'worker_badge' && selectedWorker && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Crisp High-Contrast White STEARSAFE VERIFIED BADGE Card */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-medium text-neutral-300 flex items-center gap-2">
                <span>Active Worker:</span>
                <select
                  value={selectedWorker.badgeId}
                  onChange={(e) => setSelectedBadgeId(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0b1120] border border-white/15 text-sm font-semibold text-white focus:outline-none focus:border-cyan-400"
                >
                  {workers.map((w) => (
                    <option key={w.badgeId} value={w.badgeId}>
                      {w.workerName} ({w.badgeId})
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-xs text-cyan-300">
                Badge from <strong className="text-white">{companyName}</strong> active on this
                device.
              </span>
            </div>

            {/* Iconic High-Contrast White Verified Badge Card (Porch & Ring-Camera Scannable) */}
            <div className="max-w-md mx-auto lg:mx-0 rounded-[28px] bg-white text-slate-950 shadow-2xl shadow-black/50 overflow-hidden border border-white/20">
              <div className="px-6 pt-6 pb-6 flex flex-col items-center text-center space-y-4">
                {/* Top Status Eyebrow */}
                <p
                  className={`text-xs font-extrabold tracking-[0.14em] uppercase ${
                    selectedWorker.revoked ? 'text-rose-600' : 'text-sky-700'
                  }`}
                >
                  {selectedWorker.revoked
                    ? 'BADGE TURNED OFF BY COMPANY'
                    : 'STEARSAFE VERIFIED BADGE'}
                </p>

                {/* Face-Comparison Portrait Photo */}
                <div className="relative">
                  <img
                    src={selectedWorker.photoDataUrl}
                    alt={selectedWorker.workerName}
                    className={`w-24 h-24 rounded-2xl object-cover bg-slate-900 border-2 ${
                      selectedWorker.revoked ? 'border-rose-500 grayscale' : 'border-sky-500/40'
                    }`}
                  />
                  {!selectedWorker.revoked && (
                    <span
                      title="Signed by company device"
                      className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-emerald-500 text-white border-2 border-white flex items-center justify-center shadow"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                  )}
                </div>

                {/* Worker Name, Role, Company & Shift Hours */}
                <div className="space-y-1">
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
                    {selectedWorker.workerName}
                  </h2>
                  <p className="text-base font-semibold text-slate-800">{selectedWorker.role}</p>
                  <p className="text-sm text-slate-600">{companyName}</p>
                  <p className="text-xs font-mono tabular-nums text-slate-500 pt-0.5">
                    {selectedWorker.allowedDays.join(', ')} · {selectedWorker.shiftStart}–
                    {selectedWorker.shiftEnd} ·{' '}
                    {selectedWorker.badgeType === 'permanent' ? 'Permanent' : 'Temporary'}
                  </p>
                </div>

                {/* Anti-Screenshot Smooth Countdown Bar + Live Ticking Clock */}
                <div className="w-full space-y-2.5 pt-1">
                  <div
                    className="w-full h-2 rounded-full bg-slate-200 overflow-hidden"
                    role="progressbar"
                    aria-label="Live QR code refresh countdown"
                    aria-valuenow={secondsUntilRotation}
                    aria-valuemin={0}
                    aria-valuemax={LIVE_QR_ROTATION_SECONDS}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-1000 ease-linear ${
                        selectedWorker.revoked ? 'bg-rose-500' : 'bg-cyan-500'
                      }`}
                      style={{ width: `${rotationProgressPct}%` }}
                    />
                  </div>
                  <p className="text-lg font-bold font-mono tabular-nums tracking-wider text-slate-950">
                    {formatLiveClock(liveClockMs)}
                  </p>
                </div>

                {/* Large High-Contrast 30-Second Rotating QR Code */}
                <div className="py-1">
                  {liveQrDataUrl || selectedQrDataUrl ? (
                    <img
                      src={liveQrDataUrl || selectedQrDataUrl}
                      alt={`Live rotating verification QR code for ${selectedWorker.workerName}`}
                      className={`w-60 h-60 block mx-auto ${
                        selectedWorker.revoked ? 'opacity-40' : ''
                      }`}
                    />
                  ) : (
                    <div className="w-60 h-60 rounded-2xl bg-slate-100 flex items-center justify-center text-xs text-slate-500">
                      Generating live code...
                    </div>
                  )}
                </div>

                {/* Live Rotation Countdown + Overall Expiration Line */}
                <p className="text-xs font-medium text-slate-600 font-mono tabular-nums">
                  {selectedWorker.revoked
                    ? `Turned off · ID ${selectedWorker.badgeId}`
                    : `Code changes in ${secondsUntilRotation}s · Good until ${formatShortDateOnly(
                        selectedWorker.expiresAt
                      )}`}
                </p>

                {/* Primary Full-Width Dark Action Button */}
                <button
                  type="button"
                  onClick={() => void handleTestBadgeInScanner(selectedWorker, true)}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <ScanLine className="w-4 h-4 text-cyan-400" />
                  <span>Check This Live Badge Now</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Anti-Screenshot Test, Wallet Pass, Printable Card & Signed Proof */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-white">
                    Live Anti-Screenshot Protection
                  </h3>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Every {LIVE_QR_ROTATION_SECONDS} seconds, this phone badge signs a brand-new QR
                    code with your company&apos;s secret key. If someone takes a screenshot and
                    tries to show it later, the scanner rejects it automatically.
                  </p>
                </div>
                <Clock className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleTestBadgeInScanner(selectedWorker, true)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold transition-colors cursor-pointer flex items-center gap-2"
                >
                  <ScanLine className="w-4 h-4" />
                  <span>Scan Live Rotating QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSimulateStaleScreenshot()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/35 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Test Stale Screenshot (Blocked)
                </button>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-4">
              <h3 className="text-base font-semibold text-white">
                Deliver to Worker (Wallet Pass &amp; Printable Card)
              </h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Printed ID cards and Wallet passes carry your shift-valid ECDSA signature so they
                scan all shift long without needing power, while turning off a badge in the Company
                office invalidates every format at once.
              </p>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadWalletPass(selectedWorker)}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Wallet className="w-5 h-5 text-cyan-400 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Download Phone Wallet Pass
                      </p>
                      <p className="text-xs text-neutral-400">
                        Vertical lock-screen PNG + Apple/Google Wallet pass manifest JSON
                      </p>
                    </div>
                  </div>
                  <Download className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadPrintableCard(selectedWorker)}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Printer className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Download Printable CR80 ID Card (300 DPI)
                      </p>
                      <p className="text-xs text-neutral-400">
                        Print-ready lanyard or wallet badge with photo, shift hours &amp; QR
                      </p>
                    </div>
                  </div>
                  <Download className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void handleCopySignedToken(liveRotatingToken || selectedWorker.signedToken)
                  }
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Copy className="w-5 h-5 text-amber-400 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {copiedToken ? 'Copied Live Signed Badge Code' : 'Copy Live Signed Code'}
                      </p>
                      <p className="text-xs text-neutral-400">
                        Paste directly into Check a Badge to test on-device verification
                      </p>
                    </div>
                  </div>
                  <QrCode className="w-4 h-4 text-neutral-400 shrink-0" />
                </button>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-neutral-300">
                  Live Rotating Cryptographic Proof (Slot #{currentRotStep})
                </h4>
                <span className="text-[11px] font-mono tabular-nums text-cyan-400">
                  Refreshes in {secondsUntilRotation}s
                </span>
              </div>
              <p className="text-[11px] font-mono break-all text-neutral-400 bg-[#050811] p-3 rounded-lg border border-white/10">
                {liveRotatingToken || selectedWorker.signedToken}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: ON-THE-SPOT BADGE SCANNER (PHONE CAMERA + RING-READY)        */}
      {/* =================================================================== */}
      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Live Camera + Manual/Quick Verification */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    On-The-Spot Phone Camera Scanner
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Verifies company signature and expiration right on this device. Nothing is sent
                    to STEARSafe and nothing is saved.
                  </p>
                </div>
                <Camera className="w-5 h-5 text-cyan-400 shrink-0" />
              </div>

              {/* Live Camera Viewport */}
              <div className="rounded-xl bg-[#050811] border border-white/10 overflow-hidden">
                {cameraActive ? (
                  <div className="relative">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-64 object-cover"
                    />
                    <div className="p-3 bg-black/75 flex items-center justify-between gap-3">
                      <span className="text-xs text-cyan-200">
                        {cameraMessage || 'Scanning for STEARSafe signed QR badge...'}
                      </span>
                      <button
                        type="button"
                        onClick={stopCameraScanner}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Stop Camera
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 text-center space-y-3">
                    <p className="text-xs text-neutral-400">
                      {cameraMessage ||
                        'Open your phone camera to scan a worker badge QR code at the door or job site.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void startCameraScanner()}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Start Camera Scan</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Paste or Tap Quick Verification */}
              <div className="space-y-3 pt-2 border-t border-white/10">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Or Paste Signed Badge Code</span>
                  <textarea
                    rows={3}
                    value={scannerInput}
                    onChange={(e) => setScannerInput(e.target.value)}
                    placeholder="Paste STEAR1.... badge code here"
                    className="w-full p-3 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void runVerification(scannerInput)}
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Verify Badge Now
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSimulateStaleScreenshot()}
                    className="min-h-[42px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Test Stale Screenshot
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSimulateTamperedBadge()}
                    className="min-h-[42px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Test Tampered Forgery
                  </button>
                </div>

                {/* Quick-Scan Any Issued Company Badge */}
                {workers.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-white/10">
                    <p className="text-xs text-neutral-400">Quick-test an issued badge:</p>
                    <div className="flex flex-wrap gap-2">
                      {workers.slice(0, 4).map((w) => (
                        <button
                          key={w.badgeId}
                          type="button"
                          onClick={() => {
                            setScannerInput(w.signedToken);
                            void runVerification(w.signedToken, w.photoDataUrl);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#050811] hover:bg-neutral-800 border border-white/15 text-xs text-neutral-200 cursor-pointer whitespace-nowrap"
                        >
                          {w.workerName} ({w.badgeId}
                          {w.revoked ? ' · Off' : ''})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Ring Doorbell Future-Ready Integration Panel */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Ring Doorbell Badge Reading (Ready for Ring Approval)
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Same self-proving QR works automatically once Ring approves camera badge
                    reading in the Ring Appstore.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRingDoorbellPreview((v) => !v)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {ringDoorbellPreview ? 'Hide Flow' : 'Preview Flow'}
                </button>
              </div>
              {ringDoorbellPreview && (
                <div className="pt-3 border-t border-white/10 text-xs text-neutral-300 space-y-2 leading-relaxed">
                  <p>
                    1. Worker holds their STEARSafe badge up to the homeowner&apos;s Ring Doorbell
                    or Security Camera.
                  </p>
                  <p>
                    2. Ring verifies the <span className="font-mono text-cyan-300">STEAR1</span>{' '}
                    signature and company turned-off list on the spot and announces the verified
                    company &amp; role to the homeowner.
                  </p>
                  <p>
                    3. Zero video clips, zero worker names, and zero photos are stored by STEARSafe.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Verification Verdict & Face Comparison */}
          <div className="lg:col-span-6">
            {!scanResult ? (
              <div className="p-8 rounded-2xl bg-[#0b1120] border border-white/10 text-center space-y-3">
                <ScanLine className="w-8 h-8 text-neutral-500 mx-auto" />
                <h3 className="text-base font-semibold text-white">Ready to Verify a Badge</h3>
                <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                  Scan a worker&apos;s QR code with your camera, paste a badge code, or tap one of
                  your issued badges on the left to see live on-device cryptographic verification.
                </p>
              </div>
            ) : (
              <div
                className={`p-6 rounded-2xl border space-y-6 ${
                  scanResult.verdict === 'verified'
                    ? 'bg-emerald-950/30 border-emerald-500/40'
                    : scanResult.verdict === 'expired' ||
                      scanResult.verdict === 'stale_screenshot' ||
                      scanResult.verdict === 'outside_schedule'
                    ? 'bg-amber-950/30 border-amber-500/40'
                    : 'bg-rose-950/30 border-rose-500/40'
                }`}
              >
                {/* Unambiguous Verdict Banner (Color + Icon + Text) */}
                <div className="flex items-start gap-3.5">
                  {scanResult.verdict === 'verified' ? (
                    <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5" />
                  ) : scanResult.verdict === 'revoked' ? (
                    <ShieldOff className="w-7 h-7 text-rose-400 shrink-0 mt-0.5" />
                  ) : scanResult.verdict === 'expired' ||
                    scanResult.verdict === 'stale_screenshot' ||
                    scanResult.verdict === 'outside_schedule' ? (
                    <Clock className="w-7 h-7 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-7 h-7 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-white">{scanResult.headline}</h3>
                    <p className="text-xs text-neutral-200 leading-relaxed">{scanResult.detail}</p>
                  </div>
                </div>

                {/* Face Comparison & Worker Identity */}
                {scanResult.payload && (
                  <div className="flex items-center gap-5 pt-4 border-t border-white/10">
                    {scanMatchedPhoto && (
                      <img
                        src={scanMatchedPhoto}
                        alt={scanResult.payload.workerName}
                        className="w-24 h-24 rounded-2xl object-cover bg-neutral-900 border border-white/15 shrink-0"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <p className="text-xl font-bold text-white truncate">
                        {scanResult.payload.workerName}
                      </p>
                      <p className="text-sm font-medium text-cyan-300">
                        {scanResult.payload.role}
                      </p>
                      <p className="text-xs text-neutral-300">{scanResult.payload.companyName}</p>
                      <p className="text-xs font-mono tabular-nums text-neutral-400">
                        {scanResult.payload.badgeId} ·{' '}
                        {scanResult.payload.badgeType === 'permanent' ? 'Permanent' : 'Temporary'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Structured Proof Checks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/10 text-xs">
                  <div className="p-3 rounded-xl bg-black/30">
                    <p className="text-neutral-400">Company Signature (ECDSA P-256)</p>
                    <p
                      className={`font-semibold mt-0.5 ${
                        scanResult.signatureValid ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {scanResult.signatureValid
                        ? 'Authentic — Matches Company Key'
                        : 'Failed — Forged or Altered'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-black/30">
                    <p className="text-neutral-400">Instant-Off Revocation Check</p>
                    <p
                      className={`font-semibold mt-0.5 ${
                        scanResult.isRevoked ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {scanResult.isRevoked
                        ? 'Revoked — Turned Off by Company'
                        : 'Clear — Not on Turned-Off List'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-black/30">
                    <p className="text-neutral-400">Anti-Screenshot Live Check</p>
                    <p
                      className={`font-semibold mt-0.5 ${
                        !scanResult.isLiveRotating
                          ? 'text-cyan-300'
                          : scanResult.liveQrFresh
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {!scanResult.isLiveRotating
                        ? 'Static Card / Wallet Pass'
                        : scanResult.liveQrFresh
                        ? 'Passed — Fresh 30s Rotating Code'
                        : 'Failed — Stale Screenshot Timed Out'}
                    </p>
                  </div>
                  {scanResult.payload && (
                    <>
                      <div className="p-3 rounded-xl bg-black/30">
                        <p className="text-neutral-400">Expiration Window</p>
                        <p
                          className={`font-mono tabular-nums font-semibold mt-0.5 ${
                            scanResult.isExpired ? 'text-amber-400' : 'text-white'
                          }`}
                        >
                          {formatShortDateTime(scanResult.payload.expiresAt)}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-black/30 sm:col-span-2">
                        <p className="text-neutral-400">Approved Days &amp; Hours</p>
                        <p
                          className={`font-mono tabular-nums font-semibold mt-0.5 ${
                            scanResult.withinSchedule ? 'text-white' : 'text-amber-400'
                          }`}
                        >
                          {scanResult.payload.allowedDays.join(', ')} ({scanResult.payload.shiftStart}
                          –{scanResult.payload.shiftEnd})
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
                  Verified locally at {formatShortDateTime(scanResult.checkedAtIso)} · Nothing sent
                  to STEARSafe · Nothing saved on this scanner
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
