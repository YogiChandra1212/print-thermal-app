import React from 'react';
import { Bluetooth, BluetoothConnected, Loader2, Settings } from 'lucide-react';

export default function Header({ title, icon: Icon, btState, paperLabel, onQuickConnect, onOpenSettings }) {
  const isConnected = btState.status === 'connected';
  const isConnecting = btState.status === 'connecting';

  return (
    <header className="bg-teal-800 text-white safe-top shadow-md shrink-0 z-20">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && <Icon size={20} className="shrink-0 text-teal-200" />}
          <div className="min-w-0">
            <h1 className="font-bold text-base leading-tight truncate">{title}</h1>
            <p className="text-[10px] text-teal-200 truncate">{paperLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onQuickConnect}
            className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition active:scale-95 border ${
              isConnected
                ? 'bg-emerald-500/20 border-emerald-300/60 text-emerald-50'
                : isConnecting
                ? 'bg-amber-500/25 border-amber-300/60 text-amber-50'
                : 'bg-rose-500/25 border-rose-300/60 text-rose-50'
            }`}
            title={isConnected ? 'Printer terhubung' : 'Klik untuk menghubungkan printer'}
          >
            {isConnecting ? (
              <Loader2 size={13} className="animate-spin" />
            ) : isConnected ? (
              <BluetoothConnected size={13} />
            ) : (
              <Bluetooth size={13} />
            )}
            <span className="max-w-[92px] truncate">
              {isConnecting
                ? 'Menyambung'
                : isConnected
                ? btState.deviceName || 'Terhubung'
                : 'Hubungkan'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-2 rounded-full hover:bg-teal-700 active:bg-teal-900 transition"
            aria-label="Pengaturan Printer"
          >
            <Settings size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
