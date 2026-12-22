import { renderBarcodeCanvas } from './barcodeEngine';
import { applyContrastFilter } from './imageProcessing';
import { wrapTextLines } from './labelRenderer';

export const SHIPPING_TEMPLATES = [
  {
    id: 'jnt_ez',
    name: 'J&T Express EZ',
    desc: 'Format Gambar 3: QR kanan atas, alamat besar, barcode AWB, & tabel produk',
  },
  {
    id: 'cargo',
    name: 'J&T Cargo',
    desc: 'Format Gambar 2: Barcode besar di atas, kode rute, & QR di samping alamat',
  },
  {
    id: 'simple',
    name: 'Ringkas / Ambil',
    desc: 'Format Gambar 1: Kode besar, penerima/alamat jelas, pengirim, & barcode',
  },
];

function safeBarcode(value, format, opts) {
  const clean = String(value || '').trim();
  if (!clean) return null;
  try {
    return renderBarcodeCanvas(clean, format, opts);
  } catch {
    return null;
  }
}

function drawLine(ctx, x1, y1, x2, y2, lw = 2, dashed = false) {
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = lw;
  if (dashed) ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawLines(ctx, lines, x, y, lineH, maxLines = 99) {
  let cy = y;
  const count = Math.min(lines.length, maxLines);
  for (let i = 0; i < count; i++) {
    ctx.fillText(lines[i], x, cy);
    cy += lineH;
  }
  return cy;
}

/**
 * Template 1 — Ringkas / Kode Pengambilan (inspired by Image 1).
 */
function renderSimpleTemplate(data, width, height) {
  const s = width / 800;
  const pad = Math.round(28 * s);
  const innerW = width - pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  const f = (sz, w = 'normal', mono = false) =>
    `${w} ${Math.max(12, Math.round(sz * s))}px ${mono ? 'ui-monospace, Menlo, monospace' : 'system-ui, -apple-system, sans-serif'}`;

  let y = Math.round(26 * s);

  // Header: Source + Origin Code
  ctx.font = f(40, 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`${data.source || 'BLIBLI'}`, pad, y);
  ctx.font = f(26, 'bold');
  const srcW = ctx.measureText(data.source || 'BLIBLI').width;
  ctx.fillText(data.kurir || 'J&T EXPRESS', pad + srcW + Math.round(140 * s), y + Math.round(10 * s));

  if (data.originCode) {
    ctx.font = f(42, 'bold');
    ctx.textAlign = 'right';
    ctx.fillText(data.originCode, width - pad, y);
  }
  ctx.textAlign = 'left';
  y += Math.round(62 * s);
  drawLine(ctx, pad, y, width - pad, y, Math.max(2, Math.round(3 * s)));
  y += Math.round(14 * s);

  // Big code row (Destination / Pickup code)
  ctx.font = f(24, 'bold');
  ctx.fillText(data.destinationCode ? 'Kode Tujuan' : 'Kode Resi', pad, y + Math.round(12 * s));
  ctx.font = f(58, 'bold');
  ctx.textAlign = 'right';
  const bigCode = data.destinationCode || data.awb || data.orderId || '-';
  ctx.fillText(bigCode.slice(0, 14), width - pad, y);
  ctx.textAlign = 'left';
  y += Math.round(78 * s);
  drawLine(ctx, pad, y, width - pad, y, Math.max(2, Math.round(3 * s)));
  y += Math.round(22 * s);

  // Recipient section
  const labelW = Math.round(220 * s);
  ctx.font = f(26, 'bold');
  ctx.fillText('Penerima :', pad, y);
  ctx.font = f(28, 'bold');
  const pLines = wrapTextLines(ctx, data.penerima || '-', innerW - labelW);
  y = drawLines(ctx, pLines, pad + labelW, y, Math.round(34 * s), 2) + Math.round(8 * s);

  if (data.telpPenerima) {
    ctx.font = f(25, 'bold');
    ctx.fillText('Nomor Telepon :', pad, y);
    ctx.fillText(data.telpPenerima, pad + labelW, y);
    y += Math.round(36 * s);
  }

  ctx.font = f(25, 'bold');
  ctx.fillText('Alamat :', pad, y);
  y += Math.round(34 * s);
  ctx.font = f(26, 'bold');
  const addrFull = [data.alamatPenerima, data.areaPenerima].filter(Boolean).join(', ');
  const aLines = wrapTextLines(ctx, addrFull || '-', innerW);
  y = drawLines(ctx, aLines, pad, y, Math.round(34 * s), 6) + Math.round(16 * s);

  if (data.catatan) {
    ctx.font = f(22, 'normal');
    const cLines = wrapTextLines(ctx, `Catatan: ${data.catatan}`, innerW);
    y = drawLines(ctx, cLines, pad, y, Math.round(28 * s), 2) + Math.round(12 * s);
  }

  // Push sender + barcode cleanly to lower half
  const lowerY = Math.max(y + Math.round(28 * s), Math.round(height * 0.56));
  drawLine(ctx, pad, lowerY, width - pad, lowerY, Math.max(2, Math.round(3 * s)));
  let sy = lowerY + Math.round(14 * s);

  ctx.font = f(20, 'bold');
  ctx.fillText(`Pengirim: ${data.pengirim || '-'}`, pad, sy);
  if (data.telpPengirim) {
    ctx.textAlign = 'right';
    ctx.fillText(data.telpPengirim, width - pad, sy);
    ctx.textAlign = 'left';
  }
  sy += Math.round(32 * s);
  drawLine(ctx, pad, sy, width - pad, sy, Math.max(2, Math.round(3 * s)));
  sy += Math.round(20 * s);

  // Main barcode (AWB prioritized, fallback Order ID)
  const mainCode = data.awb || data.orderId || '';
  const codeTitle = data.awb ? 'No. Resi (AWB):' : 'Nomor Order:';
  ctx.font = f(26, 'bold');
  ctx.textAlign = 'center';
  ctx.fillText(`${codeTitle}  ${mainCode || '-'}`, width / 2, sy);
  sy += Math.round(38 * s);

  const bc = safeBarcode(mainCode, 'code128', {
    maxWidth: innerW - Math.round(20 * s),
    barHeightMm: 18,
    includeText: false,
    scale: 4,
  });
  if (bc) {
    const bx = Math.round((width - bc.width) / 2);
    ctx.drawImage(bc, bx, sy);
    sy += bc.height + Math.round(24 * s);
  }

  // Payment & secondary info at bottom
  ctx.font = f(22, 'bold');
  ctx.fillText(
    `${data.paymentType === 'COD' ? `COD ${data.codAmount}` : 'CASHLESS'}   |   ${data.koli || '1 of 1'}   |   Qty: ${data.totalQty || '-'}`,
    width / 2,
    sy
  );
  if (data.orderId && data.awb) {
    sy += Math.round(34 * s);
    ctx.font = f(20, 'normal', true);
    ctx.fillText(`Order ID: ${data.orderId}${data.packageId ? `  |  Pkg: ${data.packageId}` : ''}`, width / 2, sy);
  }

  applyContrastFilter(canvas, 'threshold150');
  return canvas;
}

/**
 * Template 2 — J&T Cargo style (inspired by Image 2).
 */
function renderCargoTemplate(data, width, height) {
  const s = width / 800;
  const pad = Math.round(22 * s);
  const innerW = width - pad * 2;
  const frameTop = pad;
  const frameBottom = height - pad;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  const f = (sz, w = 'normal', mono = false) =>
    `${w} ${Math.max(12, Math.round(sz * s))}px ${mono ? 'ui-monospace, Menlo, monospace' : 'system-ui, -apple-system, sans-serif'}`;

  // Outer border frame
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(2, Math.round(3 * s));
  ctx.strokeRect(pad, frameTop, innerW, frameBottom - frameTop);

  // Header 3 columns
  const hdrH = Math.round(84 * s);
  const c1 = pad + Math.round(innerW * 0.3);
  const c2 = pad + Math.round(innerW * 0.72);
  drawLine(ctx, c1, frameTop, c1, frameTop + hdrH, 2);
  drawLine(ctx, c2, frameTop, c2, frameTop + hdrH, 2);
  drawLine(ctx, pad, frameTop + hdrH, width - pad, frameTop + hdrH, 2);

  ctx.textAlign = 'center';
  ctx.font = f(26, 'bold');
  ctx.fillText(data.source || 'BLIBLI', pad + (c1 - pad) / 2, frameTop + Math.round(28 * s));

  ctx.font = f(38, 'bold');
  ctx.fillText(data.kurir === 'J&T CARGO' ? 'J&T CARGO' : 'J&T EXPRESS', c1 + (c2 - c1) / 2, frameTop + Math.round(22 * s));

  ctx.font = f(28, 'bold');
  ctx.fillText(data.layanan || 'FAST', c2 + (width - pad - c2) / 2, frameTop + Math.round(28 * s));
  ctx.font = f(15, 'bold');
  ctx.textAlign = 'right';
  ctx.fillText(data.koli || '1 of 1', width - pad - 8, frameTop + 6);

  let y = frameTop + hdrH + Math.round(18 * s);
  ctx.textAlign = 'center';

  // Top big barcode (AWB)
  const mainCode = data.awb || data.orderId || '';
  const bc = safeBarcode(mainCode, 'code128', {
    maxWidth: innerW - Math.round(40 * s),
    barHeightMm: 18,
    includeText: false,
    scale: 4,
  });
  if (bc) {
    ctx.drawImage(bc, Math.round((width - bc.width) / 2), y);
    y += bc.height + Math.round(10 * s);
  }

  ctx.font = f(30, 'bold', true);
  ctx.fillText(mainCode || '-', width / 2, y);
  y += Math.round(44 * s);

  // Big routing / destination code
  ctx.font = f(48, 'bold');
  ctx.fillText(data.destinationCode || 'TGR', width / 2, y);
  y += Math.round(62 * s);

  ctx.font = f(34, 'bold');
  ctx.fillText([data.originCode, data.totalQty ? `${data.totalQty} PCS` : ''].filter(Boolean).join('   ') || '-', width / 2, y);
  y += Math.round(46 * s);

  ctx.font = f(30, 'bold');
  ctx.fillText(data.beratKg || data.koli || '1 of 1', width / 2, y);
  y += Math.round(52 * s);

  drawLine(ctx, pad, y, width - pad, y, 2);

  // Middle 2-column block: Sender+Recipient left | QR right
  const qrColW = Math.round(innerW * 0.34);
  const splitX = width - pad - qrColW;
  const midH = Math.round(370 * s);
  drawLine(ctx, splitX, y, splitX, y + midH, 2);
  drawLine(ctx, pad, y + midH, width - pad, y + midH, 2);

  ctx.textAlign = 'left';
  const leftW = splitX - pad - Math.round(24 * s);
  let ly = y + Math.round(14 * s);

  ctx.font = f(22, 'bold');
  ctx.fillText('Pengirim', pad + 12, ly);
  if (data.telpPengirim) {
    ctx.font = f(19, 'normal');
    ctx.textAlign = 'right';
    ctx.fillText(data.telpPengirim, splitX - 10, ly + 2);
    ctx.textAlign = 'left';
  }
  ly += Math.round(30 * s);
  ctx.font = f(22, 'normal');
  ctx.fillText(data.pengirim || '-', pad + 12, ly);
  ly += Math.round(30 * s);
  ctx.font = f(19, 'normal');
  const sAddrLines = wrapTextLines(ctx, data.alamatPengirim || '-', leftW);
  ly = drawLines(ctx, sAddrLines, pad + 12, ly, Math.round(24 * s), 3) + Math.round(10 * s);

  drawLine(ctx, pad, ly, splitX, ly, 2);
  ly += Math.round(14 * s);

  ctx.font = f(22, 'bold');
  ctx.fillText('Penerima', pad + 12, ly);
  if (data.telpPenerima) {
    ctx.font = f(19, 'normal');
    ctx.textAlign = 'right';
    ctx.fillText(data.telpPenerima, splitX - 10, ly + 2);
    ctx.textAlign = 'left';
  }
  ly += Math.round(30 * s);
  ctx.font = f(23, 'bold');
  ctx.fillText(data.penerima || '-', pad + 12, ly);
  ly += Math.round(30 * s);
  ctx.font = f(20, 'bold');
  const rAddr = [data.alamatPenerima, data.areaPenerima].filter(Boolean).join(', ');
  const rLines = wrapTextLines(ctx, rAddr || '-', leftW);
  drawLines(ctx, rLines, pad + 12, ly, Math.round(26 * s), 5);

  // Right QR code
  const qr = safeBarcode(data.qrData || mainCode, 'qrcode', {
    maxWidth: qrColW - Math.round(28 * s),
    includeText: false,
    scale: 6,
  });
  if (qr) {
    const qSize = Math.min(qrColW - Math.round(24 * s), Math.round(215 * s));
    const qx = splitX + Math.round((qrColW - qSize) / 2);
    const qy = y + Math.round((midH - qSize) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, qx, qy, qSize, qSize);
  }

  // Footer info rows
  let fy = y + midH;
  const rowH1 = Math.round(68 * s);
  drawLine(ctx, pad, fy + rowH1, width - pad, fy + rowH1, 2);
  ctx.font = f(22, 'bold');
  ctx.fillText(data.paymentType === 'COD' ? `COD: ${data.codAmount}` : 'CASHLESS', pad + 14, fy + Math.round(22 * s));
  ctx.font = f(19, 'normal');
  ctx.textAlign = 'right';
  ctx.fillText(`Waktu: ${data.waktuTransaksi || new Date().toLocaleString('id-ID')}`, width - pad - 14, fy + Math.round(24 * s));
  ctx.textAlign = 'left';

  fy += rowH1;
  ctx.font = f(22, 'bold');
  ctx.fillText(`Order ID : ${data.orderId || '-'}`, pad + 14, fy + Math.round(20 * s));
  fy += Math.round(48 * s);

  if (data.packageId) {
    ctx.font = f(20, 'normal', true);
    ctx.fillText(`Package ID : ${data.packageId}`, pad + 14, fy);
    fy += Math.round(34 * s);
  }

  if (data.items?.length) {
    drawLine(ctx, pad, fy, width - pad, fy, 1, true);
    fy += Math.round(14 * s);
    ctx.font = f(18, 'bold');
    ctx.fillText('Isi Paket:', pad + 14, fy);
    fy += Math.round(26 * s);
    ctx.font = f(17, 'normal');
    for (const it of data.items.slice(0, 4)) {
      const txt = `${it.qty}× ${it.name}`;
      const lines = wrapTextLines(ctx, txt, innerW - 28);
      fy = drawLines(ctx, lines, pad + 14, fy, Math.round(22 * s), 2);
      if (fy > frameBottom - 28) break;
    }
  }

  applyContrastFilter(canvas, 'threshold150');
  return canvas;
}

/**
 * Template 3 — J&T Express EZ style (inspired by Image 3).
 * Uses clean thick-outlined banner for short address (zero XP-420B thermal overload!).
 */
function renderJntEzTemplate(data, width, height) {
  const s = width / 800;
  const sideM = Math.round(36 * s); // room for vertical AWB text along both edges
  const innerW = width - sideM * 2;
  const topY = Math.round(18 * s);
  const boxBottom = Math.round(height * 0.72);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  const f = (sz, w = 'normal', mono = false) =>
    `${w} ${Math.max(12, Math.round(sz * s))}px ${mono ? 'ui-monospace, Menlo, monospace' : 'system-ui, -apple-system, sans-serif'}`;

  // Side vertical AWB numbers (exact J&T Express feel)
  const awbLabel = data.awb || data.orderId || '';
  if (awbLabel) {
    ctx.save();
    ctx.font = f(18, 'normal', true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const cy of [height * 0.16, height * 0.44]) {
      ctx.save();
      ctx.translate(Math.round(17 * s), Math.round(cy));
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(awbLabel, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.translate(width - Math.round(17 * s), Math.round(cy));
      ctx.rotate(Math.PI / 2);
      ctx.fillText(awbLabel, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // Main upper bordered frame
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(2, Math.round(3 * s));
  ctx.strokeRect(sideM, topY, innerW, boxBottom - topY);

  // Header: J&T EXPRESS | EZ/CASHLESS | QR
  const qrSize = Math.round(138 * s);
  const qrX = width - sideM - qrSize - Math.round(10 * s);
  const qrY = topY + Math.round(10 * s);

  const qr = safeBarcode(data.qrData || awbLabel, 'qrcode', {
    maxWidth: qrSize,
    includeText: false,
    scale: 5,
  });
  if (qr) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);
  }

  ctx.textAlign = 'left';
  ctx.font = f(38, 'bold');
  ctx.fillText(data.kurir || 'J&T EXPRESS', sideM + 14, topY + Math.round(18 * s));
  ctx.font = f(19, 'bold');
  ctx.fillText(`Sumber: ${data.source || 'BLIBLI'}`, sideM + 16, topY + Math.round(62 * s));

  // Service badge (EZ / CASHLESS)
  ctx.font = f(36, 'bold');
  ctx.textAlign = 'center';
  ctx.fillText(data.layanan === 'CASHLESS' ? 'EZ' : data.layanan || 'EZ', sideM + Math.round(innerW * 0.57), topY + Math.round(28 * s));
  ctx.font = f(17, 'bold');
  ctx.fillText(data.paymentType === 'COD' ? 'COD' : 'CASHLESS', sideM + Math.round(innerW * 0.57), topY + Math.round(70 * s));
  ctx.textAlign = 'left';

  let y = topY + Math.round(98 * s);
  const addrAreaW = qrX - sideM - Math.round(20 * s);

  // Sender block
  ctx.font = f(20, 'bold');
  ctx.fillText(`Pengirim : ${data.pengirim || '-'}`, sideM + 14, y);
  if (data.telpPengirim) {
    ctx.font = f(18, 'normal');
    ctx.fillText(data.telpPengirim, sideM + 14, y + Math.round(24 * s));
    y += Math.round(24 * s);
  }
  y += Math.round(26 * s);
  if (data.alamatPengirim) {
    ctx.font = f(18, 'normal');
    const sLines = wrapTextLines(ctx, data.alamatPengirim, addrAreaW);
    y = drawLines(ctx, sLines, sideM + 14, y, Math.round(22 * s), 2);
  }
  y += Math.round(14 * s);

  // Recipient block (big & bold for courier readability!)
  ctx.font = f(22, 'bold');
  ctx.fillText(`Penerima : ${data.penerima || '-'}`, sideM + 14, y);
  if (data.telpPenerima) {
    ctx.textAlign = 'right';
    ctx.font = f(20, 'bold', true);
    ctx.fillText(data.telpPenerima, width - sideM - 14, y + 1);
    ctx.textAlign = 'left';
  }
  y += Math.round(30 * s);

  if (data.areaPenerima) {
    ctx.font = f(19, 'bold');
    const areaLines = wrapTextLines(ctx, data.areaPenerima.toUpperCase(), innerW - 28);
    y = drawLines(ctx, areaLines, sideM + 14, y, Math.round(23 * s), 2);
  }

  ctx.font = f(28, 'bold');
  const recAddrLines = wrapTextLines(ctx, data.alamatPenerima || '-', innerW - 28);
  y = drawLines(ctx, recAddrLines, sideM + 14, y + Math.round(4 * s), Math.round(34 * s), 4) + Math.round(10 * s);

  // Weight / Ship date row
  const metaY = Math.max(y, topY + Math.round(350 * s));
  drawLine(ctx, sideM, metaY, width - sideM, metaY, 2);
  const midCol = sideM + Math.round(innerW * 0.48);
  drawLine(ctx, midCol, metaY, midCol, metaY + Math.round(42 * s), 2);
  ctx.font = f(20, 'bold');
  ctx.fillText(`Weight :  ${data.beratKg || '-'}`, sideM + 14, metaY + Math.round(10 * s));
  ctx.fillText(`Date :  ${(data.waktuTransaksi || '').slice(0, 16) || '-'}`, midCol + 12, metaY + Math.round(10 * s));
  drawLine(ctx, sideM, metaY + Math.round(42 * s), width - sideM, metaY + Math.round(42 * s), 2);

  // Quantity / note row
  const qtyY = metaY + Math.round(52 * s);
  ctx.font = f(20, 'bold');
  ctx.fillText(
    `Jumlah: ${data.totalQty || 1} pcs  |  Koli: ${data.koli || '1 of 1'}${data.catatan ? `  |  ${data.catatan}` : ''}`,
    sideM + 14,
    qtyY
  );

  // Short-address banner (dark outlined pill — clean & 100% safe for XP-420B thermal head!)
  const banY = qtyY + Math.round(36 * s);
  const banH = Math.round(40 * s);
  ctx.fillStyle = '#000000';
  ctx.fillRect(sideM, banY, innerW, banH);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = f(23, 'bold');
  ctx.textAlign = 'center';
  const shortBanner = (data.alamatSingkat || data.destinationCode || data.areaPenerima || '-').toUpperCase();
  ctx.fillText(shortBanner.slice(0, 44), width / 2, banY + Math.round(8 * s));
  ctx.fillStyle = '#000000';

  // Big destination sorting code
  let cy = banY + banH + Math.round(14 * s);
  ctx.font = f(48, 'bold');
  ctx.fillText(data.destinationCode || data.originCode || '-', width / 2, cy);
  cy += Math.round(56 * s);

  // Crisp AWB CODE128 barcode
  const bc = safeBarcode(awbLabel, 'code128', {
    maxWidth: innerW - Math.round(40 * s),
    barHeightMm: 16,
    includeText: false,
    scale: 4,
  });
  if (bc) {
    ctx.drawImage(bc, Math.round((width - bc.width) / 2), cy);
    cy += bc.height + Math.round(8 * s);
  }

  ctx.font = f(40, 'bold', true);
  ctx.fillText(awbLabel || '-', width / 2, cy);
  cy += Math.round(46 * s);

  // Sub-row: Order ID + Package ID
  const subBarY = boxBottom - Math.round(40 * s);
  drawLine(ctx, sideM, subBarY, width - sideM, subBarY, 2);
  ctx.textAlign = 'left';
  ctx.font = f(19, 'bold');
  ctx.fillText(`Order ID: ${data.orderId || '-'}`, sideM + 12, subBarY + Math.round(10 * s));
  ctx.textAlign = 'right';
  ctx.fillText(`Package: ${data.packageId || '-'}`, width - sideM - 12, subBarY + Math.round(10 * s));
  ctx.textAlign = 'left';

  // Lower tear-off product summary table (below bordered box)
  let ty = boxBottom + Math.round(14 * s);
  drawLine(ctx, sideM, ty, width - sideM, ty, 1, true);
  ty += Math.round(12 * s);

  const colSku = sideM + Math.round(innerW * 0.52);
  const colQty = width - sideM - Math.round(58 * s);

  ctx.font = f(18, 'bold');
  ctx.fillText('Product Name', sideM + 4, ty);
  ctx.fillText('SKU', colSku, ty);
  ctx.textAlign = 'right';
  ctx.fillText('Qty', width - sideM - 6, ty);
  ctx.textAlign = 'left';
  ty += Math.round(24 * s);
  drawLine(ctx, sideM, ty, width - sideM, ty, 2);
  ty += Math.round(8 * s);

  ctx.font = f(17, 'normal');
  const itemList = data.items || [];
  let printedRows = 0;
  for (const it of itemList) {
    if (ty > height - Math.round(115 * s)) break;
    const nameLines = wrapTextLines(ctx, it.name || '-', colSku - sideM - 16);
    const skuText = it.skuSeller || it.skuItem || '-';
    const skuLines = wrapTextLines(ctx, skuText, colQty - colSku - 12);

    ctx.textAlign = 'right';
    ctx.fillText(String(it.qty || 1), width - sideM - 8, ty);
    ctx.textAlign = 'left';

    const y1 = drawLines(ctx, nameLines, sideM + 4, ty, Math.round(21 * s), 2);
    const y2 = drawLines(ctx, skuLines, colSku, ty, Math.round(21 * s), 2);
    ty = Math.max(y1, y2) + Math.round(6 * s);
    printedRows++;
  }

  if (itemList.length > printedRows) {
    ctx.font = f(16, 'italic');
    ctx.fillText(`+ ${itemList.length - printedRows} item lainnya…`, sideM + 4, ty);
    ty += Math.round(22 * s);
  }

  drawLine(ctx, sideM, ty, width - sideM, ty, 2);
  ty += Math.round(8 * s);
  ctx.font = f(19, 'bold');
  ctx.textAlign = 'right';
  ctx.fillText(`Qty Total: ${data.totalQty || itemList.reduce((a, b) => a + (Number(b.qty) || 1), 0)}`, width - sideM - 6, ty);
  ctx.textAlign = 'left';

  // Bottom brand bar
  const botY = height - Math.round(62 * s);
  drawLine(ctx, sideM, botY - 8, width - sideM, botY - 8, 2);
  ctx.font = f(28, 'bold');
  ctx.fillText(`${data.source || 'BLIBLI'}  |  ${data.kurir || 'J&T EXPRESS'}`, sideM + 4, botY);
  ctx.font = f(18, 'normal', true);
  ctx.textAlign = 'right';
  ctx.fillText(`Order: ${data.orderId || '-'}`, width - sideM - 4, botY + Math.round(8 * s));
  ctx.textAlign = 'left';

  applyContrastFilter(canvas, 'threshold150');
  return canvas;
}

/**
 * Render chosen template ('jnt_ez' | 'cargo' | 'simple') at exact 203 DPI label dimensions.
 */
export function renderShippingTemplate(data, templateId = 'jnt_ez', labelSpec) {
  const width = labelSpec?.widthDots || 800;
  // Standard J&T ratio 100×150mm when paper is autoHeight
  const height =
    labelSpec?.heightDots && labelSpec.heightDots >= Math.round(width * 1.1)
      ? labelSpec.heightDots
      : Math.round(width * 1.5);

  if (templateId === 'simple') return renderSimpleTemplate(data, width, height);
  if (templateId === 'cargo') return renderCargoTemplate(data, width, height);
  return renderJntEzTemplate(data, width, height);
}
