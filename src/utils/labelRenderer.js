import { applyContrastFilter } from './imageProcessing';
import { renderBarcodeCanvas } from './barcodeEngine';

/**
 * Word-wrap helper supporting explicit newlines & ultra-long tokens (resi/URL).
 */
export function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break single ultra-long word if wider than line
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Render Free Text tab to exact 203 DPI canvas.
 */
export function renderFreeTextLabel(options, labelSpec) {
  const {
    text = '',
    fontSize = 36,
    isBold = false,
    align = 'left',
    showBorder = false,
    padding = 36,
  } = options;

  const width = labelSpec.widthDots || 800;
  const maxTextW = width - padding * 2;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  const fontStr = `${isBold ? 'bold ' : ''}${fontSize}px system-ui, -apple-system, sans-serif`;
  mCtx.font = fontStr;

  const lines = wrapTextLines(mCtx, text || 'Contoh teks bebas...', maxTextW);
  const lineHeight = Math.round(fontSize * 1.38);
  const contentHeight = Math.max(lineHeight, lines.length * lineHeight) + padding * 2;

  const height =
    labelSpec.autoHeight || !labelSpec.heightDots
      ? Math.max(240, contentHeight)
      : Math.max(labelSpec.heightDots, contentHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  if (showBorder) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, width - 32, height - 32);
  }

  ctx.fillStyle = '#000000';
  ctx.font = fontStr;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;

  const startX = align === 'center' ? width / 2 : align === 'right' ? width - padding : padding;
  let y = padding;

  // Vertically center slightly if fixed-height label has lots of empty space
  if (!labelSpec.autoHeight && labelSpec.heightDots && contentHeight < labelSpec.heightDots * 0.7) {
    y = Math.round((labelSpec.heightDots - lines.length * lineHeight) / 2);
  }

  for (const line of lines) {
    ctx.fillText(line, startX, y);
    y += lineHeight;
  }

  applyContrastFilter(canvas, 'threshold150');
  return canvas;
}

/**
 * Render J&T / Shipping Address Label with razor-sharp rewritten barcode via bwip-js.
 */
export function renderAddressLabel(data, labelSpec) {
  const width = labelSpec.widthDots || 800;
  const pad = Math.round(width * 0.04); // ~32px on 800 dots
  const innerW = width - pad * 2;
  const scale = width / 800; // scales neatly for 75mm / 80mm / 58mm too

  const font = (size, weight = 'normal', mono = false) =>
    `${weight} ${Math.max(14, Math.round(size * scale))}px ${
      mono ? 'ui-monospace, Menlo, monospace' : 'system-ui, -apple-system, sans-serif'
    }`;

  const scratch = document.createElement('canvas');
  const sCtx = scratch.getContext('2d');

  // Pre-render barcode if booking code provided
  let barcodeCanvas = null;
  if (data.kodeBooking && data.kodeBooking.trim()) {
    try {
      barcodeCanvas = renderBarcodeCanvas(data.kodeBooking.trim(), data.barcodeFormat || 'code128', {
        maxWidth: innerW - 24,
        barHeightMm: width >= 700 ? 15 : 11,
        includeText: true,
        scale: width >= 700 ? 4 : 3,
        textSize: 13,
      });
    } catch {
      barcodeCanvas = null;
    }
  }

  const drawDivider = (ctx, y, dashed = false) => {
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(2, Math.round(3 * scale));
    if (dashed) ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
    ctx.restore();
  };

  // Measure pass
  const measureBlock = (text, fontSpec, maxW, lhMult = 1.32) => {
    sCtx.font = fontSpec;
    const lines = wrapTextLines(sCtx, text, maxW);
    const size = parseInt(fontSpec.match(/(\d+)px/)?.[1] || '24', 10);
    return { lines, lineH: Math.round(size * lhMult), fontSpec };
  };

  const pName = measureBlock(data.penerima || '-', font(36, 'bold'), innerW, 1.25);
  const pPhone = data.telpPenerima?.trim()
    ? measureBlock(data.telpPenerima.trim(), font(28, 'bold', true), innerW, 1.25)
    : null;
  const pAddr = measureBlock(data.alamatPenerima || '-', font(27, 'normal'), innerW, 1.34);

  const sName = measureBlock(
    `${data.pengirim || '-'}${data.telpPengirim?.trim() ? ` (${data.telpPengirim.trim()})` : ''}`,
    font(24, 'bold'),
    innerW,
    1.28
  );
  const sAddr = data.alamatPengirim?.trim()
    ? measureBlock(data.alamatPengirim.trim(), font(22, 'normal'), innerW, 1.3)
    : null;

  const noteBlock = data.catatan?.trim()
    ? measureBlock(data.catatan.trim(), font(24, 'bold'), innerW - 24, 1.3)
    : null;

  // Calculate total needed height
  let calcH = pad + Math.round(68 * scale); // header
  if (barcodeCanvas) calcH += barcodeCanvas.height + Math.round(32 * scale);
  calcH += Math.round(36 * scale); // PENERIMA label
  calcH += pName.lines.length * pName.lineH + Math.round(8 * scale);
  if (pPhone) calcH += pPhone.lines.length * pPhone.lineH + Math.round(8 * scale);
  calcH += pAddr.lines.length * pAddr.lineH + Math.round(28 * scale);
  calcH += Math.round(34 * scale); // PENGIRIM label
  calcH += sName.lines.length * sName.lineH + Math.round(4 * scale);
  if (sAddr) calcH += sAddr.lines.length * sAddr.lineH + Math.round(12 * scale);
  if (noteBlock) calcH += noteBlock.lines.length * noteBlock.lineH + Math.round(66 * scale);
  calcH += pad + Math.round(24 * scale);

  const finalH =
    labelSpec.autoHeight || !labelSpec.heightDots
      ? Math.max(Math.round(520 * scale), calcH)
      : Math.max(labelSpec.heightDots, calcH);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = finalH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, finalH);

  // Outer frame
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(3, Math.round(4 * scale));
  ctx.strokeRect(pad - 8, pad - 8, innerW + 16, finalH - (pad - 8) * 2);

  let y = pad + Math.round(8 * scale);

  // Header bar: Courier + COD badge
  ctx.fillStyle = '#000000';
  ctx.font = font(40, 'bold');
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(String(data.kurir || 'EKSPEDISI').toUpperCase(), pad + 6, y);

  if (data.isCod) {
    const codText = data.nominalCod ? `COD ${data.nominalCod}` : 'COD';
    ctx.font = font(26, 'bold');
    const tw = ctx.measureText(codText).width + Math.round(28 * scale);
    const bh = Math.round(46 * scale);
    ctx.fillStyle = '#000000';
    ctx.fillRect(width - pad - tw - 4, y - 2, tw, bh);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(codText, width - pad - tw / 2 - 4, y + Math.round(8 * scale));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000000';
  }

  y += Math.round(54 * scale);
  drawDivider(ctx, y);
  y += Math.round(18 * scale);

  // Barcode
  if (barcodeCanvas) {
    const bx = Math.round((width - barcodeCanvas.width) / 2);
    ctx.drawImage(barcodeCanvas, Math.max(pad, bx), y);
    y += barcodeCanvas.height + Math.round(16 * scale);
    drawDivider(ctx, y);
    y += Math.round(20 * scale);
  }

  // Penerima
  ctx.font = font(20, 'bold');
  ctx.fillStyle = '#000000';
  ctx.fillText('PENERIMA:', pad + 4, y);
  y += Math.round(28 * scale);

  ctx.font = pName.fontSpec;
  for (const line of pName.lines) {
    ctx.fillText(line, pad + 4, y);
    y += pName.lineH;
  }
  y += Math.round(6 * scale);

  if (pPhone) {
    ctx.font = pPhone.fontSpec;
    for (const line of pPhone.lines) {
      ctx.fillText(`HP: ${line}`, pad + 4, y);
      y += pPhone.lineH;
    }
    y += Math.round(6 * scale);
  }

  ctx.font = pAddr.fontSpec;
  for (const line of pAddr.lines) {
    ctx.fillText(line, pad + 4, y);
    y += pAddr.lineH;
  }
  y += Math.round(18 * scale);

  drawDivider(ctx, y, true);
  y += Math.round(18 * scale);

  // Pengirim
  ctx.font = font(20, 'bold');
  ctx.fillText('PENGIRIM:', pad + 4, y);
  y += Math.round(28 * scale);

  ctx.font = sName.fontSpec;
  for (const line of sName.lines) {
    ctx.fillText(line, pad + 4, y);
    y += sName.lineH;
  }
  if (sAddr) {
    ctx.font = sAddr.fontSpec;
    for (const line of sAddr.lines) {
      ctx.fillText(line, pad + 4, y);
      y += sAddr.lineH;
    }
  }
  y += Math.round(14 * scale);

  // Note / Paket box
  if (noteBlock) {
    const boxH = Math.round(42 * scale) + noteBlock.lines.length * noteBlock.lineH;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad + 2, y, innerW - 4, boxH);
    ctx.font = font(19, 'bold');
    ctx.fillText('CATATAN / ISI PAKET:', pad + 14, y + Math.round(10 * scale));
    let ny = y + Math.round(36 * scale);
    ctx.font = noteBlock.fontSpec;
    for (const line of noteBlock.lines) {
      ctx.fillText(line, pad + 14, ny);
      ny += noteBlock.lineH;
    }
  }

  applyContrastFilter(canvas, 'threshold150');
  return canvas;
}

/**
 * Render a cropped Image/PDF canvas into the exact final 203 DPI label canvas.
 * Supports crisp rewritten barcode placement ('off' | 'header' | 'replace').
 */
export function renderDocumentLabel(croppedCanvas, options, labelSpec) {
  const {
    contrastMode = 'threshold150',
    fitMode = 'contain', // 'contain' | 'fitWidth'
    barcodeMode = 'off', // 'off' | 'header' | 'replace'
    barcodes = [], // array of { rawValue, format, enabled, box }
    cropBox = { top: 0, bottom: 100, left: 0, right: 100 },
  } = options;

  const targetW = labelSpec.widthDots || 800;
  const enabledBarcodes = barcodes.filter((b) => b.enabled && String(b.rawValue || '').trim());

  // Render crisp barcode header canvases if needed
  const headerBarcodes = [];
  if (barcodeMode === 'header' && enabledBarcodes.length > 0) {
    for (const bc of enabledBarcodes) {
      try {
        const bcCanvas = renderBarcodeCanvas(bc.rawValue, bc.format, {
          maxWidth: targetW - 40,
          barHeightMm: targetW >= 700 ? 14 : 10,
          includeText: true,
          scale: targetW >= 700 ? 4 : 3,
          textSize: 12,
        });
        headerBarcodes.push(bcCanvas);
      } catch {
        // skip invalid barcode
      }
    }
  }

  const headerH =
    headerBarcodes.length > 0
      ? headerBarcodes.reduce((sum, c) => sum + c.height + 16, 12)
      : 0;

  // Prepare filtered copy of cropped document
  const docCopy = document.createElement('canvas');
  docCopy.width = croppedCanvas.width;
  docCopy.height = croppedCanvas.height;
  const dCtx = docCopy.getContext('2d');
  dCtx.fillStyle = '#FFFFFF';
  dCtx.fillRect(0, 0, docCopy.width, docCopy.height);
  dCtx.drawImage(croppedCanvas, 0, 0);

  // Determine destination dimensions on target canvas
  const fixedH = !labelSpec.autoHeight && labelSpec.heightDots > 0 ? labelSpec.heightDots : 0;
  let drawW = targetW;
  let drawH = Math.round((docCopy.height / docCopy.width) * targetW);
  let drawX = 0;
  let drawY = headerH;
  let finalH = headerH + drawH;

  if (fixedH > 0) {
    const availH = Math.max(120, fixedH - headerH);
    if (fitMode === 'contain') {
      const scale = Math.min(targetW / docCopy.width, availH / docCopy.height);
      drawW = Math.round(docCopy.width * scale);
      drawH = Math.round(docCopy.height * scale);
      drawX = Math.round((targetW - drawW) / 2);
      drawY = headerH + Math.round((availH - drawH) / 2);
      finalH = fixedH;
    } else {
      // fitWidth: fills full width, expands height if taller than fixedH
      finalH = Math.max(fixedH, headerH + drawH);
      drawY = headerH;
    }
  }

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = finalH;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, finalH);

  // Draw cropped document first
  ctx.drawImage(docCopy, drawX, drawY, drawW, drawH);

  // Apply thermal contrast filter to the document region
  applyContrastFilter(out, contrastMode);

  // Overlay razor-sharp rewritten barcodes AFTER filter so bars stay 100% pure 0/255!
  if (barcodeMode === 'header' && headerBarcodes.length > 0) {
    let by = 10;
    for (const bcCanvas of headerBarcodes) {
      const bx = Math.round((targetW - bcCanvas.width) / 2);
      ctx.drawImage(bcCanvas, Math.max(0, bx), by);
      by += bcCanvas.height + 16;
    }
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, headerH - 4);
    ctx.lineTo(targetW - 20, headerH - 4);
    ctx.stroke();
  } else if (barcodeMode === 'replace' && enabledBarcodes.length > 0) {
    const cropSpanW = Math.max(1, cropBox.right - cropBox.left);
    const cropSpanH = Math.max(1, cropBox.bottom - cropBox.top);

    for (const bc of enabledBarcodes) {
      if (!bc.box) continue;
      // Map original image normalized box into cropped coordinate space
      const relX = (bc.box.xPct - cropBox.left) / cropSpanW;
      const relY = (bc.box.yPct - cropBox.top) / cropSpanH;
      const relW = bc.box.wPct / cropSpanW;
      const relH = bc.box.hPct / cropSpanH;

      // Skip if completely outside crop
      if (relX + relW <= 0 || relY + relH <= 0 || relX >= 1 || relY >= 1) continue;

      const boxX = Math.max(drawX, Math.round(drawX + relX * drawW));
      const boxY = Math.max(drawY, Math.round(drawY + relY * drawH));
      const boxW = Math.min(drawX + drawW - boxX, Math.round(relW * drawW));
      const boxH = Math.min(drawY + drawH - boxY, Math.round(relH * drawH));
      if (boxW < 40 || boxH < 24) continue;

      try {
        const crispBc = renderBarcodeCanvas(bc.rawValue, bc.format, {
          maxWidth: Math.max(120, boxW),
          barHeightMm: Math.max(6, Math.min(20, Math.round((boxH * 0.68) / 8))),
          includeText: true,
          scale: 4,
          textSize: 11,
        });
        // Clear old blurry barcode area with solid white
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(Math.max(0, boxX - 4), Math.max(0, boxY - 4), boxW + 8, boxH + 8);
        // Center crisp barcode inside cleared box
        const fitRatio = Math.min(boxW / crispBc.width, boxH / crispBc.height, 1);
        const rw = Math.round(crispBc.width * fitRatio);
        const rh = Math.round(crispBc.height * fitRatio);
        const rx = boxX + Math.round((boxW - rw) / 2);
        const ry = boxY + Math.round((boxH - rh) / 2);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(crispBc, rx, ry, rw, rh);
      } catch {
        // leave original area intact if rewrite fails
      }
    }
  }

  return out;
}
