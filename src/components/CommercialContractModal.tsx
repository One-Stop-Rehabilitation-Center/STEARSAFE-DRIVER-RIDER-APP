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
  const [merchantName, setMerchantName] = useState('Home Depot / GameStop Detroit Metro');
  const [merchantContact, setMerchantContact] = useState('Store Operations & Logistics Dispatch');
  const [territory, setTerritory] = useState('Detroit Metro, Wayne & Oakland Counties');
  const [baseFee, setBaseFee] = useState('8.50');
  const [perMileFee, setPerMileFee] = useState('1.50');
  const [slaTime, setSlaTime] = useState('45');
  const [insuranceCoverage, setInsuranceCoverage] = useState('100,000');
  const [copied, setCopied] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  if (!isOpen) return null;

  const getCategoryDetails = () => {
    switch (category) {
      case 'medical':
        return {
          title: 'Medical Supplies, Pharmaceuticals & NEMT Cold-Chain',
          clauses: [
            'HIPAA & HITECH Strict Privacy Standards for Patient Identification and Prescription Labels',
            'Chain-of-Custody Digital Signatures with Time-Stamped GPS Coordinates',
            'Temperature-Regulated Cold-Chain Transport (36°F to 46°F for insulin/biologics)',
            'Tamper-Evident Security Seal Inspection Before Driver Acceptance',
            'DEA Schedule Compliance: Non-narcotic prescription and DME (Durable Medical Equipment) priority transit'
          ]
        };
      case 'food':
        return {
          title: 'Prepared Food, Restaurant Catering & Bakery Delivery',
          clauses: [
            'FDA & Local Detroit Health Department Food Safety Code Standards',
            'Insulated Hot/Cold Thermal Containers (Hot Food ≥140°F, Cold Foods ≤40°F)',
            'Tamper-Evident Bag Seals mandatory; driver never opens prepared food packaging',
            'Direct Curbside or Counter Hand-off with zero contact options',
            'Allergen Separation Protocols and spilled order replacement guarantees'
          ]
        };
      case 'grocery':
        return {
          title: 'Supermarket, Produce & Bulk Grocery Logistics',
          clauses: [
            'Produce & Meat Refrigerator Transport within 45-minute delivery window',
            'Digital Barcode Scan & Weight Verification at Store Pickup',
            'Real-Time Customer Substitution Approval via Integrated PWA Webhooks',
            'Heavy Cargo Handling (up to 50 lbs cases of water/canned goods)',
            'Reusable Tote Return & Environmental Packaging Compliance'
          ]
        };
      case 'bigbox':
      default:
        return {
          title: 'Retail Big-Box, High-Value Electronics & Hardware (GameStop, Home Depot)',
          clauses: [
            'High-Value Asset Protection: Consoles, GPUs, Power Tools, & Building Materials',
            '4-Digit OTP PIN Delivery Confirmation: Customer must provide unique code before package handoff',
            'Zero Account Fraud Protection backed by Optional Stripe Identity & 4-Digit PIN',
            'Oversized Cargo Handling: Secure straps, weather-tight trunk/cargo bed protection',
            'Anti-Theft Serial Number Scan at store dispatch dock'
          ]
        };
    }
  };

  const details = getCategoryDetails();

  const generatedContractText = `================================================================================
MASTER COMMERCIAL DELIVERY & LOGISTICS SERVICE LEVEL AGREEMENT (SLA)
STEARSAFE LLC • MICHIGAN LICENSED TNC & COMMERCIAL MOBILITY INITIATIVE
================================================================================

PARTIES:
1. LOGISTICS PROVIDER: STEARSAFE LLC (State of Michigan Licensed TNC Operator)
   Detroit Headquarters: Detroit, Michigan, USA
   Platform: Hands-Free Dispatch, 4-Digit PIN Custody & Zero-Data-Sale Architecture
   Contact: support@tearschannel.online · (313) 510-3610 · app.stearsafe.com

2. COMMERCIAL MERCHANT: ${merchantName}
   Operations Department: ${merchantContact}
   Operational Territory: ${territory}
   Agreement Effective Date: ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}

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
   - Maximum Pickup Dispatch Latency: 15 minutes from order confirmation.
   - Guaranteed Delivery Window: ${slaTime} minutes from store dock release.
   - On-Time Fulfillment Target: ≥98.5% across all calendar months.
   - Zero-Tolerance Sobriety & Fatigue Safety: All STEARSafe drivers comply with
     0.00% BAC zero-tolerance rules, on-device 8-metric voice safety checks
     (no voice recordings stored), and mandatory 2-hour rest breaks.

4. RATE STRUCTURE & REVENUE ALLOCATION:
   - Base Delivery Fee: $${baseFee} per trip (includes first 3 miles).
   - Mileage Surcharge: $${perMileFee} per additional mile.
   - Merchant Commission Split: 70% directly disbursed to Certified Driver; 
     30% retained for STEARSafe Platform Maintenance, Insurance & Technology.
   - Billing Terms: Bi-weekly electronic ACH invoicing with Net-15 terms.

5. VERIFICATION, FRAUD PREVENTION & PROOF OF DELIVERY:
   - All drivers complete background screening, Michigan PA 345 vehicle safety
     compliance, and optional Stripe Identity verification (zero stored biometrics).
   - Deliveries require GPS Geofenced Proof of Delivery (POD) and, for
     high-value parcels, a 4-digit customer OTP PIN confirmation code.
   - Customer delivery names and drop-off addresses in Food Safety Hub are
     automatically wiped 24 hours after order completion.

6. INSURANCE, INDEMNIFICATION & CARGO COVERAGE:
   - Commercial Automobile Liability: $1,000,000 Combined Single Limit.
   - Cargo & In-Transit Loss Protection: Up to $${insuranceCoverage} per shipment.
   - Provider maintains active commercial TNC and statutory liability policies.

7. TERMINATION & DISPUTE RESOLUTION:
   - Either party may terminate with 30 days written electronic notice.
   - Governed by the laws of the State of Michigan and Wayne County.

--------------------------------------------------------------------------------
EXECUTED BY DULY AUTHORIZED REPRESENTATIVES:

FOR: STEARSAFE LLC
Signature: /s/ Authorized Officer, STEARSAFE LLC
Name: STEARSAFE LLC Operations
Title: Michigan Licensed TNC Operator
Date: ${new Date().toLocaleDateString()}

FOR: ${merchantName}
Signature: ____________________________________
Name: _________________________________________
Title: Authorized Operations Director / Store General Manager
Date: _________________________________________
================================================================================`;

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedContractText);
    setCopied(true);
    speakText("Commercial Delivery Agreement copied to clipboard.");
    setTimeout(() => setCopied(false), 3000);
  };

  const handleDownload = () => {
    const element = document.createElement("a");
    const file = new Blob([generatedContractText], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = `STEARSafe-Commercial-Delivery-Contract-${category.toUpperCase()}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    setDownloadSuccess(true);
    speakText("Contract downloaded successfully.");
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
                  B2B Master SLA
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Food, Medical Supplies, Supermarkets, GameStop & Home Depot Partnership Blueprints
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
                      setMerchantName('Home Depot & GameStop Detroit Stores');
                      setBaseFee('9.50');
                      setPerMileFee('1.75');
                      speakText("Selected Retail Big-Box and Electronics SLA.");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      category === 'bigbox'
                        ? 'bg-amber-500/20 border-amber-500/60 text-white shadow-lg'
                        : 'bg-neutral-900 border-white/5 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    <Gamepad2 className="w-5 h-5 text-amber-400 mb-1" />
                    <div className="text-xs font-bold text-white">Home Depot & GameStop</div>
                    <div className="text-[10px] text-neutral-400">High-value, OTP PIN, tools</div>
                  </button>

                  <button
                    onClick={() => {
                      setCategory('medical');
                      setMerchantName('Detroit Medical Center & Community Pharmacies');
                      setBaseFee('12.00');
                      setPerMileFee('2.00');
                      speakText("Selected Medical Supplies and Cold Chain SLA.");
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      category === 'medical'
                        ? 'bg-teal-500/20 border-teal-500/60 text-white shadow-lg'
                        : 'bg-neutral-900 border-white/5 text-neutral-400 hover:bg-neutral-800'
                    }`}
                  >
                    <Pill className="w-5 h-5 text-teal-400 mb-1" />
                    <div className="text-xs font-bold text-white">Medical & Pharmacy</div>
                    <div className="text-[10px] text-neutral-400">HIPAA, cold-chain, seals</div>
                  </button>

                  <button
                    onClick={() => {
                      setCategory('grocery');
                      setMerchantName('Meijer / Kroger Metro Detroit Hub');
                      setBaseFee('8.00');
                      setPerMileFee('1.25');
                      speakText("Selected Supermarket and Bulk Grocery SLA.");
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
                      setMerchantName('Detroit Restaurant Collective & Catering');
                      setBaseFee('6.50');
                      setPerMileFee('1.25');
                      speakText("Selected Food and Restaurant Delivery SLA.");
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
                    Target SLA Delivery Time
                  </label>
                  <input
                    type="text"
                    value={slaTime}
                    onChange={(e) => setSlaTime(e.target.value)}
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
                    Michigan & Federal Compliant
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
                    <span>{downloadSuccess ? 'Downloaded!' : 'Download Official SLA'}</span>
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
                  <strong>Merchant Strategy:</strong> National chains like Home Depot & GameStop partner at two levels: local store manager emergency courier dispatch, or regional corporate B2B Pro Desk accounts.
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Step 1 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px]">1</span>
                    <span>Target the "Pro Desk" & Store Manager</span>
                  </div>
                  <p className="text-xs text-neutral-300">
                    At <strong>Home Depot</strong>, walk directly into the <strong>Pro Desk</strong> (Contractor Services). Contractors constantly need emergency same-day delivery of drywall, fittings, and power tools to active job sites when jobs stall.
                  </p>
                  <p className="text-xs text-neutral-400">
                    At <strong>GameStop</strong>, speak with the Store Leader regarding console launch day deliveries and trade-in pickups where porch piracy is a massive concern.
                  </p>
                </div>

                {/* Step 2 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[10px]">2</span>
                    <span>Present the 3 Advantages of STEARSafe</span>
                  </div>
                  <ul className="text-xs text-neutral-300 space-y-1.5 list-disc pl-4">
                    <li><strong>Zero Account Fraud:</strong> Optional Stripe Identity verification and 4-digit PIN custody stop fraudulent delivery orders with zero biometric storage.</li>
                    <li><strong>4-Digit OTP PIN:</strong> Driver cannot complete order without recipient's secret PIN.</li>
                    <li><strong>Sober Drivers (0.00% BAC):</strong> Michigan Licensed TNC safety standards and zero-tolerance policy.</li>
                  </ul>
                </div>

                {/* Step 3 */}
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
                  <div className="flex items-center gap-2 text-orange-400 font-bold text-xs">
                    <span className="w-5 h-5 rounded-full bg-orange-500/20 flex items-center justify-center text-[10px]">3</span>
                    <span>Required Business Documentation</span>
                  </div>
                  <ul className="text-xs text-neutral-300 space-y-1 list-disc pl-4">
                    <li>IRS Form W-9 (STEARSAFE LLC EIN)</li>
                    <li>Certificate of Insurance (COI) naming merchant as Additional Insured ($1M auto liability)</li>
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
                    Propose a zero-risk 14-day test pilot in 2-3 local Detroit zip codes (e.g., 48226, 48201, 48202). Offer guaranteed 45-minute delivery for their top 50 daily orders.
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
                  To serve food, medical, grocery, and retail businesses efficiently, you don't need one bloated app. The industry standard is <strong>3 Specialized PWAs</strong> that share the exact same central database and dispatch backend:
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                
                {/* PWA 1 */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2">
                  <div className="text-xs font-mono font-bold text-amber-400">PWA 1: MERCHANT HUB</div>
                  <div className="text-xs font-bold text-white">"STEARSafe Store Terminal"</div>
                  <p className="text-[11px] text-neutral-400">
                    Runs on store iPads/tablets at Home Depot Pro Desk or restaurant counters. Stores tap "Ready for Pickup", print bag labels, and set package weight.
                  </p>
                  <div className="text-[10px] font-mono text-cyan-400">URL: app.stearsafe.com/?view=ring</div>
                </div>

                {/* PWA 2 */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2">
                  <div className="text-xs font-mono font-bold text-emerald-400">PWA 2: DRIVER COCKPIT</div>
                  <div className="text-xs font-bold text-white">"STEARSafe Driver Portal"</div>
                  <p className="text-[11px] text-neutral-400">
                    Runs hands-free on driver phones. Alerts drivers to nearby store pickups, guides them with turn-by-turn navigation, and captures POD photo + OTP PIN.
                  </p>
                  <div className="text-[10px] font-mono text-cyan-400">URL: app.stearsafe.com/?view=driver</div>
                </div>

                {/* PWA 3 */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2">
                  <div className="text-xs font-mono font-bold text-purple-400">PWA 3: CONSUMER TRACKER</div>
                  <div className="text-xs font-bold text-white">"STEARSafe Order Live Radar"</div>
                  <p className="text-[11px] text-neutral-400">
                    Sent via SMS text link to the customer. No app download required! Live map tracking shows the driver approaching with their order and displays the 4-digit OTP PIN.
                  </p>
                  <div className="text-[10px] font-mono text-cyan-400">URL: app.stearsafe.com/?view=mobility</div>
                </div>

              </div>

              {/* Technical Bridge Box */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
                <div className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>The 1-Click Order Webhook Connection</span>
                </div>
                <p className="text-xs text-neutral-300">
                  When a separate PWA (like Shopify, WooCommerce, or custom merchant POS) receives an order, it sends a JSON payload to your central STEARSafe dispatch endpoint:
                </p>
                <div className="p-3 rounded-xl bg-neutral-900 font-mono text-[11px] text-cyan-300 overflow-x-auto">
{`POST /api/v1/dispatch-order
{
  "merchantId": "HOME-DEPOT-DETROIT-04",
  "category": "hardware_bigbox",
  "orderNumber": "HD-98421",
  "otpRequired": true,
  "pickup": { "address": "18700 Meyers Rd, Detroit, MI 48235" },
  "dropoff": { "address": "7432 Woodward Ave, Detroit, MI 48202" },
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
            Certified by STEARSafe Commercial Legal & Fleet Dispatch • Detroit, MI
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
