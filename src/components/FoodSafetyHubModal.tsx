import React, { useEffect, useState } from 'react';
import {
  X,
  Utensils,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Lock,
  PlusCircle,
  AlertTriangle,
  Trash2,
  Store,
  MapPin,
} from 'lucide-react';

interface FoodVendor {
  id: string;
  businessName: string;
  category: string;
  neighborhood: string;
  licenseNumber: string;
  licenseExpiry: string;
  healthCertNumber: string;
  healthCertExpiry: string;
  insurancePolicyNumber: string;
  insuranceExpiry: string;
  verifiedAt: string;
  menuItems: { name: string; price: number }[];
}

interface FoodOrder {
  id: string;
  vendorId: string;
  vendorName: string;
  itemSummary: string;
  totalAmount: number;
  customerName: string;
  dropoffSpot: string;
  status: 'prepaid' | 'completed_pii_wiped';
  createdAt: string;
  wipeNotice: string;
}

interface FoodSafetyHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCustomerName?: string;
}

export const FoodSafetyHubModal: React.FC<FoodSafetyHubModalProps> = ({
  isOpen,
  onClose,
  defaultCustomerName = '',
}) => {
  const [activeTab, setActiveTab] = useState<'order' | 'register'>('order');
  const [vendors, setVendors] = useState<FoodVendor[]>([]);
  const [orders, setOrders] = useState<FoodOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Order form state
  const [selectedVendorId, setSelectedVendorId] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<string>('');
  const [orderAmount, setOrderAmount] = useState<string>('12.50');
  const [customerName, setCustomerName] = useState<string>(defaultCustomerName);
  const [dropoffSpot, setDropoffSpot] = useState<string>('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Vendor registration state (numbers & expiry dates ONLY — zero document images)
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('Mobile Food Truck');
  const [neighborhood, setNeighborhood] = useState('Downtown Detroit, MI');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('2027-08-31');
  const [healthCertNumber, setHealthCertNumber] = useState('');
  const [healthCertExpiry, setHealthCertExpiry] = useState('2027-06-30');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('2027-12-31');
  const [submittingVendor, setSubmittingVendor] = useState(false);

  const loadState = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/food-safety/state');
      if (res.ok) {
        const data = await res.json();
        const loadedVendors: FoodVendor[] = Array.isArray(data.vendors) ? data.vendors : [];
        setVendors(loadedVendors);
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        if (loadedVendors.length > 0 && !selectedVendorId) {
          setSelectedVendorId(loadedVendors[0].id);
          if (loadedVendors[0].menuItems?.[0]) {
            setSelectedItem(loadedVendors[0].menuItems[0].name);
            setOrderAmount(loadedVendors[0].menuItems[0].price.toFixed(2));
          }
        }
      }
    } catch {
      setErrorMessage('Could not load Food Safety Hub records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setStatusMessage(null);
      setErrorMessage(null);
      loadState();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedVendor = vendors.find((v) => v.id === selectedVendorId) || vendors[0];

  const handleVendorChange = (vendorId: string) => {
    setSelectedVendorId(vendorId);
    const v = vendors.find((item) => item.id === vendorId);
    if (v?.menuItems?.[0]) {
      setSelectedItem(v.menuItems[0].name);
      setOrderAmount(v.menuItems[0].price.toFixed(2));
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!selectedVendor) return;
    if (!customerName.trim() || !dropoffSpot.trim()) {
      setErrorMessage('Please enter a pickup name and delivery drop-off spot.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const res = await fetch('/api/food-safety/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendorId: selectedVendor.id,
          itemSummary: selectedItem || 'Prepaid Local Menu Order',
          totalAmount: Number(orderAmount) || 12.5,
          customerName: customerName.trim(),
          dropoffSpot: dropoffSpot.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Could not place prepaid order.');
      } else {
        setOrders((prev) => [data.order, ...prev]);
        setDropoffSpot('');
        setStatusMessage(
          'Prepaid order placed. Per STEARSafe Privacy Policy, your name and drop-off spot automatically wipe 24 hours after completion.'
        );
      }
    } catch {
      setErrorMessage('Network error submitting prepaid order.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCompleteAndWipe = async (orderId: string) => {
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/food-safety/orders/${encodeURIComponent(orderId)}/complete`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok && data.order) {
        setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
        setStatusMessage('Order completed and customer name + drop-off spot redacted per 24-hour privacy policy.');
      }
    } catch {
      setErrorMessage('Could not complete order.');
    }
  };

  const handleRegisterVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!businessName.trim() || !licenseNumber.trim() || !healthCertNumber.trim() || !insurancePolicyNumber.trim()) {
      setErrorMessage('All business credential numbers and expiry dates are required.');
      return;
    }
    setSubmittingVendor(true);
    try {
      const res = await fetch('/api/food-safety/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: businessName.trim(),
          category,
          neighborhood: neighborhood.trim(),
          licenseNumber: licenseNumber.trim(),
          licenseExpiry,
          healthCertNumber: healthCertNumber.trim(),
          healthCertExpiry,
          insurancePolicyNumber: insurancePolicyNumber.trim(),
          insuranceExpiry,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Vendor registration failed.');
      } else if (data.vendor) {
        setVendors((prev) => [data.vendor, ...prev]);
        setSelectedVendorId(data.vendor.id);
        setBusinessName('');
        setLicenseNumber('');
        setHealthCertNumber('');
        setInsurancePolicyNumber('');
        setStatusMessage(
          'Vendor registered using credential numbers & expiry dates only (zero document images uploaded or stored).'
        );
        setActiveTab('order');
      }
    } catch {
      setErrorMessage('Network error registering vendor.');
    } finally {
      setSubmittingVendor(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="STEARSafe Food Safety Hub"
    >
      <div className="relative w-full max-w-3xl bg-slate-950 border border-emerald-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-slate-950 border-b border-emerald-500/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight">
                STEARSafe Food Safety Hub
              </h2>
              <p className="text-xs text-emerald-300/90">
                Verified Local &amp; Mobile Food Vendors · Prepaid Orders · Zero Document Images Stored
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition"
            aria-label="Close Food Safety Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Privacy Promise Banner */}
        <div className="px-6 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
          <span className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              <strong>Privacy Policy Sec. 1 Compliant:</strong> Only license, health cert &amp; policy numbers + expiry dates are recorded — never document images.
            </span>
          </span>
          <span className="flex items-center gap-1 text-amber-300 font-semibold">
            <Clock className="w-3.5 h-3.5" />
            Customer name &amp; drop-off wipe 24h after delivery
          </span>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-950 px-6 pt-3 gap-2">
          <button
            onClick={() => setActiveTab('order')}
            className={`px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'order'
                ? 'border-emerald-400 text-emerald-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            Verified Vendors &amp; Prepaid Orders ({vendors.length})
          </button>
          <button
            onClick={() => setActiveTab('register')}
            className={`px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'register'
                ? 'border-emerald-400 text-emerald-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Register Local Food Vendor
          </button>
        </div>

        {/* Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5">
          {statusMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{statusMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {activeTab === 'order' ? (
            <>
              {/* Verified Vendor List */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Michigan-Credentialed Mobile &amp; Neighborhood Vendors
                </h3>
                {loading && vendors.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4">Loading verified vendors…</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {vendors.map((v) => {
                      const active = selectedVendor?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleVendorChange(v.id)}
                          className={`text-left p-3.5 rounded-2xl border transition ${
                            active
                              ? 'bg-emerald-950/40 border-emerald-400/70 shadow-lg'
                              : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-white">{v.businessName}</div>
                              <div className="text-[11px] text-slate-400">
                                {v.category} · {v.neighborhood}
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              <ShieldCheck className="w-3 h-3" />
                              IDs Checked
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-1 gap-1 text-[10px] text-slate-300 bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
                            <div>
                              <span className="text-slate-500">MI Food Lic #:</span>{' '}
                              <span className="font-mono text-emerald-200">{v.licenseNumber}</span> (Exp {v.licenseExpiry})
                            </div>
                            <div>
                              <span className="text-slate-500">Health Cert #:</span>{' '}
                              <span className="font-mono text-emerald-200">{v.healthCertNumber}</span> (Exp {v.healthCertExpiry})
                            </div>
                            <div>
                              <span className="text-slate-500">Liability Policy #:</span>{' '}
                              <span className="font-mono text-emerald-200">{v.insurancePolicyNumber}</span> (Exp {v.insuranceExpiry})
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Place Prepaid Order */}
              {selectedVendor && (
                <form
                  onSubmit={handlePlaceOrder}
                  className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-white">
                      Place Prepaid Order · {selectedVendor.businessName}
                    </h4>
                    <span className="text-[11px] text-emerald-400 font-semibold">
                      Prepaid · No Cash Risk
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Menu Item / Bundle
                      </label>
                      <select
                        value={selectedItem}
                        onChange={(e) => {
                          setSelectedItem(e.target.value);
                          const found = selectedVendor.menuItems?.find((m) => m.name === e.target.value);
                          if (found) setOrderAmount(found.price.toFixed(2));
                        }}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-emerald-400 outline-none"
                      >
                        {(selectedVendor.menuItems?.length
                          ? selectedVendor.menuItems
                          : [{ name: 'Vendor Fresh Combo Box', price: 12.5 }]
                        ).map((item) => (
                          <option key={item.name} value={item.name}>
                            {item.name} — ${item.price.toFixed(2)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Prepaid Total (USD)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        max="500"
                        value={orderAmount}
                        onChange={(e) => setOrderAmount(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-emerald-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Pickup / Customer First Name (Auto-Wiped 24h)
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        placeholder="e.g., Jordan M."
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-emerald-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Curbside / Delivery Drop-Off Spot (Auto-Wiped 24h)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        placeholder="e.g., Campus Martius North Curb, Detroit"
                        value={dropoffSpot}
                        onChange={(e) => setDropoffSpot(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-emerald-400 outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingOrder}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition disabled:opacity-50"
                  >
                    {submittingOrder ? 'Placing Prepaid Order…' : `Submit Prepaid Order ($${Number(orderAmount || 0).toFixed(2)})`}
                  </button>
                </form>
              )}

              {/* Active / Recent Orders */}
              <div className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Recent Food Safety Hub Orders ({orders.length})
                </h3>
                {orders.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No active prepaid orders yet. Orders placed above appear here with one-tap delivery completion &amp; PII wipe.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-white">
                            {order.vendorName} — {order.itemSummary} (${order.totalAmount.toFixed(2)})
                          </div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                            <span>Customer: <strong className="text-slate-200">{order.customerName}</strong></span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-emerald-400" />
                              {order.dropoffSpot}
                            </span>
                          </div>
                          <div className="text-[10px] text-amber-300/90">{order.wipeNotice}</div>
                        </div>
                        {order.status === 'prepaid' ? (
                          <button
                            type="button"
                            onClick={() => handleCompleteAndWipe(order.id)}
                            className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-[11px] font-bold transition flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Mark Delivered &amp; Wipe PII
                          </button>
                        ) : (
                          <span className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                            Completed · PII Redacted
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Register Vendor Form */
            <form onSubmit={handleRegisterVendor} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                <strong>Zero-Document-Image Policy (STEARSafe Terms Sec. 6):</strong> Enter only your active Michigan food establishment license number, county health certificate number, commercial liability policy number, and expiry dates. Do not upload photos or scans of documents.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Business / Mobile Cart Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    placeholder="e.g., Woodward Fresh Ice Cream & Grill"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Vendor Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  >
                    <option value="Mobile Food Truck">Mobile Food Truck</option>
                    <option value="Neighborhood Ice Cream Truck">Neighborhood Ice Cream Truck</option>
                    <option value="Local Restaurant / Deli">Local Restaurant / Deli</option>
                    <option value="Farmers Market Vendor">Farmers Market Vendor</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Operating Neighborhood / City
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Michigan MDARD / Food License #
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="e.g., MI-FOOD-2026-4418"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    License Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={licenseExpiry}
                    onChange={(e) => setLicenseExpiry(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Health Dept Certificate #
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="e.g., DET-HD-88219"
                    value={healthCertNumber}
                    onChange={(e) => setHealthCertNumber(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Health Cert Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={healthCertExpiry}
                    onChange={(e) => setHealthCertExpiry(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Commercial Liability Policy #
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="e.g., CGL-99410-MI"
                    value={insurancePolicyNumber}
                    onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Insurance Policy Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={insuranceExpiry}
                    onChange={(e) => setInsuranceExpiry(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingVendor}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition disabled:opacity-50"
              >
                {submittingVendor ? 'Registering Vendor…' : 'Register Verified Food Safety Vendor'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
