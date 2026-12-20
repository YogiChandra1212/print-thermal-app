import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * Custom native Android Capacitor plugin for Bluetooth Classic (SPP/RFCOMM) thermal printers.
 * On Web/Vercel, Capacitor.isNativePlatform() is false so this safely falls back to Web Bluetooth BLE.
 */
const NativeThermalBT = Capacitor.isNativePlatform()
  ? registerPlugin('ThermalBluetooth')
  : null;

// Common thermal printer BLE service UUIDs (Xprinter XP-420B, ISSC, JDY, Nordic UART, generic)
const KNOWN_BLE_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  '00001101-0000-1000-8000-00805f9b34fb',
];

function uint8ToBase64(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

class BluetoothPrinterManager {
  constructor() {
    // Live session cache so Web Bluetooth NEVER prompts requestDevice() on every print!
    this.bleDevice = null;
    this.bleServer = null;
    this.bleCharacteristic = null;
    this.nativeConnectedAddress = null;
    this.nativeConnectedName = '';
    this.listeners = new Set();
    this.state = {
      status: 'disconnected', // 'disconnected' | 'connecting' | 'connected'
      mode: this.isNativeAndroid() ? 'spp' : 'ble',
      deviceName: '',
      deviceId: '',
      lastError: '',
    };
  }

  isNativeAndroid() {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  }

  isWebBluetoothSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  updateState(partial) {
    this.state = { ...this.state, ...partial };
    for (const fn of this.listeners) fn(this.state);
  }

  getConnectionInfo() {
    return { ...this.state };
  }

  async isCurrentlyConnected() {
    if (this.isNativeAndroid() && NativeThermalBT) {
      try {
        const res = await NativeThermalBT.isConnected();
        return Boolean(res?.connected);
      } catch {
        return false;
      }
    }
    return Boolean(this.bleDevice?.gatt?.connected && this.bleCharacteristic);
  }

  /**
   * List Bluetooth devices ALREADY paired in Android Settings (Native APK only).
   */
  async listPairedDevices() {
    if (!this.isNativeAndroid() || !NativeThermalBT) return [];
    const res = await NativeThermalBT.listPairedDevices();
    return Array.isArray(res?.devices) ? res.devices : [];
  }

  /**
   * Try silent auto-reconnect to the saved default printer without popping up any chooser.
   */
  async tryAutoReconnect(settings) {
    if (!settings?.defaultPrinterAddress && !settings?.defaultPrinterId) {
      return false;
    }

    // 1. Native Android APK (Bluetooth Classic SPP) — true silent permanent reconnect!
    if (this.isNativeAndroid() && NativeThermalBT && settings.defaultPrinterAddress) {
      try {
        this.updateState({ status: 'connecting', lastError: '' });
        await NativeThermalBT.connect({ address: settings.defaultPrinterAddress });
        this.nativeConnectedAddress = settings.defaultPrinterAddress;
        this.nativeConnectedName = settings.defaultPrinterName || settings.defaultPrinterAddress;
        this.updateState({
          status: 'connected',
          mode: 'spp',
          deviceName: this.nativeConnectedName,
          deviceId: this.nativeConnectedAddress,
          lastError: '',
        });
        return true;
      } catch (err) {
        this.updateState({
          status: 'disconnected',
          lastError: err?.message || 'Printer belum menyala atau di luar jangkauan.',
        });
        return false;
      }
    }

    // 2. Web Bluetooth (BLE) — check if already connected in current tab session
    if (this.bleDevice?.gatt?.connected && this.bleCharacteristic) {
      this.updateState({
        status: 'connected',
        mode: 'ble',
        deviceName: this.bleDevice.name || 'Printer BLE',
        deviceId: this.bleDevice.id,
        lastError: '',
      });
      return true;
    }

    // 3. Web Bluetooth getDevices() silent reconnect (supported in Chrome when user previously paired)
    if (this.isWebBluetoothSupported() && typeof navigator.bluetooth.getDevices === 'function') {
      try {
        const devices = await navigator.bluetooth.getDevices();
        const match = devices.find(
          (d) =>
            d.id === settings.defaultPrinterId ||
            (settings.defaultPrinterName && d.name === settings.defaultPrinterName)
        );
        if (match) {
          this.updateState({ status: 'connecting', lastError: '' });
          await this._attachBleDevice(match);
          return true;
        }
      } catch {
        // Browser may require user gesture if getDevices isn't enabled
      }
    }

    return false;
  }

  /**
   * Connect to a specific Native Android SPP device by MAC address.
   */
  async connectNativeDevice(device) {
    if (!this.isNativeAndroid() || !NativeThermalBT) {
      throw new Error('Fitur Bluetooth Classic hanya aktif di aplikasi APK Android.');
    }
    this.updateState({ status: 'connecting', lastError: '' });
    try {
      await NativeThermalBT.connect({ address: device.address });
      this.nativeConnectedAddress = device.address;
      this.nativeConnectedName = device.name || device.address;
      this.updateState({
        status: 'connected',
        mode: 'spp',
        deviceName: this.nativeConnectedName,
        deviceId: this.nativeConnectedAddress,
        lastError: '',
      });
      return {
        id: device.address,
        address: device.address,
        name: this.nativeConnectedName,
        type: 'spp',
      };
    } catch (err) {
      const msg = err?.message || 'Gagal menyambung ke printer. Pastikan printer menyala.';
      this.updateState({ status: 'disconnected', lastError: msg });
      throw new Error(msg);
    }
  }

  /**
   * Pair / choose a printer via Web Bluetooth BLE chooser (called ONLY when user taps Connect/Scan).
   */
  async pickAndConnectBle() {
    if (!this.isWebBluetoothSupported()) {
      throw new Error(
        'Browser ini tidak mendukung Web Bluetooth. Gunakan Google Chrome di Android atau install APK ResiPrint.'
      );
    }
    this.updateState({ status: 'connecting', lastError: '' });
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: KNOWN_BLE_SERVICES,
      });
      await this._attachBleDevice(device);
      return {
        id: device.id,
        address: device.id,
        name: device.name || `Printer BLE (${device.id.slice(0, 6)})`,
        type: 'ble',
      };
    } catch (err) {
      this.updateState({
        status: 'disconnected',
        lastError: err?.name === 'NotFoundError' ? '' : err?.message || 'Gagal koneksi BLE',
      });
      if (err?.name === 'NotFoundError') {
        return null; // User cancelled picker
      }
      throw new Error(
        err?.message?.includes('GATT')
          ? 'Printer tidak merespons sinyal BLE. Kemungkinan XP-420B memakai Bluetooth Classic — install APK ResiPrint untuk konek otomatis.'
          : err?.message || 'Gagal terhubung ke printer.'
      );
    }
  }

  async _attachBleDevice(device) {
    device.addEventListener('gattserverdisconnected', () => {
      this.bleCharacteristic = null;
      this.updateState({ status: 'disconnected' });
    });

    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let foundChar = null;
    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          if (ch.properties.writeWithoutResponse) {
            foundChar = ch;
            break;
          }
        }
        if (foundChar) break;
        for (const ch of chars) {
          if (ch.properties.write) {
            foundChar = ch;
            break;
          }
        }
        if (foundChar) break;
      } catch {
        // Skip restricted service
      }
    }

    if (!foundChar) {
      throw new Error(
        'Printer BLE tersambung, tetapi jalur kirim data tidak ditemukan. Coba gunakan mode APK Android (Bluetooth Classic SPP).'
      );
    }

    this.bleDevice = device;
    this.bleServer = server;
    this.bleCharacteristic = foundChar;
    this.updateState({
      status: 'connected',
      mode: 'ble',
      deviceName: device.name || `Printer (${device.id.slice(0, 6)})`,
      deviceId: device.id,
      lastError: '',
    });
  }

  async disconnect() {
    if (this.isNativeAndroid() && NativeThermalBT) {
      try {
        await NativeThermalBT.disconnect();
      } catch {
        // ignore
      }
      this.nativeConnectedAddress = null;
    }
    if (this.bleDevice?.gatt?.connected) {
      try {
        this.bleDevice.gatt.disconnect();
      } catch {
        // ignore
      }
    }
    this.bleCharacteristic = null;
    this.updateState({ status: 'disconnected', lastError: '' });
  }

  /**
   * Send raw TSPL or ESC/POS Uint8Array bytes to the active printer.
   * Reuses saved connection — ZERO repeated picker popups!
   */
  async sendRawBytes(payload, settings, onProgress) {
    if (!(payload instanceof Uint8Array)) {
      throw new Error('Data cetak tidak valid.');
    }

    // 1. Native Android SPP path (super fast, no tiny MTU bottleneck!)
    if (this.isNativeAndroid() && NativeThermalBT) {
      const connected = await this.isCurrentlyConnected();
      if (!connected) {
        const reconnected = await this.tryAutoReconnect(settings);
        if (!reconnected) {
          throw new Error(
            'Printer belum terhubung. Nyalakan XP-420B lalu pilih printer di menu Pengaturan.'
          );
        }
      }

      const chunkSize = 4096;
      const total = payload.length;
      for (let offset = 0; offset < total; offset += chunkSize) {
        const slice = payload.subarray(offset, Math.min(total, offset + chunkSize));
        await NativeThermalBT.write({ data: uint8ToBase64(slice) });
        if (onProgress) onProgress(Math.min(100, Math.round(((offset + slice.length) / total) * 100)));
      }
      return;
    }

    // 2. Web Bluetooth BLE path (reuses cached live GATT characteristic!)
    if (!this.bleDevice?.gatt?.connected || !this.bleCharacteristic) {
      // Try silent reconnect on existing cached device object first
      if (this.bleDevice) {
        try {
          await this._attachBleDevice(this.bleDevice);
        } catch {
          // fall through
        }
      }
    }

    if (!this.bleDevice?.gatt?.connected || !this.bleCharacteristic) {
      const ok = await this.tryAutoReconnect(settings);
      if (!ok) {
        throw new Error(
          'Printer belum terhubung. Klik tombol status printer di pojok atas atau menu Pengaturan untuk menghubungkan 1×.'
        );
      }
    }

    const ch = this.bleCharacteristic;
    const canNoResp = Boolean(ch.properties.writeWithoutResponse);
    // Larger safe chunk for faster transfer; fallback smoothly if browser rejects size
    let chunkSize = canNoResp ? 180 : 120;
    const delayMs = canNoResp ? 8 : 12;
    const total = payload.length;

    let offset = 0;
    while (offset < total) {
      const end = Math.min(total, offset + chunkSize);
      const chunk = payload.slice(offset, end);
      try {
        if (canNoResp && typeof ch.writeValueWithoutResponse === 'function') {
          await ch.writeValueWithoutResponse(chunk);
        } else {
          await ch.writeValue(chunk);
        }
        offset = end;
        if (onProgress) onProgress(Math.min(100, Math.round((offset / total) * 100)));
        if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      } catch (err) {
        if (chunkSize > 20) {
          // Adaptively shrink MTU chunk size on older BLE chips
          chunkSize = chunkSize > 100 ? 80 : 20;
          continue;
        }
        throw new Error(`Pengiriman terputus: ${err?.message || 'Cek daya/jarak printer'}`);
      }
    }
  }
}

export const bluetoothManager = new BluetoothPrinterManager();

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadRawPrn(payload, filename = 'label-xp420b.prn') {
  downloadBlob(new Blob([payload], { type: 'application/octet-stream' }), filename);
}

export function downloadCanvasPng(canvas, filename = 'label-preview.png') {
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, filename);
  }, 'image/png');
}
