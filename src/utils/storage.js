const KEYS = {
  settings: 'resiprint_settings_v2',
  printers: 'resiprint_saved_printers_v2',
  senders: 'resiprint_senders_v2',
  cropPresets: 'resiprint_crop_presets_v2',
  history: 'resiprint_history_v2',
};

export const DEFAULT_SETTINGS = {
  defaultPrinterId: null,
  defaultPrinterName: '',
  defaultPrinterAddress: '',
  defaultPrinterType: 'auto', // 'spp' | 'ble' | 'auto'
  paperPreset: '100x150',
  customWidthMm: 100,
  customHeightMm: 150,
  gapMm: 3,
  density: 10, // TSPL 0-15
  speed: 4, // TSPL 1-6 (XP-420B max 6 ips)
  direction: 1, // 0 or 1
  threshold: 145,
  autoTrim: false,
  fitMode: 'contain', // 'contain' (no cut, fits inside label) | 'fitWidth'
  soundFeedback: true,
};

export const DEFAULT_SENDERS = [
  {
    id: 'default-store',
    label: 'Toko Utama',
    name: 'Toko Berkah Utama',
    phone: '0812-3456-7890',
    address: 'Jl. Merdeka No. 45, Tangerang',
  },
];

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...safeRead(KEYS.settings, {}) };
}

export function saveSettings(settings) {
  safeWrite(KEYS.settings, settings);
}

export function loadSavedPrinters() {
  return safeRead(KEYS.printers, []);
}

export function saveSavedPrinters(printers) {
  safeWrite(KEYS.printers, printers);
}

export function loadSenders() {
  const list = safeRead(KEYS.senders, null);
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_SENDERS;
}

export function saveSenders(senders) {
  safeWrite(KEYS.senders, senders);
}

export function loadCustomCropPresets() {
  return safeRead(KEYS.cropPresets, []);
}

export function saveCustomCropPresets(presets) {
  safeWrite(KEYS.cropPresets, presets);
}

export function loadHistory() {
  return safeRead(KEYS.history, []);
}

export function addHistoryItem(item) {
  const list = loadHistory();
  const next = [item, ...list].slice(0, 15);
  safeWrite(KEYS.history, next);
  return next;
}

export function clearHistory() {
  safeWrite(KEYS.history, []);
  return [];
}
