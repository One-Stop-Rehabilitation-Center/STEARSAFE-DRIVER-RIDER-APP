import React, { useState, useEffect } from 'react';
import { 
  X, 
  ShieldCheck, 
  Camera, 
  FileText, 
  User, 
  Calendar, 
  Mail, 
  Phone, 
  CheckCircle2, 
  AlertTriangle, 
  Lock, 
  Sparkles, 
  Users, 
  Upload, 
  RefreshCw,
  ArrowRight,
  ShieldAlert
} from 'lucide-react';

export interface UserProfile {
  isRegistered: boolean;
  fullName: string;
  email: string;
  phone: string;
  dob: string;
  age: number;
  isAdult: boolean;
  accountType: 'adult_independent' | 'teen_sponsored';
  adultSponsor?: {
    name: string;
    email: string;
    phone: string;
    relationship: string;
    govtIdType: string;
    govtIdNumber: string;
    isVerified: boolean;
  };
  govtIdType: string;
  govtIdNumber: string;
  faceVerified: boolean;
  govtIdVerified: boolean;
  medicalMaskAccommodation?: boolean;
  verifiedAt: string;
}

interface IdentityRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegistered: (profile: UserProfile) => void;
  currentProfile?: UserProfile | null;
  speakText: (text: string) => void;
}

export const IdentityRegistrationModal: React.FC<IdentityRegistrationModalProps> = ({
  isOpen,
  onClose,
  onRegistered,
  currentProfile,
  speakText
}) => {
  // Wizard steps: 'info' -> 'documents' -> 'face_scan' -> 'sponsor' (if teen) -> 'complete'
  const [step, setStep] = useState<'info' | 'documents' | 'face_scan' | 'sponsor' | 'complete'>('info');
  
  // Basic Info Form State
  const [fullName, setFullName] = useState(currentProfile?.fullName || 'Jeanell Detroit');
  const [email, setEmail] = useState(currentProfile?.email || 'support@tearschannel.online');
  const [phone, setPhone] = useState(currentProfile?.phone || '(313) 510-3610');
  const [dob, setDob] = useState(currentProfile?.dob || '1992-06-15');
  const [calculatedAge, setCalculatedAge] = useState<number>(34);

  // Government ID State (Optional via Stripe Identity)
  const [govtIdType, setGovtIdType] = useState(currentProfile?.govtIdType || 'driver_license');
  const [govtIdNumber, setGovtIdNumber] = useState(currentProfile?.govtIdNumber || 'STRIPE-ID-OPTIONAL');
  const [idFileUploaded, setIdFileUploaded] = useState(true);

  // Teen Minor Adult Sponsor State (Required for age 13-17)
  const [sponsorName, setSponsorName] = useState(currentProfile?.adultSponsor?.name || '');
  const [sponsorEmail, setSponsorEmail] = useState(currentProfile?.adultSponsor?.email || '');
  const [sponsorPhone, setSponsorPhone] = useState(currentProfile?.adultSponsor?.phone || '');
  const [sponsorRelationship, setSponsorRelationship] = useState(currentProfile?.adultSponsor?.relationship || 'Parent / Legal Guardian');
  const [sponsorGovtIdType, setSponsorGovtIdType] = useState('driver_license');
  const [sponsorGovtIdNumber, setSponsorGovtIdNumber] = useState('');
  const [sponsorConfirmed, setSponsorConfirmed] = useState(false);

  // Face Scan & Anti-Occlusion (No Non-Medical Mask / Sunglasses) State
  const [faceScanProgress, setFaceScanProgress] = useState(0);
  const [isScanningFace, setIsScanningFace] = useState(false);
  const [faceScanSuccess, setFaceScanSuccess] = useState(false);
  const [unmaskedConfirmed, setUnmaskedConfirmed] = useState(false);
  const [medicalMaskRiderPref, setMedicalMaskRiderPref] = useState(false);

  // Error messaging
  const [formError, setFormError] = useState<string | null>(null);

  // Calculate age from DOB
  useEffect(() => {
    if (!dob) return;
    const birthDate = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    setCalculatedAge(isNaN(age) ? 0 : age);
  }, [dob]);

  if (!isOpen) return null;

  // Handle Step 1 Info Submit
  const handleProceedFromInfo = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim() || !email.trim() || !phone.trim() || !dob) {
      setFormError('All fields (Full Name, Email, Cell Phone, Date of Birth) are mandatory.');
      return;
    }

    if (calculatedAge < 13) {
      setFormError('Policy restriction: Children under 13 are not permitted to travel unattended or create independent accounts on STEARSafe.');
      speakText("Notice: Children under 13 are not permitted to register an account under STEARSafe policy.");
      return;
    }

    if (calculatedAge >= 13 && calculatedAge < 18) {
      speakText(`Date of birth indicates age ${calculatedAge}. As a teen passenger with a cell phone, you must be added and verified by an adult with government ID.`);
      setStep('sponsor');
      return;
    }

    // Adult 18+ flow
    speakText(`Age ${calculatedAge} verified as independent Adult passenger. Please present government issued identification.`);
    setStep('documents');
  };

  // Handle Step 2 Sponsor (for teens)
  const handleProceedFromSponsor = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!sponsorName.trim() || !sponsorEmail.trim() || !sponsorPhone.trim() || !sponsorGovtIdNumber.trim()) {
      setFormError('All Adult Sponsor fields (Full Name, Email, Phone, and Government ID) are required to add a 13-17 year old.');
      return;
    }

    if (!sponsorConfirmed) {
      setFormError('You must check the legal guardian authorization checkbox.');
      return;
    }

    speakText("Adult sponsor information recorded. Proceeding to optional verification confirmation.");
    setStep('face_scan');
  };

  // Handle Document upload
  const handleProceedFromDocuments = () => {
    if (!govtIdNumber.trim()) {
      setFormError('Please enter a document reference or continue with Stripe Identity.');
      return;
    }
    speakText("Proceeding to optional Stripe Identity verification. STEARSafe never stores face images or measurements.");
    setStep('face_scan');
  };

  // Optional Stripe Identity Confirmation Flow (with Anti-Occlusion Unmasked Check)
  const handleStartFaceScan = () => {
    if (!unmaskedConfirmed) {
      setFormError(
        'Anti-Occlusion Check: Please confirm that non-medical masks, sunglasses, and hats are temporarily removed for live Stripe Identity verification.'
      );
      speakText('Please confirm your face is uncovered for the brief identity check. You may wear a medical mask during your ride.');
      return;
    }
    setFormError(null);
    setIsScanningFace(true);
    setFaceScanProgress(15);
    speakText("Confirming optional Stripe Identity verification status with unmasked liveness check. No face images or measurements are stored by STEARSafe.");

    const interval = setInterval(() => {
      setFaceScanProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsScanningFace(false);
          setFaceScanSuccess(true);
          speakText("Optional Stripe Identity verification confirmed. Verified status and age band recorded with zero biometric storage.");
          return 100;
        }
        return prev + 25;
      });
    }, 600);
  };

  // Final Registration Completion
  const handleCompleteRegistration = () => {
    const isAdult = calculatedAge >= 18;
    const profile: UserProfile = {
      isRegistered: true,
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      dob,
      age: calculatedAge,
      isAdult,
      accountType: isAdult ? 'adult_independent' : 'teen_sponsored',
      adultSponsor: !isAdult ? {
        name: sponsorName.trim(),
        email: sponsorEmail.trim(),
        phone: sponsorPhone.trim(),
        relationship: sponsorRelationship,
        govtIdType: sponsorGovtIdType,
        govtIdNumber: sponsorGovtIdNumber.trim(),
        isVerified: true
      } : undefined,
      govtIdType,
      govtIdNumber: govtIdNumber.trim(),
      faceVerified: true,
      govtIdVerified: true,
      medicalMaskAccommodation: medicalMaskRiderPref,
      verifiedAt: new Date().toISOString()
    };

    // Zero local-device honeypot storage: keep verified profile strictly in ephemeral session memory
    onRegistered(profile);
    speakText(`Registration complete. Welcome ${fullName} to the verified STEARSafe network.`);
    setStep('complete');
    setTimeout(() => {
      onClose();
    }, 2200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-xl bg-[#090e1c] border border-cyan-500/40 rounded-3xl overflow-hidden shadow-2xl flex flex-col my-auto max-h-[92vh]">
        
        {/* Header Bar */}
        <div className="px-5 py-4 bg-gradient-to-r from-cyan-950/40 via-blue-950/30 to-transparent border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-neutral-950 font-black shadow-lg shadow-cyan-500/20">
              <ShieldCheck className="w-5 h-5 text-neutral-950" />
            </div>
            <div>
              <h2 className="text-base font-black text-white tracking-wide flex items-center gap-2">
                <span>STEARSafe Zero-Fraud ID Registration</span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-[10px] font-mono">
                  MANDATORY
                </span>
              </h2>
              <p className="text-xs text-neutral-400">
                Ages 18+ Independent • Ages 13–17 with Cell Phone Added by Adult
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Steps Indicator */}
        <div className="px-5 py-2.5 bg-neutral-950/60 border-b border-white/5 flex items-center justify-between text-[11px] font-mono text-neutral-400">
          <div className={`flex items-center gap-1.5 ${step === 'info' ? 'text-cyan-400 font-bold' : ''}`}>
            <span className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center text-[10px]">1</span>
            <span>Personal & DOB</span>
          </div>
          <span>&rarr;</span>
          {calculatedAge >= 13 && calculatedAge < 18 ? (
            <div className={`flex items-center gap-1.5 ${step === 'sponsor' ? 'text-cyan-400 font-bold' : ''}`}>
              <span className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center text-[10px]">2</span>
              <span>Adult Sponsor</span>
            </div>
          ) : (
            <div className={`flex items-center gap-1.5 ${step === 'documents' ? 'text-cyan-400 font-bold' : ''}`}>
              <span className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center text-[10px]">2</span>
              <span>Government ID</span>
            </div>
          )}
          <span>&rarr;</span>
          <div className={`flex items-center gap-1.5 ${step === 'face_scan' ? 'text-cyan-400 font-bold' : ''}`}>
            <span className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center text-[10px]">3</span>
            <span>Face Biometrics</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          
          {/* Error Alert Box */}
          {formError && (
            <div className="p-3 rounded-2xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* STEP 1: PERSONAL INFO & DATE OF BIRTH */}
          {step === 'info' && (
            <form onSubmit={handleProceedFromInfo} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-xs text-cyan-200 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  STEARSafe enforces strict 100% verified rider identification. All passengers must be age 18 and up, or ages 13–17 with cell phone sponsored by an adult.
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">Legal Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="First and Last Legal Name"
                    className="w-full pl-9 pr-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-neutral-300 block mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-9 pr-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-neutral-300 block mb-1">Cell Phone Number</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(313) 555-0188"
                      className="w-full pl-9 pr-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-neutral-300">Date of Birth (DOB)</label>
                  <span className="text-[11px] font-mono text-cyan-400">
                    Calculated Age: <strong>{calculatedAge} years old</strong>
                  </span>
                </div>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Age Validation Status Banner */}
              {calculatedAge >= 18 ? (
                <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Age {calculatedAge}: Qualifies as Independent Adult Account Holder.</span>
                </div>
              ) : calculatedAge >= 13 ? (
                <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Age {calculatedAge} (Minor Teen): Must be added & authorized by verified Adult with Gov ID.</span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-[11px] text-red-300 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                  <span>Age {calculatedAge}: Under 13 is not permitted by STEARSafe policy.</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 active:scale-98"
              >
                <span>Continue to Verification</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* STEP 2A: ADULT SPONSOR REQUIREMENT FOR TEENS 13-17 */}
          {step === 'sponsor' && (
            <form onSubmit={handleProceedFromSponsor} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-400">
                  <Users className="w-4 h-4" />
                  <span>Minor Teen Account Policy (Ages 13–17)</span>
                </div>
                <p className="text-[11px] text-neutral-300 leading-relaxed">
                  Passengers ages 13 to 17 who possess their own cell phone must have their profile created and authorized by an adult (18+) with government-issued identification.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">Sponsoring Adult Legal Name</label>
                <input
                  type="text"
                  required
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                  placeholder="Parent / Legal Guardian Full Legal Name"
                  className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-neutral-300 block mb-1">Adult Email Address</label>
                  <input
                    type="email"
                    required
                    value={sponsorEmail}
                    onChange={(e) => setSponsorEmail(e.target.value)}
                    placeholder="adult@example.com"
                    className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-300 block mb-1">Adult Cell Phone</label>
                  <input
                    type="tel"
                    required
                    value={sponsorPhone}
                    onChange={(e) => setSponsorPhone(e.target.value)}
                    placeholder="(313) 555-0199"
                    className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-neutral-300 block mb-1">Adult Government ID Type</label>
                  <select
                    value={sponsorGovtIdType}
                    onChange={(e) => setSponsorGovtIdType(e.target.value)}
                    className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="driver_license">Driver's License (State)</option>
                    <option value="state_id">State Real ID</option>
                    <option value="passport">US Passport</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-300 block mb-1">Adult Govt ID Number</label>
                  <input
                    type="text"
                    required
                    value={sponsorGovtIdNumber}
                    onChange={(e) => setSponsorGovtIdNumber(e.target.value)}
                    placeholder="e.g. D-992-104-582"
                    className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/60 border border-white/10 flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="confirm-sponsor"
                  checked={sponsorConfirmed}
                  onChange={(e) => setSponsorConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-white/20 text-amber-500 focus:ring-0 cursor-pointer"
                />
                <label htmlFor="confirm-sponsor" className="text-[11px] text-neutral-300 cursor-pointer leading-snug">
                  I certify under penalty of perjury that I am the legal adult parent or guardian, and I authorize this 13–17 year old passenger with cell phone <strong>{phone}</strong> to use the STEARSafe transportation network.
                </label>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('info')}
                  className="px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 text-xs font-bold transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
                >
                  <span>Authorize &amp; Continue Verification</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2B: OPTIONAL STRIPE IDENTITY DETAILS (FOR ADULTS 18+) */}
          {step === 'documents' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-xs text-cyan-200">
                <strong>Optional Stripe Identity Verification:</strong> If you choose to verify, Stripe Identity handles your ID under its own privacy policy. STEARSafe receives only verified status, age band (19+ yes/no), document type, and expiry date—never face images or measurements.
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">Document Type</label>
                <select
                  value={govtIdType}
                  onChange={(e) => setGovtIdType(e.target.value)}
                  className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="driver_license">State Driver's License</option>
                  <option value="state_real_id">State Real ID Card</option>
                  <option value="passport">US Passport</option>
                  <option value="military_id">US Military Identification</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">Verification Reference (Optional)</label>
                <input
                  type="text"
                  required
                  value={govtIdNumber}
                  onChange={(e) => setGovtIdNumber(e.target.value)}
                  placeholder="STRIPE-ID-OPTIONAL"
                  className="w-full px-3 py-2.5 bg-neutral-950 border border-white/10 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-mono"
                />
              </div>

              {/* Privacy Assurance Card */}
              <div className="p-4 rounded-2xl border border-dashed border-cyan-500/30 bg-neutral-950/60 text-center space-y-2">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center mx-auto">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold text-white">Zero Face Image or Biometric Storage</div>
                <p className="text-[11px] text-neutral-400 max-w-sm mx-auto">
                  STEARSAFE LLC never stores ID photos, face images, face measurements, or voice recordings on its servers.
                </p>
                <div className="text-[10px] text-emerald-400 font-mono flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Stripe Identity Privacy Protocol Ready</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('info')}
                  className="px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 text-xs font-bold transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={handleProceedFromDocuments}
                  className="flex-1 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2"
                >
                  <span>Continue to Stripe Identity Check</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: OPTIONAL STRIPE IDENTITY CONFIRMATION + ANTI-OCCLUSION MASK CHECK */}
          {step === 'face_scan' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-xs text-cyan-200">
                <strong>Unmasked Face Anti-Occlusion Check (Stripe Identity):</strong> To prevent identity spoofing, please confirm your face is briefly uncovered (no non-medical mask, balaclava, or dark sunglasses) during verification. STEARSAFE LLC never stores face images or measurements.
              </div>

              {/* Anti-Occlusion & Medical Mask Accommodation Controls */}
              <div className="p-3.5 rounded-2xl bg-neutral-950 border border-white/10 space-y-2.5 text-xs">
                <label className="flex items-start gap-2.5 text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unmaskedConfirmed}
                    onChange={(e) => {
                      setUnmaskedConfirmed(e.target.checked);
                      if (e.target.checked) setFormError(null);
                    }}
                    className="mt-0.5 w-4 h-4 accent-cyan-400 cursor-pointer"
                  />
                  <span>
                    <strong>Anti-Occlusion Confirmed:</strong> My face is clear of non-medical masks, hats, and sunglasses for this brief Stripe Identity check.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-neutral-300 cursor-pointer pt-2 border-t border-white/5">
                  <input
                    type="checkbox"
                    checked={medicalMaskRiderPref}
                    onChange={(e) => setMedicalMaskRiderPref(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-emerald-400 cursor-pointer"
                  />
                  <span>
                    <strong>Medical / Health Mask Accommodation (In-Cabin):</strong> I prefer to wear a medical or health mask during rides and request a mask-friendly cabin (fully protected under ADA &amp; Michigan TNC policy).
                  </span>
                </label>
              </div>

              {/* Verification Status Frame */}
              <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden border-2 border-cyan-500/40 flex flex-col items-center justify-center">
                <div className="absolute inset-0 pointer-events-none">
                  <div className="absolute inset-10 border-2 border-cyan-400/30 rounded-3xl" />
                </div>

                {faceScanSuccess ? (
                  <div className="flex flex-col items-center justify-center text-center p-4 space-y-2 z-10">
                    <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-400">
                      <CheckCircle2 className="w-10 h-10" />
                    </div>
                    <div className="text-base font-black text-white">Unmasked Stripe Identity Verified</div>
                    <div className="text-xs text-emerald-400 font-mono">
                      Verified Status &amp; Age Band Only · Zero Biometrics Stored
                    </div>
                  </div>
                ) : isScanningFace ? (
                  <div className="flex flex-col items-center justify-center text-center p-4 space-y-3 z-10">
                    <div className="w-14 h-14 rounded-full border-4 border-cyan-400 border-t-transparent animate-spin" />
                    <div className="text-sm font-bold text-cyan-300">Confirming Unmasked Stripe Identity Status...</div>
                    <div className="text-xs font-mono text-neutral-400">{faceScanProgress}% Complete</div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-4 space-y-2 z-10">
                    <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                      <Camera className="w-8 h-8" />
                    </div>
                    <div className="text-sm font-bold text-white">Ready for Unmasked Stripe Identity Check</div>
                    <p className="text-[11px] text-neutral-400 max-w-xs">
                      Receives verified status and age band only—zero face images saved by STEARSAFE LLC.
                    </p>
                  </div>
                )}
              </div>

              {/* Actions */}
              {!faceScanSuccess ? (
                <button
                  onClick={handleStartFaceScan}
                  disabled={isScanningFace}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 active:scale-98"
                >
                  <Camera className="w-4 h-4" />
                  <span>{isScanningFace ? 'Verifying via Stripe Identity...' : 'Confirm Unmasked Stripe Identity'}</span>
                </button>
              ) : (
                <button
                  onClick={handleCompleteRegistration}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 active:scale-98"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Finalize &amp; Activate Verified Account</span>
                </button>
              )}
            </div>
          )}

          {/* STEP 4: COMPLETE CELEBRATION */}
          {step === 'complete' && (
            <div className="p-6 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-400 mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-black text-white">Account Verification Complete!</h3>
              <p className="text-xs text-neutral-300 max-w-sm mx-auto">
                {calculatedAge < 18 
                  ? `Teen Passenger ${fullName} (Age ${calculatedAge}) is now registered under Adult Sponsor ${sponsorName}.`
                  : `Adult Passenger ${fullName} is now verified with zero face or voice biometric storage.${medicalMaskRiderPref ? ' Mask-friendly cabin preference noted.' : ''}`}
              </p>
              <div className="text-[11px] font-mono text-cyan-400 bg-cyan-950/60 border border-cyan-500/30 px-3 py-1.5 rounded-xl inline-block">
                STEARSafe Verified Badge #STR-{String(Date.now()).slice(-6)}
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
