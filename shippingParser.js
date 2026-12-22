/**
 * Offline shipping label parser optimized for Blibli Seller App PDFs
 * (and compatible with general J&T / Tokopedia / TikTok Shop PDFs).
 * Combines extracted PDF text + detected barcode/QR values.
 */

export function createEmptyLabelData(defaultSender = null) {
  return {
    source: 'BLIBLI',
    kurir: 'J&T EXPRESS',
    layanan: 'EZ',
    awb: '',
    orderId: '',
    packageId: '',
    koli: '1 of 1',
    paymentType: 'CASHLESS',
    codAmount: '',
    originCode: '',
    destinationCode: '',
    penerima: '',
    telpPenerima: '',
    alamatPenerima: '',
    areaPenerima: '',
    alamatSingkat: '',
    pengirim: defaultSender?.name || '',
    telpPengirim: defaultSender?.phone || '',
    alamatPengirim: defaultSender?.address || '',
    catatan: '',
    beratKg: '',
    waktuTransaksi: '',
    totalQty: 0,
    items: [],
    qrData: '',
    rawText: '',
  };
}

function cleanWeight(raw) {
  const num = parseFloat(String(raw || '').replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return '';
  return Number(num.toFixed(3)).toString() + ' KG';
}

function buildShortAddress(address, area = '') {
  const src = String(address || area || '').trim();
  if (!src) return '';
  // Extract concise street segment (e.g. "JL. BUANA PERKASA 1 BLOK C3 NO.17")
  const firstPart = src.split(',')[0].trim();
  const streetMatch = src.match(/(?:jl\.?|jln\.?|jalan)\s+[^,]+/i);
  const picked = streetMatch ? streetMatch[0] : firstPart;
  return picked.toUpperCase().slice(0, 42);
}

function parseBlibliItems(rows, pageWidth) {
  const items = [];
  // Locate table header row ("No. item" / "Nama produk" / "SKU seller" / "Jml")
  let headerIdx = -1;
  const cols = {};

  for (let i = 0; i < rows.length; i++) {
    const lineText = rows[i].items.map((it) => it.text).join(' ').toLowerCase();
    if (lineText.includes('nama produk') && (lineText.includes('jml') || lineText.includes('sku'))) {
      headerIdx = i;
      for (const it of rows[i].items) {
        const t = it.text.toLowerCase();
        if (t.includes('no.') || t.includes('item')) {
          if (t.includes('sku')) cols.skuItem = it.x;
          else if (cols.noItem === undefined) cols.noItem = it.x;
        }
        if (t.includes('nama') || t.includes('produk')) cols.name = it.x;
        if (t.includes('sku') && t.includes('seller')) cols.skuSeller = it.x;
        else if (t === 'sku' && cols.skuSeller === undefined) cols.skuSeller = it.x;
        else if (t.includes('sku') && cols.skuSeller !== undefined && cols.skuItem === undefined) {
          cols.skuItem = it.x;
        }
        if (t === 'jml' || t === 'qty') cols.qty = it.x;
        if (t.includes('berat')) cols.weight = it.x;
      }
      break;
    }
  }

  if (headerIdx === -1) return items;

  // Reasonable X boundaries fallback if Blibli wraps header text across 2 rows
  const xName = cols.name ?? pageWidth * 0.16;
  const xSkuSeller = cols.skuSeller ?? pageWidth * 0.46;
  const xSkuItem = cols.skuItem ?? pageWidth * 0.63;
  const xQty = cols.qty ?? pageWidth * 0.78;
  const xWeight = cols.weight ?? pageWidth * 0.86;

  let current = null;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const rowItems = [...rows[i].items].sort((a, b) => a.x - b.x);
    const fullRow = rowItems.map((it) => it.text).join(' ');
    if (/lipat|sembunyikan|pisah|qty total/i.test(fullRow)) break;
    // Skip second header line like "pesanan"
    if (/^pesanan$/i.test(fullRow.trim())) continue;

    // Detect start of a new order-item row (e.g. "12198798166-" or "12198798166-12275163297")
    const startsNewItem = rowItems.some(
      (it) => it.x < xName - 8 && /^\d{8,}-?\d*$/.test(it.text.trim())
    );

    if (startsNewItem) {
      if (current) items.push(current);
      current = { name: '', skuSeller: '', skuItem: '', qty: '', weight: '' };
    }

    if (!current) continue;

    for (const it of rowItems) {
      const t = it.text.trim();
      if (!t) continue;
      if (it.x >= xWeight - 12) {
        current.weight = current.weight ? `${current.weight} ${t}` : t;
      } else if (it.x >= xQty - 16) {
        if (/^\d+$/.test(t) && !current.qty) current.qty = t;
      } else if (it.x >= xSkuItem - 14) {
        current.skuItem = current.skuItem ? `${current.skuItem}${t.startsWith('-') ? '' : ' '}${t}` : t;
      } else if (it.x >= xSkuSeller - 14) {
        current.skuSeller = current.skuSeller ? `${current.skuSeller} ${t}` : t;
      } else if (it.x >= xName - 12) {
        current.name = current.name ? `${current.name} ${t}` : t;
      }
    }
  }

  if (current) items.push(current);

  return items
    .map((it) => ({
      name: it.name.trim(),
      skuSeller: it.skuSeller.trim(),
      skuItem: it.skuItem.trim().replace(/-\s+/g, '-'),
      qty: Number(it.qty) || 1,
      weight: it.weight.trim(),
    }))
    .filter((it) => it.name || it.skuItem || it.skuSeller);
}

/**
 * Main parser: accepts extracted PDF text data (optional if image) + detected barcodes array.
 */
export function parseShippingLabel({ textData = null, barcodes = [], defaultSender = null }) {
  const data = createEmptyLabelData(defaultSender);
  const lines = textData?.lines || [];
  const fullText = textData?.fullText || '';
  data.rawText = fullText;

  // Detect marketplace source
  if (/blibli\.com|customer\.care@blibli|air waybill:/i.test(fullText)) {
    data.source = 'BLIBLI';
  } else if (/tiktok/i.test(fullText) && /tokopedia/i.test(fullText)) {
    data.source = 'TOKOPEDIA | TIKTOK';
  } else if (/tokopedia/i.test(fullText)) {
    data.source = 'TOKOPEDIA';
  } else if (/shopee/i.test(fullText)) {
    data.source = 'SHOPEE';
  }

  // Detect courier & service
  if (/j\s*&\s*t\s*cargo|jnt\s*cargo/i.test(fullText)) {
    data.kurir = 'J&T CARGO';
    data.layanan = 'CARGO';
  } else if (/jnt\s*cashless|j\s*&\s*t|air waybill/i.test(fullText)) {
    data.kurir = 'J&T EXPRESS';
    data.layanan = /cashless/i.test(fullText) ? 'CASHLESS' : 'EZ';
  } else if (/spx/i.test(fullText)) {
    data.kurir = 'SPX EXPRESS';
    data.layanan = 'STD';
  }

  // Extract key-value fields via regex
  const awbMatch = fullText.match(/Air\s*waybill\s*[:：]?\s*([A-Z0-9-]{8,24})/i);
  if (awbMatch) data.awb = awbMatch[1].trim();

  const orderMatch = fullText.match(/No\.?\s*pesanan\s*[:：]?\s*(\d{8,24})/i) ||
    fullText.match(/Order\s*ID\s*(?:\(\s*\d+\s*\))?\s*[:：]?\s*(\d{8,24})/i);
  if (orderMatch) data.orderId = orderMatch[1].trim();

  const pkgMatch = fullText.match(/Package\s*ID\s*[:：]?\s*([A-Z0-9-]{6,24})/i);
  if (pkgMatch) data.packageId = pkgMatch[1].trim();

  const timeMatch = fullText.match(/Waktu\s*transaksi\s*[:：]?\s*([^\n]+?)(?:\s+No\.?\s*pesanan|$)/i);
  if (timeMatch) data.waktuTransaksi = timeMatch[1].trim();

  const koliMatch = fullText.match(/\b(\d+\s+of\s+\d+)\b/i);
  if (koliMatch) data.koli = koliMatch[1].replace(/\s+/g, ' ').trim();

  const qtyMatch = fullText.match(/Jumlah\s*item\s*[:：]?\s*(\d+)/i);
  if (qtyMatch) data.totalQty = Number(qtyMatch[1]) || 0;

  const weightMatch = fullText.match(/Berat\s*paket\s*[:：]?\s*([\d.,]+)\s*kg/i) ||
    fullText.match(/Weight\s*[:：]?\s*([\d.,]+)\s*kg/i);
  if (weightMatch) data.beratKg = cleanWeight(weightMatch[1]);

  if (/\bCOD\b/i.test(fullText) && !/tidak\s+perlu\s+membayar/i.test(fullText)) {
    const codMatch = fullText.match(/COD\s*[:：]?\s*(Rp\.?\s*[\d.,]+)/i);
    data.paymentType = 'COD';
    if (codMatch) data.codAmount = codMatch[1].trim();
  } else {
    data.paymentType = 'CASHLESS';
  }

  // Destination & Origin codes (Blibli puts codes ABOVE "Origin code" / "Destination code")
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/origin\s*code/i.test(line)) {
      // Often previous line is "CASHLESS TGR TGR-TGR004"
      const prev = lines[i - 1] || '';
      const destInline = prev.match(/\b([A-Z]{3}-[A-Z0-9]{4,10})\b/);
      if (destInline) data.destinationCode = destInline[1];

      const origCandidates = prev
        .replace(/CASHLESS|COD|1\s*of\s*\d+/gi, ' ')
        .replace(data.destinationCode || '___', ' ')
        .match(/\b([A-Z]{3,4})\b/);
      if (origCandidates) data.originCode = origCandidates[1];
    }
    // Check explicit routing line (like "310-4TGR07C-71C")
    if (!data.destinationCode) {
      const route = line.match(/\b(\d{2,4}-[A-Z0-9]{5,12}-[A-Z0-9]{2,5})\b/);
      if (route) data.destinationCode = route[1];
    }
  }

  // Recipient block (between "Penerima:" and "Catatan:")
  let recIdx = lines.findIndex((l) => /^Penerima\s*[:：]/i.test(l));
  if (recIdx !== -1) {
    const first = lines[recIdx].replace(/^Penerima\s*[:：]\s*/i, '').trim();
    const phoneInFirst = first.match(/(\+?\(?62\)?[\d*\s-]{7,18}|08[\d*\s-]{7,15})/);
    if (phoneInFirst) {
      data.telpPenerima = phoneInFirst[1].trim();
      data.penerima = first.replace(phoneInFirst[1], '').trim();
    } else {
      data.penerima = first;
    }

    const addrLines = [];
    for (let j = recIdx + 1; j < lines.length; j++) {
      const l = lines[j];
      if (/^Catatan\s*[:：]|^Package\s*ID|^Berat\s*paket|^Weight\s*[:：]/i.test(l)) break;
      // Check phone number line if separate
      if (!data.telpPenerima && /^(\+?\(?62\)?|08)[\d*\s-]{6,}$/.test(l)) {
        data.telpPenerima = l.trim();
        continue;
      }
      addrLines.push(l);
    }

    // Separate Blibli area summary line (e.g. "Pinang (Penang)-Pinang" / "Kota Tangerang, Banten 15145")
    const mainAddr = [];
    const areaParts = [];
    for (const al of addrLines) {
      if (/\([^)]+\)-/.test(al) || (mainAddr.length > 0 && /^(Kota|Kab\.?)\s+[^,]+,\s*[A-Za-z\s]+\d{5}$/i.test(al))) {
        areaParts.push(al);
      } else {
        mainAddr.push(al);
      }
    }
    data.alamatPenerima = mainAddr.join(' ').replace(/\s+/g, ' ').trim();
    data.areaPenerima = areaParts.join(', ').trim();
  }

  // Note block
  const catLine = lines.find((l) => /^Catatan\s*[:：]/i.test(l));
  if (catLine) {
    const val = catLine.replace(/^Catatan\s*[:：]\s*/i, '').trim();
    data.catatan = /tidak\s+ada\s+catatan/i.test(val) ? '' : val;
  }

  // Product table items (from structured row positions)
  if (textData?.rows?.length) {
    data.items = parseBlibliItems(textData.rows, textData.pageWidth || 595);
    if (!data.totalQty && data.items.length > 0) {
      data.totalQty = data.items.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
    }
  }

  // Merge detected barcodes & QR codes from image/canvas scan (authoritative!)
  for (const bc of barcodes) {
    const val = String(bc.rawValue || '').trim();
    if (!val) continue;
    if (bc.format === 'qrcode') {
      if (!data.qrData) data.qrData = val;
    } else if (!data.awb && /^[A-Z0-9-]{8,24}$/i.test(val) && val !== data.packageId) {
      data.awb = val;
    } else if (!data.packageId && val !== data.awb && /^\d{8,14}$/.test(val)) {
      data.packageId = val;
    }
  }

  // If QR code still empty, use AWB or Order ID so QR slot prints something scannable
  if (!data.qrData) {
    data.qrData = data.awb || data.orderId || '';
  }

  // Build concise banner address for J&T EZ template
  data.alamatSingkat = buildShortAddress(data.alamatPenerima, data.areaPenerima);

  return data;
}
