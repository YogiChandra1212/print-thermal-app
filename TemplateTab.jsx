import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Loader2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Layers,
  CheckCircle2,
  AlertCircle,
  Plus,
  X,
} from 'lucide-react';
import {
  loadPdfDocument,
  renderPdfPageToCanvas,
  extractPdfTextData,
} from '../utils/pdfEngine';
import { loadImageFileToCanvas, canvasToDataUrlPng } from '../utils/imageProcessing';
import { detectBarcodesInCanvas } from '../utils/barcodeEngine';
import { createEmptyLabelData, parseShippingLabel } from '../utils/shippingParser';
import { SHIPPING_TEMPLATES, renderShippingTemplate } from '../utils/templateRenderer';
import PrintActionBar from '../components/PrintActionBar';

export default function TemplateTab({
  labelSpec,
  senders = [],
  onPrintCanvas,
  onBatchPrintCanvases,
  onDownloadPng,
  isPrinting,
  progress,
  notify,
}) {
  const inputRef = useRef(null);
  const pdfDocRef = useRef(null);

  const defaultSender = senders[0] || null;
  const [templateId, setTemplateId] = useState('jnt_ez');
  const [fileName, setFileName] = useState('');
  const [isImageSource, setIsImageSource] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);

  const [data, setData] = useState(null);
  const [selectedSenderId, setSelectedSenderId] = useState(defaultSender?.id || '');
  const [showEditor, setShowEditor] = useState(false);
  const [showRawText, setShowRawText] = useState(false);
  const [copies, setCopies] = useState(1);

  const getSenderObj = useCallback(
    (id) => senders.find((s) => s.id === id) || senders[0] || null,
    [senders]
  );

  const parsePdfPage = useCallback(
    async (pdf, pageNum) => {
      const [textData, canvas] = await Promise.all([
        extractPdfTextData(pdf, pageNum),
        renderPdfPageToCanvas(pdf, pageNum, 1200),
      ]);
      const barcodes = await detectBarcodesInCanvas(canvas);
      const parsed = parseShippingLabel({
        textData,
        barcodes,
        defaultSender: getSenderObj(selectedSenderId),
      });
      return parsed;
    },
    [getSenderObj, selectedSenderId]
  );

  const handleFile = async (file) => {
    if (!file) return;
    setIsLoading(true);
    setFileName(file.name);
    setShowEditor(false);

    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        setIsImageSource(false);
        const { pdf, numPages: total } = await loadPdfDocument(file);
        pdfDocRef.current = pdf;
        setNumPages(total);
        setCurrentPage(1);

        const parsed = await parsePdfPage(pdf, 1);
        setData(parsed);

        // Auto-select matching template if detected
        if (parsed.kurir === 'J&T CARGO') setTemplateId('cargo');
        else setTemplateId('jnt_ez');

        const countMsg = [
          parsed.awb && `AWB ${parsed.awb}`,
          parsed.penerima && `Penerima: ${parsed.penerima}`,
          parsed.items.length > 0 && `${parsed.items.length} produk`,
        ]
          .filter(Boolean)
          .join(' · ');

        notify?.(
          countMsg ? `Data terbaca! ${countMsg}` : 'PDF terbuka, silakan lengkapi data yang kurang.',
          parsed.awb || parsed.penerima ? 'success' : 'info'
        );
      } else {
        setIsImageSource(true);
        pdfDocRef.current = null;
        setNumPages(0);
        setCurrentPage(1);

        const imgCanvas = await loadImageFileToCanvas(file, 1600);
        const barcodes = await detectBarcodesInCanvas(imgCanvas);
        const parsed = parseShippingLabel({
          textData: null,
          barcodes,
          defaultSender: getSenderObj(selectedSenderId),
        });
        setData(parsed);
        setShowEditor(true);
        notify?.(
          barcodes.length > 0
            ? `Terdeteksi ${barcodes.length} barcode/QR! Lengkapi nama & alamat di form.`
            : 'Gambar dimuat. Untuk baca teks otomatis penuh, gunakan file PDF asli.',
          'info'
        );
      }
    } catch (err) {
      notify?.(`Gagal membaca resi: ${err.message}`, 'error');
      setData(null);
      setFileName('');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePageChange = async (nextPage) => {
    const pdf = pdfDocRef.current;
    if (!pdf || nextPage < 1 || nextPage > numPages) return;
    setIsLoading(true);
    setCurrentPage(nextPage);
    try {
      const parsed = await parsePdfPage(pdf, nextPage);
      setData(parsed);
    } catch (err) {
      notify?.(`Gagal membuka halaman ${nextPage}: ${err.message}`, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectSender = (id) => {
    setSelectedSenderId(id);
    const s = getSenderObj(id);
    if (s && data) {
      setData((prev) => ({
        ...prev,
        pengirim: s.name || '',
        telpPengirim: s.phone || '',
        alamatPengirim: s.address || '',
      }));
    }
  };

  const updateField = (patch) => {
    setData((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateItem = (idx, patch) => {
    setData((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
      const totalQty = items.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
      return { ...prev, items, totalQty };
    });
  };

  const addItem = () => {
    setData((prev) => {
      if (!prev) return prev;
      const items = [...prev.items, { name: '', skuSeller: '', skuItem: '', qty: 1, weight: '' }];
      return { ...prev, items };
    });
  };

  const removeItem = (idx) => {
    setData((prev) => {
      if (!prev) return prev;
      const items = prev.items.filter((_, i) => i !== idx);
      const totalQty = items.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
      return { ...prev, items, totalQty };
    });
  };

  const handleReset = () => {
    pdfDocRef.current = null;
    setData(null);
    setFileName('');
    setNumPages(0);
    setCurrentPage(1);
    setShowEditor(false);
    setShowRawText(false);
    setIsImageSource(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleStartManual = () => {
    setData(createEmptyLabelData(getSenderObj(selectedSenderId)));
    setFileName('Template Manual');
    setShowEditor(true);
  };

  const { canvas: previewCanvas, previewUrl } = useMemo(() => {
    if (!data) return { canvas: null, previewUrl: '' };
    const canvas = renderShippingTemplate(data, templateId, labelSpec);
    return { canvas, previewUrl: canvasToDataUrlPng(canvas) };
  }, [data, templateId, labelSpec]);

  const handlePrint = () => {
    if (!previewCanvas || !data) return;
    onPrintCanvas(previewCanvas, {
      title: `Template (${templateId}): ${data.awb || data.penerima || fileName}`,
      copies,
    });
  };

  const handleBatchAll = async () => {
    const pdf = pdfDocRef.current;
    if (!pdf || numPages <= 1 || !onBatchPrintCanvases) return;
    const ok = window.confirm(
      `Konversi & cetak otomatis semua ${numPages} halaman PDF dengan template ${
        SHIPPING_TEMPLATES.find((t) => t.id === templateId)?.name
      }?`
    );
    if (!ok) return;

    setIsLoading(true);
    try {
      const jobs = [];
      for (let p = 1; p <= numPages; p++) {
        const parsed = await parsePdfPage(pdf, p);
        const canvas = renderShippingTemplate(parsed, templateId, labelSpec);
        jobs.push({
          canvas,
          title: `Hal ${p}/${numPages} · ${parsed.awb || fileName}`,
        });
      }
      setIsLoading(false);
      await onBatchPrintCanvases(jobs, copies);
    } catch (err) {
      setIsLoading(false);
      notify?.(`Gagal memproses batch: ${err.message}`, 'error');
    }
  };

  const missingKeyFields = data && (!data.awb || !data.penerima || !data.alamatPenerima);

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center gap-2.5 shadow-sm">
          <Loader2 size={32} className="animate-spin text-teal-700" />
          <p className="text-sm font-semibold text-slate-700">Membaca data resi &amp; menyusun template…</p>
        </div>
      ) : !data ? (
        <div className="space-y-3">
          <label className="block bg-white border-2 border-dashed border-teal-300 hover:border-teal-500 rounded-2xl p-8 text-center cursor-pointer shadow-sm transition active:bg-teal-50/40">
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="hidden"
            />
            <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mb-3">
              <Upload size={28} />
            </div>
            <p className="font-bold text-slate-800 text-sm">Upload Resi Blibli / Marketplace</p>
            <p className="text-xs text-slate-500 mt-1">
              Otomatis baca <b>No. Resi, Kode Tujuan, Alamat, QR &amp; Daftar Produk</b> dari file PDF lalu cetak pakai format J&amp;T!
            </p>
            <span className="inline-block mt-4 px-5 py-2.5 bg-teal-800 text-white rounded-xl text-xs font-bold shadow-sm">
              Pilih File PDF / Gambar
            </span>
          </label>

          <button
            type="button"
            onClick={handleStartManual}
            className="w-full py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold shadow-sm"
          >
            Atau Isi Template Secara Manual
          </button>

          {/* Mini preview of 3 available templates */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2">
            <p className="text-xs font-bold text-slate-700">3 Template Tersedia</p>
            <div className="space-y-1.5">
              {SHIPPING_TEMPLATES.map((t) => (
                <div key={t.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-bold text-teal-800">{t.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{t.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* File header */}
          <div className="bg-white border border-slate-200 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 shadow-sm">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800 truncate">{fileName}</p>
              <p className="text-[10px] text-slate-500">
                {data.source} · {data.awb || 'AWB belum diisi'} {numPages > 1 ? `· Hal ${currentPage}/${numPages}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold flex items-center gap-1"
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
                onClick={handleBatchAll}
                className="px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-300 text-teal-800 text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
              >
                <Layers size={13} /> Cetak Semua ({numPages})
              </button>
            </div>
          )}

          {/* Status badge */}
          <div
            className={`rounded-xl px-3 py-2 text-[11px] font-semibold flex items-start gap-2 border ${
              missingKeyFields || isImageSource
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {missingKeyFields || isImageSource ? (
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            )}
            <span>
              {isImageSource
                ? 'File gambar: barcode/QR dibaca otomatis. Lengkapi alamat & produk di form bawah (atau pakai PDF asli agar teks terbaca otomatis penuh).'
                : missingKeyFields
                ? 'Ada beberapa field yang belum terisi otomatis — cek tombol "Edit Data Hasil Baca" di bawah sebelum mencetak.'
                : `Semua data utama terbaca (${data.items.length} item). Silakan pilih template lalu cetak!`}
            </span>
          </div>

          {/* 3 Template Picker */}
          <div className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-sm space-y-2">
            <p className="text-[11px] font-bold text-slate-600 px-0.5">Pilih Format Template</p>
            <div className="grid grid-cols-3 gap-1.5">
              {SHIPPING_TEMPLATES.map((t) => {
                const active = templateId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplateId(t.id)}
                    className={`py-2.5 px-2 rounded-xl border text-center transition active:scale-[0.98] ${
                      active
                        ? 'bg-teal-800 border-teal-800 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <p className="text-[11px] font-bold leading-tight">{t.name}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live 203 DPI Converted Preview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
              <span>Preview Template ({labelSpec.name.split(' (')[0]})</span>
              <span>Barcode Tajam</span>
            </div>
            <div className="bg-slate-200 rounded-xl p-3 flex justify-center">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Preview Template"
                  className="max-h-[420px] w-auto max-w-full bg-white shadow-md rounded thermal-preview border border-slate-300"
                />
              )}
            </div>
          </div>

          {/* Collapsible Parsed Data Editor */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setShowEditor((v) => !v)}
              className="w-full px-3.5 py-3 flex items-center justify-between text-xs font-bold text-slate-800"
            >
              <span>Edit Data Hasil Baca</span>
              {showEditor ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showEditor && (
              <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-100 space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="font-semibold text-slate-600">
                    No. Resi (AWB)
                    <input
                      type="text"
                      value={data.awb}
                      onChange={(e) => updateField({ awb: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </label>
                  <label className="font-semibold text-slate-600">
                    No. Pesanan / Order ID
                    <input
                      type="text"
                      value={data.orderId}
                      onChange={(e) => updateField({ orderId: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="font-semibold text-slate-600">
                    Origin
                    <input
                      type="text"
                      value={data.originCode}
                      onChange={(e) => updateField({ originCode: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg font-bold"
                    />
                  </label>
                  <label className="font-semibold text-slate-600 col-span-2">
                    Destination / Kode Sortir
                    <input
                      type="text"
                      value={data.destinationCode}
                      onChange={(e) => updateField({ destinationCode: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg font-bold"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="font-semibold text-slate-600">
                    Kurir
                    <input
                      type="text"
                      value={data.kurir}
                      onChange={(e) => updateField({ kurir: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                  <label className="font-semibold text-slate-600">
                    Layanan (EZ/CARGO)
                    <input
                      type="text"
                      value={data.layanan}
                      onChange={(e) => updateField({ layanan: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="font-semibold text-slate-600">
                    Berat
                    <input
                      type="text"
                      value={data.beratKg}
                      onChange={(e) => updateField({ beratKg: e.target.value })}
                      placeholder="0.3 KG"
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                  <label className="font-semibold text-slate-600">
                    Koli
                    <input
                      type="text"
                      value={data.koli}
                      onChange={(e) => updateField({ koli: e.target.value })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                  <label className="font-semibold text-slate-600">
                    Total Qty
                    <input
                      type="number"
                      min="1"
                      value={data.totalQty || 1}
                      onChange={(e) => updateField({ totalQty: Number(e.target.value) })}
                      className="w-full mt-0.5 p-2 border border-slate-300 rounded-lg"
                    />
                  </label>
                </div>

                <div className="border-t border-slate-100 pt-2 space-y-2">
                  <p className="text-[10px] font-extrabold text-teal-800 uppercase">Penerima</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nama penerima"
                      value={data.penerima}
                      onChange={(e) => updateField({ penerima: e.target.value })}
                      className="p-2 border border-slate-300 rounded-lg font-bold"
                    />
                    <input
                      type="text"
                      placeholder="No. HP penerima"
                      value={data.telpPenerima}
                      onChange={(e) => updateField({ telpPenerima: e.target.value })}
                      className="p-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Alamat lengkap penerima"
                    value={data.alamatPenerima}
                    onChange={(e) => updateField({ alamatPenerima: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Area / Kecamatan (opsional)"
                    value={data.areaPenerima}
                    onChange={(e) => updateField({ areaPenerima: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Banner Alamat Singkat (untuk template J&T EZ)"
                    value={data.alamatSingkat}
                    onChange={(e) => updateField({ alamatSingkat: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg uppercase font-semibold"
                  />
                </div>

                <div className="border-t border-slate-100 pt-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold text-teal-800 uppercase">Pengirim (Otomatis dari Template Toko)</p>
                    {senders.length > 0 && (
                      <select
                        value={selectedSenderId}
                        onChange={(e) => handleSelectSender(e.target.value)}
                        className="text-[10px] font-bold bg-teal-50 border border-teal-200 text-teal-800 rounded px-1.5 py-0.5"
                      >
                        {senders.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nama toko"
                      value={data.pengirim}
                      onChange={(e) => updateField({ pengirim: e.target.value })}
                      className="p-2 border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="No. HP toko"
                      value={data.telpPengirim}
                      onChange={(e) => updateField({ telpPengirim: e.target.value })}
                      className="p-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Alamat toko"
                    value={data.alamatPengirim}
                    onChange={(e) => updateField({ alamatPengirim: e.target.value })}
                    className="w-full p-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="border-t border-slate-100 pt-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-extrabold text-teal-800 uppercase">Daftar Produk ({data.items.length})</p>
                    <button
                      type="button"
                      onClick={addItem}
                      className="text-[11px] font-bold text-teal-700 flex items-center gap-0.5"
                    >
                      <Plus size={12} /> Tambah Item
                    </button>
                  </div>
                  {data.items.map((it, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Nama produk"
                          value={it.name}
                          onChange={(e) => updateItem(idx, { name: e.target.value })}
                          className="flex-1 min-w-0 p-1.5 border border-slate-300 rounded bg-white text-[11px]"
                        />
                        <input
                          type="number"
                          min="1"
                          value={it.qty}
                          onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                          className="w-12 p-1.5 border border-slate-300 rounded bg-white text-[11px] text-center font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="SKU seller / item"
                        value={it.skuSeller || it.skuItem}
                        onChange={(e) => updateItem(idx, { skuSeller: e.target.value })}
                        className="w-full p-1.5 border border-slate-300 rounded bg-white text-[11px]"
                      />
                    </div>
                  ))}
                </div>

                {data.rawText && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowRawText((v) => !v)}
                      className="text-[11px] font-semibold text-slate-500 underline"
                    >
                      {showRawText ? 'Sembunyikan teks mentah PDF' : 'Lihat teks mentah hasil baca PDF'}
                    </button>
                    {showRawText && (
                      <pre className="mt-1.5 p-2 bg-slate-100 rounded-lg text-[10px] max-h-40 overflow-auto whitespace-pre-wrap text-slate-700 font-mono">
                        {data.rawText}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <PrintActionBar
            label="Cetak Template Sekarang"
            copies={copies}
            onCopiesChange={setCopies}
            isPrinting={isPrinting}
            progress={progress}
            disabled={!previewUrl}
            onPrint={handlePrint}
            onDownloadPng={() =>
              previewCanvas &&
              onDownloadPng(previewCanvas, `template-${templateId}-${data.awb || 'resi'}.png`)
            }
          />
        </>
      )}
    </div>
  );
}
