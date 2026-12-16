import React, { useEffect, useState } from 'react';
import {
  Package,
  Plus,
  CheckCircle2,
  DollarSign,
  Gift,
  ShieldCheck,
  Save,
  Baby,
} from 'lucide-react';

export interface CabinInventoryItem {
  id: string;
  name: string;
  category: 'safety' | 'snack' | 'drink' | 'comfort';
  available: boolean;
  quantity: number;
  pricingMode: 'complimentary' | 'paid';
  price: number;
}

interface DriverCabinInventoryCardProps {
  onInventoryUpdated?: (items: CabinInventoryItem[]) => void;
  speakText?: (text: string) => void;
}

export const DriverCabinInventoryCard: React.FC<DriverCabinInventoryCardProps> = ({
  onInventoryUpdated,
  speakText,
}) => {
  const [items, setItems] = useState<CabinInventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Add custom item state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<'safety' | 'snack' | 'drink' | 'comfort'>('snack');
  const [newPricingMode, setNewPricingMode] = useState<'complimentary' | 'paid'>('paid');
  const [newPrice, setNewPrice] = useState('2.50');
  const [newQty, setNewQty] = useState('6');

  useEffect(() => {
    fetch('/api/driver/cabin-inventory', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.items) {
          setItems(data.items);
          onInventoryUpdated?.(data.items);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const persistInventory = async (nextItems: CabinInventoryItem[], notice?: string) => {
    setItems(nextItems);
    setSaving(true);
    try {
      const res = await fetch('/api/driver/cabin-inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: nextItems }),
      });
      if (res.ok) {
        const data = await res.json();
        const saved = Array.isArray(data.items) ? data.items : nextItems;
        setItems(saved);
        onInventoryUpdated?.(saved);
        if (notice) setStatusNotice(notice);
      }
    } catch {
      setStatusNotice('Could not sync cabin inventory right now.');
    } finally {
      setSaving(false);
    }
  };

  const isCarSeatItem = (name: string) => /car\s*seat|booster\s*seat/i.test(name);

  const updateItem = (id: string, patch: Partial<CabinInventoryItem>) => {
    const next = items.map((item) => {
      if (item.id !== id) return item;
      const merged = { ...item, ...patch };
      if (isCarSeatItem(merged.name)) {
        // Car seats & booster seats are never free
        merged.pricingMode = 'paid';
        merged.price = Math.max(5, merged.price || 10);
      } else if (merged.pricingMode === 'complimentary') {
        merged.price = 0;
      } else if (merged.price <= 0) {
        merged.price = 2.0;
      }
      return merged;
    });
    setItems(next);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const carSeat = isCarSeatItem(newName);
    const effectiveMode: 'complimentary' | 'paid' = carSeat ? 'paid' : newPricingMode;
    const minFee = carSeat ? 5 : 0.5;
    const priceVal =
      effectiveMode === 'complimentary'
        ? 0
        : Math.max(minFee, Math.min(25, Number(newPrice) || (carSeat ? 10 : 2.0)));
    const qtyVal = Math.max(0, Math.min(50, Math.round(Number(newQty) || 4)));
    const newItem: CabinInventoryItem = {
      id: `INV-${Date.now()}`,
      name: newName.trim().slice(0, 60),
      category: newCategory,
      available: qtyVal > 0,
      quantity: qtyVal,
      pricingMode: effectiveMode,
      price: Number(priceVal.toFixed(2)),
    };
    const next = [...items, newItem];
    setNewName('');
    await persistInventory(next, `Added "${newItem.name}" to your live rider-visible cabin inventory.`);
    speakText?.(`Added ${newItem.name} to your cabin inventory.`);
  };

  return (
    <section
      aria-label="Driver Cabin Inventory and Snack Extras"
      className="bg-[#0b1120] border border-amber-500/30 rounded-3xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              In-Cabin Inventory, Snacks &amp; Rider Extras
            </h3>
            <p className="text-xs text-neutral-400">
              List car seats, sealed masks, water, snacks &amp; chargers. Offer items complimentary ($0) or charge a driver-set price (100% kept by you).
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            persistInventory(
              items,
              'Live cabin inventory synced! Riders can now see and request your available extras during booking.'
            )
          }
          className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Syncing…' : 'Sync Inventory to Riders'}</span>
        </button>
      </div>

      {statusNotice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-neutral-400 py-4">Loading cabin inventory…</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => (
            <div
              key={item.id}
              className={`p-3.5 rounded-2xl border transition space-y-2.5 ${
                item.available && item.quantity > 0
                  ? 'bg-neutral-950 border-white/15'
                  : 'bg-neutral-950/40 border-white/5 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    {item.category === 'safety' && <Baby className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    <span className="truncate">{item.name}</span>
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-neutral-400 mt-0.5">
                    {item.category} · {item.pricingMode === 'complimentary' ? 'Complimentary Extra' : `Paid Extra ($${item.price.toFixed(2)})`}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={item.available}
                    onChange={(e) => updateItem(item.id, { available: e.target.checked })}
                    className="h-4 w-4 accent-emerald-400"
                  />
                  <span>In Stock</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                {/* Complimentary vs Paid Toggle (Car seats & booster seats are always paid) */}
                {isCarSeatItem(item.name) ? (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase">
                    Paid Required (Never Free)
                  </span>
                ) : (
                  <div className="inline-flex rounded-lg bg-neutral-900 p-0.5 border border-white/10">
                    <button
                      type="button"
                      onClick={() => updateItem(item.id, { pricingMode: 'complimentary', price: 0 })}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                        item.pricingMode === 'complimentary'
                          ? 'bg-emerald-500 text-neutral-950'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Gift className="w-3 h-3" />
                      <span>Free</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(item.id, {
                          pricingMode: 'paid',
                          price: item.price > 0 ? item.price : 2.5,
                        })
                      }
                      className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                        item.pricingMode === 'paid'
                          ? 'bg-amber-400 text-neutral-950'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <DollarSign className="w-3 h-3" />
                      <span>Charge</span>
                    </button>
                  </div>
                )}

                {/* Price + Quantity */}
                <div className="flex items-center gap-2 text-xs">
                  {item.pricingMode === 'paid' && (
                    <div className="flex items-center gap-1">
                      <span className="text-neutral-400 text-[11px]">$</span>
                      <input
                        type="number"
                        step="0.50"
                        min={isCarSeatItem(item.name) ? '5' : '0.5'}
                        max="25"
                        value={item.price}
                        onChange={(e) =>
                          updateItem(item.id, {
                            price: Math.max(
                              isCarSeatItem(item.name) ? 5 : 0.5,
                              Math.min(25, Number(e.target.value) || (isCarSeatItem(item.name) ? 10 : 0.5))
                            ),
                          })
                        }
                        aria-label={`Price for ${item.name}`}
                        className="w-16 rounded-lg bg-neutral-900 border border-white/15 px-2 py-1 text-xs text-amber-300 font-mono outline-none focus:border-amber-400"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-1">
                    <span className="text-neutral-400 text-[10px]">Qty:</span>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(item.id, {
                          quantity: Math.max(0, Math.min(50, Math.round(Number(e.target.value) || 0))),
                        })
                      }
                      aria-label={`Quantity for ${item.name}`}
                      className="w-14 rounded-lg bg-neutral-900 border border-white/15 px-2 py-1 text-xs text-white font-mono outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Custom Inventory Item */}
      <form
        onSubmit={handleAddItem}
        className="p-3.5 rounded-2xl bg-neutral-950 border border-white/10 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-end gap-2.5"
      >
        <div className="flex-1 min-w-[180px]">
          <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
            Add Cabin Item (Snacks, Water, Car Seat, Masks, Etc.)
          </label>
          <input
            type="text"
            maxLength={60}
            placeholder="e.g., Michigan Cherry Trail Mix or Extra Booster Seat"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full rounded-xl bg-neutral-900 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
          />
        </div>
        <div className="w-full sm:w-32">
          <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">Category</label>
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as 'safety' | 'snack' | 'drink' | 'comfort')}
            className="w-full rounded-xl bg-neutral-900 border border-white/15 px-2.5 py-2 text-xs text-white outline-none"
          >
            <option value="snack">Snack</option>
            <option value="drink">Drink</option>
            <option value="safety">Safety / Seat / Mask</option>
            <option value="comfort">Comfort</option>
          </select>
        </div>
        <div className="w-full sm:w-32">
          <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">Pricing</label>
          <select
            value={newPricingMode}
            onChange={(e) => setNewPricingMode(e.target.value as 'complimentary' | 'paid')}
            className="w-full rounded-xl bg-neutral-900 border border-white/15 px-2.5 py-2 text-xs text-white outline-none"
          >
            <option value="complimentary">Complimentary ($0)</option>
            <option value="paid">Charge Rider</option>
          </select>
        </div>
        {newPricingMode === 'paid' && (
          <div className="w-full sm:w-24">
            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">Price ($)</label>
            <input
              type="number"
              step="0.25"
              min="0.5"
              max="25"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="w-full rounded-xl bg-neutral-900 border border-white/15 px-2.5 py-2 text-xs text-amber-300 font-mono outline-none"
            />
          </div>
        )}
        <div className="w-full sm:w-20">
          <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">Qty</label>
          <input
            type="number"
            min="1"
            max="50"
            value={newQty}
            onChange={(e) => setNewQty(e.target.value)}
            className="w-full rounded-xl bg-neutral-900 border border-white/15 px-2.5 py-2 text-xs text-white font-mono outline-none"
          />
        </div>
        <button
          type="submit"
          className="min-h-[38px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </form>

      <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>
          Car seats &amp; booster seats are always paid extras (never free; driver sets fee, 100% kept by driver). Health masks, water, snacks &amp; chargers can be complimentary or paid.
        </span>
      </div>
    </section>
  );
};
