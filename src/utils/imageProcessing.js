/**
 * Image processing helpers optimized for 203 DPI direct thermal printers (Xprinter XP-420B).
 */

export function rotateCanvas(sourceCanvas, degrees = 0) {
  const norm = ((degrees % 360) + 360) % 360;
  if (norm === 0) return sourceCanvas;

  const out = document.createElement('canvas');
  const swap = norm === 90 || norm === 270;
  out.width = swap ? sourceCanvas.height : sourceCanvas.width;
  out.height = swap ? sourceCanvas.width : sourceCanvas.height;

  const ctx = out.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((norm * Math.PI) / 180);
  ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  return out;
}

/**
 * Detect bounding box of non-white content and return normalized percentages (0..100).
 */
export function detectTrimBox(canvas, whiteThreshold = 242, marginPct = 1.5) {
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return { top: 0, bottom: 100, left: 0, right: 100 };

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, w, h).data;

  // Sample step keeps auto-trim fast on large PDFs
  const stepX = Math.max(1, Math.floor(w / 400));
  const stepY = Math.max(1, Math.floor(h / 400));

  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y += stepY) {
    for (let x = 0; x < w; x += stepX) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 20) continue;
      const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      if (lum < whiteThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  if (!found) return { top: 0, bottom: 100, left: 0, right: 100 };

  const left = Math.max(0, Math.round(((minX / w) * 100 - marginPct) * 10) / 10);
  const right = Math.min(100, Math.round(((maxX / w) * 100 + marginPct) * 10) / 10);
  const top = Math.max(0, Math.round(((minY / h) * 100 - marginPct) * 10) / 10);
  const bottom = Math.min(100, Math.round(((maxY / h) * 100 + marginPct) * 10) / 10);

  if (right - left < 5 || bottom - top < 5) {
    return { top: 0, bottom: 100, left: 0, right: 100 };
  }
  return { top, bottom, left, right };
}

export function cropCanvas(sourceCanvas, cropBox) {
  const sx = Math.max(0, Math.round((cropBox.left / 100) * sourceCanvas.width));
  const sy = Math.max(0, Math.round((cropBox.top / 100) * sourceCanvas.height));
  const sw = Math.max(
    1,
    Math.min(
      sourceCanvas.width - sx,
      Math.round(((cropBox.right - cropBox.left) / 100) * sourceCanvas.width)
    )
  );
  const sh = Math.max(
    1,
    Math.min(
      sourceCanvas.height - sy,
      Math.round(((cropBox.bottom - cropBox.top) / 100) * sourceCanvas.height)
    )
  );

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

export function applyContrastFilter(canvas, mode = 'threshold150') {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  const width = canvas.width;
  const height = canvas.height;

  const gray = new Float32Array(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    // Composite transparent pixels over white
    const a = data[i + 3] / 255;
    const r = data[i] * a + 255 * (1 - a);
    const g = data[i + 1] * a + 255 * (1 - a);
    const b = data[i + 2] * a + 255 * (1 - a);
    gray[j] = r * 0.299 + g * 0.587 + b * 0.114;
    data[i + 3] = 255;
  }

  if (mode === 'grayscale') {
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const val = Math.round(gray[j]);
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    }
  } else if (mode === 'atkinson') {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const oldPx = gray[idx];
        const newPx = oldPx < 128 ? 0 : 255;
        gray[idx] = newPx;
        const err = (oldPx - newPx) / 8;

        if (x + 1 < width) gray[idx + 1] += err;
        if (x + 2 < width) gray[idx + 2] += err;
        if (y + 1 < height) {
          if (x - 1 >= 0) gray[idx + width - 1] += err;
          gray[idx + width] += err;
          if (x + 1 < width) gray[idx + width + 1] += err;
        }
        if (y + 2 < height) gray[idx + width * 2] += err;
      }
    }
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const bw = gray[j] < 128 ? 0 : 255;
      data[i] = bw;
      data[i + 1] = bw;
      data[i + 2] = bw;
    }
  } else if (mode === 'floyd') {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const oldPx = gray[idx];
        const newPx = oldPx < 128 ? 0 : 255;
        gray[idx] = newPx;
        const err = oldPx - newPx;

        if (x + 1 < width) gray[idx + 1] += (err * 7) / 16;
        if (y + 1 < height) {
          if (x - 1 >= 0) gray[idx + width - 1] += (err * 3) / 16;
          gray[idx + width] += (err * 5) / 16;
          if (x + 1 < width) gray[idx + width + 1] += (err * 1) / 16;
        }
      }
    }
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const bw = gray[j] < 128 ? 0 : 255;
      data[i] = bw;
      data[i + 1] = bw;
      data[i + 2] = bw;
    }
  } else {
    let limit = 150;
    if (mode === 'threshold128') limit = 128;
    else if (mode === 'threshold105') limit = 105;
    else if (typeof mode === 'number') limit = mode;

    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      const bw = gray[j] < limit ? 0 : 255;
      data[i] = bw;
      data[i + 1] = bw;
      data[i + 2] = bw;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function createThumbnail(canvas, maxWidth = 180) {
  const scale = Math.min(1, maxWidth / canvas.width);
  const thumb = document.createElement('canvas');
  thumb.width = Math.max(1, Math.round(canvas.width * scale));
  thumb.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = thumb.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, thumb.width, thumb.height);
  ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL('image/png');
}

export function loadImageFileToCanvas(file, maxDimension = 2000) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (Math.max(w, h) > maxDimension) {
          const ratio = maxDimension / Math.max(w, h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File gambar tidak dapat dibaca atau rusak.'));
    };
    img.src = url;
  });
}

export function canvasToDataUrlPng(canvas) {
  return canvas.toDataURL('image/png');
}

export function dataUrlToCanvas(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error('Gagal memuat gambar riwayat.'));
    img.src = dataUrl;
  });
}
