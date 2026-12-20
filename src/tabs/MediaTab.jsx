import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload,
  Trash2,
  Loader2,
  Sliders,
  ChevronLeft,
  ChevronRight,
  Layers,
  Eye,
  EyeOff,
} from 'lucide-react';
import { CONTRAST_MODES } from '../constants/labelPresets';
import {
  loadImageFileToCanvas,
  rotateCanvas,
  detectTrimBox,
  cropCanvas,
  canvasToDataUrlPng,
} from '../utils/imageProcessing';
import { loadPdfDocument, renderPdfPageToCanvas } from '../utils/pdfEngine';
import { detectBarcodesInCanvas } from '../utils/barcodeEngine';
import { renderDocumentLabel } from '../utils/labelRenderer';
import DynamicCropper from '../components/DynamicCropper';
import BarcodePanel from '../components/BarcodePanel';
import PrintActionBar from '../components/PrintActionBar';

const FULL_CROP = { top: 0, bottom: 100, left: 0, right: 100 };

export default function MediaTab({
  kind = 'pdf', // 'image' | 'pdf'
  labelSpec,
  defaultAutoTrim = false,
  customCropPresets = [],
  onSaveCropPreset,
  onDeleteCropPreset,
  onPrintCanvas,
  onBatchPrintCanvases,
  onDownloadPng,
  isPrinting,
  progress,
  notify,
  incomingFile,
  onConsumeIncomingFile,
}) {
  const inputRef = useRef(null);
  const pdfDocRef = useRef(null);
  const baseCanvasRef = useRef(null);
  const rotatedCanvasRef = useRef(null);
  const finalCanvasRef = useRef(null);

  const [fileName, setFileName] = useState('');
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  const [sourcePreviewUrl, setSourcePreviewUrl] = useState('');
  const [finalPreviewUrl, setFinalPreviewUrl] = useState('');
  const [showFinalPreview, setShowFinalPreview] = useState(true);

  const [rotation, setRotation] = useState(0);
  const [cropBox, setCropBox] = useState(FULL_CROP);
  const [contrastMode, setContrastMode] = useState('threshold150');
  const [fitMode, setFitMode] = useState('contain');

  const [barcodes, setBarcodes] = useState([]);
  const [isScanningBarcode, setIsScanningBarcode] = useState(false);
  const [barcodeMode, setBarcodeMode] = useState('off');
  const [copies, setCopies] = useState(1);

  const scanBarcodes = useCallback(async (canvas) => {
    if (!canvas) return;
    setIsScanningBarcode(true);
    try {
      const results = await detectBarcodesInCanvas(canvas);
      const mapped = results.map((r) => ({ ...r, enabled: true }));
      setBarcodes(mapped);
      if (mapped.length > 0) {
        const hasAnyBox = mapped.some((b) => Boolean(b.box));
        setBarcodeMode((prev) => (prev === 'off' ? (hasAnyBox ? 'replace' : 'header') : prev));
        notify?.(`Terdeteksi ${mapped.length} barcode di resi!`, 'success');
      } else {
        setBarcodeMode('off');
      }
    } catch {
      setBarcodes([]);
    } finally {
      setIsScanningBarcode(false);
    }
  }, [notify]);

  const applyBaseCanvas = useCallback(
    async (canvas, nextRotation = 0, shouldTrim = defaultAutoTrim) => {
      baseCanvasRef.current = canvas;
      const rotated = rotateCanvas(canvas, nextRotation);
      rotatedCanvasRef.current = rotated;
      setSourcePreviewUrl(canvasToDataUrlPng(rotated));

      const nextCrop = shouldTrim ? detectTrimBox(rotated) : FULL_CROP;
      setCropBox(nextCrop);
      await scanBarcodes(rotated);
    },
    [defaultAutoTrim, scanBarcodes]
  );

  const handleFile = useCallback(
    async (file) => {
      if (!file) return;
      setIsLoadingFile(true);
      setFileName(file.name);
      setRotation(0);
      setBarcodes([]);
      setBarcodeMode('off');

      try {
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          const { pdf, numPages: total } = await loadPdfDocument(file);
          pdfDocRef.current = pdf;
          setNumPages(total);
          setCurrentPage(1);
          const pageCanvas = await renderPdfPageToCanvas(pdf, 1, 1400);
          await applyBaseCanvas(pageCanvas, 0, defaultAutoTrim);
        } else {
          pdfDocRef.current = null;
          setNumPages(0);
          setCurrentPage(1);
          const imgCanvas = await loadImageFileToCanvas(file, 2000);
          await applyBaseCanvas(imgCanvas, 0, defaultAutoTrim);
        }
      } catch (err) {
        notify?.(`Gagal membuka file: ${err.message}`, 'error');
        setFileName('');
        setSourcePreviewUrl('');
      } finally {
        setIsLoadingFile(false);
      }
    },
    [applyBaseCanvas, defaultAutoTrim, notify]
  );

  // Accept file shared from Android Share Intent or other tab
  useEffect(() => {
    if (incomingFile) {
      handleFile(incomingFile);
      onConsumeIncomingFile?.();
    }
  }, [incomingFile, handleFile, onConsumeIncomingFile]);

  const handlePageChange = async (nextPage) => {
    const pdf = pdfDocRef.current;
    if (!pdf || nextPage < 1 || nextPage > numPages) return;
    setIsLoadingFile(true);
    setCurrentPage(nextPage);
    try {
      const pageCanvas = await renderPdfPageToCanvas(pdf, nextPage, 1400);
      await applyBaseCanvas(pageCanvas, rotation, defaultAutoTrim);
    } catch (err) {
      notify?.(`Gagal membuka halaman ${nextPage}: ${err.message}`, 'error');
    } finally {
      setIsLoadingFile(false);
    }
  };

  // Re-render final 203 DPI preview whenever crop / contrast / barcode / paper changes
  useEffect(() => {
    const rotated = rotatedCanvasRef.current;
    if (!rotated) {
      finalCanvasRef.current = null;
      setFinalPreviewUrl('');
      return;
    }

    const timer = setTimeout(() => {
      try {
        const cropped = cropCanvas(rotated, cropBox);
        const finalCanvas = renderDocumentLabel(
          cropped,
          {
            contrastMode,
            fitMode,
            barcodeMode,
            barcodes,
            cropBox,
          },
          labelSpec
        );
        finalCanvasRef.current = finalCanvas;
        setFinalPreviewUrl(canvasToDataUrlPng(finalCanvas));
      } catch (err) {
        notify?.(`Gagal memproses preview: ${err.message}`, 'error');
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [sourcePreviewUrl, cropBox, contrastMode, fitMode, barcodeMode, barcodes, labelSpec, notify]);

  const handleRotate = async () => {
    if (!baseCanvasRef.current) return;
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    const rotated = rotateCanvas(baseCanvasRef.current, nextRot);
    rotatedCanvasRef.current = rotated;
    setSourcePreviewUrl(canvasToDataUrlPng(rotated));
    setCropBox(FULL_CROP);
    await scanBarcodes(rotated);
  };

  const handleAutoTrim = () => {
    if (!rotatedCanvasRef.current) return;
    const trimmed = detectTrimBox(rotatedCanvasRef.current);
    setCropBox(trimmed);
    notify?.('Pinggiran putih berhasil dipotong otomatis.', 'info');
  };

  const handleReset = () => {
    pdfDocRef.current = null;
    baseCanvasRef.current = null;
    rotatedCanvasRef.current = null;
    finalCanvasRef.current = null;
    setFileName('');
    setSourcePreviewUrl('');
    setFinalPreviewUrl('');
    setNumPages(0);
    setCurrentPage(1);
    setBarcodes([]);
    setBarcodeMode('off');
    setCropBox(FULL_CROP);
    setRotation(0);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleUpdateBarcode = (id, patch) => {
    setBarcodes((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const handleAddManualBarcode = () => {
    const id = `manual-${Date.now()}`;
    setBarcodes((prev) => [
      ...prev,
      { id, rawValue: '', format: 'code128', enabled: true, source: 'manual', box: null },
    ]);
    if (barcodeMode === 'off') setBarcodeMode('header');
  };

  const handleRemoveBarcode = (id) => {
    setBarcodes((prev) => prev.filter((b) => b.id !== id));
  };

  const handlePrintCurrent = () => {
    if (!finalCanvasRef.current) return;
    onPrintCanvas(finalCanvasRef.current, {
      title: `${kind === 'pdf' && numPages > 1 ? `Hal ${currentPage} · ` : ''}${fileName || 'Resi'}`,
      copies,
    });
  };

  const handlePrintAllPages = async () => {
    const pdf = pdfDocRef.current;
    if (!pdf || numPages <= 1 || !onBatchPrintCanvases) return;
    const confirmed = window.confirm(
      `Cetak semua ${numPages} halaman PDF sekaligus dengan pengaturan crop saat ini?`
    );
    if (!confirmed) return;

    const jobs = [];
    for (let p = 1; p <= numPages; p++) {
      const pageCanvas = await renderPdfPageToCanvas(pdf, p, 1400);
      const rotated = rotateCanvas(pageCanvas, rotation);
      const cropped = cropCanvas(rotated, cropBox);
      let pageBarcodes = [];
      if (barcodeMode !== 'off') {
        const det = await detectBarcodesInCanvas(rotated);
        pageBarcodes = det.map((d) => ({ ...d, enabled: true }));
      }
      const finalCanvas = renderDocumentLabel(
        cropped,
        {
          contrastMode,
          fitMode,
          barcodeMode,
          barcodes: pageBarcodes,
          cropBox,
        },
        labelSpec
      );
      jobs.push({
        canvas: finalCanvas,
        title: `Hal ${p}/${numPages} · ${fileName}`,
      });
    }
    await onBatchPrintCanvases(jobs, copies);
  };

  return (
    <div className="space-y-3">
      {isLoadingFile ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center gap-2.5 shadow-sm">
          <Loader2 size={32} className="animate-spin text-teal-700" />
          <p className="text-sm font-semibold text-slate-700">
            {kind === 'pdf' ? 'Merender halaman PDF…' : 'Memuat gambar…'}
          </p>
        </div>
      ) : !sourcePreviewUrl ? (
        <label className="block bg-white border-2 border-dashed border-teal-300 hover:border-teal-500 rounded-2xl p-8 text-center cursor-pointer shadow-sm transition active:bg-teal-50/40">
          <input
            ref={inputRef}
            type="file"
            accept={kind === 'image' ? 'image/*' : 'application/pdf,image/*'}
            onChange={(e) => handleFile(e.target.files?.[0])}
            className="hidden"
          />
          <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mb-3">
            <Upload size={28} />
          </div>
          <p className="font-bold text-slate-800 text-sm">
            {kind === 'pdf' ? 'Pilih File PDF Resi' : 'Pilih Gambar Resi / Foto'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {kind === 'pdf'
              ? 'Mendukung PDF banyak halaman & auto-detect barcode'
              : 'Mendukung JPG, PNG, screenshot resi marketplace'}
          </p>
          <span className="inline-block mt-4 px-5 py-2.5 bg-teal-800 text-white rounded-xl text-xs font-bold shadow-sm">
            Buka File
          </span>
        </label>
      ) : (
        <>
          {/* Active file header */}
          <div className="bg-white border border-slate-200 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 shadow-sm">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800 truncate">{fileName || 'Resi'}</p>
              <p className="text-[10px] text-slate-500">
                {numPages > 0 ? `PDF · ${numPages} halaman` : 'Gambar'} · Rotasi {rotation}°
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold flex items-center gap-1 active:scale-95"
            >
              <Trash2 size={13} /> Ganti
            </button>
          </div>

          {/* PDF multi-page bar */}
          {numPages > 1 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-2.5 flex items-center justify-between gap-2 shadow-sm">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => handlePageChange(currentPage - 1)}
                  className="p-1.5 rounded-lg bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-xs font-bold text-slate-700 px-1 tabular-nums">
                  Hal {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= numPages}
                  onClick={() => handlePageChange(currentPage + 1)}
                  className="p-1.5 rounded-lg bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <button
                type="button"
                disabled={isPrinting}
                onClick={handlePrintAllPages}
                className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-300 text-teal-800 text-[11px] font-bold flex items-center gap-1 active:scale-95 disabled:opacity-40"
              >
                <Layers size={13} /> Cetak Semua ({numPages})
              </button>
            </div>
          )}

          {/* Dynamic 4-side cropper */}
          <DynamicCropper
            imageUrl={sourcePreviewUrl}
            cropBox={cropBox}
            onChange={setCropBox}
            onRotate={handleRotate}
            onAutoTrim={handleAutoTrim}
            customPresets={customCropPresets}
            onSavePreset={onSaveCropPreset}
            onDeletePreset={onDeleteCropPreset}
          />

          {/* Barcode detector & exact rewriter */}
          <BarcodePanel
            barcodes={barcodes}
            isScanning={isScanningBarcode}
            barcodeMode={barcodeMode}
            onModeChange={setBarcodeMode}
            onRescan={() => scanBarcodes(rotatedCanvasRef.current)}
            onUpdateBarcode={handleUpdateBarcode}
            onAddManual={handleAddManualBarcode}
            onRemoveBarcode={handleRemoveBarcode}
          />

          {/* Contrast & fit options */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2.5">
            <div className="flex items-center gap-2">
              <Sliders size={15} className="text-teal-700 shrink-0" />
              <div className="flex-1 min-w-0">
                <label className="text-[10px] font-bold text-slate-500 uppercase block">
                  Mode Kontras Thermal
                </label>
                <select
                  value={contrastMode}
                  onChange={(e) => setContrastMode(e.target.value)}
                  className="w-full text-xs font-bold text-slate-800 bg-transparent focus:outline-none"
                >
                  {CONTRAST_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!labelSpec.autoHeight && (
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setFitMode('contain')}
                  className={`py-1.5 rounded-lg transition ${
                    fitMode === 'contain' ? 'bg-white text-teal-800 shadow-sm font-bold' : 'text-slate-600'
                  }`}
                >
                  Pas Kertas (Utuh)
                </button>
                <button
                  type="button"
                  onClick={() => setFitMode('fitWidth')}
                  className={`py-1.5 rounded-lg transition ${
                    fitMode === 'fitWidth' ? 'bg-white text-teal-800 shadow-sm font-bold' : 'text-slate-600'
                  }`}
                >
                  Lebar Penuh (100mm)
                </button>
              </div>
            )}
          </div>

          {/* Final 203 DPI preview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2">
            <button
              type="button"
              onClick={() => setShowFinalPreview((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase"
            >
              <span>Preview Hasil Akhir ({labelSpec.name.split(' (')[0]})</span>
              <span className="flex items-center gap-1 text-teal-700 normal-case">
                {showFinalPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                {showFinalPreview ? 'Sembunyikan' : 'Tampilkan'}
              </span>
            </button>

            {showFinalPreview && finalPreviewUrl && (
              <div className="bg-slate-200 rounded-xl p-3 flex justify-center">
                <img
                  src={finalPreviewUrl}
                  alt="Preview Akhir"
                  className="max-h-96 w-auto max-w-full bg-white shadow-md rounded thermal-preview border border-slate-300"
                />
              </div>
            )}
          </div>

          <PrintActionBar
            label="Cetak Hasil Sekarang"
            copies={copies}
            onCopiesChange={setCopies}
            isPrinting={isPrinting}
            progress={progress}
            disabled={!finalPreviewUrl}
            onPrint={handlePrintCurrent}
            onDownloadPng={() =>
              finalCanvasRef.current &&
              onDownloadPng(finalCanvasRef.current, `${fileName || 'resi'}-siap-cetak.png`)
            }
          />
        </>
      )}
    </div>
  );
}
