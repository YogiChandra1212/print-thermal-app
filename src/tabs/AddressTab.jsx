import React, { useMemo, useState } from 'react';
import { COURIER_OPTIONS } from '../constants/labelPresets';
import { BARCODE_FORMAT_OPTIONS } from '../utils/barcodeEngine';
import { renderAddressLabel } from '../utils/labelRenderer';
import { canvasToDataUrlPng } from '../utils/imageProcessing';
import PrintActionBar from '../components/PrintActionBar';

export default function AddressTab({
  labelSpec,
  senders = [],
  onPrintCanvas,
  onDownloadPng,
  isPrinting,
  progress,
}) {
  const defaultSender = senders[0] || {
    name: 'Toko Berkah Utama',
    phone: '',
    address: '',
  };

  const [form, setForm] = useState({
    kurir: 'J&T EXPRESS',
    kodeBooking: '',
    barcodeFormat: 'code128',
    isCod: false,
    nominalCod: '',
    penerima: '',
    telpPenerima: '',
    alamatPenerima: '',
    senderId: defaultSender.id || 'custom',
    pengirim: defaultSender.name || '',
    telpPengirim: defaultSender.phone || '',
    alamatPengirim: defaultSender.address || '',
    catatan: '',
  });
  const [copies, setCopies] = useState(1);

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleSelectSender = (id) => {
    const picked = senders.find((s) => s.id === id);
    if (picked) {
      update({
        senderId: id,
        pengirim: picked.name,
        telpPengirim: picked.phone || '',
        alamatPengirim: picked.address || '',
      });
    } else {
      update({ senderId: id });
    }
  };

  const { canvas: labelCanvas, previewUrl } = useMemo(() => {
    const canvas = renderAddressLabel(form, labelSpec);
    return { canvas, previewUrl: canvasToDataUrlPng(canvas) };
  }, [form, labelSpec]);

  const canPrint = Boolean(form.penerima.trim() || form.alamatPenerima.trim() || form.kodeBooking.trim());

  const handlePrint = () => {
    if (!canPrint || !labelCanvas) return;
    onPrintCanvas(labelCanvas, {
      title: `Alamat: ${form.penerima || form.kodeBooking || form.kurir}`,
      copies,
    });
  };

  const handleDownload = () => {
    if (labelCanvas) onDownloadPng(labelCanvas, 'label-alamat.png');
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Ekspedisi / Kurir</label>
            <select
              value={form.kurir}
              onChange={(e) => update({ kurir: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-white"
            >
              {COURIER_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">Jenis Barcode</label>
            <select
              value={form.barcodeFormat}
              onChange={(e) => update({ barcodeFormat: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-medium bg-white"
            >
              {BARCODE_FORMAT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label.split(' (')[0]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">
            No. Resi / Kode Booking (otomatis dibuat barcode tajam)
          </label>
          <input
            type="text"
            value={form.kodeBooking}
            onChange={(e) => update({ kodeBooking: e.target.value })}
            placeholder="Contoh: JP1234567890"
            className="w-full p-2.5 border border-slate-300 rounded-xl text-sm font-mono font-bold tracking-wide"
          />
        </div>

        <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 shrink-0">
            <input
              type="checkbox"
              checked={form.isCod}
              onChange={(e) => update({ isCod: e.target.checked })}
              className="w-4 h-4 accent-teal-700"
            />
            Paket COD
          </label>
          {form.isCod && (
            <input
              type="text"
              value={form.nominalCod}
              onChange={(e) => update({ nominalCod: e.target.value })}
              placeholder="Rp 150.000"
              className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
            />
          )}
        </div>

        <div className="border-t border-slate-100 pt-2.5 space-y-2.5">
          <p className="text-[11px] font-extrabold text-teal-800 uppercase tracking-wide">Penerima</p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={form.penerima}
              onChange={(e) => update({ penerima: e.target.value })}
              placeholder="Nama penerima"
              className="w-full p-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
            />
            <input
              type="tel"
              value={form.telpPenerima}
              onChange={(e) => update({ telpPenerima: e.target.value })}
              placeholder="No. HP penerima"
              className="w-full p-2.5 border border-slate-300 rounded-xl text-sm font-mono"
            />
          </div>
          <textarea
            value={form.alamatPenerima}
            onChange={(e) => update({ alamatPenerima: e.target.value })}
            placeholder="Alamat lengkap (Jalan, RT/RW, Kel, Kec, Kota, Kode Pos)"
            rows={3}
            className="w-full p-2.5 border border-slate-300 rounded-xl text-sm"
          />
        </div>

        <div className="border-t border-slate-100 pt-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold text-teal-800 uppercase tracking-wide">Pengirim</p>
            {senders.length > 0 && (
              <select
                value={form.senderId}
                onChange={(e) => handleSelectSender(e.target.value)}
                className="text-[11px] font-semibold border border-teal-200 bg-teal-50 text-teal-800 rounded-lg px-2 py-1"
              >
                {senders.map((s) => (
                  <option key={s.id} value={s.id}>
                    Template: {s.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={form.pengirim}
              onChange={(e) => update({ pengirim: e.target.value })}
              placeholder="Nama toko / pengirim"
              className="w-full p-2 border border-slate-300 rounded-xl text-xs font-semibold"
            />
            <input
              type="tel"
              value={form.telpPengirim}
              onChange={(e) => update({ telpPengirim: e.target.value })}
              placeholder="No. HP pengirim"
              className="w-full p-2 border border-slate-300 rounded-xl text-xs font-mono"
            />
          </div>
          <input
            type="text"
            value={form.alamatPengirim}
            onChange={(e) => update({ alamatPengirim: e.target.value })}
            placeholder="Alamat pengirim"
            className="w-full p-2 border border-slate-300 rounded-xl text-xs"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">Catatan / Isi Paket</label>
          <input
            type="text"
            value={form.catatan}
            onChange={(e) => update({ catatan: e.target.value })}
            placeholder="Opsional: mis. Baju 2 pcs - Jangan dibanting"
            className="w-full p-2.5 border border-slate-300 rounded-xl text-xs"
          />
        </div>
      </div>

      {/* Live Preview */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
          <span>Live Preview Label ({labelSpec.name.split(' (')[0]})</span>
          <span>Barcode Tajam</span>
        </div>
        <div className="bg-slate-200 rounded-xl p-3 flex justify-center">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Preview Label Alamat"
              className="max-h-96 w-auto max-w-full bg-white shadow-md rounded thermal-preview border border-slate-300"
            />
          )}
        </div>
      </div>

      <PrintActionBar
        label="Cetak Label Alamat & Barcode"
        copies={copies}
        onCopiesChange={setCopies}
        isPrinting={isPrinting}
        progress={progress}
        disabled={!canPrint}
        onPrint={handlePrint}
        onDownloadPng={handleDownload}
      />
    </div>
  );
}
