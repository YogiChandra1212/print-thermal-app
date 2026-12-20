/**
 * Legacy ESC/POS raster bitmap encoder for 58mm / 80mm receipt printers.
 */

export function canvasToEscPosPayload(canvas, options = {}) {
  const { copies = 1, threshold = 145 } = options;
  const width = canvas.width;
  const height = canvas.height;
  const bytesPerLine = Math.ceil(width / 8);
  const blockHeight = 24;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = ctx.getImageData(0, 0, width, height).data;

  const chunks = [];
  const safeCopies = Math.max(1, Math.min(20, Number(copies) || 1));

  for (let c = 0; c < safeCopies; c++) {
    // ESC @ (init)
    chunks.push(new Uint8Array([0x1b, 0x40]));

    for (let y = 0; y < height; y += blockHeight) {
      const curH = Math.min(blockHeight, height - y);
      const block = new Uint8Array(8 + bytesPerLine * curH);
      block[0] = 0x1d; // GS
      block[1] = 0x76; // v
      block[2] = 0x30; // 0
      block[3] = 0x00; // normal density
      block[4] = bytesPerLine & 0xff;
      block[5] = (bytesPerLine >> 8) & 0xff;
      block[6] = curH & 0xff;
      block[7] = (curH >> 8) & 0xff;

      let ptr = 8;
      for (let py = 0; py < curH; py++) {
        for (let xb = 0; xb < bytesPerLine; xb++) {
          let byte = 0;
          for (let bit = 0; bit < 8; bit++) {
            const px = xb * 8 + bit;
            if (px < width) {
              const idx = ((y + py) * width + px) * 4;
              const a = rgba[idx + 3] / 255;
              const r = rgba[idx] * a + 255 * (1 - a);
              const g = rgba[idx + 1] * a + 255 * (1 - a);
              const b = rgba[idx + 2] * a + 255 * (1 - a);
              const lum = r * 0.299 + g * 0.587 + b * 0.114;
              if (lum < threshold) {
                byte |= 0x80 >> bit;
              }
            }
          }
          block[ptr++] = byte;
        }
      }
      chunks.push(block);
    }

    // Feed 4 lines
    chunks.push(new Uint8Array([0x1b, 0x64, 0x04]));
  }

  const totalLen = chunks.reduce((sum, arr) => sum + arr.length, 0);
  const payload = new Uint8Array(totalLen);
  let offset = 0;
  for (const arr of chunks) {
    payload.set(arr, offset);
    offset += arr.length;
  }
  return payload;
}

export function buildEscPosTestLabel() {
  const encoder = new TextEncoder();
  const text = encoder.encode(
    '\x1b@\x1ba\x01' +
      'TES CETAK BERHASIL!\n' +
      'ResiPrint ESC/POS Mode\n' +
      '--------------------------------\n' +
      new Date().toLocaleString('id-ID') +
      '\n\n\n\n'
  );
  return text;
}
