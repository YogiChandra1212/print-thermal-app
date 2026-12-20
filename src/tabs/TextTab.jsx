import React, { useMemo, useState } from 'react';
import { AlignLeft, AlignCenter, AlignRight, Bold, Square } from 'lucide-react';
import { renderFreeTextLabel } from '../utils/labelRenderer';
import { canvasToDataUrlPng } from '../utils/imageProcessing';
import PrintActionBar from '../components/PrintActionBar';

export default function TextTab({ labelSpec, onPrintCanvas, onDownloadPng, isPrinting, progress }) {
  const [text, setText] = useState('');
  const [fontSize, setFontSize] = useState(40);
  const [isBold, setIsBold] = useState(true);
  const [align, setAlign] = useState('left');
  const [showBorder, setShowBorder] = useState(false);
  const [copies, setCopies] = useState(1);

  const quickNotes = useMemo(
    () => [
      'FRAGILE\nJANGAN DIBANTING',
      'JANGAN DITUMPUK\nMUDAH PECAH',
      'VIDEO UNBOXING WAJIB\nSAAT BUKA PAKET',
      'TERIMA KASIH\nATAS PESANANNYA!',
    ],
    []
  );

  const { canvas: labelCanvas, previewUrl } = useMemo(() => {
    const canvas = renderFreeTextLabel(
      { text, fontSize, isBold, align, showBorder },
      labelSpec
    );
    return { canvas, previewUrl: canvasToDataUrlPng(canvas) };
  }, [text, fontSize, isBold, align, showBorder, labelSpec]);

  const handlePrint = () => {
    if (!text.trim() || !labelCanvas) return;
    onPrintCanvas(labelCanvas, {
      title: `Text: ${text.trim().slice(0, 28)}`,
      copies,
    });
  };

  const handleDownload = () => {
    if (labelCanvas) onDownloadPng(labelCanvas, 'label-text.png');
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-3">
        <div>
          <label className="text-xs font-bold text-slate-700 block mb-1">Isi Teks Bebas</label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ketik catatan, label fragile, atau pesan paket di sini…"
            rows={4}
            className="w-full p-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
          <div className="flex gap-1.5 overflow-x-auto pt-1.5">
            {quickNotes.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setText(preset)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800"
              >
                {preset.split('\n')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Ukuran Huruf: {fontSize}px</span>
            <div className="flex gap-1">
              {[28, 40, 56, 76].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontSize(sz)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    fontSize === sz ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
          <input
            type="range"
            min="20"
            max="110"
            step="2"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="w-full"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
            {[
              { id: 'left', icon: AlignLeft },
              { id: 'center', icon: AlignCenter },
              { id: 'right', icon: AlignRight },
            ].map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setAlign(id)}
                className={`p-2 rounded-lg transition ${
                  align === id ? 'bg-white shadow-sm text-teal-800' : 'text-slate-500'
                }`}
                aria-label={`Rata ${id}`}
              >
                <Icon size={16} />
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setIsBold((v) => !v)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border transition ${
                isBold
                  ? 'bg-teal-50 border-teal-400 text-teal-800'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              <Bold size={14} /> Tebal
            </button>
            <button
              type="button"
              onClick={() => setShowBorder((v) => !v)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border transition ${
                showBorder
                  ? 'bg-teal-50 border-teal-400 text-teal-800'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              <Square size={14} /> Bingkai
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
          <span>Preview Hasil Cetak ({labelSpec.name.split(' (')[0]})</span>
          <span>203 DPI</span>
        </div>
        <div className="bg-slate-200 rounded-xl p-3 flex justify-center">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Preview Teks"
              className="max-h-72 w-auto max-w-full bg-white shadow-md rounded thermal-preview border border-slate-300"
            />
          )}
        </div>
      </div>

      <PrintActionBar
        label="Cetak Teks"
        copies={copies}
        onCopiesChange={setCopies}
        isPrinting={isPrinting}
        progress={progress}
        disabled={!text.trim()}
        onPrint={handlePrint}
        onDownloadPng={handleDownload}
      />
    </div>
  );
}
