import { DOTS_PER_MM_203 } from '../constants/labelPresets';

/**
 * TSPL2 encoder specifically tuned for Xprinter XP-420B (203 DPI, 8 dots/mm).
 * Polarity: in TSPL2 BITMAP, 0 = black (burn dot), 1 = white (no burn).
 */

export function canvasToTsplPayload(canvas, options = {}) {
  const {
    widthMm = 100,
    heightMm = 0, // 0 = auto from canvas height
    gapMm = 3,
    density = 10, // 0..15
    speed = 4, // 1..6 ips
    direction = 1, // 0 or 1
    copies = 1,
    threshold = 145,
  } = options;

  const width = canvas.width;
  const height = canvas.height;
  const widthBytes = Math.ceil(width / 8);

  const actualWidthMm = widthMm || Math.round(width / DOTS_PER_MM_203);
  const actualHeightMm =
    heightMm && heightMm > 0 ? heightMm : Math.max(20, Math.ceil(height / DOTS_PER_MM_203));

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = ctx.getImageData(0, 0, width, height).data;

  // Build 1-bit bitmap where 0 = black, 1 = white (TSPL2 polarity)
  const bitmap = new Uint8Array(widthBytes * height);
  bitmap.fill(0xff); // default all white

  for (let y = 0; y < height; y++) {
    const rowOffset = y * widthBytes;
    for (let xByte = 0; xByte < widthBytes; xByte++) {
      let byte = 0xff; // 11111111 = all white
      for (let bit = 0; bit < 8; bit++) {
        const px = xByte * 8 + bit;
        if (px >= width) break;
        const idx = (y * width + px) * 4;
        const a = rgba[idx + 3] / 255;
        const r = rgba[idx] * a + 255 * (1 - a);
        const g = rgba[idx + 1] * a + 255 * (1 - a);
        const b = rgba[idx + 2] * a + 255 * (1 - a);
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        if (lum < threshold) {
          // Clear bit to 0 => black dot
          byte &= ~(0x80 >> bit);
        }
      }
      bitmap[rowOffset + xByte] = byte;
    }
  }

  const encoder = new TextEncoder();
  const safeCopies = Math.max(1, Math.min(99, Number(copies) || 1));
  const safeDensity = Math.max(0, Math.min(15, Number(density) || 10));
  const safeSpeed = Math.max(1, Math.min(6, Number(speed) || 4));
  const safeDir = direction ? 1 : 0;
  const safeGap = Math.max(0, Number(gapMm) || 0);

  const headerStr = [
    `SIZE ${actualWidthMm} mm, ${actualHeightMm} mm`,
    `GAP ${safeGap} mm, 0 mm`,
    `SPEED ${safeSpeed}`,
    `DENSITY ${safeDensity}`,
    `DIRECTION ${safeDir},0`,
    `REFERENCE 0,0`,
    `OFFSET 0 mm`,
    `CLS`,
    `BITMAP 0,0,${widthBytes},${height},0,`,
  ].join('\r\n');

  const tailStr = `\r\nPRINT ${safeCopies},1\r\n`;

  const headerBytes = encoder.encode(headerStr);
  const tailBytes = encoder.encode(tailStr);

  const payload = new Uint8Array(headerBytes.length + bitmap.length + tailBytes.length);
  payload.set(headerBytes, 0);
  payload.set(bitmap, headerBytes.length);
  payload.set(tailBytes, headerBytes.length + bitmap.length);
  return payload;
}

/**
 * Ultra-fast native TSPL2 test label (no bitmap, confirms XP-420B responds to TSPL commands).
 */
export function buildTsplTestLabel(options = {}) {
  const {
    widthMm = 100,
    heightMm = 75,
    gapMm = 3,
    density = 10,
    speed = 4,
    direction = 1,
    printerName = 'Xprinter XP-420B',
  } = options;

  const h = heightMm && heightMm > 0 ? heightMm : 75;
  const wDots = Math.round(widthMm * DOTS_PER_MM_203);
  const hDots = Math.round(h * DOTS_PER_MM_203);
  const now = new Date().toLocaleString('id-ID');

  const cmd = [
    `SIZE ${widthMm} mm, ${h} mm`,
    `GAP ${gapMm} mm, 0 mm`,
    `SPEED ${speed}`,
    `DENSITY ${density}`,
    `DIRECTION ${direction ? 1 : 0},0`,
    `REFERENCE 0,0`,
    `CLS`,
    `BOX 24,24,${wDots - 24},${hDots - 24},4`,
    `TEXT 56,56,"3",0,1,1,"TES CETAK BERHASIL!"`,
    `BAR 56,104,${wDots - 112},3`,
    `TEXT 56,130,"2",0,1,1,"Printer : ${sanitizeTsplText(printerName)}"`,
    `TEXT 56,170,"2",0,1,1,"Ukuran  : ${widthMm} x ${h} mm (GAP ${gapMm} mm)"`,
    `TEXT 56,210,"2",0,1,1,"Density : ${density} | Speed : ${speed}"`,
    `TEXT 56,250,"2",0,1,1,"Waktu   : ${sanitizeTsplText(now)}"`,
    `BARCODE 56,310,"128",90,1,0,3,6,"XP420B-TEST-OK"`,
    `TEXT 56,445,"2",0,1,1,"ResiPrint - Gratis Tanpa Langganan"`,
    `PRINT 1,1`,
    ``,
  ].join('\r\n');

  return new TextEncoder().encode(cmd);
}

export function buildTsplFeedCommand(gapMm = 3, widthMm = 100, heightMm = 150) {
  const h = heightMm && heightMm > 0 ? heightMm : 150;
  const cmd = [
    `SIZE ${widthMm} mm, ${h} mm`,
    `GAP ${gapMm} mm, 0 mm`,
    `FORMFEED`,
    ``,
  ].join('\r\n');
  return new TextEncoder().encode(cmd);
}

function sanitizeTsplText(text) {
  return String(text || '')
    .replace(/["\r\n]/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .slice(0, 48);
}
