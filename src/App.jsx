import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Type, MapPin, Image as ImageIcon, FileText, History, Settings } from 'lucide-react';
import Header from './components/Header';
import BottomNav from './components/BottomNav';
import Toast from './components/Toast';
import TextTab from './tabs/TextTab';
import AddressTab from './tabs/AddressTab';
import MediaTab from './tabs/MediaTab';
import HistoryTab from './tabs/HistoryTab';
import SettingsTab from './tabs/SettingsTab';
import { resolveLabelSpec } from './constants/labelPresets';
import {
  loadSettings,
  saveSettings,
  loadSenders,
  saveSenders,
  loadCustomCropPresets,
  saveCustomCropPresets,
  loadHistory,
  addHistoryItem,
  clearHistory,
} from './utils/storage';
import { createThumbnail, canvasToDataUrlPng, dataUrlToCanvas } from './utils/imageProcessing';
import {
  canvasToTsplPayload,
  buildTsplTestLabel,
  buildTsplFeedCommand,
} from './printers/tsplEncoder';
import { canvasToEscPosPayload, buildEscPosTestLabel } from './printers/escposEncoder';
import { bluetoothManager, downloadCanvasPng } from './printers/bluetoothManager';

const TAB_META = {
  text: { title: 'Text Bebas', icon: Type },
  alamat: { title: 'Alamat & Resi', icon: MapPin },
  image: { title: 'Cetak Gambar', icon: ImageIcon },
  pdf: { title: 'Cetak PDF Resi', icon: FileText },
  history: { title: 'Riwayat Cetak', icon: History },
  settings: { title: 'Pengaturan Printer', icon: Settings },
};

export default function App() {
  const [activeTab, setActiveTab] = useState('pdf');
  const [settings, setSettings] = useState(() => loadSettings());
  const [senders, setSenders] = useState(() => loadSenders());
  const [customCropPresets, setCustomCropPresets] = useState(() => loadCustomCropPresets());
  const [history, setHistory] = useState(() => loadHistory());

  const [btState, setBtState] = useState(() => bluetoothManager.getConnectionInfo());
  const [pairedDevices, setPairedDevices] = useState([]);
  const [isLoadingPaired, setIsLoadingPaired] = useState(false);

  const [isPrinting, setIsPrinting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [toast, setToast] = useState(null);
  const [incomingFile, setIncomingFile] = useState(null);

  const labelSpec = useMemo(() => resolveLabelSpec(settings), [settings]);

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  // Subscribe to Bluetooth manager state changes
  useEffect(() => {
    return bluetoothManager.subscribe(setBtState);
  }, []);

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Listen for Android Share Intent files injected by MainActivity
  useEffect(() => {
    const handler = (event) => {
      const detail = event?.detail;
      if (!detail?.base64) return;
      try {
        const binary = atob(detail.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const mime = detail.mimeType || 'application/pdf';
        const fileName = detail.fileName || (mime.includes('pdf') ? 'resi-share.pdf' : 'resi-share.png');
        const file = new File([bytes], fileName, { type: mime });
        setIncomingFile(file);
        setActiveTab(mime.includes('pdf') ? 'pdf' : 'image');
        notify(`File "${fileName}" siap dicetak!`, 'success');
      } catch (err) {
        notify(`Gagal membaca file share: ${err.message}`, 'error');
      }
    };
    window.addEventListener('resiprint:shared-file', handler);
    return () => window.removeEventListener('resiprint:shared-file', handler);
  }, [notify]);

  const refreshPairedDevices = useCallback(async () => {
    if (!bluetoothManager.isNativeAndroid()) return;
    setIsLoadingPaired(true);
    try {
      const list = await bluetoothManager.listPairedDevices();
      setPairedDevices(list);
    } catch (err) {
      notify(err.message || 'Gagal membaca daftar Bluetooth ter-pair.', 'error');
    } finally {
      setIsLoadingPaired(false);
    }
  }, [notify]);

  // On mount: attempt silent auto-reconnect to saved default printer!
  useEffect(() => {
    if (bluetoothManager.isNativeAndroid()) {
      refreshPairedDevices();
    }
    if (settings.defaultPrinterAddress || settings.defaultPrinterId) {
      bluetoothManager.tryAutoReconnect(settings);
    }
    // Only run once on startup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSaveSenders = useCallback((next) => {
    setSenders(next);
    saveSenders(next);
    notify('Template pengirim disimpan.', 'success');
  }, [notify]);

  const handleSaveCropPreset = useCallback((label, box) => {
    setCustomCropPresets((prev) => {
      const next = [...prev, { id: `custom-${Date.now()}`, label, box: { ...box }, custom: true }];
      saveCustomCropPresets(next);
      return next;
    });
    notify(`Preset crop "${label}" disimpan.`, 'success');
  }, [notify]);

  const handleDeleteCropPreset = useCallback((id) => {
    setCustomCropPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveCustomCropPresets(next);
      return next;
    });
  }, []);

  const handleConnectNative = async (device) => {
    try {
      const info = await bluetoothManager.connectNativeDevice(device);
      updateSettings({
        defaultPrinterId: info.id,
        defaultPrinterAddress: info.address,
        defaultPrinterName: info.name,
        defaultPrinterType: 'spp',
      });
      notify(`Terhubung & disimpan: ${info.name}`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleConnectBle = async () => {
    try {
      const info = await bluetoothManager.pickAndConnectBle();
      if (!info) return;
      updateSettings({
        defaultPrinterId: info.id,
        defaultPrinterAddress: info.address,
        defaultPrinterName: info.name,
        defaultPrinterType: 'ble',
      });
      notify(`Terhubung: ${info.name} (tidak perlu pilih ulang selama tab aktif)`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleQuickConnect = async () => {
    if (btState.status === 'connected') {
      setActiveTab('settings');
      return;
    }
    if (bluetoothManager.isNativeAndroid()) {
      if (settings.defaultPrinterAddress) {
        const ok = await bluetoothManager.tryAutoReconnect(settings);
        if (ok) {
          notify(`Terhubung ke ${settings.defaultPrinterName || 'Printer'}`, 'success');
          return;
        }
      }
      setActiveTab('settings');
      refreshPairedDevices();
      return;
    }
    await handleConnectBle();
  };

  const handleDisconnect = async () => {
    await bluetoothManager.disconnect();
    notify('Koneksi printer diputus.', 'info');
  };

  const encodeCanvasForPrinter = useCallback(
    (canvas, copies = 1) => {
      if (labelSpec.protocol === 'escpos') {
        return canvasToEscPosPayload(canvas, { copies, threshold: settings.threshold || 145 });
      }
      return canvasToTsplPayload(canvas, {
        widthMm: labelSpec.widthMm,
        heightMm: labelSpec.heightMm,
        gapMm: labelSpec.gapMm,
        density: settings.density,
        speed: settings.speed,
        direction: settings.direction,
        copies,
        threshold: settings.threshold || 145,
      });
    },
    [labelSpec, settings]
  );

  const handlePrintCanvas = useCallback(
    async (canvas, meta = {}) => {
      const copies = meta.copies || 1;
      setIsPrinting(true);
      setProgress(0);
      try {
        const payload = encodeCanvasForPrinter(canvas, copies);
        await bluetoothManager.sendRawBytes(payload, settings, (pct) => setProgress(pct));

        // Save crisp history entry (PNG capped to keep localStorage lightweight)
        try {
          const thumb = createThumbnail(canvas, 160);
          const storedUrl = canvas.width <= 800 && canvas.height <= 1400 ? canvasToDataUrlPng(canvas) : thumb;
          const nextHistory = addHistoryItem({
            id: `hist-${Date.now()}`,
            title: meta.title || 'Label Thermal',
            paperLabel: labelSpec.name.split(' (')[0],
            copies,
            timestamp: Date.now(),
            thumb,
            dataUrl: storedUrl,
          });
          setHistory(nextHistory);
        } catch {
          // ignore localStorage quota errors
        }

        notify(`Berhasil mencetak ${copies > 1 ? `${copies}× ` : ''}${meta.title || 'label'}!`, 'success');
      } catch (err) {
        notify(err.message || 'Gagal mencetak. Cek daya printer.', 'error');
      } finally {
        setIsPrinting(false);
        setProgress(0);
      }
    },
    [encodeCanvasForPrinter, labelSpec, notify, settings]
  );

  const handleBatchPrintCanvases = useCallback(
    async (jobs, copies = 1) => {
      if (!jobs.length) return;
      setIsPrinting(true);
      setProgress(0);
      let printed = 0;
      try {
        for (let i = 0; i < jobs.length; i++) {
          const job = jobs[i];
          const payload = encodeCanvasForPrinter(job.canvas, copies);
          await bluetoothManager.sendRawBytes(payload, settings, (pct) => {
            const overall = Math.round(((i + pct / 100) / jobs.length) * 100);
            setProgress(overall);
          });
          printed++;
        }
        notify(`Berhasil mencetak semua ${printed} halaman!`, 'success');
      } catch (err) {
        notify(`Berhenti di halaman ${printed + 1}: ${err.message}`, 'error');
      } finally {
        setIsPrinting(false);
        setProgress(0);
      }
    },
    [encodeCanvasForPrinter, notify, settings]
  );

  const handleReprint = async (item) => {
    try {
      const canvas = await dataUrlToCanvas(item.dataUrl || item.thumb);
      await handlePrintCanvas(canvas, { title: `Ulang: ${item.title}`, copies: item.copies || 1 });
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleTestPrint = async () => {
    setIsPrinting(true);
    setProgress(20);
    try {
      const payload =
        labelSpec.protocol === 'escpos'
          ? buildEscPosTestLabel()
          : buildTsplTestLabel({
              widthMm: labelSpec.widthMm,
              heightMm: labelSpec.heightMm || 75,
              gapMm: labelSpec.gapMm,
              density: settings.density,
              speed: settings.speed,
              direction: settings.direction,
              printerName: settings.defaultPrinterName || btState.deviceName || 'Xprinter XP-420B',
            });
      await bluetoothManager.sendRawBytes(payload, settings, setProgress);
      notify('Tes cetak dikirim! Cek hasil label keluar.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setIsPrinting(false);
      setProgress(0);
    }
  };

  const handleFeedPaper = async () => {
    if (labelSpec.protocol === 'escpos') return;
    setIsPrinting(true);
    try {
      const cmd = buildTsplFeedCommand(labelSpec.gapMm, labelSpec.widthMm, labelSpec.heightMm || 150);
      await bluetoothManager.sendRawBytes(cmd, settings);
      notify('Kertas dimajukan 1 label.', 'info');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownloadPng = useCallback(
    (canvas, name) => {
      downloadCanvasPng(canvas, name);
      notify('Preview PNG disimpan.', 'info');
    },
    [notify]
  );

  const meta = TAB_META[activeTab] || TAB_META.pdf;

  return (
    <div className="flex flex-col h-full max-w-md mx-auto bg-slate-100 shadow-xl overflow-hidden relative">
      <Header
        title={meta.title}
        icon={meta.icon}
        btState={btState}
        paperLabel={labelSpec.name.split(' (')[0]}
        onQuickConnect={handleQuickConnect}
        onOpenSettings={() => {
          setActiveTab('settings');
          if (bluetoothManager.isNativeAndroid()) refreshPairedDevices();
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <main className="flex-1 overflow-y-auto p-3.5 pb-6">
        {activeTab === 'text' && (
          <TextTab
            labelSpec={labelSpec}
            onPrintCanvas={handlePrintCanvas}
            onDownloadPng={handleDownloadPng}
            isPrinting={isPrinting}
            progress={progress}
          />
        )}

        {activeTab === 'alamat' && (
          <AddressTab
            labelSpec={labelSpec}
            senders={senders}
            onPrintCanvas={handlePrintCanvas}
            onDownloadPng={handleDownloadPng}
            isPrinting={isPrinting}
            progress={progress}
          />
        )}

        {activeTab === 'image' && (
          <MediaTab
            key="tab-image"
            kind="image"
            labelSpec={labelSpec}
            defaultAutoTrim={settings.autoTrim}
            customCropPresets={customCropPresets}
            onSaveCropPreset={handleSaveCropPreset}
            onDeleteCropPreset={handleDeleteCropPreset}
            onPrintCanvas={handlePrintCanvas}
            onBatchPrintCanvases={handleBatchPrintCanvases}
            onDownloadPng={handleDownloadPng}
            isPrinting={isPrinting}
            progress={progress}
            notify={notify}
            incomingFile={incomingFile?.type?.startsWith('image/') ? incomingFile : null}
            onConsumeIncomingFile={() => setIncomingFile(null)}
          />
        )}

        {activeTab === 'pdf' && (
          <MediaTab
            key="tab-pdf"
            kind="pdf"
            labelSpec={labelSpec}
            defaultAutoTrim={settings.autoTrim}
            customCropPresets={customCropPresets}
            onSaveCropPreset={handleSaveCropPreset}
            onDeleteCropPreset={handleDeleteCropPreset}
            onPrintCanvas={handlePrintCanvas}
            onBatchPrintCanvases={handleBatchPrintCanvases}
            onDownloadPng={handleDownloadPng}
            isPrinting={isPrinting}
            progress={progress}
            notify={notify}
            incomingFile={incomingFile && !incomingFile.type?.startsWith('image/') ? incomingFile : null}
            onConsumeIncomingFile={() => setIncomingFile(null)}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            items={history}
            onReprint={handleReprint}
            onClear={() => {
              setHistory(clearHistory());
              notify('Riwayat dibersihkan.', 'info');
            }}
            isPrinting={isPrinting}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={settings}
            onUpdateSettings={updateSettings}
            btState={btState}
            senders={senders}
            onSaveSenders={handleSaveSenders}
            onTestPrint={handleTestPrint}
            onFeedPaper={handleFeedPaper}
            onRefreshPaired={refreshPairedDevices}
            pairedDevices={pairedDevices}
            isLoadingPaired={isLoadingPaired}
            onConnectNative={handleConnectNative}
            onConnectBle={handleConnectBle}
            onDisconnect={handleDisconnect}
            isPrinting={isPrinting}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
}
