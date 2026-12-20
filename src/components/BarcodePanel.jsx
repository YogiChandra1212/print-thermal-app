import React, { useMemo } from 'react';
import { ScanBarcode, RefreshCw, Plus, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { BARCODE_FORMAT_OPTIONS, renderBarcodeCanvas } from '../utils/barcodeEngine';

function BarcodeThumb({ value, format }) {
  const src = useMemo(() => {
    if (!String(value || '').trim()) return null;
    try {
      const c = renderBarcodeCanvas(value, format, {
        maxWidth: 420,
        barHeightMm: 10,
        includeText: true,
        scale: format === 'qrcode' ? 3 : 3,
        textSize: 12,
      });
      return c.toDataURL('image/png');
    } catch {
      return null;
    }
  }, [value, format]);

  if (!src) {
    return (
      <p className="text-[11px] text-rose-600 font-medium py-2">
        Kode tidak sesuai format {format.toUpperCase()}.
      </p>
    );
  }
  return (
    <img
      src={src}
      alt={value}
      className="max-h-20 mx-auto object-contain thermal-preview bg-white rounded p-1"
    />
  );
}

export default function BarcodePanel({
  barcodes,
  isScanning,
  barcodeMode,
  onModeChange,
  onRescan,
  onUpdateBarcode,
  onAddManual,
  onRemoveBarcode,
}) {
  const hasBoxes = barcodes.some((b) => Boolean(b.box));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <ScanBarcode size={15} className="text-teal-700" />
          Deteksi & Tulis Ulang Barcode
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRescan}
            disabled={isScanning}
            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 active:scale-95 disabled:opacity-50"
          >
            {isScanning ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Scan
          </button>
          <button
            type="button"
            onClick={onAddManual}
            className="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-semibold flex items-center gap-1 active:scale-95"
          >
            <Plus size={12} /> Manual
          </button>
        </div>
      </div>

      {/* Placement mode selector */}
      <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
        {[
          { id: 'off', label: 'Asli' },
          { id: 'replace', label: 'Timpa Posisi', disabled: !hasBoxes && barcodes.length > 0 },
          { id: 'header', label: 'Taruh di Atas' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onModeChange(opt.id)}
            className={`py-1.5 rounded-lg transition ${
              barcodeMode === opt.id
                ? 'bg-white text-teal-800 shadow-sm font-bold'
                : 'text-slate-600'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {isScanning ? (
        <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
          <Loader2 size={16} className="animate-spin text-teal-700" />
          Memindai barcode di gambar/PDF…
        </div>
      ) : barcodes.length === 0 ? (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-2.5 text-[11px]">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <div>
            <b>Barcode belum terdeteksi otomatis.</b> Pastikan area barcode terlihat jelas lalu klik{' '}
            <b>Scan</b>, atau tambah <b>Manual</b> jika perlu ditulis ulang.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {barcodes.map((bc) => (
            <div
              key={bc.id}
              className={`border rounded-xl p-2.5 space-y-2 transition ${
                bc.enabled ? 'border-teal-300 bg-teal-50/30' : 'border-slate-200 bg-slate-50 opacity-75'
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={bc.enabled}
                  onChange={(e) => onUpdateBarcode(bc.id, { enabled: e.target.checked })}
                  className="w-4 h-4 accent-teal-700 shrink-0"
                />
                <input
                  type="text"
                  value={bc.rawValue}
                  onChange={(e) => onUpdateBarcode(bc.id, { rawValue: e.target.value })}
                  placeholder="Kode barcode persis..."
                  className="flex-1 min-w-0 px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded-lg bg-white"
                />
                <button
                  type="button"
                  onClick={() => onRemoveBarcode(bc.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                  aria-label="Hapus barcode"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <select
                  value={bc.format}
                  onChange={(e) => onUpdateBarcode(bc.id, { format: e.target.value })}
                  className="flex-1 px-2 py-1 text-[11px] font-medium border border-slate-300 rounded-lg bg-white"
                >
                  {BARCODE_FORMAT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 shrink-0">
                  {bc.source === 'manual' ? 'Manual' : bc.box ? 'Posisi Terdeteksi' : 'Terdeteksi'}
                </span>
              </div>

              {bc.enabled && barcodeMode !== 'off' && (
                <div className="bg-white border border-slate-200 rounded-lg p-1.5">
                  <BarcodeThumb value={bc.rawValue} format={bc.format} />
                </div>
              )}

              {barcodeMode === 'replace' && bc.enabled && !bc.box && (
                <p className="text-[10px] text-amber-700">
                  Posisi otomatis tidak ditemukan untuk kode ini — gunakan mode <b>Taruh di Atas</b>.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
