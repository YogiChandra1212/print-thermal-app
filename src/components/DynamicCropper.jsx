import React, { useRef, useState } from 'react';
import { Crop, RotateCw, Wand2, SlidersHorizontal, BookmarkPlus, X } from 'lucide-react';
import { DEFAULT_CROP_PRESETS } from '../constants/labelPresets';

const MIN_SIZE = 8; // minimum width/height in %

export default function DynamicCropper({
  imageUrl,
  cropBox,
  onChange,
  onRotate,
  onAutoTrim,
  customPresets = [],
  onSavePreset,
  onDeletePreset,
}) {
  const containerRef = useRef(null);
  const dragStateRef = useRef(null);
  const [showSliders, setShowSliders] = useState(false);

  const clampBox = (box) => {
    let { top, bottom, left, right } = box;
    top = Math.max(0, Math.min(100 - MIN_SIZE, top));
    left = Math.max(0, Math.min(100 - MIN_SIZE, left));
    bottom = Math.max(top + MIN_SIZE, Math.min(100, bottom));
    right = Math.max(left + MIN_SIZE, Math.min(100, right));
    return {
      top: Math.round(top * 10) / 10,
      bottom: Math.round(bottom * 10) / 10,
      left: Math.round(left * 10) / 10,
      right: Math.round(right * 10) / 10,
    };
  };

  const startDrag = (mode, e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;

    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      rectW: rect.width,
      rectH: rect.height,
      initial: { ...cropBox },
    };

    const target = e.currentTarget;
    if (target.setPointerCapture) {
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const onPointerMove = (e) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    e.preventDefault();

    const dxPct = ((e.clientX - drag.startX) / drag.rectW) * 100;
    const dyPct = ((e.clientY - drag.startY) / drag.rectH) * 100;
    const init = drag.initial;
    let next = { ...init };

    if (drag.mode === 'move') {
      const boxW = init.right - init.left;
      const boxH = init.bottom - init.top;
      const newLeft = Math.max(0, Math.min(100 - boxW, init.left + dxPct));
      const newTop = Math.max(0, Math.min(100 - boxH, init.top + dyPct));
      next = {
        left: newLeft,
        right: newLeft + boxW,
        top: newTop,
        bottom: newTop + boxH,
      };
    } else {
      if (drag.mode.includes('n')) next.top = Math.min(init.bottom - MIN_SIZE, init.top + dyPct);
      if (drag.mode.includes('s')) next.bottom = Math.max(init.top + MIN_SIZE, init.bottom + dyPct);
      if (drag.mode.includes('w')) next.left = Math.min(init.right - MIN_SIZE, init.left + dxPct);
      if (drag.mode.includes('e')) next.right = Math.max(init.left + MIN_SIZE, init.right + dxPct);
    }

    onChange(clampBox(next));
  };

  const endDrag = () => {
    dragStateRef.current = null;
  };

  const handleSavePresetClick = () => {
    const name = window.prompt('Nama preset crop (mis: J&T Shopee):');
    if (name && name.trim()) {
      onSavePreset?.(name.trim(), cropBox);
    }
  };

  const allPresets = [...DEFAULT_CROP_PRESETS, ...customPresets];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Crop size={15} className="text-teal-700" />
          Potong Area Resi
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAutoTrim}
            className="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-semibold flex items-center gap-1 active:scale-95"
            title="Potong pinggiran putih otomatis"
          >
            <Wand2 size={12} /> Auto
          </button>
          <button
            type="button"
            onClick={onRotate}
            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 active:scale-95"
            title="Putar 90°"
          >
            <RotateCw size={12} /> 90°
          </button>
          <button
            type="button"
            onClick={() => setShowSliders((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 active:scale-95 ${
              showSliders ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
            }`}
            title="Slider halus"
          >
            <SlidersHorizontal size={12} />
          </button>
        </div>
      </div>

      {/* Preset strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {allPresets.map((preset) => {
          const isCustom = Boolean(preset.custom);
          return (
            <div
              key={preset.id}
              className="shrink-0 flex items-center rounded-full bg-slate-100 border border-slate-200 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onChange({ ...preset.box })}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800 active:bg-teal-100"
              >
                {preset.label}
              </button>
              {isCustom && onDeletePreset && (
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  className="pr-1.5 pl-0.5 text-slate-400 hover:text-rose-600"
                  aria-label={`Hapus ${preset.label}`}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
        {onSavePreset && (
          <button
            type="button"
            onClick={handleSavePresetClick}
            className="shrink-0 px-2.5 py-1 rounded-full border border-dashed border-teal-400 text-teal-800 text-[11px] font-semibold flex items-center gap-1"
          >
            <BookmarkPlus size={12} /> Simpan
          </button>
        )}
      </div>

      {/* Interactive draggable crop viewport */}
      <div className="flex justify-center bg-slate-200 rounded-xl p-2 select-none">
        <div
          ref={containerRef}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative inline-block touch-none max-w-full"
        >
          <img
            src={imageUrl}
            alt="Area Crop"
            draggable={false}
            className="block max-h-[340px] max-w-full w-auto h-auto rounded shadow-sm pointer-events-none"
          />

          {/* Shaded outside masks */}
          <div
            className="absolute bg-slate-900/50 pointer-events-none"
            style={{ top: 0, left: 0, right: 0, height: `${cropBox.top}%` }}
          />
          <div
            className="absolute bg-slate-900/50 pointer-events-none"
            style={{ bottom: 0, left: 0, right: 0, height: `${100 - cropBox.bottom}%` }}
          />
          <div
            className="absolute bg-slate-900/50 pointer-events-none"
            style={{
              top: `${cropBox.top}%`,
              bottom: `${100 - cropBox.bottom}%`,
              left: 0,
              width: `${cropBox.left}%`,
            }}
          />
          <div
            className="absolute bg-slate-900/50 pointer-events-none"
            style={{
              top: `${cropBox.top}%`,
              bottom: `${100 - cropBox.bottom}%`,
              right: 0,
              width: `${100 - cropBox.right}%`,
            }}
          />

          {/* Draggable selection box */}
          <div
            onPointerDown={(e) => startDrag('move', e)}
            style={{
              top: `${cropBox.top}%`,
              bottom: `${100 - cropBox.bottom}%`,
              left: `${cropBox.left}%`,
              right: `${100 - cropBox.right}%`,
            }}
            className="absolute border-2 border-teal-400 cursor-move shadow-[0_0_0_1px_rgba(0,0,0,0.3)]"
          >
            {/* Subtle rule-of-thirds guides */}
            <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 opacity-35">
              <div className="border-r border-b border-white" />
              <div className="border-r border-b border-white" />
              <div className="border-b border-white" />
              <div className="border-r border-b border-white" />
              <div className="border-r border-b border-white" />
              <div className="border-b border-white" />
              <div className="border-r border-white" />
              <div className="border-r border-white" />
              <div />
            </div>

            {/* 4 Corner handles (big for fingers!) */}
            {[
              { mode: 'nw', cls: '-top-3 -left-3 cursor-nwse-resize' },
              { mode: 'ne', cls: '-top-3 -right-3 cursor-nesw-resize' },
              { mode: 'sw', cls: '-bottom-3 -left-3 cursor-nesw-resize' },
              { mode: 'se', cls: '-bottom-3 -right-3 cursor-nwse-resize' },
            ].map((h) => (
              <div
                key={h.mode}
                onPointerDown={(e) => startDrag(h.mode, e)}
                className={`absolute w-6 h-6 flex items-center justify-center touch-none ${h.cls}`}
              >
                <div className="w-3.5 h-3.5 rounded-full bg-white border-[2.5px] border-teal-600 shadow" />
              </div>
            ))}

            {/* 4 Edge handles */}
            {[
              { mode: 'n', cls: '-top-2.5 left-1/2 -translate-x-1/2 w-10 h-5 cursor-ns-resize', bar: 'w-7 h-1.5' },
              { mode: 's', cls: '-bottom-2.5 left-1/2 -translate-x-1/2 w-10 h-5 cursor-ns-resize', bar: 'w-7 h-1.5' },
              { mode: 'w', cls: '-left-2.5 top-1/2 -translate-y-1/2 h-10 w-5 cursor-ew-resize', bar: 'h-7 w-1.5' },
              { mode: 'e', cls: '-right-2.5 top-1/2 -translate-y-1/2 h-10 w-5 cursor-ew-resize', bar: 'h-7 w-1.5' },
            ].map((h) => (
              <div
                key={h.mode}
                onPointerDown={(e) => startDrag(h.mode, e)}
                className={`absolute flex items-center justify-center touch-none ${h.cls}`}
              >
                <div className={`${h.bar} rounded-full bg-teal-400 border border-white shadow`} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 text-center">
        Geser sudut/sisi untuk potong bebas, atau geser tengah kotak.
        Area: <b>{Math.round(cropBox.right - cropBox.left)}%</b> × <b>{Math.round(cropBox.bottom - cropBox.top)}%</b>
      </p>

      {/* Fine-tune 4-side sliders */}
      {showSliders && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-slate-100 text-[11px]">
          <label className="space-y-0.5">
            <span className="font-semibold text-slate-600">Atas: {Math.round(cropBox.top)}%</span>
            <input
              type="range"
              min="0"
              max={Math.max(0, Math.floor(cropBox.bottom - MIN_SIZE))}
              value={cropBox.top}
              onChange={(e) => onChange(clampBox({ ...cropBox, top: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="font-semibold text-slate-600">Bawah: {Math.round(100 - cropBox.bottom)}%</span>
            <input
              type="range"
              min={Math.min(100, Math.ceil(cropBox.top + MIN_SIZE))}
              max="100"
              value={cropBox.bottom}
              onChange={(e) => onChange(clampBox({ ...cropBox, bottom: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="font-semibold text-slate-600">Kiri: {Math.round(cropBox.left)}%</span>
            <input
              type="range"
              min="0"
              max={Math.max(0, Math.floor(cropBox.right - MIN_SIZE))}
              value={cropBox.left}
              onChange={(e) => onChange(clampBox({ ...cropBox, left: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="font-semibold text-slate-600">Kanan: {Math.round(100 - cropBox.right)}%</span>
            <input
              type="range"
              min={Math.min(100, Math.ceil(cropBox.left + MIN_SIZE))}
              max="100"
              value={cropBox.right}
              onChange={(e) => onChange(clampBox({ ...cropBox, right: Number(e.target.value) }))}
              className="w-full"
            />
          </label>
        </div>
      )}
    </div>
  );
}
