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
