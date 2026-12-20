import React, { useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Printer,
  Trash2,
  Plus,
  Smartphone,
  Info,
  ArrowUpFromLine,
} from 'lucide-react';
import { LABEL_PRESETS } from '../constants/labelPresets';
import { bluetoothManager } from '../printers/bluetoothManager';

export default function SettingsTab({
  settings,
  onUpdateSettings,
  btState,
  senders,
  onSaveSenders,
  onTestPrint,
  onFeedPaper,
  onRefreshPaired,
  pairedDevices,
  isLoadingPaired,
  onConnectNative,
  onConnectBle,
  onDisconnect,
  isPrinting,
}) {
  const isNative = bluetoothManager.isNativeAndroid();
  const [newSender, setNewSender] = useState({ label: '', name: '', phone: '', address: '' });
  const [showAddSender, setShowAddSender] = useState(false);

  const handleAddSender = () => {
    if (!newSender.name.trim()) return;
    const next = [
      ...senders,
      {
        id: `sender-${Date.now()}`,
        label: newSender.label.trim() || newSender.name.trim(),
        name: newSender.name.trim(),
        phone: newSender.phone.trim(),
        address: newSender.address.trim(),
      },
    ];
    onSaveSenders(next);
    setNewSender({ label: '', name: '', phone: '', address: '' });
    setShowAddSender(false);
  };

  const handleDeleteSender = (id) => {
    if (senders.length <= 1) return;
    onSaveSenders(senders.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-3">
      {/* Bluetooth Connection Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            {btState.status === 'connected' ? (
              <BluetoothConnected size={18} className="text-emerald-600" />
            ) : (
              <Bluetooth size={18} className="text-teal-700" />
            )}
            Koneksi Bluetooth Printer
          </h2>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            {isNative ? 'APK Android (SPP)' : 'Web Chrome (BLE)'}
          </span>
        </div>

        {/* Active / Saved printer card */}
        <div
          className={`rounded-xl p-3 border flex items-center justify-between gap-2 ${
            btState.status === 'connected'
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase text-slate-500">Printer Default Tersimpan</p>
            <p className="text-sm font-bold text-slate-900 truncate">
              {settings.defaultPrinterName || 'Belum ada printer dipilih'}
            </p>
            {settings.defaultPrinterAddress && (
              <p className="text-[10px] font-mono text-slate-500 truncate">
                {settings.defaultPrinterAddress}
              </p>
            )}
          </div>
          {btState.status === 'connected' ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 shrink-0"
            >
              Putus
            </button>
          ) : (
            <span className="text-[11px] font-bold text-rose-600 shrink-0">Terputus</span>
          )}
        </div>

        {/* Native Android SPP paired list */}
        {isNative ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">
                Perangkat Bluetooth Ter-pair di HP
              </span>
              <button
                type="button"
                onClick={onRefreshPaired}
                disabled={isLoadingPaired}
                className="text-xs font-bold text-teal-700 flex items-center gap-1"
              >
                {isLoadingPaired ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                Muat Ulang
              </button>
            </div>

            {pairedDevices.length === 0 ? (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-1">
                <p className="font-bold">Belum ada printer yang terlihat.</p>
                <p>
                  Buka <b>Pengaturan Bluetooth HP Android</b> → nyalakan <b>Xprinter XP-420B</b> →
                  pasangkan/pair (PIN biasa <code>0000</code> atau <code>1234</code>), lalu kembali ke
                  sini dan tekan <b>Muat Ulang</b>.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {pairedDevices.map((dev) => {
                  const isSaved = settings.defaultPrinterAddress === dev.address;
                  const isLive = btState.status === 'connected' && btState.deviceId === dev.address;
                  return (
                    <button
                      key={dev.address}
                      type="button"
                      onClick={() => onConnectNative(dev)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition active:scale-[0.99] ${
                        isLive
                          ? 'bg-emerald-50 border-emerald-400'
                          : isSaved
                          ? 'bg-teal-50 border-teal-300'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">
                          {dev.name || 'Printer Bluetooth'}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">{dev.address}</p>
                      </div>
                      <span className="text-[11px] font-bold text-teal-700 shrink-0 flex items-center gap-1">
                        {isLive ? (
                          <>
                            <CheckCircle2 size={14} className="text-emerald-600" /> Aktif
                          </>
                        ) : (
                          'Sambung & Simpan'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onConnectBle}
              disabled={btState.status === 'connecting'}
              className="w-full py-3 rounded-xl bg-teal-800 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
            >
              {btState.status === 'connecting' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Bluetooth size={16} />
              )}
              {btState.status === 'connected'
                ? 'Ganti Printer Bluetooth (BLE)'
                : 'Pilih & Hubungkan Printer (1× Sesi)'}
            </button>

            <div className="flex items-start gap-2 bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-2.5 text-[11px]">
              <Smartphone size={15} className="shrink-0 mt-0.5 text-sky-700" />
              <div className="leading-relaxed">
                <b>Tips Anti Pilih Printer Berulang:</b> Di mode Web ini koneksi disimpan selama tab
                terbuka. Untuk <b>Bluetooth Classic Xprinter XP-420B</b> & auto-connect permanen
                setiap buka aplikasi, gunakan file <b>APK Android ResiPrint</b>.
              </div>
            </div>
          </div>
        )}

        {/* Quick test & feed actions */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={isPrinting}
            onClick={onTestPrint}
            className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Printer size={14} /> Tes Cetak TSPL
          </button>
          <button
            type="button"
            disabled={isPrinting}
            onClick={onFeedPaper}
            className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <ArrowUpFromLine size={14} /> Feed 1 Label
          </button>
        </div>
      </div>

      {/* Paper Size Presets (J&T 100mm focus) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-slate-800">Ukuran Kertas Resi (203 DPI)</h2>

        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">
            Pilih Ukuran Label (Rekomendasi J&T: 100 × 150 mm)
          </label>
          <select
            value={settings.paperPreset}
            onChange={(e) => {
              const id = e.target.value;
              const preset = LABEL_PRESETS.find((p) => p.id === id);
              onUpdateSettings({
                paperPreset: id,
                ...(preset && typeof preset.gapMm === 'number' ? { gapMm: preset.gapMm } : {}),
              });
            }}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-white"
          >
            {LABEL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="custom">Ukuran Custom (mm)</option>
          </select>
          <p className="text-[11px] text-slate-500 mt-1 flex items-start gap-1">
            <Info size={12} className="shrink-0 mt-0.5 text-teal-700" />
            {settings.paperPreset === 'custom'
              ? 'Atur lebar (maks 108mm untuk XP-420B) dan tinggi stiker sesuai roll Anda.'
              : LABEL_PRESETS.find((p) => p.id === settings.paperPreset)?.description}
          </p>
        </div>

        {settings.paperPreset === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-slate-600">
              Lebar (mm)
              <input
                type="number"
                min="25"
                max="108"
                value={settings.customWidthMm}
                onChange={(e) => onUpdateSettings({ customWidthMm: Number(e.target.value) })}
                className="w-full mt-1 p-2 border border-slate-300 rounded-lg text-xs font-bold"
              />
            </label>
            <label className="text-[11px] font-semibold text-slate-600">
              Tinggi (mm)
              <input
                type="number"
                min="15"
                max="300"
                value={settings.customHeightMm}
                onChange={(e) => onUpdateSettings({ customHeightMm: Number(e.target.value) })}
                className="w-full mt-1 p-2 border border-slate-300 rounded-lg text-xs font-bold"
              />
            </label>
          </div>
        )}

        {/* TSPL Tuning */}
        <div className="border-t border-slate-100 pt-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <label className="font-semibold text-slate-600">
              Jarak Gap Stiker (mm)
              <input
                type="number"
                min="0"
                max="10"
                step="0.5"
                value={settings.gapMm}
                onChange={(e) => onUpdateSettings({ gapMm: Number(e.target.value) })}
                className="w-full mt-1 p-2 border border-slate-300 rounded-lg text-xs font-bold"
              />
            </label>
            <label className="font-semibold text-slate-600">
              Arah Cetak (Direction)
              <select
                value={settings.direction}
                onChange={(e) => onUpdateSettings({ direction: Number(e.target.value) })}
                className="w-full mt-1 p-2 border border-slate-300 rounded-lg text-xs font-bold bg-white"
              >
                <option value={1}>Normal (1)</option>
                <option value={0}>Terbalik 180° (0)</option>
              </select>
            </label>
          </div>

          <label className="block text-[11px] font-semibold text-slate-600">
            Kepekatan Panas (Density): <b>{settings.density}</b> / 15
            <input
              type="range"
              min="1"
              max="15"
              value={settings.density}
              onChange={(e) => onUpdateSettings({ density: Number(e.target.value) })}
              className="w-full mt-1"
            />
          </label>

          <label className="block text-[11px] font-semibold text-slate-600">
            Kecepatan Cetak (Speed): <b>{settings.speed}</b> ips (rekomendasi 3–4 agar barcode tajam)
            <input
              type="range"
              min="1"
              max="6"
              value={settings.speed}
              onChange={(e) => onUpdateSettings({ speed: Number(e.target.value) })}
              className="w-full mt-1"
            />
          </label>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={Boolean(settings.autoTrim)}
              onChange={(e) => onUpdateSettings({ autoTrim: e.target.checked })}
              className="w-4 h-4 accent-teal-700"
            />
            Otomatis potong pinggiran putih saat buka gambar/PDF
          </label>
        </div>
      </div>

      {/* Saved Sender Templates */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">Template Pengirim Toko</h2>
          <button
            type="button"
            onClick={() => setShowAddSender((v) => !v)}
            className="text-xs font-bold text-teal-700 flex items-center gap-1"
          >
            <Plus size={14} /> Tambah
          </button>
        </div>

        <div className="space-y-1.5">
          {senders.map((s) => (
            <div
              key={s.id}
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-2"
            >
              <div className="min-w-0 text-xs">
                <p className="font-bold text-slate-800">
                  {s.label} — {s.name}
                </p>
                {s.phone && <p className="text-slate-600 font-mono text-[11px]">{s.phone}</p>}
                {s.address && <p className="text-slate-500 text-[11px]">{s.address}</p>}
              </div>
              {senders.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteSender(s.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                  aria-label="Hapus pengirim"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>

        {showAddSender && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              placeholder="Nama template (mis: Toko Cabang 2)"
              value={newSender.label}
              onChange={(e) => setNewSender({ ...newSender, label: e.target.value })}
              className="w-full p-2 border border-slate-300 rounded-lg text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Nama pengirim / toko"
                value={newSender.name}
                onChange={(e) => setNewSender({ ...newSender, name: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg text-xs"
              />
              <input
                type="tel"
                placeholder="No. HP"
                value={newSender.phone}
                onChange={(e) => setNewSender({ ...newSender, phone: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <input
              type="text"
              placeholder="Alamat pengirim"
              value={newSender.address}
              onChange={(e) => setNewSender({ ...newSender, address: e.target.value })}
              className="w-full p-2 border border-slate-300 rounded-lg text-xs"
            />
            <button
              type="button"
              onClick={handleAddSender}
              className="w-full py-2 rounded-lg bg-teal-800 text-white text-xs font-bold"
            >
              Simpan Template
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
