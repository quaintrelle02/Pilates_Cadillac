# Aplikasi Web Monitoring & Koreksi Gerakan Pilates Cadillac

**Kelompok 9 — TB-47-02**  
Judul Penelitian: *"Movement Correction in Pilates Cadillac Exercises: Analysis of Postural Errors and Corrective Techniques"*

---

## Ringkasan Arsitektur

Aplikasi web ini dirancang **100% client-side** (tanpa backend wajib) menggunakan **React 18 + Vite + TypeScript (`strict`) + Tailwind CSS**, **MediaPipe Tasks Vision (`PoseLandmarker`)**, **Dexie (IndexedDB)**, **Recharts**, dan **jsPDF**. Seluruh pemrosesan video berjalan lokal di browser pengguna demi menjaga privasi.

### Struktur Folder
- `src/app/` — Routing (`HashRouter`), `Layout` responsif bernuansa *soft pink*, putih & hijau pastel dengan ornamen lotus/botani Pilates wellness, *dark mode*, dan pengalih bahasa (`ID` / `EN`).
- `src/core/exercises/` — Metadata 3 gerakan (*Roll Back*, *Leg Springs*, *Swan*), 9 indikator (`RB1`–`SW3`), konfigurasi ambang JSON terpisah ([thresholds.default.json](src/core/exercises/thresholds.default.json)), segmentasi repetisi (`segmentation.ts`), dan evaluator saran skor (`evaluator.ts`).
- `src/core/pose/` — Loader MediaPipe `PoseLandmarker` (`loader.ts`), indeks & overlay skeleton (`landmarks.ts`), *One Euro Filter* & *EMA smoothing* (`smoothing.ts`), serta pemroses frame video offline (`videoAnalyzer.ts`).
- `src/core/metrics/` — Fungsi murni metrik biomekanika ternormalisasi (`biomechanics.ts`) dan kalibrasi baseline + sudut kamera (`calibration.ts`).
- `src/core/scoring/` — Agregasi repetisi (`median`/`mode`/`max`), `S_total` (0–6), kategori operasional, `ΔS = S_pre - S_post`, dan kesepakatan antar-penilai.
- `src/core/stats/` — Modul statistik nonparametrik mandiri: kuartil linear (`descriptive.ts`), Wilcoxon Signed-Rank exact DP & normal approximation (`wilcoxon.ts`), Uji Tanda (`signTest.ts`), koreksi Holm (`holm.ts`), `rankBiserialCorrelation` (`effectSize.ts`), serta Spearman & weighted Cohen's kappa (`exploratory.ts`).
- `src/core/corrections/` — Basis pengetahuan teknik koreksi spesifik 9 indikator (`library.default.ts`).
- `src/db/` — Skema Dexie (`schema.ts`), lapisan repository terpisah dari UI (`repositories.ts`), dan seed data contoh sintetis 10 peserta (`seed.ts`).
- `src/features/` — Modul halaman: `dashboard`, `participants`, `sessions`, `analysis`, `scoring`, `corrections`, `statistics`, `live`, `reports`, `settings`, dan `about`.

---

## Asumsi Desain

1. **Routing & Deployment**: Menggunakan `HashRouter` sehingga dapat dijalankan lokal maupun di-host statis tanpa aturan *URL rewrite*.
2. **Privasi Peserta**: Hanya menyimpan kode anonim (mis. `P01`). Peserta tanpa status `consent = true` tidak diizinkan dibuatkan sesi maupun direkam.
3. **Saran Sistem vs Penilai**: Hasil pose estimation bersifat *saran skor* dengan nilai kepercayaan (*confidence*). Skor final ditetapkan penilai manusia di halaman **Penilaian**.
4. **Aset MediaPipe (Online CDN & Opsi Self-Host Offline)**: Secara default `loader.ts` mengecek aset lokal terlebih dahulu (`/wasm/` dan `/models/pose_landmarker_{lite|full}.task` di folder `public/`). Jika tidak tersedia, otomatis memuat WASM & model resmi dari CDN Google MediaPipe (`cdn.jsdelivr.net` & `storage.googleapis.com`).
5. **Klasifikasi & Ambang**: Kategori skor `S_total` (`0`, `1–2`, `3–4`, `5–6`) dan nilai di `thresholds.default.json` merupakan *klasifikasi operasional / default awal* yang belum divalidasi klinis.

---

## Cara Menjalankan

```bash
npm install
npm run dev
```

Perintah pengujian & build:

```bash
npm run test       # Unit test Vitest (statistik, skor, metrik & segmentasi)
npm run lint       # ESLint
npm run build      # TypeScript check (tsc -b) + Vite production build
```

Untuk menjalankan uji E2E Playwright (opsional, memerlukan instalasi `@playwright/test` dan browser Chromium):

```bash
npx playwright test
```

---

## Cara Mengubah Ambang Deteksi

1. Buka halaman **Pengaturan → Ambang Deteksi Kesalahan**, ubah `Ambang Ringan (1)`, `Ambang Jelas (2)`, atau `% Repetisi Berulang`, lalu klik **Simpan**.
2. Atau klik **Kalibrasi dari Data** untuk menghitung persentil ke-50 dan ke-85 dari hasil analisis video lokal yang sudah ada.
3. Atau sunting langsung `src/core/exercises/thresholds.default.json` dan klik **Kembalikan Default**.

---

## Cara Menambah Gerakan Baru (Plug-in Exercise)

1. Tambahkan ID gerakan & indikator baru pada tipe `ExerciseType` dan `IndicatorId` di `src/core/exercises/types.ts`.
2. Daftarkan metadata, protokol baku, dan rubrik `0/1/2` pada `EXERCISES` di `src/core/exercises/metadata.ts`.
3. Tambahkan entri ambang default pada `src/core/exercises/thresholds.default.json`.
4. Tambahkan fungsi ekstraksi metrik indikator di `EXERCISE_METRIC_EXTRACTORS` (`src/core/exercises/evaluator.ts`) dan entri koreksi di `src/core/corrections/library.default.ts`.

---

## Batasan yang Diketahui & Rencana Pengembangan

- **Desain Non-Kontrol**: Penelitian pre-test/post-test tanpa kelompok kontrol sehingga perbaikan skor belum dapat diklaim sebagai efek kausal murni dari koreksi.
- **Keterbatasan Pose 2D**: Kamera tunggal rentan oklusi rangka/strap/pegas Cadillac dan sensitif terhadap sudut pengambilan gambar.
- **Rencana Pengembangan**: Penambahan Web Worker / OffscreenCanvas terpisah untuk inferensi live FPS tinggi pada perangkat rendah, dukungan dual-camera sync (tampak samping + depan serentak), serta integrasi backend opsional di atas lapisan `src/db/repositories.ts`.
