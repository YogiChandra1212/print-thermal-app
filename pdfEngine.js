import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Load a PDF File/ArrayBuffer locally using bundled pdfjs-dist (no CDN needed!).
 */
export async function loadPdfDocument(fileOrBuffer) {
  const data =
    fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer
      : await fileOrBuffer.arrayBuffer();

  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  return {
    pdf,
    numPages: pdf.numPages,
  };
}

/**
 * Render a single PDF page to a high-DPI HTMLCanvasElement suitable for 203 DPI thermal printing & barcode decoding.
 */
export async function renderPdfPageToCanvas(pdf, pageNumber = 1, targetWidthPx = 1200) {
  const page = await pdf.getPage(Math.max(1, Math.min(pageNumber, pdf.numPages)));
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.max(1.5, Math.min(3.5, targetWidthPx / baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

/**
 * Extract structured visual lines from a PDF page (grouped by Y coordinate, sorted left-to-right).
 * Works 100% offline in milliseconds on Blibli / Shopee / Tokopedia / TikTok PDFs.
 */
export async function extractPdfTextData(pdf, pageNumber = 1) {
  const page = await pdf.getPage(Math.max(1, Math.min(pageNumber, pdf.numPages)));
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();

  const rawItems = content.items
    .filter((item) => item && typeof item.str === 'string' && item.str.trim())
    .map((item) => ({
      text: item.str.trim(),
      x: item.transform[4],
      y: viewport.height - item.transform[5], // top-down Y
      w: item.width || 0,
      h: Math.abs(item.transform[3]) || Math.abs(item.transform[0]) || 10,
    }));

  // Group into horizontal lines (tolerance based on font height)
  rawItems.sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];

  for (const item of rawItems) {
    const tol = Math.max(4, item.h * 0.48);
    let row = rows.find((r) => Math.abs(r.y - item.y) <= tol);
    if (!row) {
      row = { y: item.y, items: [] };
      rows.push(row);
    }
    row.items.push(item);
  }

  rows.sort((a, b) => a.y - b.y);
  const lines = rows.map((r) => {
    r.items.sort((a, b) => a.x - b.x);
    return r.items.map((it) => it.text).join(' ').replace(/\s+/g, ' ').trim();
  });

  return {
    pageWidth: viewport.width,
    pageHeight: viewport.height,
    rows,
    lines,
    fullText: lines.join('\n'),
  };
}
