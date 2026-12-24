import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Gift,
  Download,
  Printer,
  Check,
  RefreshCw,
  Trash2,
  Search,
  Copy,
  Plus,
  RotateCcw,
  CheckCircle2,
  Eye,
  EyeOff,
  Calendar,
  Pencil,
  FileText,
  Receipt,
} from 'lucide-react';
import {
  Client,
  Invoice,
  GiftCard,
  GiftCardServiceType,
  GiftCardStatus,
  GiftCardTheme,
} from '../../types';
import { api, supabase, isSupabaseConfigured } from '../../lib/supabase';
import SpineLogo from '../SpineLogo';

interface GiftCardManagerProps {
  clients: Client[];
  invoices: Invoice[];
  onInvoiceCreated: (invoice: Invoice) => void;
  onInvoiceUpdated: (invoice: Invoice) => void;
  onInvoiceDeleted: (invoiceId: string) => void;
  onPrintInvoice?: (invoice: Invoice) => void;
}

interface ServicePreset {
  type: GiftCardServiceType;
  label: string;
  shortLabel: string;
  sessionsCount: number;
  amount: number;
}

const SERVICE_PRESETS: ServicePreset[] = [
  {
    type: 'single',
    label: '1 Sesión de Osteopatía',
    shortLabel: '1 Sesión · 60 €',
    sessionsCount: 1,
    amount: 60,
  },
  {
    type: 'bono3',
    label: 'Bono 3 Sesiones de Osteopatía',
    shortLabel: 'Bono 3 · 160 €',
    sessionsCount: 3,
    amount: 160,
  },
  {
    type: 'bono5',
    label: 'Bono 5 Sesiones de Osteopatía',
    shortLabel: 'Bono 5 · 250 €',
    sessionsCount: 5,
    amount: 250,
  },
  {
    type: 'custom',
    label: 'Sesión de Osteopatía',
    shortLabel: 'Personalizado',
    sessionsCount: 1,
    amount: 60,
  },
];

const THEME_CONFIG: Record<
  GiftCardTheme,
  {
    name: string;
    swatch: string;
    bg: string;
    bgSecondary: string;
    panelBg: string;
    hairline: string;
    archStroke: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
  }
> = {
  ivory: {
    name: 'Marfil',
    swatch: '#F7F3EC',
    bg: '#FAF7F2',
    bgSecondary: '#F6F2EA',
    panelBg: '#F0EAE0',
    hairline: 'rgba(31, 26, 23, 0.11)',
    archStroke: 'rgba(150, 90, 62, 0.28)',
    textPrimary: '#1F1A17',
    textSecondary: '#5B4639',
    textMuted: '#7C7067',
    accent: '#965A3E',
  },
  terracotta: {
    name: 'Terracota',
    swatch: '#8E5238',
    bg: '#8E5238',
    bgSecondary: '#844B32',
    panelBg: '#7C452D',
    hairline: 'rgba(250, 246, 240, 0.16)',
    archStroke: 'rgba(250, 246, 240, 0.30)',
    textPrimary: '#FAF6F0',
    textSecondary: '#F0DEC9',
    textMuted: 'rgba(250, 246, 240, 0.68)',
    accent: '#E8CCB3',
  },
  espresso: {
    name: 'Ébano',
    swatch: '#1A1614',
    bg: '#1A1614',
    bgSecondary: '#161210',
    panelBg: '#221C19',
    hairline: 'rgba(216, 184, 150, 0.16)',
    archStroke: 'rgba(216, 184, 150, 0.30)',
    textPrimary: '#F7F2EA',
    textSecondary: '#DFC3A5',
    textMuted: 'rgba(247, 242, 234, 0.58)',
    accent: '#D8B896',
  },
};

const CLINIC_INFO = {
  brand: 'OSTEO VALENCIA',
  practitioner: 'Vincent Durroux · Osteópata D.O.',
  shortAddress: "C/ General Pastor 25, L'Eliana",
  fullAddress: "Calle General Pastor, 25 · 46183 L'Eliana, Valencia",
  phone: '+34 614 159 462',
  website: 'osteovalencia.com',
};

function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addMonthsToDateStr(baseDateStr: string, months: number): string {
  const parts = baseDateStr.split('-').map(Number);
  const d =
    parts.length === 3
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  d.setMonth(d.getMonth() + months);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function generateGiftCardCode(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `OV-${year}-${suffix}`;
}

function formatLongSpanishDate(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortSpanishDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

function formatEuro(amount: number): string {
  const n = Number(amount) || 0;
  return Number.isInteger(n) ? `${n} €` : `${n.toFixed(2).replace('.', ',')} €`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remaining = words.slice(i).join(' ');
        let clipped = remaining;
        while (ctx.measureText(`${clipped}…`).width > maxWidth && clipped.length > 3) {
          clipped = clipped.slice(0, -1).trim();
        }
        lines.push(clipped === remaining ? clipped : `${clipped}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function getFirstNameForCard(rawName: string, clients: Client[] = []): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return '';

  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const matchedClient = clients.find(c => {
    const n1 = (c.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const n2 = `${c.firstName || ''} ${c.lastName || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
    const n3 = `${c.lastName || ''} ${c.firstName || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
    return n1 === lower || n2 === lower || n3 === lower;
  });
  if (matchedClient?.firstName?.trim()) {
    return matchedClient.firstName.trim();
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return trimmed;

  const isAllCaps = (word: string) =>
    word.length >= 2 && word === word.toUpperCase() && word !== word.toLowerCase();

  const nonCaps = tokens.filter(t => !isAllCaps(t));
  if (nonCaps.length > 0 && nonCaps.length < tokens.length) {
    return nonCaps.join(' ');
  }

  return tokens[0];
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: 'left' | 'center' | 'right' = 'left'
) {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + tracking * Math.max(0, chars.length - 1);

  let cursorX = x;
  if (align === 'center') cursorX = x - totalWidth / 2;
  else if (align === 'right') cursorX = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + tracking;
  }
  ctx.textAlign = prevAlign;
}

/**
 * Renders the ultra-minimal architectural editorial Spanish Gift Card
 * at crisp 2400x1500 resolution (300 DPI equivalent for A5 landscape).
 */
async function renderMinimalGiftCardCanvas(
  card: GiftCard,
  clients: Client[] = []
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  const width = 2400;
  const height = 1500;
  const splitX = 1632; // 68% editorial canvas / 32% sculptural tonal panel
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo.');
  }

  const palette = THEME_CONFIG[card.theme] || THEME_CONFIG.ivory;

  // 1. Left 68% calm matte canvas with ultra-subtle natural light falloff
  const leftGrad = ctx.createLinearGradient(0, 0, splitX, height);
  leftGrad.addColorStop(0, palette.bg);
  leftGrad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, splitX, height);

  // 2. Right 32% softly recessed architectural tonal panel
  ctx.fillStyle = palette.panelBg;
  ctx.fillRect(splitX, 0, width - splitX, height);

  // 3. Single razor-thin vertical hairline dividing the two architectural zones
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(splitX, 0);
  ctx.lineTo(splitX, height);
  ctx.stroke();

  // =========================================================================
  // RIGHT ARCHITECTURAL PANEL (cx = 2016)
  // =========================================================================
  const panelCenterX = splitX + (width - splitX) / 2;

  // Top italic title: "Tarjeta Regalo"
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textSecondary;
  ctx.font = 'italic 400 44px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Tarjeta Regalo', panelCenterX, 174);

  // Bespoke Sculptural Osteopathic Arch & Balance Spine Emblem (centered)
  const archW = 344;
  const archH = 656;
  const archR = archW / 2;
  const archCenterY = 735;
  const archTop = archCenterY - archH / 2;
  const archBottom = archCenterY + archH / 2;
  const archLeft = panelCenterX - archR;
  const archRight = panelCenterX + archR;

  ctx.save();
  // Outer Mediterranean architectural arch (hairline)
  ctx.strokeStyle = palette.archStroke;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(archLeft, archBottom);
  ctx.lineTo(archLeft, archTop + archR);
  ctx.arc(panelCenterX, archTop + archR, archR, Math.PI, 0, false);
  ctx.lineTo(archRight, archBottom);
  ctx.closePath();
  ctx.stroke();

  // Whisper concentric balance ring behind the spine midpoint
  ctx.strokeStyle = palette.hairline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(panelCenterX, archCenterY + 10, 108, 0, Math.PI * 2);
  ctx.stroke();

  // Organic continuous osteopathic spine S-curve
  const spineTopY = archCenterY - 208;
  const spineMidY = archCenterY + 10;
  const spineBotY = archCenterY + 228;

  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(panelCenterX, spineTopY);
  ctx.bezierCurveTo(
    panelCenterX + 42,
    spineTopY + 72,
    panelCenterX + 38,
    spineMidY - 56,
    panelCenterX,
    spineMidY
  );
  ctx.bezierCurveTo(
    panelCenterX - 38,
    spineMidY + 56,
    panelCenterX - 42,
    spineBotY - 72,
    panelCenterX,
    spineBotY
  );
  ctx.stroke();

  // Five delicate vertebral balance arcs
  const ribs: Array<{ y: number; dx: number; halfW: number; curve: number }> = [
    { y: archCenterY - 134, dx: 19, halfW: 34, curve: -5 },
    { y: archCenterY - 62, dx: 24, halfW: 54, curve: -6 },
    { y: archCenterY + 10, dx: 0, halfW: 70, curve: 0 },
    { y: archCenterY + 82, dx: -24, halfW: 54, curve: 6 },
    { y: archCenterY + 154, dx: -19, halfW: 34, curve: 5 },
  ];
  ctx.strokeStyle = palette.archStroke;
  ctx.lineWidth = 2;
  ribs.forEach(r => {
    ctx.beginPath();
    ctx.moveTo(panelCenterX + r.dx - r.halfW, r.y);
    ctx.quadraticCurveTo(panelCenterX + r.dx, r.y + r.curve, panelCenterX + r.dx + r.halfW, r.y);
    ctx.stroke();
  });

  // Three subtle equilibrium dots along the spine curve
  const nodes: Array<[number, number, number]> = [
    [panelCenterX, spineTopY, 4.5],
    [panelCenterX, spineMidY, 5.5],
    [panelCenterX, spineBotY, 4.5],
  ];
  ctx.fillStyle = palette.accent;
  nodes.forEach(([nx, ny, nr]) => {
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Bottom of right panel: quiet Reference & compact Expiry
  ctx.fillStyle = palette.textPrimary;
  ctx.font = '500 24px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  drawTrackedText(ctx, card.code, panelCenterX, 1312, 4.5, 'center');

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.textMuted;
  ctx.font = '400 20px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  const compactValidity = card.expiryDate
    ? `Válida hasta ${formatShortSpanishDate(card.expiryDate)}`
    : 'Sin caducidad';
  ctx.fillText(compactValidity, panelCenterX, 1364);

  // =========================================================================
  // LEFT EDITORIAL CANVAS (x = 148 .. 1484)
  // =========================================================================
  const marginX = 148;
  const maxContentW = splitX - marginX * 2;

  // 1. Minimal unboxed SpineLogo + tracked OSTEO VALENCIA wordmark
  ctx.save();
  ctx.translate(marginX - 4, 136);
  ctx.scale(1.65, 1.65);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(12, 4);
  ctx.bezierCurveTo(13.5, 6, 13.5, 9, 12, 12);
  ctx.bezierCurveTo(10.5, 15, 10.5, 18, 12, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8, 7);
  ctx.lineTo(16, 7);
  ctx.moveTo(7.5, 12);
  ctx.lineTo(16.5, 12);
  ctx.moveTo(8, 17);
  ctx.lineTo(16, 17);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = palette.textPrimary;
  ctx.font = '500 22px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  drawTrackedText(ctx, CLINIC_INFO.brand, marginX + 52, 164, 6, 'left');

  // 2. Hero Editorial Service Title (Light/Regular Cormorant Garamond, generous negative space)
  const serviceTitle = card.serviceLabel.trim() || '1 Sesión de Osteopatía';
  let titleSize = 112;
  ctx.font = `400 ${titleSize}px "Cormorant Garamond", Georgia, serif`;
  let titleLines = wrapCanvasText(ctx, serviceTitle, maxContentW, 2);
  while (
    titleLines.some(line => ctx.measureText(line).width > maxContentW) &&
    titleSize > 66
  ) {
    titleSize -= 4;
    ctx.font = `400 ${titleSize}px "Cormorant Garamond", Georgia, serif`;
    titleLines = wrapCanvasText(ctx, serviceTitle, maxContentW, 2);
  }

  const hasMessage = Boolean(card.personalMessage.trim());
  const baseTitleY = titleLines.length > 1 ? (hasMessage ? 470 : 505) : hasMessage ? 535 : 570;

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `400 ${titleSize}px "Cormorant Garamond", Georgia, serif`;
  const titleLineHeight = Math.round(titleSize * 1.08);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, marginX, baseTitleY + idx * titleLineHeight);
  });

  let cursorY = baseTitleY + (titleLines.length - 1) * titleLineHeight;

  // Optional understated price
  if (card.showPrice && card.amount > 0) {
    cursorY += 72;
    ctx.fillStyle = palette.accent;
    ctx.font = 'italic 400 48px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(formatEuro(card.amount), marginX, cursorY);
  }

  // Short architectural accent hairline
  cursorY += 62;
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(marginX, cursorY);
  ctx.lineTo(marginX + 68, cursorY);
  ctx.stroke();

  // 3. Intimate Recipient & Sender (first names ONLY, delicate italic labels, hairline when blank)
  const fieldsTopY = cursorY + 104;
  const col2X = marginX + 610;
  const cardRecipientDisplay = getFirstNameForCard(card.recipientName, clients);
  const cardSenderDisplay = getFirstNameForCard(card.senderName, clients);

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.textMuted;
  ctx.font = 'italic 400 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Para', marginX, fieldsTopY);

  if (cardRecipientDisplay) {
    ctx.fillStyle = palette.textPrimary;
    ctx.font = '400 62px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(cardRecipientDisplay, marginX, fieldsTopY + 72);
  } else {
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, fieldsTopY + 72);
    ctx.lineTo(marginX + 430, fieldsTopY + 72);
    ctx.stroke();
  }

  ctx.fillStyle = palette.textMuted;
  ctx.font = 'italic 400 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('De parte de', col2X, fieldsTopY);

  if (cardSenderDisplay) {
    ctx.fillStyle = palette.textPrimary;
    ctx.font = '400 62px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(cardSenderDisplay, col2X, fieldsTopY + 72);
  } else {
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(col2X, fieldsTopY + 72);
    ctx.lineTo(col2X + 430, fieldsTopY + 72);
    ctx.stroke();
  }

  // 4. Optional Whisper Dedication
  if (hasMessage) {
    ctx.fillStyle = palette.textSecondary;
    ctx.font = 'italic 400 36px "Cormorant Garamond", Georgia, serif';
    const quoteLines = wrapCanvasText(
      ctx,
      `« ${card.personalMessage.trim()} »`,
      maxContentW,
      2
    );
    quoteLines.forEach((line, idx) => {
      ctx.fillText(line, marginX, fieldsTopY + 174 + idx * 48);
    });
  }

  // 5. Ultra-quiet Single-Line Contact Footer (aligned horizontally with right panel baseline)
  ctx.fillStyle = palette.textMuted;
  ctx.font = '400 21px "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  drawTrackedText(
    ctx,
    `${CLINIC_INFO.website}   ·   ${CLINIC_INFO.phone}`,
    marginX,
    1364,
    1.2,
    'left'
  );

  return canvas;
}

/**
 * Generates a real, spec-compliant PDF 1.4 Blob containing the high-resolution Gift Card image.
 * Zero external dependencies, opens cleanly on macOS Preview, iOS, Android, Chrome, Acrobat, WhatsApp.
 */
function buildPdfBlobFromJpegDataUrl(
  jpegDataUrl: string,
  pixelWidth: number,
  pixelHeight: number
): Blob {
  const base64 = jpegDataUrl.split(',')[1] || '';
  const binaryString = atob(base64);
  const jpegBytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    jpegBytes[i] = binaryString.charCodeAt(i);
  }

  // Landscape card PDF page (210mm x 131.25mm = 595.28 x 372.05 pt, exact 16:10 ratio)
  const pageW = 595.28;
  const pageH = 372.05;
  const enc = new TextEncoder();

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0
  let byteLength = 0;

  const pushStr = (s: string) => {
    const bytes = enc.encode(s);
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLength += b.length;
  };

  // Header
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog
  offsets.push(byteLength);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(byteLength);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(byteLength);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(
      2
    )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (raw JPEG stream)
  offsets.push(byteLength);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Page Content Stream (draw image full bleed)
  const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(contentStream);
  offsets.push(byteLength);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefStart = byteLength;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  // Trailer
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  );

  return new Blob(chunks, { type: 'application/pdf' });
}

function buildPrintableSpanishPdfHtml(card: GiftCard, imgDataUrl: string): string {
  const validityText = card.expiryDate
    ? `Válida hasta el ${formatLongSpanishDate(card.expiryDate)}`
    : 'Sin fecha de caducidad';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Tarjeta Regalo ${escapeHtml(card.code)} - Osteo Valencia</title>
  <style>
    @page { size: A4 portrait; margin: 20mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 18px 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #1F1A17;
      background: #FFFFFF;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .sheet {
      max-width: 170mm;
      margin: 0 auto;
    }
    .card-image {
      width: 100%;
      display: block;
      border-radius: 3px;
      box-shadow: 0 8px 28px rgba(31, 26, 23, 0.08);
    }
    .notes {
      margin-top: 14mm;
      padding-top: 8mm;
      border-top: 1px solid #EAE4DC;
      display: flex;
      justify-content: space-between;
      gap: 12mm;
      font-size: 11px;
      line-height: 1.7;
      color: #6B615A;
    }
    .notes strong {
      color: #1F1A17;
      font-weight: 600;
    }
    .label {
      display: block;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.14em;
      color: #965A3E;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .col {
      flex: 1;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <img class="card-image" src="${imgDataUrl}" alt="Tarjeta Regalo Osteo Valencia" />
    <div class="notes">
      <div class="col">
        <span class="label">Reservar tu cita</span>
        Contacta por teléfono o WhatsApp al <strong>${escapeHtml(CLINIC_INFO.phone)}</strong> indicando la referencia <strong>${escapeHtml(card.code)}</strong>.
      </div>
      <div class="col">
        <span class="label">Consulta · ${escapeHtml(CLINIC_INFO.practitioner)}</span>
        ${escapeHtml(CLINIC_INFO.fullAddress)}<br />
        ${escapeHtml(validityText)}
      </div>
    </div>
  </div>
</body>
</html>`;
}

export default function GiftCardManager({
  clients,
  invoices,
  onInvoiceCreated,
  onInvoiceUpdated,
  onInvoiceDeleted,
  onPrintInvoice,
}: GiftCardManagerProps) {
  const todayStr = useMemo(() => getTodayStr(), []);

  // Form state (strictly Spanish gift card)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState<string>(() => generateGiftCardCode());
  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientMode, setRecipientMode] = useState<'free' | 'patient'>('free');
  const [senderName, setSenderName] = useState<string>('');
  const [senderMode, setSenderMode] = useState<'free' | 'patient'>('free');
  const [buyerClientId, setBuyerClientId] = useState<string>('');
  const [serviceType, setServiceType] = useState<GiftCardServiceType>('single');
  const [serviceLabel, setServiceLabel] = useState<string>(SERVICE_PRESETS[0].label);
  const [sessionsCount, setSessionsCount] = useState<number>(1);
  const [amount, setAmount] = useState<number>(60);
  const [showPrice, setShowPrice] = useState<boolean>(false);
  const [personalMessage, setPersonalMessage] = useState<string>('');
  const [issueDate, setIssueDate] = useState<string>(todayStr);
  const [expiryDate, setExpiryDate] = useState<string>(() => addMonthsToDateStr(todayStr, 6));
  const [theme, setTheme] = useState<GiftCardTheme>('ivory');
  const [status, setStatus] = useState<GiftCardStatus>('active');

  // Billing sync form controls
  const [syncWithBilling, setSyncWithBilling] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash' | 'transfer'>('card');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [paymentDate, setPaymentDate] = useState<string>(todayStr);

  // Registry state
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'redeemed'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'info';
    text: string;
  } | null>(null);

  const showFeedback = useCallback((text: string, type: 'success' | 'info' = 'success') => {
    setFeedbackBanner({ text, type });
    setTimeout(() => {
      setFeedbackBanner(prev => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const loadGiftCards = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await api.getGiftCards();
      setGiftCards(list);
    } catch (err) {
      console.warn('Error loading gift cards:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGiftCards();
  }, [loadGiftCards]);

  // Realtime cross-device sync for gift cards
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const channel = supabase
      .channel('giftcards-billing-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calendar_events' },
        payload => {
          const summary = String((payload.new as any)?.summary || (payload.old as any)?.summary || '');
          if (summary.startsWith('__SYS_GIFT_CARD__:')) {
            loadGiftCards();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadGiftCards]);

  // Helper to resolve live linked invoice from Billing
  const findLinkedInvoice = useCallback(
    (card?: GiftCard | null): Invoice | undefined => {
      if (!card) return undefined;
      if (card.invoiceId) {
        const byId = invoices.find(inv => inv.id === card.invoiceId);
        if (byId) return byId;
      }
      if (card.invoiceNumber) {
        const byNum = invoices.find(inv => inv.invoiceNumber === card.invoiceNumber);
        if (byNum) return byNum;
      }
      return invoices.find(
        inv => inv.description && inv.description.includes(`(${card.code})`)
      );
    },
    [invoices]
  );

  // Match client by name for invoice linking
  const findMatchingClient = useCallback(
    (nameStr: string): Client | undefined => {
      const clean = nameStr.trim().toLowerCase();
      if (!clean) return undefined;
      return clients.find(c => {
        const full1 = c.name.trim().toLowerCase();
        const full2 = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
        const full3 = `${c.lastName} ${c.firstName}`.trim().toLowerCase();
        return full1 === clean || full2 === clean || full3 === clean;
      });
    },
    [clients]
  );

  const currentCardDraft: GiftCard = useMemo(
    () => ({
      id: editingId || 'preview',
      code: code.trim() || generateGiftCardCode(),
      recipientName: recipientName.trim(),
      senderName: senderName.trim(),
      serviceType,
      serviceLabel: serviceLabel.trim() || '1 Sesión de Osteopatía',
      sessionsCount: Math.max(1, Number(sessionsCount) || 1),
      amount: Math.max(0, Number(amount) || 0),
      showPrice,
      personalMessage: personalMessage.trim(),
      issueDate: issueDate || todayStr,
      expiryDate: expiryDate || '',
      theme,
      status,
      buyerClientId: senderMode === 'patient' ? buyerClientId || undefined : undefined,
      syncWithBilling,
      paymentMethod,
      paymentStatus,
      paymentDate: paymentStatus === 'paid' ? paymentDate || issueDate || todayStr : undefined,
      createdAt: new Date().toISOString(),
    }),
    [
      editingId,
      code,
      recipientName,
      senderName,
      senderMode,
      buyerClientId,
      serviceType,
      serviceLabel,
      sessionsCount,
      amount,
      showPrice,
      personalMessage,
      issueDate,
      expiryDate,
      theme,
      status,
      syncWithBilling,
      paymentMethod,
      paymentStatus,
      paymentDate,
      todayStr,
    ]
  );

  const handleSelectPreset = (preset: ServicePreset) => {
    setServiceType(preset.type);
    setServiceLabel(preset.label);
    setSessionsCount(preset.sessionsCount);
    setAmount(preset.amount);
  };

  const handleResetForm = () => {
    const freshToday = getTodayStr();
    setEditingId(null);
    setCode(generateGiftCardCode());
    setRecipientName('');
    setRecipientMode('free');
    setSenderName('');
    setSenderMode('free');
    setBuyerClientId('');
    setServiceType('single');
    setServiceLabel(SERVICE_PRESETS[0].label);
    setSessionsCount(1);
    setAmount(60);
    setShowPrice(false);
    setPersonalMessage('');
    setIssueDate(freshToday);
    setExpiryDate(addMonthsToDateStr(freshToday, 6));
    setTheme('ivory');
    setStatus('active');
    setSyncWithBilling(true);
    setPaymentMethod('card');
    setPaymentStatus('paid');
    setPaymentDate(freshToday);
  };

  const handleLoadCardIntoStudio = (card: GiftCard) => {
    const linkedInv = findLinkedInvoice(card);
    const existingBuyer =
      (card.buyerClientId && clients.find(c => c.id === card.buyerClientId)) ||
      (linkedInv?.clientId && clients.find(c => c.id === linkedInv.clientId)) ||
      undefined;
    const existingRecipient = card.recipientName ? findMatchingClient(card.recipientName) : undefined;

    setEditingId(card.id);
    setCode(card.code);
    setRecipientName(card.recipientName);
    setRecipientMode(existingRecipient ? 'patient' : 'free');
    setSenderName(card.senderName);
    setSenderMode(existingBuyer ? 'patient' : 'free');
    setBuyerClientId(existingBuyer?.id || '');
    setServiceType(card.serviceType);
    setServiceLabel(card.serviceLabel);
    setSessionsCount(card.sessionsCount);
    setAmount(linkedInv ? linkedInv.amount : card.amount);
    setShowPrice(card.showPrice);
    setPersonalMessage(card.personalMessage);
    setIssueDate(card.issueDate);
    setExpiryDate(card.expiryDate);
    setTheme(card.theme);
    setStatus(card.status);
    setSyncWithBilling(Boolean(linkedInv || card.syncWithBilling));
    const resolvedMethod =
      linkedInv?.paymentMethod &&
      linkedInv.paymentMethod !== 'not_applicable' &&
      linkedInv.paymentMethod !== 'gift_card'
        ? linkedInv.paymentMethod
        : card.paymentMethod || 'card';
    setPaymentMethod(resolvedMethod);
    setPaymentStatus(linkedInv?.status || card.paymentStatus || 'paid');
    setPaymentDate(linkedInv?.paymentDate || card.paymentDate || card.issueDate || todayStr);
    showFeedback(`Tarjeta ${card.code} cargada.`, 'info');
  };

  const syncCardInvoice = async (
    card: GiftCard,
    existingLinkedInvoice?: Invoice
  ): Promise<{ invoiceId?: string; invoiceNumber?: string; invoice?: Invoice }> => {
    if (!card.syncWithBilling || card.amount <= 0) {
      return {
        invoiceId: existingLinkedInvoice?.id || card.invoiceId,
        invoiceNumber: existingLinkedInvoice?.invoiceNumber || card.invoiceNumber,
      };
    }

    const buyerName =
      card.senderName.trim() || card.recipientName.trim() || 'Cliente Tarjeta Regalo';
    // Only link an existing patient ID if explicitly chosen from the patient list (never create a patient profile)
    const explicitClientId = card.buyerClientId && clients.some(c => c.id === card.buyerClientId)
      ? card.buyerClientId
      : '';
    const description = `Tarjeta Regalo (${card.code}) - ${card.serviceLabel}`;
    const effectiveStatus = card.paymentStatus || 'paid';
    const effectivePaymentDate =
      effectiveStatus === 'paid' ? card.paymentDate || card.issueDate : undefined;

    if (existingLinkedInvoice) {
      const updated = await api.updateInvoice({
        ...existingLinkedInvoice,
        clientId: explicitClientId,
        clientName: buyerName,
        date: card.issueDate,
        paymentDate: effectivePaymentDate,
        amount: card.amount,
        originalAmount: card.amount,
        status: effectiveStatus,
        paymentMethod: card.paymentMethod || 'card',
        description,
        language: 'es',
      });
      onInvoiceUpdated(updated);
      return {
        invoiceId: updated.id,
        invoiceNumber: updated.invoiceNumber,
        invoice: updated,
      };
    }

    const created = await api.createInvoice({
      clientId: explicitClientId,
      clientName: buyerName,
      date: card.issueDate,
      paymentDate: effectivePaymentDate,
      amount: card.amount,
      originalAmount: card.amount,
      status: effectiveStatus,
      paymentMethod: card.paymentMethod || 'card',
      description,
      language: 'es',
      quantity: 1,
    });
    onInvoiceCreated(created);
    return {
      invoiceId: created.id,
      invoiceNumber: created.invoiceNumber,
      invoice: created,
    };
  };

  const handleSaveCard = async (): Promise<GiftCard | null> => {
    setIsSaving(true);
    try {
      const existing = editingId ? giftCards.find(c => c.id === editingId) : undefined;
      const existingLinkedInv = findLinkedInvoice(existing);

      const baseCard: GiftCard = {
        ...currentCardDraft,
        id: editingId || crypto.randomUUID(),
        createdAt: existing?.createdAt || new Date().toISOString(),
        redeemedAt: existing?.redeemedAt,
        invoiceId: existingLinkedInv?.id || existing?.invoiceId,
        invoiceNumber: existingLinkedInv?.invoiceNumber || existing?.invoiceNumber,
      };

      let invoiceSyncResult: { invoiceId?: string; invoiceNumber?: string } = {
        invoiceId: baseCard.invoiceId,
        invoiceNumber: baseCard.invoiceNumber,
      };

      if (syncWithBilling && baseCard.amount > 0) {
        invoiceSyncResult = await syncCardInvoice(baseCard, existingLinkedInv);
      }

      const toSave: GiftCard = {
        ...baseCard,
        invoiceId: invoiceSyncResult.invoiceId,
        invoiceNumber: invoiceSyncResult.invoiceNumber,
      };

      const saved = await api.saveGiftCard(toSave);
      setEditingId(saved.id);
      setGiftCards(prev => {
        const idx = prev.findIndex(c => c.id === saved.id);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev];
      });

      if (syncWithBilling && invoiceSyncResult.invoiceNumber) {
        const statusTxt =
          baseCard.paymentStatus === 'pending' ? ' (en attente de paiement / pendiente)' : '';
        showFeedback(
          existing
            ? `Tarjeta ${saved.code} y factura ${invoiceSyncResult.invoiceNumber}${statusTxt} actualizadas.`
            : `Tarjeta ${saved.code} guardada y sincronizada con la factura ${invoiceSyncResult.invoiceNumber}${statusTxt}.`
        );
      } else {
        showFeedback(
          existing
            ? `Tarjeta ${saved.code} actualizada.`
            : `Tarjeta ${saved.code} guardada.`
        );
      }

      return saved;
    } catch (err) {
      console.warn('Error saving gift card:', err);
      showFeedback('Error al guardar la tarjeta regalo. Inténtalo de nuevo.', 'info');
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleBillExistingCard = async (card: GiftCard) => {
    setIsSaving(true);
    try {
      const synced = await syncCardInvoice({ ...card, syncWithBilling: true });
      const updatedCard: GiftCard = {
        ...card,
        syncWithBilling: true,
        invoiceId: synced.invoiceId,
        invoiceNumber: synced.invoiceNumber,
      };
      await api.saveGiftCard(updatedCard);
      setGiftCards(prev => prev.map(c => (c.id === updatedCard.id ? updatedCard : c)));
      if (synced.invoiceNumber) {
        showFeedback(`Factura ${synced.invoiceNumber} creada para la tarjeta ${card.code}.`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = async (cardToExport: GiftCard) => {
    setIsExporting(true);
    try {
      const canvas = await renderMinimalGiftCardCanvas(cardToExport, clients);
      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.96);
      const pdfBlob = buildPdfBlobFromJpegDataUrl(jpegDataUrl, canvas.width, canvas.height);
      const blobUrl = URL.createObjectURL(pdfBlob);

      const link = document.createElement('a');
      const recipientFirst = getFirstNameForCard(cardToExport.recipientName, clients);
      const safeRecipient = recipientFirst
        ? `_${recipientFirst.replace(/[^a-zA-Z0-9À-ÿ]+/g, '_').slice(0, 24)}`
        : '';
      link.download = `Tarjeta_Regalo_${cardToExport.code}${safeRecipient}.pdf`;
      link.href = blobUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      showFeedback(`PDF descargado (${cardToExport.code}).`);
    } catch (err) {
      console.warn('PDF export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintPdf = async (cardToPrint: GiftCard) => {
    setIsExporting(true);
    try {
      const canvas = await renderMinimalGiftCardCanvas(cardToPrint, clients);
      const imgDataUrl = canvas.toDataURL('image/jpeg', 0.95);
      const html = buildPrintableSpanishPdfHtml(cardToPrint, imgDataUrl);

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc && iframe.contentWindow) {
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) {
                iframe.parentNode.removeChild(iframe);
              }
            }, 1500);
          }
        }, 350);
      }
    } catch (err) {
      console.warn('Print failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopySpanishMessage = async (cardToShare: GiftCard) => {
    const validity = cardToShare.expiryDate
      ? `Válida hasta el ${formatLongSpanishDate(cardToShare.expiryDate)}.`
      : 'Sin fecha de caducidad.';
    const recipientFirst = getFirstNameForCard(cardToShare.recipientName, clients);
    const senderFirst = getFirstNameForCard(cardToShare.senderName, clients);
    const lines = [
      `🎁 TARJETA REGALO · OSTEO VALENCIA`,
      `${cardToShare.serviceLabel}`,
      recipientFirst ? `Para: ${recipientFirst}` : '',
      senderFirst ? `De parte de: ${senderFirst}` : '',
      cardToShare.personalMessage ? `«${cardToShare.personalMessage}»` : '',
      `Ref.: ${cardToShare.code} · ${validity}`,
      `Reserva tu cita: ${CLINIC_INFO.phone} · ${CLINIC_INFO.website}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showFeedback('Mensaje en español copiado.');
    } catch {
      showFeedback('No se pudo copiar automáticamente.', 'info');
    }
  };

  const handleToggleRedeemed = async (card: GiftCard) => {
    const nextStatus: GiftCardStatus = card.status === 'redeemed' ? 'active' : 'redeemed';
    const updated: GiftCard = {
      ...card,
      status: nextStatus,
      redeemedAt: nextStatus === 'redeemed' ? getTodayStr() : undefined,
    };
    await api.saveGiftCard(updated);
    setGiftCards(prev => prev.map(c => (c.id === updated.id ? updated : c)));
    if (editingId === updated.id) {
      setStatus(nextStatus);
    }
    showFeedback(
      nextStatus === 'redeemed'
        ? `Tarjeta ${card.code} marcada como canjeada.`
        : `Tarjeta ${card.code} reactivada.`
    );
  };

  const handleDeleteCard = async (card: GiftCard, alsoDeleteInvoice: boolean) => {
    const linkedInv = findLinkedInvoice(card);
    await api.deleteGiftCard(card.id, card.code);
    if (alsoDeleteInvoice && linkedInv) {
      await api.deleteInvoice(linkedInv.id, linkedInv.invoiceNumber);
      onInvoiceDeleted(linkedInv.id);
    }
    setGiftCards(prev => prev.filter(c => c.id !== card.id));
    setConfirmDeleteId(null);
    if (editingId === card.id) {
      handleResetForm();
    }
    showFeedback(
      alsoDeleteInvoice && linkedInv
        ? `Tarjeta ${card.code} y factura ${linkedInv.invoiceNumber} eliminadas.`
        : `Tarjeta ${card.code} eliminada.`,
      'info'
    );
  };

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return giftCards.filter(card => {
      if (statusFilter === 'active' && card.status !== 'active') return false;
      if (statusFilter === 'redeemed' && card.status !== 'redeemed') return false;
      if (!q) return true;
      const linkedInv = findLinkedInvoice(card);
      return (
        card.code.toLowerCase().includes(q) ||
        card.recipientName.toLowerCase().includes(q) ||
        card.senderName.toLowerCase().includes(q) ||
        card.serviceLabel.toLowerCase().includes(q) ||
        Boolean(linkedInv?.invoiceNumber?.toLowerCase().includes(q))
      );
    });
  }, [giftCards, searchQuery, statusFilter, findLinkedInvoice]);

  const stats = useMemo(() => {
    const activeCards = giftCards.filter(c => c.status === 'active');
    const redeemedCards = giftCards.filter(c => c.status === 'redeemed');
    const totalAmount = giftCards.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
    return {
      activeCount: activeCards.length,
      redeemedCount: redeemedCards.length,
      totalAmount,
    };
  }, [giftCards]);

  const activePalette = THEME_CONFIG[theme];

  return (
    <div className="space-y-6">
      {/* Compact Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          Tarjeta Regalo únicamente en <strong className="text-gray-800">español</strong> · sincronizada con tus facturas.
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          {editingId && (
            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-black/10 bg-white text-xs font-semibold text-gray-700 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} />
              <span>Nueva</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleDownloadPdf(currentCardDraft)}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-primary/25 bg-white text-xs font-semibold text-primary hover:bg-primary/5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download size={14} />
            <span>Descargar PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handlePrintPdf(currentCardDraft)}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-black/10 bg-white text-xs font-semibold text-gray-800 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Printer size={14} />
            <span>Imprimir PDF</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCard}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-[#824B32] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
            <span>
              {editingId
                ? 'Guardar cambios'
                : !syncWithBilling
                  ? 'Guardar tarjeta'
                  : paymentStatus === 'pending'
                    ? 'Guardar (factura pendiente)'
                    : 'Guardar y facturar'}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {feedbackBanner && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-medium ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : 'bg-stone-100 border-stone-200 text-stone-800'
          }`}
        >
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{feedbackBanner.text}</span>
        </div>
      )}

      {/* Main Split Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Clean Configurator */}
        <section className="xl:col-span-5 bg-white border border-black/8 rounded-2xl p-5 space-y-4">
          {/* 1. Service Presets */}
          <div className="grid grid-cols-2 gap-2">
            {SERVICE_PRESETS.map(preset => {
              const isSelected = serviceType === preset.type;
              return (
                <button
                  key={preset.type}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-black/10 bg-white text-gray-700 hover:bg-stone-50'
                  }`}
                >
                  <span className="block text-xs font-semibold">{preset.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Service Label & Amount */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Servicio (español)
              </label>
              <input
                type="text"
                value={serviceLabel}
                onChange={e => setServiceLabel(e.target.value)}
                placeholder="1 Sesión de Osteopatía"
                className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm text-gray-900 focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Importe (€)
              </label>
              <input
                type="number"
                min={0}
                step={5}
                value={amount}
                onChange={e => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm font-mono tabular-nums text-gray-900 focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Recipient & Sender: free name (outside patient list) OR existing patient */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                  Para (beneficiario)
                </label>
                <div className="inline-flex rounded-md border border-black/10 bg-stone-50 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setRecipientMode('free')}
                    className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                      recipientMode === 'free' ? 'bg-white text-primary shadow-2xs' : 'text-gray-500'
                    }`}
                  >
                    Libre
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecipientMode('patient')}
                    className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                      recipientMode === 'patient' ? 'bg-white text-primary shadow-2xs' : 'text-gray-500'
                    }`}
                  >
                    Paciente
                  </button>
                </div>
              </div>
              {recipientMode === 'patient' ? (
                <select
                  value={clients.find(c => c.name === recipientName)?.id || ''}
                  onChange={e => {
                    const found = clients.find(c => c.id === e.target.value);
                    setRecipientName(found ? found.name : '');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm text-gray-900 focus:outline-none focus:border-primary"
                >
                  <option value="">-- Elegir paciente --</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={recipientName}
                  onChange={e => setRecipientName(e.target.value)}
                  placeholder="Nombre libre (fuera de pacientes)"
                  className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm text-gray-900 focus:outline-none focus:border-primary"
                />
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                  De parte de (comprador)
                </label>
                <div className="inline-flex rounded-md border border-black/10 bg-stone-50 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSenderMode('free');
                      setBuyerClientId('');
                    }}
                    className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                      senderMode === 'free' ? 'bg-white text-primary shadow-2xs' : 'text-gray-500'
                    }`}
                  >
                    Libre
                  </button>
                  <button
                    type="button"
                    onClick={() => setSenderMode('patient')}
                    className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                      senderMode === 'patient' ? 'bg-white text-primary shadow-2xs' : 'text-gray-500'
                    }`}
                  >
                    Paciente
                  </button>
                </div>
              </div>
              {senderMode === 'patient' ? (
                <select
                  value={buyerClientId || clients.find(c => c.name === senderName)?.id || ''}
                  onChange={e => {
                    const found = clients.find(c => c.id === e.target.value);
                    setBuyerClientId(found ? found.id : '');
                    setSenderName(found ? found.name : '');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm text-gray-900 focus:outline-none focus:border-primary"
                >
                  <option value="">-- Elegir paciente --</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={senderName}
                  onChange={e => {
                    setSenderName(e.target.value);
                    setBuyerClientId('');
                  }}
                  placeholder="Nombre libre (aparece en factura)"
                  className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm text-gray-900 focus:outline-none focus:border-primary"
                />
              )}
            </div>
          </div>
          <p className="text-[11px] text-gray-400 -mt-2">
            En modo <strong className="text-gray-600">Libre</strong>, el comprador se añade en Facturación sin crear ficha de paciente.
          </p>

          {/* Optional Dedication */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
              Dedicatoria (opcional)
            </label>
            <input
              type="text"
              maxLength={120}
              value={personalMessage}
              onChange={e => setPersonalMessage(e.target.value)}
              placeholder="Dejar vacío para un diseño aún más limpio..."
              className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-sm text-gray-900 focus:outline-none focus:border-primary"
            />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Fecha emisión
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={e => {
                  const v = e.target.value;
                  setIssueDate(v);
                  if (paymentDate === issueDate) setPaymentDate(v);
                }}
                className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-xs font-mono tabular-nums text-gray-900 focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                  Válida hasta
                </label>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-primary">
                  {[3, 6, 12].map(months => (
                    <button
                      key={months}
                      type="button"
                      onClick={() => setExpiryDate(addMonthsToDateStr(issueDate || todayStr, months))}
                      className="hover:underline cursor-pointer"
                    >
                      +{months}m
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="date"
                value={expiryDate}
                onChange={e => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-black/10 bg-[#fdfdfb] text-xs font-mono tabular-nums text-gray-900 focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Style, Code & Show Price */}
          <div className="grid grid-cols-2 gap-2.5 items-end">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Estilo
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(['ivory', 'terracotta', 'espresso'] as GiftCardTheme[]).map(tKey => {
                  const cfg = THEME_CONFIG[tKey];
                  const active = theme === tKey;
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => setTheme(tKey)}
                      className={`flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                        active
                          ? 'border-primary bg-primary/5 text-primary'
                          : 'border-black/10 bg-white text-gray-600 hover:bg-stone-50'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: cfg.swatch }}
                      />
                      <span className="truncate">{cfg.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                Referencia
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={code}
                  onChange={e => setCode(e.target.value.toUpperCase())}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 bg-[#fdfdfb] text-xs font-mono font-semibold text-gray-900 focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setCode(generateGiftCardCode())}
                  title="Nuevo código"
                  className="p-1.5 rounded-lg border border-black/10 bg-white text-gray-500 hover:text-primary cursor-pointer shrink-0"
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrice(prev => !prev)}
                  title={showPrice ? 'Ocultar precio en la tarjeta' : 'Mostrar precio en la tarjeta'}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    showPrice
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-black/10 bg-white text-gray-400 hover:text-gray-700'
                  }`}
                >
                  {showPrice ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
              </div>
            </div>
          </div>

          {/* Billing Synchronization Block */}
          <div className="pt-3 border-t border-black/8 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-800">
                <Receipt size={14} className="text-primary" />
                <span>Sincronizar con Facturación</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={syncWithBilling}
                onClick={() => setSyncWithBilling(prev => !prev)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                  syncWithBilling ? 'bg-primary' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    syncWithBilling ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {syncWithBilling && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                      Pago
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={e => setPaymentMethod(e.target.value as 'card' | 'cash' | 'transfer')}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 bg-[#fdfdfb] text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
                    >
                      <option value="card">Tarjeta</option>
                      <option value="cash">Efectivo</option>
                      <option value="transfer">Transferencia</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                      Estado
                    </label>
                    <select
                      value={paymentStatus}
                      onChange={e => setPaymentStatus(e.target.value as 'paid' | 'pending')}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-black/10 bg-[#fdfdfb] text-xs font-medium text-gray-800 focus:outline-none focus:border-primary"
                    >
                      <option value="paid">Pagada</option>
                      <option value="pending">Pendiente</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
                      Fecha cobro
                    </label>
                    <input
                      type="date"
                      disabled={paymentStatus === 'pending'}
                      value={paymentStatus === 'pending' ? '' : paymentDate}
                      onChange={e => setPaymentDate(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-black/10 bg-[#fdfdfb] text-xs font-mono tabular-nums text-gray-800 disabled:opacity-40 focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>
                {paymentStatus === 'pending' && (
                  <p className="text-[11px] text-amber-700 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                    Aparecerá en Facturación como <strong>Pendiente</strong> y no se sumará a las facturas pagadas hasta que confirmes el cobro.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* RIGHT: Minimalist Editorial Spanish Gift Card Preview */}
        <section className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Vista previa · Tarjeta Regalo (ES)
            </span>
            <button
              type="button"
              onClick={() => handleCopySpanishMessage(currentCardDraft)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <Copy size={13} />
              <span>Copiar texto WhatsApp</span>
            </button>
          </div>

          {/* 16:10 Architectural Editorial Gift Card */}
          <div
            className="relative w-full aspect-[16/10] rounded-xl overflow-hidden shadow-[0_18px_45px_-20px_rgba(31,26,23,0.28)] transition-colors duration-300 select-none flex"
            style={{
              color: activePalette.textPrimary,
              fontFamily: '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
            }}
          >
            {/* LEFT 68%: Pure Matte Editorial Typographic Canvas */}
            <div
              className="w-[68%] h-full p-5 sm:p-9 md:p-11 flex flex-col justify-between relative"
              style={{
                background: `linear-gradient(145deg, ${activePalette.bg} 0%, ${activePalette.bgSecondary} 100%)`,
              }}
            >
              {/* Top-left: Unboxed Minimal Mark + Tracked Wordmark */}
              <div className="flex items-center gap-2 sm:gap-2.5">
                <span style={{ color: activePalette.accent }} className="shrink-0">
                  <SpineLogo size={17} />
                </span>
                <span className="text-[8px] sm:text-[10px] font-medium uppercase tracking-[0.28em]">
                  {CLINIC_INFO.brand}
                </span>
              </div>

              {/* Center-left: Airy Light Serif Focal Title + Intimate First Names */}
              <div className="my-auto py-1 space-y-3 sm:space-y-5">
                <div>
                  <h4 className="font-serif text-xl sm:text-3xl md:text-[40px] font-normal tracking-[-0.01em] leading-[1.08] text-balance">
                    {currentCardDraft.serviceLabel}
                  </h4>
                  {currentCardDraft.showPrice && currentCardDraft.amount > 0 && (
                    <div
                      className="font-serif italic text-sm sm:text-xl mt-1 sm:mt-1.5 tabular-nums"
                      style={{ color: activePalette.accent }}
                    >
                      {formatEuro(currentCardDraft.amount)}
                    </div>
                  )}
                </div>

                {/* Short Architectural Accent Hairline */}
                <div
                  className="w-8 sm:w-10 h-px"
                  style={{ backgroundColor: activePalette.accent }}
                />

                {/* Recipient & Sender (first names only, delicate italic labels) */}
                <div className="grid grid-cols-2 gap-4 sm:gap-7 pt-1 sm:pt-2">
                  <div className="min-w-0">
                    <div
                      className="font-serif italic text-[11px] sm:text-[13px] leading-none"
                      style={{ color: activePalette.textMuted }}
                    >
                      Para
                    </div>
                    {getFirstNameForCard(currentCardDraft.recipientName, clients) ? (
                      <div className="font-serif text-base sm:text-2xl font-normal truncate mt-1 sm:mt-1.5 leading-tight">
                        {getFirstNameForCard(currentCardDraft.recipientName, clients)}
                      </div>
                    ) : (
                      <div
                        className="mt-4 sm:mt-6 w-4/5 h-px"
                        style={{ backgroundColor: activePalette.hairline }}
                      />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div
                      className="font-serif italic text-[11px] sm:text-[13px] leading-none"
                      style={{ color: activePalette.textMuted }}
                    >
                      De parte de
                    </div>
                    {getFirstNameForCard(currentCardDraft.senderName, clients) ? (
                      <div className="font-serif text-base sm:text-2xl font-normal truncate mt-1 sm:mt-1.5 leading-tight">
                        {getFirstNameForCard(currentCardDraft.senderName, clients)}
                      </div>
                    ) : (
                      <div
                        className="mt-4 sm:mt-6 w-4/5 h-px"
                        style={{ backgroundColor: activePalette.hairline }}
                      />
                    )}
                  </div>
                </div>

                {currentCardDraft.personalMessage && (
                  <p
                    className="font-serif italic text-[11px] sm:text-[14px] leading-snug line-clamp-2 pt-0.5"
                    style={{ color: activePalette.textSecondary }}
                  >
                    « {currentCardDraft.personalMessage} »
                  </p>
                )}
              </div>

              {/* Bottom-left: Ultra-quiet Contact Line */}
              <div
                className="text-[8px] sm:text-[10px] tracking-[0.06em] tabular-nums truncate"
                style={{ color: activePalette.textMuted }}
              >
                {CLINIC_INFO.website} · {CLINIC_INFO.phone}
              </div>
            </div>

            {/* RIGHT 32%: Recessed Tonal Panel with Sculptural Osteopathic Arch */}
            <div
              className="w-[32%] h-full py-5 px-3 sm:py-9 sm:px-5 md:py-11 flex flex-col items-center justify-between"
              style={{
                backgroundColor: activePalette.panelBg,
                borderLeft: `1px solid ${activePalette.hairline}`,
              }}
            >
              <div
                className="font-serif italic text-xs sm:text-base md:text-lg tracking-wide whitespace-nowrap"
                style={{ color: activePalette.textSecondary }}
              >
                Tarjeta Regalo
              </div>

              {/* Bespoke Minimalist Arch & Osteopathic Spine Sculpture */}
              <div className="w-[54%] max-w-[130px] my-auto flex items-center justify-center">
                <svg
                  viewBox="0 0 360 680"
                  fill="none"
                  className="w-full h-auto"
                  aria-hidden="true"
                >
                  {/* Mediterranean Arch */}
                  <path
                    d="M 10 670 L 10 180 A 170 170 0 0 1 350 180 L 350 670 Z"
                    stroke={activePalette.archStroke}
                    strokeWidth="2.4"
                  />
                  {/* Quiet Concentric Balance Ring */}
                  <circle
                    cx="180"
                    cy="350"
                    r="108"
                    stroke={activePalette.hairline}
                    strokeWidth="1.8"
                  />
                  {/* Delicate Vertebral Balance Arcs */}
                  <path d="M 165 206 Q 199 201 233 206" stroke={activePalette.archStroke} strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 150 278 Q 204 272 258 278" stroke={activePalette.archStroke} strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 110 350 L 250 350" stroke={activePalette.archStroke} strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 102 422 Q 156 428 210 422" stroke={activePalette.archStroke} strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 127 494 Q 161 499 195 494" stroke={activePalette.archStroke} strokeWidth="2.2" strokeLinecap="round" />
                  {/* Organic Spine S-Curve */}
                  <path
                    d="M 180 132 C 222 204, 218 294, 180 350 C 142 406, 138 496, 180 568"
                    stroke={activePalette.accent}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  {/* Equilibrium Nodes */}
                  <circle cx="180" cy="132" r="5" fill={activePalette.accent} />
                  <circle cx="180" cy="350" r="6" fill={activePalette.accent} />
                  <circle cx="180" cy="568" r="5" fill={activePalette.accent} />
                </svg>
              </div>

              {/* Bottom Reference & Compact Validity */}
              <div className="text-center space-y-0.5 sm:space-y-1">
                <div className="text-[8px] sm:text-[11px] font-medium tracking-[0.18em] tabular-nums whitespace-nowrap">
                  {currentCardDraft.code}
                </div>
                <div
                  className="text-[7px] sm:text-[9px] tracking-[0.04em] tabular-nums whitespace-nowrap"
                  style={{ color: activePalette.textMuted }}
                >
                  {currentCardDraft.expiryDate
                    ? `Válida hasta ${formatShortSpanishDate(currentCardDraft.expiryDate)}`
                    : 'Sin caducidad'}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ISSUED GIFT CARDS REGISTRY */}
      <section className="bg-white border border-black/8 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-black/8 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <h3 className="text-base font-serif font-bold text-[#2D241E]">
              Tarjetas Regalo emitidas
            </h3>
            <div className="flex items-center gap-4 text-xs text-gray-500 tabular-nums">
              <span>
                <strong className="text-gray-900 font-semibold">{stats.activeCount}</strong> activas
              </span>
              <span>
                <strong className="text-gray-900 font-semibold">{stats.redeemedCount}</strong> canjeadas
              </span>
              <span>
                Total: <strong className="text-primary font-semibold">{formatEuro(stats.totalAmount)}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar código, nombre, factura..."
                className="w-full sm:w-56 pl-8 pr-3 py-1.5 rounded-xl border border-black/10 bg-[#fdfdfb] text-xs text-gray-800 focus:outline-none focus:border-primary"
              />
            </div>

            <div className="inline-flex rounded-xl border border-black/10 bg-stone-50 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'active', label: 'Activas' },
                  { id: 'redeemed', label: 'Canjeadas' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-primary shadow-2xs'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-2.5">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-10 rounded-lg bg-stone-100 animate-pulse" />
            ))}
          </div>
        ) : filteredCards.length === 0 ? (
          <div className="p-9 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-stone-100 text-primary mx-auto flex items-center justify-center">
              <Gift size={18} />
            </div>
            <p className="text-sm font-semibold text-gray-800">
              {giftCards.length === 0
                ? 'Todavía no hay tarjetas regalo guardadas'
                : 'Ninguna tarjeta coincide con la búsqueda'}
            </p>
            <p className="text-xs text-gray-500">
              Al guardar una tarjeta, se genera automáticamente su factura en Facturación.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/8 bg-stone-50/70 text-[11px] uppercase tracking-wider text-gray-500">
                  <th className="py-2.5 px-4 font-semibold">Código</th>
                  <th className="py-2.5 px-4 font-semibold">Para / Comprador</th>
                  <th className="py-2.5 px-4 font-semibold">Servicio</th>
                  <th className="py-2.5 px-4 font-semibold">Factura</th>
                  <th className="py-2.5 px-4 font-semibold">Validez</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Importe</th>
                  <th className="py-2.5 px-4 font-semibold">Estado</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 text-sm">
                {filteredCards.map(card => {
                  const linkedInv = findLinkedInvoice(card);
                  const isRedeemed = card.status === 'redeemed';
                  const isExpired =
                    !isRedeemed && Boolean(card.expiryDate) && card.expiryDate < todayStr;
                  const isConfirmingDelete = confirmDeleteId === card.id;

                  return (
                    <tr
                      key={card.id}
                      className={`hover:bg-stone-50/80 transition-colors ${
                        editingId === card.id ? 'bg-primary/[0.03]' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 align-middle whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: THEME_CONFIG[card.theme]?.swatch || '#FAF7F2' }}
                          />
                          <span className="font-mono text-xs font-semibold text-gray-900 tabular-nums">
                            {card.code}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 align-middle">
                        <div className="font-semibold text-gray-900 text-xs sm:text-sm leading-tight">
                          {card.recipientName || 'Sin destinatario'}
                        </div>
                        {card.senderName && (
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            De: {card.senderName}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-4 align-middle text-xs sm:text-sm text-gray-800">
                        {card.serviceLabel}
                      </td>

                      <td className="py-2.5 px-4 align-middle whitespace-nowrap">
                        {linkedInv ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPrintInvoice?.(linkedInv)}
                              title="Ver / imprimir recibo de factura"
                              className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary hover:underline cursor-pointer tabular-nums"
                            >
                              <FileText size={12} />
                              <span>{linkedInv.invoiceNumber}</span>
                            </button>
                            <span
                              className={`text-[10px] font-semibold ${
                                linkedInv.status === 'paid' ? 'text-emerald-700' : 'text-amber-600'
                              }`}
                            >
                              · {linkedInv.status === 'paid' ? 'Pagada' : 'Pendiente'}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBillExistingCard(card)}
                            disabled={isSaving}
                            className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            + Facturar
                          </button>
                        )}
                      </td>

                      <td className="py-2.5 px-4 align-middle whitespace-nowrap text-xs tabular-nums">
                        <span className={isExpired ? 'text-amber-700 font-semibold' : 'text-gray-600'}>
                          <Calendar size={11} className="inline mr-1 -mt-0.5 opacity-60" />
                          {card.expiryDate ? formatShortSpanishDate(card.expiryDate) : 'Sin caducidad'}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 align-middle text-right font-mono text-xs sm:text-sm font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                        {formatEuro(linkedInv ? linkedInv.amount : card.amount)}
                      </td>

                      <td className="py-2.5 px-4 align-middle whitespace-nowrap">
                        {isRedeemed ? (
                          <span className="text-xs font-semibold text-emerald-700">Canjeada</span>
                        ) : isExpired ? (
                          <span className="text-xs font-semibold text-amber-700">Caducada</span>
                        ) : (
                          <span className="text-xs font-semibold text-primary">Activa</span>
                        )}
                      </td>

                      <td className="py-2.5 px-4 align-middle text-right whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteCard(card, false)}
                              className="px-2 py-1 rounded-md bg-stone-800 text-white text-[10px] font-semibold hover:bg-stone-900 cursor-pointer"
                            >
                              Solo tarjeta
                            </button>
                            {linkedInv && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCard(card, true)}
                                className="px-2 py-1 rounded-md bg-red-600 text-white text-[10px] font-semibold hover:bg-red-700 cursor-pointer"
                              >
                                + Factura
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-md border border-black/10 text-[10px] text-gray-600 hover:bg-stone-100 cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleLoadCardIntoStudio(card)}
                              title="Editar"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(card)}
                              title="Descargar PDF"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                            >
                              <Download size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintPdf(card)}
                              title="Imprimir PDF"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-stone-100 transition-colors cursor-pointer"
                            >
                              <Printer size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleRedeemed(card)}
                              title={isRedeemed ? 'Reactivar' : 'Marcar como canjeada'}
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                isRedeemed
                                  ? 'text-gray-600 hover:bg-stone-100'
                                  : 'text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {isRedeemed ? 'Reactivar' : 'Canjear'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(card.id)}
                              title="Eliminar"
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
