import { Card } from '../../components/ui/Card';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';

const REFERENCES = [
  'de Oliveira et al., "Biomechanical analysis of the trunk and pelvis during Pilates method exercises: systematic review," Fisioterapia e Pesquisa, 22(4):443-455, 2015.',
  'Li et al., "Effects of Pilates on Body Posture: A Systematic Review," Arch Rehabil Res Clin Transl, 6(3):100345, 2024.',
  'Kim et al., "Effect of Forward and Backward Arm Extension Movement of Pilates Exercise Using Cadillac Instrument on Trunk Muscle Activity," Korean J Sports Med, 36(4):197-206, 2018.',
  'Lee et al., "Effect of mat Pilates exercise on postural alignment and body composition of middle-aged women," J Phys Ther Sci, 28(6):1691-1695, 2016.',
  'Park et al., "Clinical effectiveness of a Pilates treatment for forward head posture," J Phys Ther Sci, 28(7):2009-2013, 2016.',
  'Studio Pilates International, "Cadillac Manual," 2012.',
  'Pilates Association Australia, "Scope of Practice: Pilates Practitioner," Dec. 2023.',
  'Stieglitz, "Pilates Cadillac for chronic low back pain: A pilot study," STTI 43rd Biennial Convention, 2015.',
];

const LIMITATIONS = [
  'Penelitian menggunakan desain pre-test / post-test tanpa kelompok kontrol, sehingga perubahan skor belum dapat dipastikan disebabkan sepenuhnya oleh instruksi koreksi (efek belajar/pengulangan atau kelelahan dapat berperan).',
  'Kategori tingkat kesalahan (0: tidak ada, 1–2: rendah, 3–4: sedang, 5–6: tinggi) adalah klasifikasi operasional yang diusulkan, bukan batas klinis tervalidasi.',
  'Uji Wilcoxon signed-rank mengasumsikan distribusi selisih berpasangan relatif simetris; bila asimetri kuat terdeteksi, gunakan alternatif Uji Tanda (Sign Test).',
  'Akurasi pose estimation 2D dari satu kamera terbatas oleh sudut kamera, oklusi rangka/strap/pegas Cadillac, pakaian, serta pencahayaan; skor otomatis hanya berfungsi sebagai saran yang wajib ditinjau penilai manusia.',
  'Ambang deteksi default (thresholds.default.json) adalah nilai awal dan belum divalidasi secara klinis — perlu dikalibrasi bersama instruktur Pilates bersertifikat.',
];

export function AboutPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tentang & Metodologi Penelitian</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Kelompok 9 — TB-47-02 • Movement Correction in Pilates Cadillac Exercises
        </p>
      </div>

      <Card title="Ringkasan Metodologi">
        <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <p>
            Aplikasi ini mendukung evaluasi kuantitatif kualitas gerakan pada tiga latihan Pilates
            Cadillac (<strong>Roll Back</strong>, <strong>Leg Springs</strong>, dan{' '}
            <strong>Swan</strong>) dengan desain berpasangan sebelum dan sesudah instruksi koreksi
            (PRE vs POST). Penilaian harus spesifik per gerakan karena tuntutan biomekanika
            tiap latihan berbeda.
          </p>
          <p>
            Keselarasan postur dinilai melalui sudut segmen tubuh dan metrik objektif berbasis
            analisis video, dengan fokus pada lima parameter inti: keselarasan bahu, stabilitas
            panggul, kontrol tulang belakang, simetri gerakan, serta kelancaran kontrol gerakan.
          </p>
        </div>
      </Card>

      <Card title="Definisi Rubrik & Skor Kesalahan">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-800">
            <h3 className="font-semibold">Skor per Indikator (0–2)</h3>
            <ul className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-400">
              <li>
                <strong>0 = Tidak ada kesalahan:</strong> sesuai kriteria teknik, postur & kontrol
                baik.
              </li>
              <li>
                <strong>1 = Kesalahan ringan:</strong> penyimpangan kecil/sementara, kontrol masih
                terjaga.
              </li>
              <li>
                <strong>2 = Kesalahan jelas:</strong> penyimpangan nyata, berulang, atau hilangnya
                kontrol & keselarasan.
              </li>
            </ul>
          </div>
          <div className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-800">
            <h3 className="font-semibold">Total Skor Gerakan (S_total = 0–6) & ΔS</h3>
            <ul className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-400">
              <li>
                <strong>0</strong>: Tidak ditemukan kesalahan • <strong>1–2</strong>: Rendah •{' '}
                <strong>3–4</strong>: Sedang • <strong>5–6</strong>: Tinggi (klasifikasi
                operasional).
              </li>
              <li>
                <strong>ΔS = S_pre − S_post</strong>: ΔS &gt; 0 menandakan perbaikan (skor kesalahan
                menurun).
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {EXERCISE_ORDER.map((ex) => (
            <div key={ex} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <h3 className="font-semibold">{EXERCISES[ex].nameId}</h3>
              <p className="mt-1 text-xs text-slate-500">{EXERCISES[ex].focusId}</p>
              <ul className="mt-2.5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                {EXERCISES[ex].indicators.map((ind) => (
                  <li key={ind.id}>
                    <strong>{ind.id}</strong>: {ind.nameId}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Keterbatasan Penelitian & Sistem">
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-300">
          {LIMITATIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>

      <Card title="Daftar Pustaka">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-300">
          {REFERENCES.map((ref) => (
            <li key={ref}>{ref}</li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
