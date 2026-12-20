import React from 'react';
import { History, Printer, Trash2 } from 'lucide-react';

export default function HistoryTab({ items = [], onReprint, onClear, isPrinting }) {
  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
          <History size={24} />
        </div>
        <p className="font-bold text-slate-700 text-sm">Belum ada riwayat cetak</p>
        <p className="text-xs text-slate-500">
          Resi atau label yang sudah dicetak akan tersimpan di sini supaya mudah dicetak ulang 1 klik.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-bold text-slate-600">{items.length} cetakan terakhir</span>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-semibold text-rose-600 flex items-center gap-1"
        >
          <Trash2 size={13} /> Bersihkan
        </button>
      </div>

      <div className="space-y-2.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-sm flex items-center gap-3"
          >
            <img
              src={item.thumb}
              alt={item.title}
              className="w-14 h-20 object-contain bg-slate-50 border border-slate-200 rounded-lg thermal-preview shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-800 truncate">{item.title}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{item.paperLabel}</p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {new Date(item.timestamp).toLocaleString('id-ID')} · {item.copies || 1}×
              </p>
            </div>
            <button
              type="button"
              disabled={isPrinting}
              onClick={() => onReprint(item)}
              className="shrink-0 px-3 py-2 rounded-xl bg-teal-800 text-white text-xs font-bold flex items-center gap-1 active:scale-95 disabled:opacity-40"
            >
              <Printer size={14} /> Ulang
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
