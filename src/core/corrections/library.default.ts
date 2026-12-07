import type { IndicatorId } from '../exercises/types';
import type { CorrectionLibraryEntry } from '../../db/types';

export const DEFAULT_CORRECTION_LIBRARY: Record<
  IndicatorId,
  Omit<CorrectionLibraryEntry, 'updatedAt'>
> = {
  RB1: {
    indicatorId: 'RB1',
    exercise: 'rollBack',
    errorDescription:
      'Fleksi tulang belakang tidak terkontrol (jatuh cepat di segmen lumbar, punggung memblok kaku, atau kompensasi momentum).',
    possibleCauses:
      'Aktivasi core belum konsisten saat transisi fleksi lumbar, resistensi pegas terlalu berat/ringan, atau tempo terlalu cepat.',
    verbalCue:
      '"Gulung turun satu ruas tulang belakang demi satu ruas dengan tempo lambat dan terkontrol; tarik pusar lembut ke arah tulang belakang."',
    visualCue:
      'Gunakan cermin/layar tampak samping untuk melihat kelengkungan huruf C yang merata tanpa bagian punggung yang rata atau jatuh tiba-tiba.',
    regressionModification:
      'Kurangi jarak gulung turun (setengah rentang / half roll back), atau gunakan resistensi pegas yang lebih membantu kontrol eksentrik.',
    safetyNote:
      'Hentikan atau kurangi rentang gerakan bila muncul rasa tidak nyaman/nyeri pada punggung bawah; konsultasikan tenaga profesional bila nyeri menetap.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  RB2: {
    indicatorId: 'RB2',
    exercise: 'rollBack',
    errorDescription:
      'Bahu terangkat mendekati telinga atau tampak tegang berlebihan saat memegang Roll Back Bar.',
    possibleCauses:
      'Menarik bar menggunakan otot leher/trapezius atas alih-alih kontrol batang tubuh, atau kecemasan kehilangan keseimbangan.',
    verbalCue:
      '"Turunkan bahu menjauh dari telinga, lembutkan leher, dan biarkan tulang belikat meluncur turun di punggung."',
    visualCue:
      'Perhatikan jarak vertikal antara cuping telinga dan puncak bahu pada layar/cermin agar tetap lebar dari awal hingga akhir repetisi.',
    regressionModification:
      'Rilekskan genggaman bar (tidak meremas kuat), sedikit tekuk siku bila perlu, atau kurangi sudut kemunduran batang tubuh.',
    safetyNote:
      'Hindari menahan napas atau mengunci leher; jaga pernapasan tetap mengalir agar ketegangan bahu berkurang.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  RB3: {
    indicatorId: 'RB3',
    exercise: 'rollBack',
    errorDescription:
      'Panggul bergeser ke depan/samping, terangkat tidak simetris, atau kehilangan kontrol di matras.',
    possibleCauses:
      'Kurangnya kestabilan panggul-core atau dorongan kaki tidak merata pada tiang vertikal Cadillac.',
    verbalCue:
      '"Pertahankan panggul tetap di garis tengah dan tekan berat duduk secara merata pada kedua sisi tulang duduk."',
    visualCue:
      'Amati garis pinggul pada tampak samping/depan agar tidak bergeser maju atau miring ke satu sisi.',
    regressionModification:
      'Tambahkan bantalan tipis di bawah tulang duduk bila fleksor pinggul kaku, atau batasi rentang gerak sebelum panggul mulai bergeser.',
    safetyNote:
      'Pastikan kedua telapak kaki menapak stabil pada tiang Cadillac sebelum memulai tarikan pegas.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  LS1: {
    indicatorId: 'LS1',
    exercise: 'legSprings',
    errorDescription:
      'Panggul mengalami rotasi, kemiringan (tilting), atau pergeseran saat tungkai digerakkan.',
    possibleCauses:
      'Rentang gerak tungkai melebihi kapasitas kontrol core atau salah satu tungkai menarik pegas lebih kuat.',
    verbalCue:
      '"Kunci kestabilan panggul di matras terlebih dahulu sebelum tungkai mulai bergerak; bayangkan dua lampu senter di tulang pinggul menghadap lurus ke langit-langit."',
    visualCue:
      'Gunakan tampilan garis pinggul kiri–kanan pada kamera depan; jaga garis tetap horizontal dan tidak bergeser.',
    regressionModification:
      'Kurangi rentang turun tungkai (hentikan di sudut lebih tinggi) atau tekuk lutut ringan untuk memperpendek tuas beban.',
    safetyNote:
      'Periksa keseimbangan pemasangan kedua strap kaki dan pastikan posisi tubuh berada di tengah matras.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  LS2: {
    indicatorId: 'LS2',
    exercise: 'legSprings',
    errorDescription:
      'Gerakan tungkai kiri dan kanan tidak simetris (perbedaan ketinggian, amplitudo, atau waktu).',
    possibleCauses:
      'Dominasi kekuatan satu sisi tungkai atau perbedaan panjang tarikan/kelenturan antar sisi.',
    verbalCue:
      '"Gerakkan kedua tungkai dengan amplitudo, kecepatan, dan tarikan pegas yang sama besar secara bersamaan."',
    visualCue:
      'Gunakan panduan visual tampak depan untuk menyamakan tinggi kedua pergelangan kaki sepanjang fase turun dan naik.',
    regressionModification:
      'Lakukan tempo lebih lambat dengan jeda singkat di titik tengah untuk menyelaraskan posisi kedua kaki.',
    safetyNote:
      'Pastikan pegas kiri dan kanan memiliki setelan panjang dan kekakuan yang identik sebelum latihan.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  LS3: {
    indicatorId: 'LS3',
    exercise: 'legSprings',
    errorDescription:
      'Peningkatan lengkung punggung bawah (lumbar arching) yang tidak terkontrol saat tungkai turun.',
    possibleCauses:
      'Beban tuas tungkai mengalahkan stabilisasi otot perut bagian dalam dan tulang rusuk terangkat.',
    verbalCue:
      '"Jaga tulang rusuk bagian bawah tetap lembut turun ke matras dan kurangi rentang turun kaki sebelum punggung bawah terangkat."',
    visualCue:
      'Pada tampak samping, jaga celah antara pinggang bawah dan matras tetap konstan tanpa membesar saat kaki menjauh.',
    regressionModification:
      'Perkecil sudut penurunan tungkai (mis. berhenti di 45°–60°), atau posisikan kedua kaki sedikit lebih tinggi ke arah vertikal.',
    safetyNote:
      'Segera hentikan penurunan tungkai jika terasa tarikan berlebih di pinggang bawah.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  SW1: {
    indicatorId: 'SW1',
    exercise: 'swan',
    errorDescription:
      'Ekstensi tulang belakang terpusat tajam di area lumbar (lumbar hinging) atau turun tidak terkontrol.',
    possibleCauses:
      'Mobilitas tulang belakang torakal terbatas atau ekstensi dipaksakan terlalu tinggi dengan dorongan lengan.',
    verbalCue:
      '"Panjangkan tulang belakang ke depan lalu ke atas, distribusikan lengkungan ke punggung atas (dada), bukan menekuk di pinggang."',
    visualCue:
      'Pada tampak samping, periksa bentuk kurva ekstensi yang panjang dan merata dari dada hingga pinggang tanpa sudut tajam di lumbar.',
    regressionModification:
      'Kurangi ketinggian ekstensi (low Swan), aktifkan core ringan untuk menopang pinggang, dan perlambat fase turun.',
    safetyNote:
      'Hindari mendorong tubuh terlalu tinggi bila terasa tekanan tajam di punggung bawah; fokus pada pemanjangan aksial.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  SW2: {
    indicatorId: 'SW2',
    exercise: 'swan',
    errorDescription:
      'Bahu terangkat mendekati telinga atau keselarasan tulang belikat tidak terjaga saat ekstensi.',
    possibleCauses:
      'Mendorong Push-Through Bar dengan ketegangan leher/bahu atas alih-alih stabilisasi skapula.',
    verbalCue:
      '"Geser bahu ke belakang dan ke bawah menjauh dari telinga; panjangkan leher ke arah depan."',
    visualCue:
      'Pantau jarak telinga ke bahu pada kamera samping agar tetap terbuka sepanjang naik dan turun.',
    regressionModification:
      'Kurangi tinggi angkatan dada atau sesuaikan posisi tangan lebih nyaman di bar agar bahu dapat turun.',
    safetyNote:
      'Pastikan sabuk/pegas pengaman Push-Through Bar terpasang benar sesuai protokol studio sebelum menekan bar.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
  SW3: {
    indicatorId: 'SW3',
    exercise: 'swan',
    errorDescription:
      'Kompensasi batang tubuh (dorongan paksa lengan, goyangan lateral, atau hilangnya stabilitas saat kembali).',
    possibleCauses:
      'Kurangnya sinkronisasi napas, aktivasi core, dan kontrol tempo saat melawan tarikan pegas.',
    verbalCue:
      '"Perlambat tempo gerakan, aktifkan core untuk menopang batang tubuh, dan kembalilah ke matras secara bertahap."',
    visualCue:
      'Perhatikan kelancaran garis gerak bahu dan batang tubuh tanpa sentakan mendadak saat memulai maupun menurunkan dada.',
    regressionModification:
      'Kurangi resistensi pegas atau kurangi ketinggian puncak gerakan agar kontrol batang tubuh terjaga penuh.',
    safetyNote:
      'Jaga kontrol Push-Through Bar dengan kedua tangan hingga posisi kembali tenang di matras.',
    reviewStatus: 'Draf - perlu ditinjau instruktur Pilates bersertifikat',
  },
};
