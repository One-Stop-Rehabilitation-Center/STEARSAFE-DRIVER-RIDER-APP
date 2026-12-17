/**
 * On-Device Batch PDF Generator for State-Approved STEARSafe QR Window Emblems
 *
 * - Runs 100% in the browser using jsPDF + QRCode + HTML5 Canvas (zero server uploads).
 * - Enforces Driver Privacy Identity on every printed emblem (First Name + Last Initial
 *   and State/ZIP-3 Color & Zone Code only — never full last name or 5-digit ZIP).
 * - Supports multi-vehicle & multi-driver batches, scissor cut guides, corner crop marks,
 *   optional horizontal mirror-flip for inside-glass cling transfer sheets, and US Letter
 *   1-up, 2-up, and 4-up print layouts.
 */

import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  DriverPublicIdentity,
  resolveDriverPublicIdentity,
} from './driverPrivacyIdentity';

export const STATE_APPROVED_EMBLEM_ARTWORK =
  '/assets/aistudio/Billboard_for_STEARSafe__eb8def0e.png';

export type EmblemQrLayout = 'side_attached' | 'stacked_decal';

export type BatchSheetLayout = '2_per_page' | '4_per_page' | '1_per_page_large';

export type WindowPlacementLabel =
  | 'Front Windshield (Lower Passenger)'
  | 'Rear Window (Passenger Side)'
  | 'Rear Passenger Door Glass'
  | 'Backup / Spare Emblem';

export interface BatchEmblemQueueItem {
  id: string;
  driverId: string;
  driverRawName: string;
  driverState: string;
  driverZipLast3: string;
  vehiclePlate: string;
  vehicleLabel: string;
  placement: WindowPlacementLabel;
  copies: number;
}

export interface BatchPdfOptions {
  qrLayout: EmblemQrLayout;
  sheetLayout: BatchSheetLayout;
  includeCutMarks: boolean;
  mirrorForInsideGlass: boolean;
  includeAttachmentGuide: boolean;
  onProgress?: (current: number, total: number) => void;
}

export interface ExpandedEmblemUnit {
  item: BatchEmblemQueueItem;
  identity: DriverPublicIdentity;
  cleanPlate: string;
  referralCode: string;
  qrVerificationUrl: string;
  copyIndex: number;
  copyTotal: number;
}

export function expandBatchEmblemUnits(
  items: BatchEmblemQueueItem[]
): ExpandedEmblemUnit[] {
  const units: ExpandedEmblemUnit[] = [];
  for (const item of items) {
    const safeCopies = Math.max(1, Math.min(20, Math.floor(item.copies || 1)));
    const identity = resolveDriverPublicIdentity(
      item.driverRawName,
      item.driverState,
      item.driverZipLast3
    );
    const cleanPlate =
      (item.vehiclePlate || 'STR-SAFE').trim().toUpperCase().slice(0, 12) || 'STR-SAFE';
    const cleanDriverId =
      (item.driverId || 'DRV-104').replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'DRV-104';
    const referralCode = `STEARS-${identity.stateCode}${identity.zipLast3}-${cleanDriverId.replace(
      /[^A-Z0-9]/g,
      ''
    )}`;

    const params = new URLSearchParams({
      verify_driver: cleanDriverId,
      name: identity.publicName,
      zone: identity.zoneCode,
      color: identity.colorName,
      plate: cleanPlate,
      ref: referralCode,
      pref: '1',
    });
    const qrVerificationUrl = `https://app.stearsafe.com/?${params.toString()}`;

    for (let c = 1; c <= safeCopies; c += 1) {
      units.push({
        item,
        identity,
        cleanPlate,
        referralCode,
        qrVerificationUrl,
        copyIndex: c,
        copyTotal: safeCopies,
      });
    }
  }
  return units;
}

export function estimateBatchPageCount(
  totalEmblems: number,
  sheetLayout: BatchSheetLayout
): number {
  if (totalEmblems <= 0) return 0;
  const perPage = sheetLayout === '4_per_page' ? 4 : sheetLayout === '1_per_page_large' ? 1 : 2;
  return Math.ceil(totalEmblems / perPage);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load artwork image: ${src}`));
    img.src = src;
  });
}

async function renderCompositeEmblemCanvasDataUrl(
  emblemImg: HTMLImageElement,
  unit: ExpandedEmblemUnit,
  qrLayout: EmblemQrLayout,
  mirrorForInsideGlass: boolean
): Promise<{ dataUrl: string; aspectRatio: number }> {
  const qrDataUrl = await QRCode.toDataURL(unit.qrVerificationUrl, {
    width: 360,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: { dark: '#050811', light: '#FFFFFF' },
  });
  const qrImg = await loadImageElement(qrDataUrl);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (qrLayout === 'side_attached') {
    canvas.width = 1880;
    canvas.height = 460;
  } else {
    canvas.width = 1448;
    canvas.height = 760;
  }

  if (mirrorForInsideGlass) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }

  const { identity, cleanPlate, referralCode } = unit;

  if (qrLayout === 'side_attached') {
    // Deep obsidian trade-dress base
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Outer high-visibility border
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    // State-approved STEARSafe artwork on left
    ctx.drawImage(emblemImg, 24, 30, 1400, 400);

    // Divider rule
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1442, 30);
    ctx.lineTo(1442, 430);
    ctx.stroke();

    // High-contrast white QR verification panel on right
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(1466, 36, 382, 388);

    // Driver Zone Color Header Bar
    ctx.fillStyle = identity.colorHex;
    ctx.fillRect(1466, 36, 382, 48);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${identity.colorName} · ${identity.zoneCode}`, 1657, 69);

    // Scannable QR Code
    ctx.drawImage(qrImg, 1537, 96, 240, 240);

    // Privacy-masked driver identity (never full last name or 5-digit ZIP)
    ctx.fillStyle = '#050811';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(identity.publicName, 1657, 368);

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`PLATE ${cleanPlate} · ${referralCode}`, 1657, 396);

    ctx.fillStyle = '#0284c7';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('SCAN TO VERIFY DRIVER & SAVE FAVORITE', 1657, 417);
  } else {
    // Stacked rear-glass window emblem
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    // State-approved artwork across top
    ctx.drawImage(emblemImg, 24, 24, 1400, 400);

    // Bottom verification strip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(24, 444, 1400, 290);
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 444, 1400, 290);

    // High-contrast white QR tile
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(52, 466, 246, 246);
    ctx.drawImage(qrImg, 64, 478, 222, 222);

    // Zone color tag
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
    ctx.fillText(`PLATE: ${cleanPlate}  ·  CODE: ${referralCode}`, 334, 636);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '21px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      'SCAN WITH ANY PHONE CAMERA TO VERIFY STEARSafe DRIVER BEFORE BOARDING',
      334,
      686
    );
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    aspectRatio: canvas.width / canvas.height,
  };
}

function drawCropAndCutGuides(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const pad = 0.08;
  const rx = x - pad;
  const ry = y - pad;
  const rw = w + pad * 2;
  const rh = h + pad * 2;

  // Light dashed trim box
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.01);
  doc.setLineDashPattern([0.07, 0.05], 0);
  doc.rect(rx, ry, rw, rh);
  doc.setLineDashPattern([], 0);

  // Solid corner crop ticks
  const tick = 0.14;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.014);
  // Top-left
  doc.line(rx - tick, ry, rx - 0.03, ry);
  doc.line(rx, ry - tick, rx, ry - 0.03);
  // Top-right
  doc.line(rx + rw + 0.03, ry, rx + rw + tick, ry);
  doc.line(rx + rw, ry - tick, rx + rw, ry - 0.03);
  // Bottom-left
  doc.line(rx - tick, ry + rh, rx - 0.03, ry + rh);
  doc.line(rx, ry + rh + 0.03, rx, ry + rh + tick);
  // Bottom-right
  doc.line(rx + rw + 0.03, ry + rh, rx + rw + tick, ry + rh);
  doc.line(rx + rw, ry + rh + 0.03, rx + rw, ry + rh + tick);
}

/**
 * Generates and triggers download of a multi-page US Letter PDF containing
 * all requested State-approved STEARSafe QR window emblems.
 */
export async function generateWindowEmblemBatchPdf(
  items: BatchEmblemQueueItem[],
  options: BatchPdfOptions
): Promise<{ filename: string; totalEmblems: number; totalPages: number }> {
  const units = expandBatchEmblemUnits(items);
  if (units.length === 0) {
    throw new Error('Add at least one vehicle emblem to the print batch first.');
  }

  const emblemImg = await loadImageElement(STATE_APPROVED_EMBLEM_ARTWORK);

  const isLandscape = options.sheetLayout === '1_per_page_large';
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'in',
    format: 'letter',
    compress: true,
  });

  const pageW = isLandscape ? 11 : 8.5;
  const pageH = isLandscape ? 8.5 : 11;
  const marginX = 0.45;
  const headerBottomY = 0.88;
  const footerTopY = pageH - (options.includeAttachmentGuide ? 1.15 : 0.52);
  const usableW = pageW - marginX * 2;
  const usableH = footerTopY - headerBottomY;

  const perPage =
    options.sheetLayout === '4_per_page'
      ? 4
      : options.sheetLayout === '1_per_page_large'
      ? 1
      : 2;
  const totalPages = Math.ceil(units.length / perPage);
  const generatedStamp = new Date().toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // Cache rendered image by unique driver+plate+layout so duplicate copies are instant
  const renderCache = new Map<string, { dataUrl: string; aspectRatio: number }>();

  for (let idx = 0; idx < units.length; idx += 1) {
    const unit = units[idx];
    const pageIndex = Math.floor(idx / perPage);
    const slotOnPage = idx % perPage;

    if (idx > 0 && slotOnPage === 0) {
      doc.addPage('letter', isLandscape ? 'landscape' : 'portrait');
    }

    // Draw page header & attachment instructions once per page
    if (slotOnPage === 0) {
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageW, 0.62, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(
        'STEARSafe State-Approved QR Window Emblem Print Sheet',
        marginX,
        0.3
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(186, 230, 253);
      doc.text(
        `Print at 100% Scale (Actual Size) · ${
          options.mirrorForInsideGlass
            ? 'MIRRORED FOR INSIDE-GLASS CLING TRANSFER'
            : 'Standard Print (Insert into Clear Window Pocket or Adhesive Holder)'
        }`,
        marginX,
        0.49
      );

      doc.setTextColor(226, 232, 240);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(
        `Page ${pageIndex + 1} of ${totalPages} · ${units.length} Emblem${
          units.length === 1 ? '' : 's'
        } Total`,
        pageW - marginX,
        0.38,
        { align: 'right' }
      );

      if (options.includeAttachmentGuide) {
        const guideY = footerTopY + 0.14;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.012);
        doc.roundedRect(marginX, guideY, usableW, 0.72, 0.06, 0.06, 'FD');

        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(
          'Window Attachment & Placement Checklist (Michigan PA 345 Trade Dress)',
          marginX + 0.14,
          guideY + 0.2
        );

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(51, 65, 85);
        doc.text(
          '1. Print on bright white cardstock or clear static-cling vinyl at 100% scale (do not shrink to fit). Cut along the dashed guides.',
          marginX + 0.14,
          guideY + 0.37
        );
        doc.text(
          '2. Wipe inside glass clean with rubbing alcohol. Place in lower passenger-side windshield corner and/or rear passenger window — never obstruct driver sightline (MCL 257.709).',
          marginX + 0.14,
          guideY + 0.51
        );
        doc.text(
          '3. Test-scan the printed QR code from outside the glass with your phone camera before going online to verify glare-free scanning.',
          marginX + 0.14,
          guideY + 0.64
        );
      }

      // Bottom metadata line
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(
        `Generated ${generatedStamp} on-device · Privacy-Masked (First Name + Initial & State/ZIP-3 Zone Code Only) · Zero STEARSafe server upload`,
        marginX,
        pageH - 0.16
      );
    }

    const cacheKey = `${unit.qrVerificationUrl}|${options.qrLayout}|${options.mirrorForInsideGlass}`;
    let rendered = renderCache.get(cacheKey);
    if (!rendered) {
      rendered = await renderCompositeEmblemCanvasDataUrl(
        emblemImg,
        unit,
        options.qrLayout,
        options.mirrorForInsideGlass
      );
      renderCache.set(cacheKey, rendered);
    }

    // Compute exact slot box coordinates
    let slotX = marginX;
    let slotY = headerBottomY;
    let slotW = usableW;
    let slotH = usableH;

    if (options.sheetLayout === '2_per_page') {
      const gapY = 0.45;
      slotH = (usableH - gapY) / 2;
      slotY = headerBottomY + slotOnPage * (slotH + gapY);
    } else if (options.sheetLayout === '4_per_page') {
      if (options.qrLayout === 'side_attached') {
        // 4 wide rows stacked vertically on US Letter Portrait — maximizes emblem width (~7.5" wide!)
        const gapY = 0.24;
        slotH = (usableH - gapY * 3) / 4;
        slotY = headerBottomY + slotOnPage * (slotH + gapY);
      } else {
        // 2x2 grid for taller stacked decals
        const gapX = 0.34;
        const gapY = 0.38;
        const col = slotOnPage % 2;
        const row = Math.floor(slotOnPage / 2);
        slotW = (usableW - gapX) / 2;
        slotH = (usableH - gapY) / 2;
        slotX = marginX + col * (slotW + gapX);
        slotY = headerBottomY + row * (slotH + gapY);
      }
    }

    // Reserve small label strip above each emblem inside the slot
    const labelBandH = 0.24;
    const availW = slotW - 0.22;
    const availH = slotH - labelBandH - 0.18;

    let drawW = availW;
    let drawH = drawW / rendered.aspectRatio;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * rendered.aspectRatio;
    }

    const drawX = slotX + (slotW - drawW) / 2;
    const drawY = slotY + labelBandH + (availH - drawH) / 2;

    // Slot caption above cut marks
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const captionLeft = `#${idx + 1} · ${unit.identity.publicName} (${unit.identity.zoneCode}) · Plate ${unit.cleanPlate}`;
    doc.text(captionLeft, drawX, drawY - 0.12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const captionRight = `${unit.item.placement}${
      unit.copyTotal > 1 ? ` · Copy ${unit.copyIndex}/${unit.copyTotal}` : ''
    }`;
    doc.text(captionRight, drawX + drawW, drawY - 0.12, { align: 'right' });

    if (options.includeCutMarks) {
      drawCropAndCutGuides(doc, drawX, drawY, drawW, drawH);
    }

    doc.addImage(rendered.dataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');

    if (options.onProgress) {
      options.onProgress(idx + 1, units.length);
    }
  }

  const firstUnit = units[0];
  const dateTag = new Date().toISOString().slice(0, 10);
  const filename =
    units.length === 1
      ? `STEARSafe-Window-Emblem-${firstUnit.identity.zoneCode}-${firstUnit.cleanPlate}.pdf`
      : `STEARSafe-Window-Emblems-Batch-${units.length}x-${dateTag}.pdf`;

  doc.save(filename);

  return {
    filename,
    totalEmblems: units.length,
    totalPages,
  };
}
