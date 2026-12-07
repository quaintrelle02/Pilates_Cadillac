import type { ExerciseMetadata, ExerciseType, IndicatorDefinition, IndicatorId } from './types';

export const EXERCISES: Record<ExerciseType, ExerciseMetadata> = {
  rollBack: {
    id: 'rollBack',
    nameId: 'Roll Back',
    nameEn: 'Roll Back',
    focusId: 'Artikulasi tulang belakang, kontrol batang tubuh, dan stabilitas panggul.',
    focusEn: 'Spinal articulation, trunk control, and pelvic stability.',
    primaryCameraView: 'side',
    recommendedCameraNotesId:
      'Kamera utama tampak samping sejajar tinggi pinggul (opsional sudut depan untuk mengecek simetri bahu). Pastikan rangka Cadillac tidak menutupi bahu dan pinggul.',
    defaultProtocol: {
      springSetting: '2 pegas sedang (Roll Back Bar) pada kait atas',
      startPosition:
        'Duduk tegak di atas matras Cadillac, lutut sedikit fleksi, telapak kaki menapak tiang vertikal, tangan menggenggam Roll Back Bar selebar bahu.',
      cameraView: 'side',
      cameraDistanceNote: '2,5 – 3,0 meter dari garis tengah matras sehingga seluruh tubuh tampak.',
      cameraAngleNote: 'Tegak lurus bidang sagital (90° tampak samping), tinggi lensa setara panggul.',
      instructionText:
        'Tarik napas persiapan. Hembuskan napas, mulai gulung tulang belakang ke belakang satu ruas demi ruas dengan kontrol hingga mendekati matras, lalu kembali duduk tegak.',
      repetitionsPlanned: 3,
    },
    indicators: [
      {
        id: 'RB1',
        exercise: 'rollBack',
        nameId: 'Kontrol Tulang Belakang',
        nameEn: 'Spinal Control',
        descriptionId: 'Fleksi tulang belakang tidak terkontrol atau kompensasi berlebihan.',
        descriptionEn: 'Uncontrolled spinal flexion or excessive compensation.',
        parameterGroup: 'spinalControl',
        rubric: {
          0: 'Artikulasi tulang belakang berurutan, tempo terkontrol dari awal hingga kembali tegak.',
          1: 'Penyimpangan kecil/sementara (mis. bagian lumbar turun agak cepat di akhir fase), kontrol masih terjaga.',
          2: 'Fleksi tidak terkontrol / jatuh mendadak, punggung kaku memblok, atau kompensasi nyata.',
        },
        rubricEn: {
          0: 'Sequential spinal articulation with controlled tempo throughout.',
          1: 'Minor/temporary deviation (e.g., slight drop in lumbar phase), control maintained.',
          2: 'Uncontrolled flexion/drop, rigid block movement, or clear compensation.',
        },
      },
      {
        id: 'RB2',
        exercise: 'rollBack',
        nameId: 'Posisi Bahu',
        nameEn: 'Shoulder Position',
        descriptionId: 'Bahu terangkat mendekati telinga atau tampak tegang berlebihan.',
        descriptionEn: 'Elevated shoulders or excessive upper trapezius tension.',
        parameterGroup: 'shoulderAlignment',
        rubric: {
          0: 'Bahu rileks, stabil turun menjauh dari telinga sepanjang gerakan.',
          1: 'Bahu sedikit terangkat sementara saat beban pegas meningkat, namun dapat kembali rileks.',
          2: 'Bahu terangkat jelas dan menetap sepanjang repetisi atau menarik bar dengan leher/bahu.',
        },
        rubricEn: {
          0: 'Shoulders relaxed and depressed away from ears throughout.',
          1: 'Mild temporary shoulder elevation under peak tension, recovers.',
          2: 'Clear persistent shoulder elevation or neck/shoulder pulling.',
        },
      },
      {
        id: 'RB3',
        exercise: 'rollBack',
        nameId: 'Stabilitas Panggul',
        nameEn: 'Pelvic Stability',
        descriptionId: 'Panggul bergeser, miring, atau kehilangan kontrol selama gerakan.',
        descriptionEn: 'Pelvic shifting, tilting, or loss of control during movement.',
        parameterGroup: 'pelvicStability',
        rubric: {
          0: 'Panggul stabil di garis tengah; hanya melakukan posterior tilt terkontrol sesuai artikulasi.',
          1: 'Pergeseran atau goyangan panggul ringan/sesaat tanpa hilangnya keseimbangan.',
          2: 'Panggul bergeser nyata ke depan/samping, terangkat tak simetris, atau kehilangan kontrol.',
        },
        rubricEn: {
          0: 'Pelvis centered and stable with controlled posterior tilt only.',
          1: 'Minor/brief pelvic shift or wobble without loss of balance.',
          2: 'Marked pelvic shift/asymmetry or loss of pelvic control.',
        },
      },
    ],
  },
  legSprings: {
    id: 'legSprings',
    nameId: 'Leg Springs',
    nameEn: 'Leg Springs',
    focusId: 'Stabilitas panggul, kontrol simetri tungkai bawah, dan stabilisasi core.',
    focusEn: 'Pelvic stability, lower-limb control, and core stabilization.',
    primaryCameraView: 'front',
    recommendedCameraNotesId:
      'Gunakan tampak depan/kaki-ke-kepala (elevasi ringan) untuk menilai simetri kedua tungkai & kemiringan panggul, atau tampak samping untuk menilai lengkung lumbar.',
    defaultProtocol: {
      springSetting: '2 pegas tungkai sedang (Leg Springs) pada kait tengah-atas',
      startPosition:
        'Berbaring telentang di matras Cadillac dengan panggul netral, kedua kaki terpasang pada strap, tangan memegang tiang samping/tepi matras.',
      cameraView: 'front',
      cameraDistanceNote: '2,5 – 3,0 meter menghadap ujung kaki atau samping matras.',
      cameraAngleNote: 'Tampak depan sejajar garis tengah tubuh (atau 90° samping untuk fokus lumbar).',
      instructionText:
        'Jaga tulang rusuk dan panggul tetap stabil di matras. Turunkan kedua tungkai secara terkontrol melawan resistensi pegas lalu kembali ke posisi awal tanpa membusungkan punggung bawah.',
      repetitionsPlanned: 3,
    },
    indicators: [
      {
        id: 'LS1',
        exercise: 'legSprings',
        nameId: 'Stabilitas Panggul',
        nameEn: 'Pelvic Stability',
        descriptionId: 'Rotasi, kemiringan, atau pergeseran panggul yang tidak diinginkan.',
        descriptionEn: 'Unwanted pelvic rotation, tilt, or shifting.',
        parameterGroup: 'pelvicStability',
        rubric: {
          0: 'Panggul tetap netral dan diam di matras sepanjang gerakan tungkai.',
          1: 'Sedikit goyangan/rotasi panggul sesaat saat titik terendah gerakan tungkai.',
          2: 'Rotasi, miring, atau pergeseran panggul berulang dan jelas mengganggu keselarasan.',
        },
        rubricEn: {
          0: 'Pelvis stays neutral and anchored throughout leg movement.',
          1: 'Mild brief pelvic wobble/rotation at peak leg load.',
          2: 'Clear repeated pelvic rotation, tilt, or shifting.',
        },
      },
      {
        id: 'LS2',
        exercise: 'legSprings',
        nameId: 'Simetri Tungkai',
        nameEn: 'Leg Symmetry',
        descriptionId: 'Perbedaan rentang gerak, lintasan, atau waktu antara tungkai kanan dan kiri.',
        descriptionEn: 'Asymmetry in range, trajectory, or timing between left and right legs.',
        parameterGroup: 'movementSymmetry',
        rubric: {
          0: 'Kedua tungkai bergerak sinkron dengan amplitudo dan lintasan yang sejajar.',
          1: 'Perbedaan kecil tinggi atau kecepatan antara tungkai kiri dan kanan yang masih terkoreksi.',
          2: 'Ketidaksimetrisan jelas dan konsisten (satu kaki tertinggal, miring, atau beda rentang besar).',
        },
        rubricEn: {
          0: 'Both legs move symmetrically in amplitude and timing.',
          1: 'Slight transient difference in height or timing between sides.',
          2: 'Consistent clear asymmetry in range, trajectory, or timing.',
        },
      },
      {
        id: 'LS3',
        exercise: 'legSprings',
        nameId: 'Kontrol Lumbar',
        nameEn: 'Lumbar Control',
        descriptionId: 'Peningkatan lengkung punggung bawah (arching) yang tidak terkontrol.',
        descriptionEn: 'Uncontrolled increase in lower back arch.',
        parameterGroup: 'spinalControl',
        rubric: {
          0: 'Punggung bawah dan tulang rusuk terjaga stabil tanpa penekanan atau arching berlebih.',
          1: 'Lengkung lumbar sedikit bertambah sesaat ketika tungkai turun paling rendah.',
          2: 'Punggung bawah melengkung nyata terangkat dari matras dan kehilangan stabilisasi core.',
        },
        rubricEn: {
          0: 'Lumbar spine and ribcage remain stabilized without excessive arching.',
          1: 'Slight temporary increase in lumbar arch at bottom of leg lowering.',
          2: 'Marked lumbar hyperextension off the mat with loss of core control.',
        },
      },
    ],
  },
  swan: {
    id: 'swan',
    nameId: 'Swan',
    nameEn: 'Swan',
    focusId: 'Ekstensi tulang belakang merata, posisi bahu, dan kontrol batang tubuh.',
    focusEn: 'Balanced spinal extension, shoulder position, and trunk control.',
    primaryCameraView: 'side',
    recommendedCameraNotesId:
      'Kamera utama tampak samping sejajar matras untuk melihat distribusi ekstensi torakal vs lumbar serta tinggi bahu.',
    defaultProtocol: {
      springSetting: '1–2 pegas Push-Through Bar dari bawah atau tanpa bar (modifikasi terstandar)',
      startPosition:
        'Berbaring tengkurap di matras Cadillac, dahi sejajar matras, lengan memanjang memegang Push-Through Bar, kaki selebar pinggul dengan aktivasi ringan core.',
      cameraView: 'side',
      cameraDistanceNote: '2,5 – 3,0 meter tampak samping penuh dari kepala hingga ujung kaki.',
      cameraAngleNote: 'Tegak lurus matras (90° tampak samping), tinggi lensa setara permukaan matras.',
      instructionText:
        'Panjangkan tulang belakang ke depan dan atas secara bertahap dimulai dari bagian atas dada (thoracic), jaga bahu turun menjauh dari telinga, lalu turunkan kembali perlahan.',
      repetitionsPlanned: 3,
    },
    indicators: [
      {
        id: 'SW1',
        exercise: 'swan',
        nameId: 'Kontrol Ekstensi Tulang Belakang',
        nameEn: 'Spinal Extension Control',
        descriptionId: 'Ekstensi terpusat di area lumbar (hinging) atau gerakan tidak terkontrol.',
        descriptionEn: 'Extension concentrated in lumbar spine or uncontrolled movement.',
        parameterGroup: 'spinalControl',
        rubric: {
          0: 'Ekstensi terdistribusi halus dari torakal hingga lumbar tanpa menekuk tajam di pinggang.',
          1: 'Ekstensi sedikit berpusat di lumbar pada puncak gerakan, namun tempo masih terkendali.',
          2: 'Menekuk tajam di punggung bawah (lumbar hinging) atau jatuh cepat saat turun.',
        },
        rubricEn: {
          0: 'Smooth thoracic-to-lumbar extension without sharp lumbar hinging.',
          1: 'Mild lumbar concentration near peak extension, tempo controlled.',
          2: 'Marked lumbar hinging or uncontrolled drop on return.',
        },
      },
      {
        id: 'SW2',
        exercise: 'swan',
        nameId: 'Posisi Bahu',
        nameEn: 'Shoulder Position',
        descriptionId: 'Bahu terangkat ke telinga atau keselarasan bahu tidak terjaga.',
        descriptionEn: 'Elevated shoulders or poor scapular alignment.',
        parameterGroup: 'shoulderAlignment',
        rubric: {
          0: 'Bahu terdepresi dan melebar stabil, leher memanjang netral.',
          1: 'Bahu sedikit terangkat sementara di puncak ekstensi, cepat kembali turun.',
          2: 'Bahu terangkat jelas ke arah telinga atau protraksi/collapse selama ekstensi.',
        },
        rubricEn: {
          0: 'Shoulders depressed and wide with neutral elongated neck.',
          1: 'Mild brief shoulder elevation at peak extension.',
          2: 'Persistent shoulder elevation or scapular collapse.',
        },
      },
      {
        id: 'SW3',
        exercise: 'swan',
        nameId: 'Kontrol Batang Tubuh',
        nameEn: 'Trunk Control',
        descriptionId: 'Kompensasi batang tubuh, goyangan, atau hilangnya stabilitas saat naik/turun.',
        descriptionEn: 'Trunk compensation, wobble, or loss of stability during ascent/descent.',
        parameterGroup: 'movementControl',
        rubric: {
          0: 'Batang tubuh bergerak mulus, stabil di bidang gerak, dan dukungan core terjaga.',
          1: 'Sedikit goyangan tempo atau kompensasi ringan lengan saat transisi turun.',
          2: 'Kompensasi nyata (mendorong paksa dengan lengan, goyangan lateral, atau hilang stabilitas).',
        },
        rubricEn: {
          0: 'Smooth, stable trunk control with consistent core engagement.',
          1: 'Mild tempo wobble or minor arm compensation during descent.',
          2: 'Clear trunk compensation, lateral sway, or loss of stability.',
        },
      },
    ],
  },
};

export const EXERCISE_ORDER: ExerciseType[] = ['rollBack', 'legSprings', 'swan'];

export function getExerciseIndicators(exercise: ExerciseType): IndicatorDefinition[] {
  return EXERCISES[exercise].indicators;
}

export function getIndicatorById(indicatorId: IndicatorId): IndicatorDefinition {
  for (const exercise of EXERCISE_ORDER) {
    const found = EXERCISES[exercise].indicators.find((item) => item.id === indicatorId);
    if (found) return found;
  }
  throw new Error(`Indikator tidak dikenal: ${indicatorId}`);
}
