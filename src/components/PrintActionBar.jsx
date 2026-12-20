import React from 'react';
import { Printer, Loader2, Minus, Plus, Download } from 'lucide-react';

export default function PrintActionBar({
  label = 'Cetak Sekarang',
  copies = 1,
  onCopiesChange,
  isPrinting = false,
  progress = 0,
  disabled = false,
  onPrint,
  onDownloadPng,
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">Jumlah Rangkap</span>
        <div className="flex items-center gap-1.5 bg-slate-100 rounded-xl p-1">
          <button
            type="button"
            disabled={copies <= 1 || isPrinting}
            onClick={() => onCopiesChange(Math.max(1, copies - 1))}
            className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center text-slate-700 disabled:opacity-40 active:scale-95"
            aria-label="Kurangi rangkap"
          >
            <Minus size={15} />
          </button>
          <span className="w-9 text-center font-bold text-sm tabular-nums text-slate-900">
            {copies}×
          </span>
          <button
            type="button"
            disabled={copies >= 99 || isPrinting}
            onClick={() => onCopiesChange(Math.min(99, copies + 1))}
            className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center text-slate-700 disabled:opacity-40 active:scale-95"
            aria-label="Tambah rangkap"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>

      {isPrinting && (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-semibold text-teal-800">
            <span>Mengirim ke printer…</span>
            <span>{progress}%</span>
          </div>
          <div className="w-full h-2 bg-teal-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-700 transition-all duration-150"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onPrint}
          disabled={disabled || isPrinting}
          className="flex-1 bg-teal-800 hover:bg-teal-900 active:scale-[0.99] disabled:bg-slate-300 text-white py-3.5 px-4 rounded-xl font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition"
        >
          {isPrinting ? <Loader2 size={18} className="animate-spin" /> : <Printer size={18} />}
          <span>{isPrinting ? `Mencetak ${progress}%…` : label}</span>
        </button>

        {onDownloadPng && (
          <button
            type="button"
            onClick={onDownloadPng}
            disabled={disabled || isPrinting}
            title="Simpan preview label sebagai PNG"
            className="px-3.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center disabled:opacity-40 active:scale-95"
          >
            <Download size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
