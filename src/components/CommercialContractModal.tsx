import React, { useState } from 'react';
import { 
  X, 
  FileText, 
  Download, 
  Copy, 
  Check, 
  ShieldCheck, 
  Building2, 
  Truck, 
  ShoppingBag, 
  Pill, 
  Gamepad2, 
  Wrench, 
  DollarSign, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  ExternalLink,
  ChevronRight,
  Sparkles,
  Layers,
  ArrowRight
} from 'lucide-react';

interface CommercialContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  speakText: (text: string) => void;
}

type DeliveryCategory = 'food' | 'medical' | 'grocery' | 'bigbox';

export const CommercialContractModal: React.FC<CommercialContractModalProps> = ({
  isOpen,
  onClose,
  speakText
}) => {
  const [activeTab, setActiveTab] = useState<'generator' | 'blueprint' | 'pwa_architecture'>('generator');
  const [category, setCategory] = useState<DeliveryCategory>('bigbox');
  const [merchantName, setMerchantName] = useState('[Merchant legal name]');
  const [merchantContact, setMerchantContact] = useState('Store Operations & Logistics Dispatch');
  const [territory, setTerritory] = useState('Detroit Metro, Wayne & Oakland Counties');
  const [baseFee, setBaseFee] = useState('8.50');
  const [perMileFee, setPerMileFee] = useState('1.50');
  const [slaTime, setSlaTime] = useState('45');
  const [insuranceCoverage, setInsuranceCoverage] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  if (!isOpen) return null;

  const getCategoryDetails = () => {
    switch (category) {
      case 'medical':
        return {
          title: 'Pharmacy, Medical Supply & Durable Medical Equipment Delivery',
          clauses: [
            'Before any item with a patient label is moved, Merchant and Provider sign a HIPAA Business Associate Agreement. Drivers see only the recipient name, address and a sealed package.',
            'Merchant seals each package; driver checks the seal is intact before accepting it and records the receiver name at handoff.',
            'Temperature-sensitive items (for example insulin, 36°F to 46°F) travel only in a cooler the Merchant supplies and packs.',
            'No controlled substances (DEA Schedules II to V) unless both parties agree in writing and the law allows it.',
            'Medical rides (NEMT) are not part of this agreement.'
          ]
        };
      case 'food':
        return {
          title: 'Prepared Food, Restaurant Catering & Bakery Delivery',
          clauses: [
            'Merchant prepares and packs food under the Michigan Food Law and Detroit Health Department rules.',
            'Drivers carry food in insulated bags (hot food at 140°F or above, cold food at 40°F or below).',
            'Bags are sealed by the Merchant; the driver never opens food packaging.',
            'Curbside, counter or no-contact handoff, with the receiver name recorded.',
            'Who pays to replace a spilled or damaged order is set in Section 4.'
          ]
        };
      case 'grocery':
        return {
          title: 'Supermarket, Produce & Bulk Grocery Logistics',
          clauses: [
            'Cold and frozen items travel in Merchant-supplied insulated totes and are delivered within the agreed window.',
            'Merchant confirms the order is complete before the driver accepts it.',
            'Substitutions are approved by the customer with the Merchant before pickup.',
            'Single cases up to 50 lbs; heavier orders are scheduled as freight.',
            'Reusable totes, if used, are returned on the next delivery.'
          ]
        };
      case 'bigbox':
      default:
        return {
          title: 'Retail, Electronics & Hardware Delivery',
          clauses: [
            'High-value items (electronics, power tools, building materials) are handed only to the named customer, whose name is recorded at handoff.',
            'Merchant records serial numbers before release; the driver does not open packages.',
            'Oversized items are strapped and kept dry; items that do not fit a passenger vehicle are scheduled as freight.',
            'If no one is there to receive a high-value item, the driver returns it to the Merchant.',
            'Provider does not verify the identity of the Merchant\'s buyer; payment fraud screening stays with the Merchant.'
          ]
        };
    }
  };

  const details = getCategoryDetails();

  const generatedContractText = `================================================================================
DRAFT FOR DISCUSSION: NOT SIGNED. HAVE A MICHIGAN ATTORNEY REVIEW BEFORE SIGNING.
COMMERCIAL DELIVERY SERVICE AGREEMENT
STEARSAFE DELIVERY
================================================================================

PARTIES:
1. PROVIDER: STEARSAFE (EIN 42-5310626), operating the STEARSafe app (patent pending)
   Business address: [business mailing address]
   Contact: Jeanell Land, Founder · (313) 510-3610

2. COMMERCIAL MERCHANT: ${merchantName}
   Operations Department: ${merchantContact}
   Operational Territory: ${territory}
   Effective Date: [date both parties sign]

--------------------------------------------------------------------------------
1. SCOPE OF SERVICES & CATEGORY SPECIFICATIONS:
   Category: ${details.title}
   
   The Logistics Provider agrees to provide dedicated on-demand, same-day, and
   scheduled commercial delivery services originating from Merchant's retail 
   stores, fulfillment centers, or distribution docks to designated commercial 
   and residential consignees throughout the specified Territory.

2. SPECIFIC REGULATORY & SAFETY CLAUSES:
${details.clauses.map((c, i) => `   2.${i + 1}. ${c}`).join('\n')}

3. SERVICE LEVEL AGREEMENT (SLA) & PERFORMANCE STANDARDS:
   - Target pickup: a driver is assigned within 15 minutes of the order.
   - Target delivery window: ${slaTime} minutes from pickup.
   - These are targets, not guarantees. Late deliveries are reviewed monthly;
     remedies, if any, are set in Section 8.
   - Drivers pass a background check, carry a profile photo, and stop for a
     15-minute break after two hours of continuous driving.

4. RATE STRUCTURE & REVENUE ALLOCATION:
   - Base delivery fee: $${baseFee} per trip (includes the first 3 miles).
   - Mileage: $${perMileFee} per additional mile.
   - Of each delivery fee, 80% is paid to the driver and 20% is kept by Provider.
     Tips go 100% to the driver.
   - Billing: invoiced every two weeks, due within 15 days.
   - Damaged or spilled orders: [who pays, and up to what amount].

5. VERIFICATION, FRAUD PREVENTION & PROOF OF DELIVERY:
   - Drivers hold a valid driver's license, pass a background check and
     carry a profile photo shown to the Merchant and recipient.
   - Each delivery records the name of the person who received it and the
     time of handoff.
   - Chargebacks on the Merchant's own sales remain the Merchant's.

6. INSURANCE, INDEMNIFICATION & CARGO COVERAGE:
   - Auto liability: [insurer, policy limits]; certificate of insurance attached.
   - Cargo loss or damage in transit: up to $${insuranceCoverage || '[amount]'} per delivery.
   - Each party is responsible for its own employees and contractors.

7. TERMINATION & DISPUTE RESOLUTION:
   - Either party may end this agreement with 30 days' written notice.
   - Michigan law applies; disputes are heard in Wayne County.

8. REMEDIES FOR MISSED TARGETS: [to be agreed]

--------------------------------------------------------------------------------
SIGNATURES (sign only after attorney review):

FOR: STEARSAFE
Signature: ____________________________________
Name: Jeanell Land
Title: Founder
Date: _________________________________________

FOR: ${merchantName}
Signature: ____________________________________
Name: _________________________________________
Title: _________________________________________
Date: _________________________________________
================================================================================`;

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedContractText);
    setCopied(true);
    speakText("Draft agreement copied.");
    setTimeout(() => setCopied(false), 3000);
  };

  const handleDownload = () => {
    const element = document.createElement("a");
    const file = new Blob([generatedContractText], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = `STEARSafe-Delivery-Agreement-DRAFT-${category}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    setDownloadSuccess(true);
    speakText("Draft agreement downloaded.");
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in">
      <div className="relative w-full max-w-4xl bg-[#090e1d] border border-cyan-500/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0c1427]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  Commercial Delivery Contract & Merchant Portal Guide
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-[10px] font-mono font-bold">
                  Draft
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Draft agreements for restaurants, pharmacies, grocers and retailers
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-neutral-800/80 hover:bg-neutral-700 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-white/10 bg-neutral-900/60 px-5 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('generator')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'generator'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Contract Generator & SLA</span>
          </button>

          <button
            onClick={() => setActiveTab('blueprint')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'blueprint'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Store Onboarding Strategy</span>
          </button>

          <button
            onClick={() => setActiveTab('pwa_architecture')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'pwa_architecture'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Separate PWA Architecture</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-sm text-neutral-300">
          
          {/* TAB 1: INTERACTIVE CONTRACT GENERATOR */}
          {activeTab === 'generator' && (
            <div className="space-y-6">
              
              {/* Category Selection Bar */}
              <div>
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider block mb-2">
                  1. Select Merchant Delivery Industry:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  
                  <button
                    onClick={() => {
                      setCategory('bigbox');
                      setMerchantName('[Merchant legal name]');
                      setBaseFee('9.50');
                      setPerMileFee('1.75');
                      speakText("Selected retail delivery.");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      category === 'bigbox'
                        ? 'bg-amber-500/20 border-amber-500/60 text-white shadow-lg'
                        : 'bg-neutral-900 border-white/5 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    <Gamepad2 className="w-5 h-5 text-amber-400 mb-1" />
                    <div className="text-xs font-bold text-white">Retail & Hardware</div>
                    <div className="text-[10px] text-neutral-400">High-value, tools, electronics</div>
                  </button>

                  <button
                    onClick={() => {
                      setCategory('medical');
                      setMerchantName('[Merchant legal name]');
                      setBaseFee('12.00');
                      setPerMileFee('2.00');
                      speakText("Selected pharmacy delivery.");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      category === 'medical'
                        ? 'bg-teal-500/20 border-teal-500/60 text-white shadow-lg'
                        : 'bg-neutral-900 border-white/5 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    <Pill className="w-5 h-5 text-teal-400 mb-1" />
                    <div className="text-xs font-bold text-white">Medical & Pharmacy</div>
                    <div className="text-[10px] text-neutral-400">BAA, sealed, cooler</div>
                  </button>

                  <button
                    onClick={() => {
                      setCategory('grocery');
                      setMerchantName('[Merchant legal name]');
                      setBaseFee('8.00');
                      setPerMileFee('1.25');
                      speakText("Selected grocery delivery.");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      category === 'grocery'
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-white shadow-lg'
                        : 'bg-neutral-900 border-white/5 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    <ShoppingBag className="w-5 h-5 text-emerald-400 mb-1" />
                    <div className="text-xs font-bold text-white">Grocery & Markets</div>
                    <div className="text-[10px] text-neutral-400">Batch, produce, heavy cargo</div>
                  </button>

                  <button
                    onClick={() => {
                      setCategory('food');
                      setMerchantName('[Merchant legal name]');
                      setBaseFee('6.50');
                      setPerMileFee('1.25');
                      speakText("Selected restaurant delivery.");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      category === 'food'
                        ? 'bg-orange-500/20 border-orange-500/60 text-white shadow-lg'
                        : 'bg-neutral-900 border-white/5 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    <Truck className="w-5 h-5 text-orange-400 mb-1" />
                    <div className="text-xs font-bold text-white">Food & Catering</div>
                    <div className="text-[10px] text-neutral-400">Hot/cold 140°F/40°F, insulated</div>
                  </button>

                </div>
              </div>

              {/* Editable Parameters */}
              <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-neutral-400 block mb-1">
                    Merchant Company Name
                  </label>
                  <input
                    type="text"
                    value={merchantName}
                    onChange={(e) => setMerchantName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-neutral-400 block mb-1">
                    Base Delivery Fee ($)
                  </label>
                  <input
                    type="text"
                    value={baseFee}
                    onChange={(e) => setBaseFee(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-neutral-400 block mb-1">
                    Target Delivery Window (minutes)
                  </label>
                  <input
                    type="text"
                    value={slaTime}
                    onChange={(e) => setSlaTime(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-neutral-400 block mb-1">
                    Per Additional Mile ($)
                  </label>
                  <input
                    type="text"
                    value={perMileFee}
                    onChange={(e) => setPerMileFee(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-neutral-400 block mb-1">
                    Cargo Coverage per Delivery ($, from your policy)
                  </label>
                  <input
                    type="text"
                    value={insuranceCoverage}
                    placeholder="Leave blank until your insurer confirms"
                    onChange={(e) => setInsuranceCoverage(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Action Buttons for Contract */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-neutral-300">
                    Live Agreement Preview:
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold">
                    Draft: attorney review needed
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopy}
                    className="px-3.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
                    <span>{copied ? 'Copied Contract' : 'Copy Text'}</span>
                  </button>

                  <button
                    onClick={handleDownload}
                    className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-neutral-950 font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-cyan-600/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadSuccess ? 'Downloaded!' : 'Download draft'}</span>
                  </button>
                </div>
              </div>

              {/* Contract Monospace Paper Display */}
              <div className="p-4 rounded-2xl bg-black/80 border border-white/10 font-mono text-[11px] leading-relaxed text-neutral-300 max-h-72 overflow-y-auto whitespace-pre-wrap select-text">
                {generatedContractText}
              </div>

            </div>
          )}

          {/* TAB 2: STORE ONBOARDING BLUEPRINT */}
          {activeTab === 'blueprint' && (
            <div className="space-y-6">
              
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-3">
                <Sparkles className="w-5 h-5 shrink-0 text-amber-400" />
                <span>
                  <strong>Merchant strategy:</strong> Start with local, owner-run Detroit stores and restaurants that can say yes on the spot. Chain stores usually route delivery deals through their corporate offices.
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Step 1 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px]">1</span>
                    <span>Talk to the person who can say yes</span>
                  </div>
                  <p className="text-xs text-neutral-300">
                    At a <strong>hardware store</strong>, ask for the contractor or pro desk. Contractors often need same-day delivery of materials and tools to job sites.
                  </p>
                  <p className="text-xs text-neutral-400">
                    At an <strong>electronics store</strong>, ask the store manager about launch-day deliveries, where porch theft is a worry.
                  </p>
                </div>

                {/* Step 2 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[10px]">2</span>
                    <span>Show three things STEARSafe does today</span>
                  </div>
                  <ul className="text-xs text-neutral-300 space-y-1.5 list-disc pl-4">
                    <li><strong>Verified drivers:</strong> Background checks and a profile photo on every delivery.</li>
                    <li><strong>Proof of delivery:</strong> The receiver's name and handoff time are recorded on every drop.</li>
                    <li><strong>Rested drivers:</strong> A 15-minute break after two hours of continuous driving.</li>
                  </ul>
                </div>

                {/* Step 3 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-orange-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-orange-500/20 flex items-center justify-center text-[10px]">3</span>
                    <span>Required Business Documentation</span>
                  </div>
                  <ul className="text-xs text-neutral-300 space-y-1 list-disc pl-4">
                    <li>IRS Form W-9 with your company's legal name and EIN</li>
                    <li>Certificate of insurance from your insurer (many merchants ask to be named as additional insured)</li>
                    <li>Direct Deposit ACH Authorization Form for weekly payouts</li>
                  </ul>
                </div>

                {/* Step 4 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-purple-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-purple-500/20 flex items-center justify-center text-[10px]">4</span>
                    <span>Pilot Program Agreement (14-30 Days)</span>
                  </div>
                  <p className="text-xs text-neutral-300">
                    Propose a 14-day pilot in 2 to 3 Detroit zip codes (for example 48226, 48201, 48202) with a 45-minute target window, then review the results together.
                  </p>
                </div>

              </div>

            </div>
          )}

          {/* TAB 3: SEPARATE PWA ARCHITECTURE */}
          {activeTab === 'pwa_architecture' && (
            <div className="space-y-6">
              
              <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 text-neutral-300 text-xs space-y-2">
                <div className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                  <Layers className="w-4 h-4" />
                  <span>How to Link Separate Progressive Web Apps (PWAs)</span>
                </div>
                <p>
                  To serve food, medical, grocery, and retail businesses efficiently, you don't need one bloated app. Planned (not built yet): <strong>3 small web apps</strong> that share STEARSafe's one dispatch system:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                
                {/* PWA 1 */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2">
                  <div className="text-xs font-mono font-bold text-amber-400">PWA 1: MERCHANT HUB</div>
                  <div className="text-xs font-bold text-white">"STEARSafe Store Terminal"</div>
                  <p className="text-[11px] text-neutral-400">
                    Runs on a store tablet or restaurant counter. Stores tap "Ready for Pickup", print bag labels, and set package weight.
                  </p>
                  <div className="text-[10px] font-mono text-cyan-400">URL: store.stearsafe.com</div>
                </div>

                {/* PWA 2 */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2">
                  <div className="text-xs font-mono font-bold text-emerald-400">PWA 2: DRIVER COCKPIT</div>
                  <div className="text-xs font-bold text-white">"STEARSafe Driver Portal"</div>
                  <p className="text-[11px] text-neutral-400">
                    Runs on driver phones. Shows nearby store pickups, opens navigation, and records who received each delivery.
                  </p>
                  <div className="text-[10px] font-mono text-cyan-400">URL: driver.stearsafe.com</div>
                </div>

                {/* PWA 3 */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2">
                  <div className="text-xs font-mono font-bold text-purple-400">PWA 3: CONSUMER TRACKER</div>
                  <div className="text-xs font-bold text-white">"STEARSafe Order Live Radar"</div>
                  <p className="text-[11px] text-neutral-400">
                    Sent via SMS text link to the customer. No app download required! Live map tracking shows the driver approaching with their order.
                  </p>
                  <div className="text-[10px] font-mono text-cyan-400">URL: track.stearsafe.com</div>
                </div>

              </div>

              {/* Technical Bridge Box */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
                <div className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>The 1-Click Order Webhook Connection</span>
                </div>
                <p className="text-xs text-neutral-300">
                  Planned: when a store system (for example Shopify, WooCommerce or a point-of-sale) receives an order, it would send STEARSafe a message like this. This endpoint does not exist yet.
                </p>
                <div className="p-3 rounded-xl bg-neutral-900 font-mono text-[11px] text-cyan-300 overflow-x-auto">
{`POST /api/v1/dispatch-order
{
  "merchantId": "SAMPLE-STORE-01",
  "category": "retail",
  "orderNumber": "A-1001",
  "pickup": { "address": "[store address]" },
  "dropoff": { "address": "[customer address]" },
  "items": ["Cordless Drill Kit", "Drywall Screws 5lb"],
  "slaMinutes": 45,
  "deliveryFee": 9.50
}`}
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-white/10 bg-[#0c1427] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-neutral-400">
            Draft template, not legal advice. Have a Michigan attorney review before anyone signs.
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-black text-xs transition-colors cursor-pointer"
          >
            Close Guide
          </button>
        </div>

      </div>
    </div>
  );
};
