# ResiPrint — Cetak Resi Thermal 100mm (Xprinter XP-420B)

Aplikasi cetak resi & label thermal **gratis tanpa langganan**, dibuat khusus untuk packing toko menggunakan **Xprinter XP-420B** lewat **Bluetooth di HP Android**.

Mendukung 2 mode sekaligus dari **1 codebase**:
1. **Web / PWA (GitHub + Vercel)** — bisa dibuka & di-install langsung dari Google Chrome Android (Web Bluetooth BLE).
2. **APK Android (Capacitor + Bluetooth Classic SPP)** — **rekomendasi utama** untuk keluarga karena:
   - Mendukung **Bluetooth Classic (SPP/RFCOMM)** maupun **BLE** (semua varian XP-420B).
   - **Sekali pilih printer → tersimpan permanen & auto-connect!** Tidak ada popup pilih printer lagi.
   - Bisa **Share langsung PDF/Gambar resi** dari Shopee/Tokopedia/WhatsApp ke ResiPrint.

## Fitur Utama
- **Preset Ukuran J&T 100mm (203 DPI)**: `100×150mm (A6)`, `100×130mm`, `100×125mm`, `100×100mm`, `100×75mm`, `75×100mm`, `100mm Otomatis`, `80mm/58mm` (ESC/POS lama), dan Custom.
- **Engine TSPL2 Native**: polaritas benar (`0` = hitam, `1` = putih), CRLF `\r\n`, kontrol `GAP`, `DENSITY`, `SPEED`, `DIRECTION`, jumlah rangkap, **Tes Cetak TSPL**, dan **Feed 1 Label**.
- **Deteksi & Tulis Ulang Barcode Tajam**: offline (tanpa CDN) menggunakan `BarcodeDetector` + `@zxing/browser` + `jsQR`, lalu digambar ulang persis dengan `bwip-js` lengkap beserta kode huruf/angka di bawahnya (mode **Timpa Posisi Asli** atau **Taruh di Atas**). Tanpa fallback palsu!
- **Dynamic Crop Gambar & PDF**: geser 4 sisi & 4 sudut langsung di layar HP, **Auto-Trim** pinggiran putih, putar 90°, preset crop tersimpan, serta **PDF multi-halaman + Cetak Semua (Batch)**.
- **Text Bebas & Label Alamat**: auto word-wrap, live preview 203 DPI, template pengirim toko tersimpan, badge COD, dan barcode booking tajam.
- **Riwayat Cetak**: simpan 15 cetakan terakhir untuk cetak ulang 1 klik.

## Menjalankan di Lokal
```bash
npm install
npm run dev
```

## Deploy ke Vercel
Push folder `print-thermal-app` ke GitHub, lalu hubungkan ke Vercel:
- Build Command: `npm run build`
- Output Directory: `dist`

## Build APK Android (Bluetooth Classic SPP)
Project sudah dilengkapi project `android/` dengan plugin native `ThermalBluetoothPlugin.java` (RFCOMM/SPP + auto-reconnect + izin Bluetooth Android 12+) dan dukungan Share Intent PDF/gambar.

```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```
Hasil APK ada di:
`android/app/build/outputs/apk/debug/app-debug.apk`
