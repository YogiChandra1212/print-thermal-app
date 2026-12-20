export const DOTS_PER_MM_203 = 8; // Xprinter XP-420B: 203 DPI ≈ 8 dots/mm

export const LABEL_PRESETS = [
  {
    id: '100x150',
    name: '100 × 150 mm (Standar J&T / A6)',
    description: 'Ukuran resi resmi J&T Express, Shopee, Tokopedia, TikTok Shop (4×6")',
    protocol: 'tspl',
    widthMm: 100,
    heightMm: 150,
    widthDots: 800,
    heightDots: 1200,
    gapMm: 3,
    recommended: true,
  },
  {
    id: '100x130',
    name: '100 × 130 mm (Resi Ringkas)',
    description: 'Alternatif kertas label thermal 100mm untuk resi tanpa rincian panjang',
    protocol: 'tspl',
    widthMm: 100,
    heightMm: 130,
    widthDots: 800,
    heightDots: 1040,
    gapMm: 3,
  },
  {
    id: '100x125',
    name: '100 × 125 mm (Ekspedisi)',
    description: 'Banyak dipakai di roll resi 100mm untuk J&T / JNE / SiCepat',
    protocol: 'tspl',
    widthMm: 100,
    heightMm: 125,
    widthDots: 800,
    heightDots: 1000,
    gapMm: 3,
  },
  {
    id: '100x100',
    name: '100 × 100 mm (Persegi)',
    description: 'Cocok untuk stiker alamat, fragile, atau resi ringkas J&T',
    protocol: 'tspl',
    widthMm: 100,
    heightMm: 100,
    widthDots: 800,
    heightDots: 800,
    gapMm: 3,
  },
  {
    id: '100x75',
    name: '100 × 75 mm (Setengah A6)',
    description: 'Label pendek untuk catatan paket, barcode barang, atau alamat singkat',
    protocol: 'tspl',
    widthMm: 100,
    heightMm: 75,
    widthDots: 800,
    heightDots: 600,
    gapMm: 3,
  },
  {
    id: '75x100',
    name: '75 × 100 mm (Label Sedang)',
    description: 'Ukuran label 75mm portrait (tetap kompatibel dengan XP-420B)',
    protocol: 'tspl',
    widthMm: 75,
    heightMm: 100,
    widthDots: 600,
    heightDots: 800,
    gapMm: 3,
  },
  {
    id: '100xauto',
    name: '100 mm × Otomatis (Continuous)',
    description: 'Tinggi mengikuti isi/hasil crop (untuk kertas roll tanpa gap)',
    protocol: 'tspl',
    widthMm: 100,
    heightMm: 0,
    widthDots: 800,
    heightDots: 0,
    gapMm: 0,
    autoHeight: true,
  },
  {
    id: '80mm',
    name: '80 mm (Printer Thermal Lama)',
    description: 'Mode ESC/POS untuk printer struk 80mm',
    protocol: 'escpos',
    widthMm: 80,
    heightMm: 0,
    widthDots: 576,
    heightDots: 0,
    gapMm: 0,
    autoHeight: true,
  },
  {
    id: '58mm',
    name: '58 mm (Printer Struk Kecil)',
    description: 'Mode ESC/POS untuk printer thermal mini 58mm',
    protocol: 'escpos',
    widthMm: 58,
    heightMm: 0,
    widthDots: 384,
    heightDots: 0,
    gapMm: 0,
    autoHeight: true,
  },
];

export const DEFAULT_CROP_PRESETS = [
  { id: 'full', label: 'Full', box: { top: 0, bottom: 100, left: 0, right: 100 } },
  { id: 'jnt_a4_top', label: 'Resi Atas', box: { top: 2, bottom: 52, left: 2, right: 98 } },
  { id: 'marketplace', label: 'Potong Pinggir', box: { top: 3, bottom: 97, left: 4, right: 96 } },
  { id: 'label_half', label: 'Setengah Atas', box: { top: 0, bottom: 60, left: 0, right: 100 } },
  { id: 'barcode_focus', label: 'Fokus Label', box: { top: 5, bottom: 75, left: 5, right: 95 } },
];

export const COURIER_OPTIONS = [
  'J&T EXPRESS',
  'J&T CARGO',
  'JNE REG',
  'JNE YES',
  'SPX EXPRESS',
  'SICEPAT',
  'ANTERAJA',
  'POS INDONESIA',
  'NINJA XPRESS',
  'LAINNYA',
];

export const CONTRAST_MODES = [
  { id: 'threshold150', label: 'Super Tajam (Threshold 150)', desc: 'Paling pekat untuk resi & barcode' },
  { id: 'threshold128', label: 'Standar (Threshold 128)', desc: 'Seimbang untuk teks tipis & tebal' },
  { id: 'threshold105', label: 'Lebih Tipis (Threshold 105)', desc: 'Cocok jika hasil cetak terlalu hitam/tebal' },
  { id: 'atkinson', label: 'Atkinson Dithering', desc: 'Detail halus untuk foto/logo' },
  { id: 'floyd', label: 'Floyd-Steinberg', desc: 'Dithering klasik untuk gambar gradasi' },
  { id: 'grayscale', label: 'Grayscale (Otomatis B/W saat cetak)', desc: 'Biarkan abu-abu di preview' },
];

export function getPresetById(id) {
  return LABEL_PRESETS.find((p) => p.id === id) || LABEL_PRESETS[0];
}

export function resolveLabelSpec(settings) {
  if (settings.paperPreset === 'custom') {
    const w = Math.max(25, Math.min(108, Number(settings.customWidthMm) || 100));
    const h = Math.max(10, Math.min(300, Number(settings.customHeightMm) || 150));
    return {
      id: 'custom',
      name: `${w} × ${h} mm (Custom)`,
      protocol: 'tspl',
      widthMm: w,
      heightMm: h,
      widthDots: Math.round((w * DOTS_PER_MM_203) / 8) * 8,
      heightDots: h * DOTS_PER_MM_203,
      gapMm: Number(settings.gapMm ?? 3),
      autoHeight: false,
    };
  }

  const preset = getPresetById(settings.paperPreset);
  return {
    ...preset,
    gapMm: preset.autoHeight && preset.protocol === 'tspl' ? 0 : Number(settings.gapMm ?? preset.gapMm),
  };
}
