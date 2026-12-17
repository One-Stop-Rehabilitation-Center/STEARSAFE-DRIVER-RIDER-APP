import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  FlipHorizontal2,
  Layers,
  Plus,
  Printer,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { resolveDriverPublicIdentity } from '../utils/driverPrivacyIdentity';
import {
  BatchEmblemQueueItem,
  BatchSheetLayout,
  EmblemQrLayout,
  WindowPlacementLabel,
  estimateBatchPageCount,
  expandBatchEmblemUnits,
  generateWindowEmblemBatchPdf,
} from '../utils/windowEmblemBatchPdf';

interface WindowEmblemBatchPdfPanelProps {
  driverId: string;
  driverRawName: string;
  driverState: string;
  driverZipLast3: string;
  vehicleLabel: string;
  vehiclePlate: string;
  qrLayout: EmblemQrLayout;
  onQrLayoutChange: (layout: EmblemQrLayout) => void;
  speakText: (text: string) => void;
}

const PLACEMENT_OPTIONS: WindowPlacementLabel[] = [
  'Front Windshield (Lower Passenger)',
  'Rear Window (Passenger Side)',
  'Rear Passenger Door Glass',
  'Backup / Spare Emblem',
];

export const WindowEmblemBatchPdfPanel: React.FC<WindowEmblemBatchPdfPanelProps> = ({
  driverId,
  driverRawName,
  driverState,
  driverZipLast3,
  vehicleLabel,
  vehiclePlate,
  qrLayout,
  onQrLayoutChange,
  speakText,
}) => {
  const cleanCurrentPlate =
    (vehiclePlate || 'STR-SAFE').trim().toUpperCase().slice(0, 12) || 'STR-SAFE';

  const [queue, setQueue] = useState<BatchEmblemQueueItem[]>(() => [
    {
      id: 'primary-front',
      driverId,
      driverRawName,
      driverState,
      driverZipLast3,
      vehiclePlate: cleanCurrentPlate,
      vehicleLabel,
      placement: 'Front Windshield (Lower Passenger)',
      copies: 1,
    },
    {
      id: 'primary-rear',
      driverId,
      driverRawName,
      driverState,
      driverZipLast3,
      vehiclePlate: cleanCurrentPlate,
      vehicleLabel,
      placement: 'Rear Window (Passenger Side)',
      copies: 1,
    },
  ]);

  // Keep the default primary items synced when the driver updates their plate, state, or ZIP-3 above
  useEffect(() => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === 'primary-front' || item.id === 'primary-rear'
          ? {
              ...item,
              driverId,
              driverRawName,
              driverState,
              driverZipLast3,
              vehiclePlate: cleanCurrentPlate,
              vehicleLabel,
            }
          : item
      )
    );
  }, [driverId, driverRawName, driverState, driverZipLast3, cleanCurrentPlate, vehicleLabel]);

  // Print sheet options
  const [sheetLayout, setSheetLayout] = useState<BatchSheetLayout>('2_per_page');
  const [includeCutMarks, setIncludeCutMarks] = useState<boolean>(true);
  const [mirrorForInsideGlass, setMirrorForInsideGlass] = useState<boolean>(false);
  const [includeAttachmentGuide, setIncludeAttachmentGuide] = useState<boolean>(true);

  // Add vehicle/driver row form
  const [showAddRow, setShowAddRow] = useState<boolean>(false);
  const [showBulkPaste, setShowBulkPaste] = useState<boolean>(false);
  const [addName, setAddName] = useState<string>('');
  const [addState, setAddState] = useState<string>(driverState || 'MI');
  const [addZip3, setAddZip3] = useState<string>(driverZipLast3 || '201');
  const [addPlate, setAddPlate] = useState<string>('');
  const [addPlacement, setAddPlacement] = useState<WindowPlacementLabel>(
    'Front Windshield (Lower Passenger)'
  );
  const [addCopies, setAddCopies] = useState<number>(2);
  const [bulkCsvText, setBulkCsvText] = useState<string>('');

  // Generation state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const expandedUnits = useMemo(() => expandBatchEmblemUnits(queue), [queue]);
  const totalEmblems = expandedUnits.length;
  const estimatedPages = estimateBatchPageCount(totalEmblems, sheetLayout);

  const applySoloPreset = (preset: '2pack' | '4pack') => {
    setErrorMessage('');
    setStatusMessage('');
    if (preset === '2pack') {
      setSheetLayout('2_per_page');
      setQueue([
        {
          id: 'primary-front',
          driverId,
          driverRawName,
          driverState,
          driverZipLast3,
          vehiclePlate: cleanCurrentPlate,
          vehicleLabel,
          placement: 'Front Windshield (Lower Passenger)',
          copies: 1,
        },
        {
          id: 'primary-rear',
          driverId,
          driverRawName,
          driverState,
          driverZipLast3,
          vehiclePlate: cleanCurrentPlate,
          vehicleLabel,
          placement: 'Rear Window (Passenger Side)',
          copies: 1,
        },
      ]);
      return;
    }
    setSheetLayout('4_per_page');
    setQueue([
      {
        id: 'primary-front',
        driverId,
        driverRawName,
        driverState,
        driverZipLast3,
        vehiclePlate: cleanCurrentPlate,
        vehicleLabel,
        placement: 'Front Windshield (Lower Passenger)',
        copies: 1,
      },
      {
        id: 'primary-rear',
        driverId,
        driverRawName,
        driverState,
        driverZipLast3,
        vehiclePlate: cleanCurrentPlate,
        vehicleLabel,
        placement: 'Rear Window (Passenger Side)',
        copies: 1,
      },
      {
        id: `side-${Date.now()}`,
        driverId,
        driverRawName,
        driverState,
        driverZipLast3,
        vehiclePlate: cleanCurrentPlate,
        vehicleLabel,
        placement: 'Rear Passenger Door Glass',
        copies: 1,
      },
      {
        id: `spare-${Date.now() + 1}`,
        driverId,
        driverRawName,
        driverState,
        driverZipLast3,
        vehiclePlate: cleanCurrentPlate,
        vehicleLabel,
        placement: 'Backup / Spare Emblem',
        copies: 1,
      },
    ]);
  };

  const handleAddVehicleToBatch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = addName.trim() || driverRawName;
    const cleanPlateInput = addPlate.trim().toUpperCase().slice(0, 12);
    if (!cleanPlateInput) {
      setErrorMessage('Enter a license plate for the additional vehicle.');
      return;
    }
    const newItem: BatchEmblemQueueItem = {
      id: `veh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      driverId: `DRV-${Math.floor(100 + Math.random() * 899)}`,
      driverRawName: cleanName,
      driverState: (addState || 'MI').trim().toUpperCase().slice(0, 2) || 'MI',
      driverZipLast3: addZip3.replace(/\D/g, '').slice(-3) || '201',
      vehiclePlate: cleanPlateInput,
      vehicleLabel: 'Fleet Vehicle',
      placement: addPlacement,
      copies: Math.max(1, Math.min(20, addCopies)),
    };
    setQueue((prev) => [...prev, newItem]);
    setAddName('');
    setAddPlate('');
    setErrorMessage('');
    setShowAddRow(false);
  };

  const handleImportBulkCsv = () => {
    const lines = bulkCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setErrorMessage('Paste at least one line in format: Name, State, ZIP-3, Plate, Copies');
      return;
    }

    const parsed: BatchEmblemQueueItem[] = [];
    lines.forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim());
      if (cols.length < 4) return;
      const [name, st, zip, plate, copiesStr] = cols;
      const copies = Math.max(1, Math.min(20, Number(copiesStr) || 2));
      parsed.push({
        id: `bulk-${Date.now()}-${idx}`,
        driverId: `DRV-${200 + idx}`,
        driverRawName: name || 'Driver',
        driverState: (st || 'MI').toUpperCase().slice(0, 2),
        driverZipLast3: (zip || '201').replace(/\D/g, '').slice(-3) || '201',
        vehiclePlate: (plate || 'STR-001').toUpperCase().slice(0, 12),
        vehicleLabel: 'Fleet Vehicle',
        placement: 'Front Windshield (Lower Passenger)',
        copies,
      });
    });

    if (parsed.length === 0) {
      setErrorMessage(
        'Could not read rows. Use: Name, State, Last-3-ZIP, Plate, Copies (e.g. Marcus T., MI, 201, EV-4082, 2).'
      );
      return;
    }

    setQueue((prev) => [...prev, ...parsed]);
    setBulkCsvText('');
    setShowBulkPaste(false);
    setErrorMessage('');
    setStatusMessage(`Added ${parsed.length} vehicle rows to the batch print sheet.`);
  };

  const handleUpdateCopies = (id: string, delta: number) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, copies: Math.max(1, Math.min(20, item.copies + delta)) }
          : item
      )
    );
  };

  const handleUpdatePlacement = (id: string, placement: WindowPlacementLabel) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, placement } : item))
    );
  };

  const handleRemoveItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDownloadBatchPdf = async () => {
    if (isGenerating || totalEmblems === 0) return;
    setIsGenerating(true);
    setErrorMessage('');
    setStatusMessage('');
    setProgressText(`Preparing ${totalEmblems} emblem${totalEmblems === 1 ? '' : 's'}...`);

    try {
      const result = await generateWindowEmblemBatchPdf(queue, {
        qrLayout,
        sheetLayout,
        includeCutMarks,
        mirrorForInsideGlass,
        includeAttachmentGuide,
        onProgress: (current, total) => {
          setProgressText(`Rendering emblem ${current} of ${total}...`);
        },
      });

      const msg = `Downloaded ${result.filename} (${result.totalEmblems} state-approved QR window emblem${
        result.totalEmblems === 1 ? '' : 's'
      } across ${result.totalPages} US Letter page${result.totalPages === 1 ? '' : 's'}).`;
      setStatusMessage(msg);
      speakText(msg);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not generate the batch PDF right now. Please try again.'
      );
    } finally {
      setIsGenerating(false);
      setProgressText('');
    }
  };

  return (
    <div className="rounded-2xl bg-[#070c18] border border-cyan-500/30 p-4 sm:p-5 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Printer className="w-4 h-4 text-cyan-400" />
            <h4 className="text-sm sm:text-base font-bold text-white">
              Batch PDF Generator · State-Approved QR Window Emblems
            </h4>
          </div>
          <p className="text-xs text-neutral-400 max-w-2xl leading-relaxed">
            Build a multi-emblem US Letter print sheet right on your device with dashed scissor cut
            guides, optional inside-glass mirror flip, and window placement instructions. Nothing is
            uploaded to STEARSafe.
          </p>
        </div>

        {/* 1-Click Presets */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => applySoloPreset('2pack')}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            2-Pack (Front + Rear)
          </button>
          <button
            type="button"
            onClick={() => applySoloPreset('4pack')}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-neutral-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            4-Pack (All Windows + Spare)
          </button>
        </div>
      </div>

      {/* Print Layout & Options Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <span className="text-xs font-semibold text-neutral-300 block">
            US Letter (8.5&quot; &times; 11&quot;) Sheet Density &amp; Emblem Format
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  id: '2_per_page',
                  title: '2 / Page (Standard)',
                  sub: 'Front + Rear pair · full width',
                },
                {
                  id: '4_per_page',
                  title: '4 / Page (Fleet / Spare)',
                  sub: 'High-yield batch sheet',
                },
                {
                  id: '1_per_page_large',
                  title: '1 / Page (Large Rear)',
                  sub: 'Landscape SUV / Van decal',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSheetLayout(opt.id)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  sheetLayout === opt.id
                    ? 'bg-cyan-500/15 border-cyan-400 text-white'
                    : 'bg-neutral-950/80 border-white/10 text-neutral-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold">{opt.title}</div>
                <div className="text-[11px] text-neutral-400 mt-0.5">{opt.sub}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-neutral-400">Emblem orientation:</span>
            <button
              type="button"
              onClick={() => onQrLayoutChange('side_attached')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                qrLayout === 'side_attached'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-neutral-950 border-white/10 text-neutral-400 hover:text-white'
              }`}
            >
              Side-Attached Cling
            </button>
            <button
              type="button"
              onClick={() => onQrLayoutChange('stacked_decal')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                qrLayout === 'stacked_decal'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-neutral-950 border-white/10 text-neutral-400 hover:text-white'
              }`}
            >
              Stacked Rear Decal
            </button>
          </div>
        </div>

        {/* Print Finishing Toggles */}
        <div className="lg:col-span-5 space-y-2.5">
          <span className="text-xs font-semibold text-neutral-300 block">
            Print &amp; Attachment Options
          </span>
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-neutral-950/80 border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCutMarks}
              onChange={(e) => setIncludeCutMarks(e.target.checked)}
              className="mt-0.5 accent-cyan-500"
            />
            <span className="text-xs text-neutral-200 leading-snug">
              <strong className="inline-flex items-center gap-1 text-white">
                <Scissors className="w-3.5 h-3.5 text-cyan-400" />
                Dashed scissor guides &amp; corner crop marks
              </strong>
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-neutral-950/80 border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={mirrorForInsideGlass}
              onChange={(e) => setMirrorForInsideGlass(e.target.checked)}
              className="mt-0.5 accent-cyan-500"
            />
            <span className="text-xs text-neutral-200 leading-snug">
              <strong className="inline-flex items-center gap-1 text-white">
                <FlipHorizontal2 className="w-3.5 h-3.5 text-amber-400" />
                Mirror-flip for inside-glass clear transfer sheets
              </strong>
              <span className="block text-[11px] text-neutral-400 mt-0.5">
                Leave unchecked if printing on paper/cardstock for a clear window pocket.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-neutral-950/80 border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAttachmentGuide}
              onChange={(e) => setIncludeAttachmentGuide(e.target.checked)}
              className="mt-0.5 accent-cyan-500"
            />
            <span className="text-xs text-neutral-200 leading-snug">
              Include Michigan PA 345 window placement checklist in page footer
            </span>
          </label>
        </div>
      </div>

      {/* Print Queue Table */}
      <div className="space-y-3 pt-2 border-t border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-neutral-300">
            <Layers className="w-4 h-4 text-cyan-400" />
            <span>
              Print Queue:{' '}
              <strong className="font-mono tabular-nums text-white">{totalEmblems}</strong> emblem
              {totalEmblems === 1 ? '' : 's'} &middot;{' '}
              <strong className="font-mono tabular-nums text-cyan-300">{estimatedPages}</strong>{' '}
              page{estimatedPages === 1 ? '' : 's'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddRow((v) => !v);
                setShowBulkPaste(false);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Vehicle / Driver</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowBulkPaste((v) => !v);
                setShowAddRow(false);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>Bulk CSV Paste</span>
            </button>
          </div>
        </div>

        {/* Inline Add Vehicle / Fleet Driver Form */}
        {showAddRow && (
          <form
            onSubmit={handleAddVehicleToBatch}
            className="p-4 rounded-xl bg-neutral-950 border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
          >
            <label className="sm:col-span-2 block space-y-1 text-[11px] text-neutral-300">
              <span>Driver Name (auto-masked)</span>
              <input
                type="text"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="e.g. Marcus Taylor"
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-neutral-300">
              <span>State</span>
              <input
                type="text"
                maxLength={2}
                value={addState}
                onChange={(e) => setAddState(e.target.value.toUpperCase())}
                placeholder="MI"
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-neutral-300">
              <span>ZIP Last 3</span>
              <input
                type="text"
                maxLength={5}
                value={addZip3}
                onChange={(e) => setAddZip3(e.target.value.replace(/\D/g, ''))}
                placeholder="201"
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-neutral-300">
              <span>Plate *</span>
              <input
                type="text"
                required
                maxLength={12}
                value={addPlate}
                onChange={(e) => setAddPlate(e.target.value.toUpperCase())}
                placeholder="EV-4082"
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-neutral-300">
              <span>Copies</span>
              <input
                type="number"
                min={1}
                max={20}
                value={addCopies}
                onChange={(e) => setAddCopies(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="sm:col-span-4 block space-y-1 text-[11px] text-neutral-300">
              <span>Window Placement Label</span>
              <select
                value={addPlacement}
                onChange={(e) => setAddPlacement(e.target.value as WindowPlacementLabel)}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                {PLACEMENT_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="sm:col-span-2 min-h-[38px] px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer transition-colors"
            >
              Add to Batch
            </button>
          </form>
        )}

        {/* Fleet Bulk CSV Paste Box */}
        {showBulkPaste && (
          <div className="p-4 rounded-xl bg-neutral-950 border border-emerald-500/30 space-y-2.5">
            <p className="text-xs text-neutral-300">
              Paste one vehicle per line:{' '}
              <span className="font-mono text-cyan-300">
                Driver Name, State, ZIP-3, Plate, Copies
              </span>
            </p>
            <textarea
              rows={3}
              value={bulkCsvText}
              onChange={(e) => setBulkCsvText(e.target.value)}
              placeholder={'Marcus T., MI, 201, EV-4082, 2\nElena R., MI, 227, NEMT-119, 2'}
              className="w-full p-2.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkPaste(false)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 text-neutral-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportBulkCsv}
                className="min-h-[36px] px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-bold cursor-pointer"
              >
                Import Rows
              </button>
            </div>
          </div>
        )}

        {/* Queued Emblem Items */}
        {queue.length === 0 ? (
          <div className="py-6 text-center rounded-xl bg-neutral-950/60 border border-white/10 text-xs text-neutral-400">
            Batch queue is empty. Tap <strong className="text-white">2-Pack (Front + Rear)</strong>{' '}
            or <strong className="text-white">Add Vehicle / Driver</strong> to start.
          </div>
        ) : (
          <div className="divide-y divide-white/10 rounded-xl bg-neutral-950/70 border border-white/10 overflow-hidden">
            {queue.map((item) => {
              const idInfo = resolveDriverPublicIdentity(
                item.driverRawName,
                item.driverState,
                item.driverZipLast3
              );
              return (
                <div
                  key={item.id}
                  className="p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3 h-8 rounded-full shrink-0"
                      style={{ backgroundColor: idInfo.colorHex }}
                      title={`${idInfo.colorName} ${idInfo.zoneCode}`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <strong className="text-white">{idInfo.publicName}</strong>
                        <span className="font-mono text-cyan-300">
                          {idInfo.colorName} {idInfo.zoneCode}
                        </span>
                        <span className="text-neutral-500">&middot;</span>
                        <span className="font-mono text-neutral-200">
                          Plate {item.vehiclePlate}
                        </span>
                      </div>
                      <div className="mt-1">
                        <select
                          aria-label={`Window placement for ${idInfo.publicName} ${item.vehiclePlate}`}
                          value={item.placement}
                          onChange={(e) =>
                            handleUpdatePlacement(
                              item.id,
                              e.target.value as WindowPlacementLabel
                            )
                          }
                          className="text-[11px] bg-[#050811] border border-white/10 rounded-md px-2 py-1 text-neutral-300 focus:outline-none focus:border-cyan-400"
                        >
                          {PLACEMENT_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                    <div className="inline-flex items-center rounded-lg bg-[#050811] border border-white/15">
                      <button
                        type="button"
                        aria-label="Decrease copies"
                        onClick={() => handleUpdateCopies(item.id, -1)}
                        className="w-8 h-8 text-neutral-300 hover:text-white font-bold text-sm cursor-pointer"
                      >
                        &minus;
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums text-white">
                        {item.copies}x
                      </span>
                      <button
                        type="button"
                        aria-label="Increase copies"
                        onClick={() => handleUpdateCopies(item.id, 1)}
                        className="w-8 h-8 text-neutral-300 hover:text-white font-bold text-sm cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.vehiclePlate} from print queue`}
                      onClick={() => handleRemoveItem(item.id)}
                      className="w-8 h-8 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/25 text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/35 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}

      {/* Primary Download Batch PDF Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <p className="text-[11px] text-neutral-400">
          Output: US Letter PDF &middot; 100% scale print-ready &middot; Privacy-masked QR codes
        </p>
        <button
          type="button"
          disabled={isGenerating || totalEmblems === 0}
          onClick={() => void handleDownloadBatchPdf()}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-neutral-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg shadow-emerald-500/20"
        >
          <FileDown className="w-4 h-4" />
          <span>
            {isGenerating
              ? progressText || 'Generating Batch PDF...'
              : `Download Batch PDF (${totalEmblems} Emblem${
                  totalEmblems === 1 ? '' : 's'
                } · ${estimatedPages} Page${estimatedPages === 1 ? '' : 's'})`}
          </span>
        </button>
      </div>
    </div>
  );
};
