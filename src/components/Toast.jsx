import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return;
    const ms = toast.type === 'error' ? 5000 : 3000;
    const timer = setTimeout(onDismiss, ms);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const styles =
    toast.type === 'success'
      ? 'bg-emerald-700 text-white'
      : toast.type === 'error'
      ? 'bg-rose-700 text-white'
      : 'bg-slate-800 text-white';

  const Icon =
    toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;

  return (
    <div className="fixed top-16 inset-x-3 max-w-md mx-auto z-50 pointer-events-none">
      <div
        className={`${styles} px-3.5 py-2.5 rounded-xl shadow-xl flex items-start gap-2.5 text-sm font-medium pointer-events-auto`}
      >
        <Icon size={18} className="shrink-0 mt-0.5" />
        <p className="flex-1 leading-snug text-[13px]">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 opacity-80 hover:opacity-100"
          aria-label="Tutup notifikasi"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
