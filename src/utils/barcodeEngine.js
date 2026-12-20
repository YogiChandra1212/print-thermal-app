import bwipjs from 'bwip-js';
import jsQR from 'jsqr';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export const BARCODE_FORMAT_OPTIONS = [
  { id: 'code128', label: 'CODE 128 (Standar J&T/Resi)' },
  { id: 'code39', label: 'CODE 39' },
  { id: 'ean13', label: 'EAN-13' },
  { id: 'ean8', label: 'EAN-8' },
  { id: 'interleaved2of5', label: 'ITF / Interleaved 2 of 5' },
  { id: 'upca', label: 'UPC-A' },
  { id: 'codabar', label: 'Codabar' },
  { id: 'qrcode', label: 'QR Code' },
];

export function normalizeFormat(rawFormat) {
  if (!rawFormat) return 'code128';
  const f = String(rawFormat).toLowerCase().replace(/[\s_-]/g, '');
  if (f.includes('code128') || f === '128') return 'code128';
  if (f.includes('code39') || f === '39') return 'code39';
  if (f.includes('ean13')) return 'ean13';
  if (f.includes('ean8')) return 'ean8';
  if (f.includes('itf') || f.includes('interleaved2of5') || f.includes('i2of5')) return 'interleaved2of5';
  if (f.includes('upca')) return 'upca';
  if (f.includes('upce')) return 'upce';
  if (f.includes('codabar')) return 'codabar';
  if (f.includes('qrcode') || f === 'qr') return 'qrcode';
  if (f.includes('datamatrix')) return 'datamatrix';
  if (f.includes('pdf417')) return 'pdf417';
  return 'code128';
}

function zxingFormatToId(fmt) {
  switch (fmt) {
    case BarcodeFormat.CODE_128:
      return 'code128';
    case BarcodeFormat.CODE_39:
      return 'code39';
    case BarcodeFormat.EAN_13:
      return 'ean13';
    case BarcodeFormat.EAN_8:
      return 'ean8';
    case BarcodeFormat.ITF:
      return 'interleaved2of5';
    case BarcodeFormat.UPC_A:
      return 'upca';
    case BarcodeFormat.UPC_E:
      return 'upce';
    case BarcodeFormat.CODABAR:
      return 'codabar';
    case BarcodeFormat.QR_CODE:
      return 'qrcode';
    case BarcodeFormat.DATA_MATRIX:
      return 'datamatrix';
    case BarcodeFormat.PDF_417:
      return 'pdf417';
    default:
      return 'code128';
  }
}

function resultPointsToBox(points, offsetX, offsetY, width, height) {
  if (!points || points.length === 0) return null;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (const p of points) {
    const px = (typeof p.getX === 'function' ? p.getX() : p.x) + offsetX;
    const py = (typeof p.getY === 'function' ? p.getY() : p.y) + offsetY;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  const padX = Math.max(8, (maxX - minX) * 0.04);
  const padY = Math.max(8, height * 0.015);
  return {
    xPct: Math.max(0, ((minX - padX) / width) * 100),
    yPct: Math.max(0, ((minY - padY) / height) * 100),
    wPct: Math.min(100, ((maxX - minX + padX * 2) / width) * 100),
    hPct: Math.min(100, ((maxY - minY + padY * 2) / height) * 100),
  };
}

function makeSubCanvas(source, sx, sy, sw, sh) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw));
  c.height = Math.max(1, Math.round(sh));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

function createZxingReader() {
  const hints = new Map();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.ITF,
    BarcodeFormat.UPC_A,
    BarcodeFormat.CODABAR,
    BarcodeFormat.QR_CODE,
  ]);
  return new BrowserMultiFormatReader(hints);
}

/**
 * Multi-pass offline barcode detector. Returns array of unique detected barcodes.
 * NEVER returns a fake fallback string.
 */
export async function detectBarcodesInCanvas(canvas) {
  const found = [];
  const seen = new Set();
  const cw = canvas.width;
  const ch = canvas.height;
  if (!cw || !ch) return [];

  const pushUnique = (item) => {
    const cleanVal = String(item.rawValue || '').trim();
    if (!cleanVal) return;
    const key = `${item.format}::${cleanVal}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({
      id: `${key}-${found.length}`,
      rawValue: cleanVal,
      format: item.format,
      source: item.source,
      box: item.box || null, // normalized { xPct, yPct, wPct, hPct }
    });
  };

  // Pass 1: Native BarcodeDetector (fast & supports multi-barcode + exact bounding box on Android Chrome/WebView)
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const detector = new window.BarcodeDetector({
        formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'upc_a', 'codabar', 'qr_code'],
      });
      const results = await detector.detect(canvas);
      for (const r of results || []) {
        const bb = r.boundingBox;
        pushUnique({
          rawValue: r.rawValue,
          format: normalizeFormat(r.format),
          source: 'native',
          box: bb
            ? {
                xPct: Math.max(0, (bb.x / cw) * 100),
                yPct: Math.max(0, (bb.y / ch) * 100),
                wPct: Math.min(100, (bb.width / cw) * 100),
                hPct: Math.min(100, (bb.height / ch) * 100),
              }
            : null,
        });
      }
    } catch {
      // Ignore if native BarcodeDetector fails on this platform
    }
  }

  // Pass 2: ZXing cross-browser multi-format scan (full canvas + horizontal bands for dense shipping labels)
  const reader = createZxingReader();
  const tryZxing = (target, offsetX = 0, offsetY = 0) => {
    try {
      const res = reader.decodeFromCanvas(target);
      if (res) {
        pushUnique({
          rawValue: res.getText(),
          format: zxingFormatToId(res.getBarcodeFormat()),
          source: 'zxing',
          box: resultPointsToBox(res.getResultPoints?.(), offsetX, offsetY, cw, ch),
        });
      }
    } catch {
      // NotFoundException expected when region has no barcode
    }
  };

  // Full canvas
  tryZxing(canvas, 0, 0);

  // If fewer than 2 barcodes found, scan overlapping horizontal strips where shipping barcodes usually live
  if (found.length < 2 && ch > 200) {
    const stripCount = 4;
    const stripH = Math.round(ch * 0.32);
    for (let i = 0; i < stripCount; i++) {
      const sy = Math.round((i / (stripCount - 1)) * (ch - stripH));
      const strip = makeSubCanvas(canvas, 0, sy, cw, stripH);
      tryZxing(strip, 0, sy);
    }
  }

  // Pass 3: jsQR fallback for QR codes (very reliable on slightly noisy PDFs)
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, cw, ch);
    const qr = jsQR(imgData.data, cw, ch, { inversionAttempts: 'dontInvert' });
    if (qr && qr.data) {
      const loc = qr.location;
      const pts = [
        loc.topLeftCorner,
        loc.topRightCorner,
        loc.bottomRightCorner,
        loc.bottomLeftCorner,
      ];
      pushUnique({
        rawValue: qr.data,
        format: 'qrcode',
        source: 'jsqr',
        box: resultPointsToBox(pts, 0, 0, cw, ch),
      });
    }
  } catch {
    // ignore
  }

  return found;
}

/**
 * Render a razor-sharp 1-bit barcode/QR canvas using bundled bwip-js.
 * Always writes the exact barcode value underneath for 1D barcodes.
 */
export function renderBarcodeCanvas(value, format = 'code128', options = {}) {
  const cleanValue = String(value || '').trim();
  if (!cleanValue) {
    throw new Error('Kode barcode masih kosong.');
  }

  const bcid = normalizeFormat(format);
  const is2D = bcid === 'qrcode' || bcid === 'datamatrix' || bcid === 'pdf417';

  const {
    maxWidth = 740,
    barHeightMm = 14,
    includeText = true,
    scale = is2D ? 5 : 4,
    textSize = 12,
  } = options;

  const canvas = document.createElement('canvas');
  const bwipOpts = {
    bcid,
    text: cleanValue,
    scale,
    includetext: is2D ? false : includeText,
    textxalign: 'center',
    textsize: textSize,
    textgaps: 1,
    backgroundcolor: 'FFFFFF',
    paddingwidth: is2D ? 4 : 6,
    paddingheight: is2D ? 4 : 3,
  };

  if (!is2D) {
    bwipOpts.height = barHeightMm;
  }

  // Fallback safely to code128 if user picks strict format like ean13 with invalid text
  try {
    bwipjs.toCanvas(canvas, bwipOpts);
  } catch {
    if (bcid !== 'code128') {
      bwipjs.toCanvas(canvas, {
        ...bwipOpts,
        bcid: 'code128',
        height: barHeightMm,
        includetext: includeText,
      });
    } else {
      throw new Error(`Kode "${cleanValue}" tidak valid untuk format barcode ini.`);
    }
  }

  // For QR codes with includeText, draw exact value text neatly underneath
  if (is2D && includeText) {
    const out = document.createElement('canvas');
    const textPad = 32;
    out.width = Math.max(canvas.width, Math.min(maxWidth, cleanValue.length * 14 + 24));
    out.height = canvas.height + textPad;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, Math.round((out.width - canvas.width) / 2), 0);
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(cleanValue, out.width / 2, canvas.height + 22);
    return out;
  }

  // Ensure crisp integer-friendly fit within maxWidth without ugly blur
  if (canvas.width > maxWidth) {
    const scaled = document.createElement('canvas');
    const ratio = maxWidth / canvas.width;
    scaled.width = maxWidth;
    scaled.height = Math.round(canvas.height * ratio);
    const ctx = scaled.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, scaled.width, scaled.height);
    ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    return scaled;
  }

  return canvas;
}
