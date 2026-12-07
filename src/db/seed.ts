import { EXERCISES } from '../core/exercises/metadata';
import type { ErrorScore, ExerciseType, ExperienceLevel, IndicatorId } from '../core/exercises/types';
import { db } from './schema';
import type {
  AnalysisResult,
  CorrectionIntervention,
  Participant,
  Rater,
  RaterScore,
  Session,
} from './types';

interface SeedParticipantRow {
  code: string;
  level: ExperienceLevel;
  months: number;
  age: number;
  scores: Record<
    ExerciseType,
    {
      pre: [ErrorScore, ErrorScore, ErrorScore];
      post: [ErrorScore, ErrorScore, ErrorScore];
      skipPost?: boolean;
    }
  >;
}

/**
 * Data contoh sintetis (10 peserta fiktif) untuk demonstrasi dashboard,
 * matriks kelengkapan, penilaian, dan modul statistik nonparametrik.
 * Angka BUKAN data klinis nyata.
 */
const SYNTHETIC_PARTICIPANTS: SeedParticipantRow[] = [
  {
    code: 'P01',
    level: 'pemula',
    months: 2,
    age: 23,
    scores: {
      rollBack: { pre: [2, 2, 1], post: [1, 0, 0] },
      legSprings: { pre: [2, 1, 2], post: [1, 0, 1] },
      swan: { pre: [2, 1, 2], post: [1, 1, 0] },
    },
  },
  {
    code: 'P02',
    level: 'pemula',
    months: 3,
    age: 26,
    scores: {
      rollBack: { pre: [1, 2, 1], post: [0, 1, 0] },
      legSprings: { pre: [1, 2, 1], post: [0, 1, 0] },
      swan: { pre: [2, 2, 1], post: [1, 0, 1] },
    },
  },
  {
    code: 'P03',
    level: 'menengah',
    months: 8,
    age: 29,
    scores: {
      rollBack: { pre: [1, 1, 1], post: [0, 0, 1] },
      legSprings: { pre: [2, 1, 1], post: [1, 0, 0] },
      swan: { pre: [1, 2, 1], post: [0, 1, 0] },
    },
  },
  {
    code: 'P04',
    level: 'pemula',
    months: 1,
    age: 21,
    scores: {
      rollBack: { pre: [2, 2, 2], post: [1, 1, 1] },
      legSprings: { pre: [2, 2, 2], post: [1, 1, 1] },
      swan: { pre: [2, 2, 2], post: [1, 1, 1] },
    },
  },
  {
    code: 'P05',
    level: 'menengah',
    months: 10,
    age: 31,
    scores: {
      rollBack: { pre: [1, 1, 0], post: [0, 0, 0] },
      legSprings: { pre: [1, 1, 1], post: [1, 0, 0] },
      swan: { pre: [1, 1, 1], post: [1, 1, 1] },
    },
  },
  {
    code: 'P06',
    level: 'mahir',
    months: 24,
    age: 28,
    scores: {
      rollBack: { pre: [0, 1, 0], post: [0, 0, 0] },
      legSprings: { pre: [1, 0, 1], post: [0, 0, 0] },
      swan: { pre: [1, 1, 0], post: [0, 0, 0] },
    },
  },
  {
    code: 'P07',
    level: 'pemula',
    months: 4,
    age: 25,
    scores: {
      rollBack: { pre: [2, 1, 1], post: [1, 0, 1] },
      legSprings: { pre: [1, 2, 2], post: [0, 1, 1] },
      swan: { pre: [2, 1, 1], post: [1, 0, 1] },
    },
  },
  {
    code: 'P08',
    level: 'menengah',
    months: 12,
    age: 34,
    scores: {
      rollBack: { pre: [1, 2, 1], post: [1, 1, 0] },
      legSprings: { pre: [2, 1, 1], post: [1, 1, 1] },
      swan: { pre: [1, 1, 2], post: [0, 1, 1] },
    },
  },
  {
    code: 'P09',
    level: 'menengah',
    months: 7,
    age: 27,
    scores: {
      rollBack: { pre: [1, 1, 2], post: [0, 1, 1] },
      legSprings: { pre: [1, 1, 2], post: [1, 0, 1] },
      swan: { pre: [2, 1, 1], post: [1, 1, 0] },
    },
  },
  {
    code: 'P10',
    level: 'pemula',
    months: 2,
    age: 22,
    scores: {
      rollBack: { pre: [2, 1, 2], post: [1, 0, 1] },
      legSprings: { pre: [2, 2, 1], post: [1, 1, 0] },
      // Sengaja belum memiliki sesi POST Swan agar fitur peringatan kelengkapan data terlihat
      swan: { pre: [2, 2, 1], post: [1, 1, 0], skipPost: true },
    },
  },
];

export async function seedDemoData(): Promise<{
  participantsCount: number;
  sessionsCount: number;
}> {
  const existing = await db.participants.count();
  if (existing > 0) {
    throw new Error(
      'Database sudah berisi data. Hapus data terlebih dahulu jika ingin memuat ulang data contoh.',
    );
  }

  const now = Date.now();
  const rater1: Rater = {
    id: 'rater_utama',
    code: 'R1',
    name: 'Penilai Utama (Contoh)',
    createdAt: new Date(now).toISOString(),
  };
  const rater2: Rater = {
    id: 'rater_kedua',
    code: 'R2',
    name: 'Penilai Pendamping (Contoh)',
    createdAt: new Date(now).toISOString(),
  };

  const participants: Participant[] = [];
  const sessions: Session[] = [];
  const analysisResults: AnalysisResult[] = [];
  const raterScores: RaterScore[] = [];
  const interventions: CorrectionIntervention[] = [];

  SYNTHETIC_PARTICIPANTS.forEach((row, pIdx) => {
    const participantId = `prt_seed_${row.code.toLowerCase()}`;
    const createdAt = new Date(now - (20 - pIdx) * 86400000).toISOString();

    participants.push({
      id: participantId,
      code: row.code,
      experienceLevel: row.level,
      experienceMonths: row.months,
      age: row.age,
      notes: 'Data contoh sintetis untuk demo aplikasi.',
      consent: true,
      createdAt,
    });

    (['rollBack', 'legSprings', 'swan'] as ExerciseType[]).forEach((exercise, eIdx) => {
      const meta = EXERCISES[exercise];
      const indicatorIds = meta.indicators.map((ind) => ind.id);
      const entry = row.scores[exercise];

      const preSessionId = `ses_seed_${row.code.toLowerCase()}_${exercise}_pre`;
      sessions.push({
        id: preSessionId,
        participantId,
        exercise,
        condition: 'PRE',
        repetitionsPlanned: meta.defaultProtocol.repetitionsPlanned,
        springSetting: meta.defaultProtocol.springSetting,
        startPosition: meta.defaultProtocol.startPosition,
        cameraView: meta.defaultProtocol.cameraView,
        cameraDistanceNote: meta.defaultProtocol.cameraDistanceNote,
        cameraAngleNote: meta.defaultProtocol.cameraAngleNote,
        instructionText: meta.defaultProtocol.instructionText,
        createdAt: new Date(now - (15 - pIdx) * 86400000 + eIdx * 1800000).toISOString(),
        source: 'upload',
      });

      const preMap: Partial<Record<IndicatorId, ErrorScore>> = {};
      const preSuggested: AnalysisResult['suggestedScores'] = {};
      indicatorIds.forEach((indId, idx) => {
        const sc = entry.pre[idx];
        preMap[indId] = sc;
        preSuggested[indId] = {
          score: sc,
          confidence: 0.86,
          evidence:
            sc > 0
              ? [
                  {
                    frameIndex: 42 + idx * 15,
                    timestampMs: 1750 + idx * 600,
                    repetitionIndex: 2,
                    metricName: `metric_${indId}`,
                    metricValue: sc === 2 ? 0.34 : 0.19,
                    thresholdExceeded: sc === 2 ? 0.25 : 0.12,
                    messageId: `Saran sistem sintetis untuk ${indId} (skor ${sc}).`,
                  },
                ]
              : [],
        };
      });

      analysisResults.push({
        id: `anl_seed_${row.code.toLowerCase()}_${exercise}_pre`,
        sessionId: preSessionId,
        fps: 24,
        repetitions: [
          { index: 1, startMs: 400, endMs: 3200, metrics: { romDeg: 44 } },
          { index: 2, startMs: 3600, endMs: 6500, metrics: { romDeg: 46 } },
          { index: 3, startMs: 6900, endMs: 9700, metrics: { romDeg: 43 } },
        ],
        suggestedScores: preSuggested,
        createdAt,
      });

      raterScores.push({
        id: `scr_seed_${row.code.toLowerCase()}_${exercise}_pre_r1`,
        sessionId: preSessionId,
        raterId: rater1.id,
        indicatorScores: preMap,
        notes: 'Penilaian awal (PRE) — data contoh sintetis.',
        finalizedAt: createdAt,
      });

      const errorsFound = indicatorIds.filter((indId) => (preMap[indId] ?? 0) >= 1);
      if (errorsFound.length > 0) {
        interventions.push({
          id: `int_seed_${row.code.toLowerCase()}_${exercise}`,
          participantId,
          exercise,
          errorsIdentified: errorsFound,
          method: pIdx % 2 === 0 ? 'verbal' : 'visual',
          instructionText: `Koreksi terfokus pada ${errorsFound.join(', ')}: pertahankan kontrol core dan keselarasan bahu/panggul.`,
          createdAt: new Date(now - (14 - pIdx) * 86400000 + eIdx * 1800000).toISOString(),
        });
      }

      if (!entry.skipPost) {
        const postSessionId = `ses_seed_${row.code.toLowerCase()}_${exercise}_post`;
        sessions.push({
          id: postSessionId,
          participantId,
          exercise,
          condition: 'POST',
          repetitionsPlanned: meta.defaultProtocol.repetitionsPlanned,
          springSetting: meta.defaultProtocol.springSetting,
          startPosition: meta.defaultProtocol.startPosition,
          cameraView: meta.defaultProtocol.cameraView,
          cameraDistanceNote: meta.defaultProtocol.cameraDistanceNote,
          cameraAngleNote: meta.defaultProtocol.cameraAngleNote,
          instructionText: meta.defaultProtocol.instructionText,
          createdAt: new Date(now - (12 - pIdx) * 86400000 + eIdx * 1800000).toISOString(),
          source: 'upload',
        });

        const postMap: Partial<Record<IndicatorId, ErrorScore>> = {};
        const postSuggested: AnalysisResult['suggestedScores'] = {};
        indicatorIds.forEach((indId, idx) => {
          const sc = entry.post[idx];
          postMap[indId] = sc;
          postSuggested[indId] = {
            score: sc,
            confidence: 0.89,
            evidence:
              sc > 0
                ? [
                    {
                      frameIndex: 55 + idx * 12,
                      timestampMs: 2290 + idx * 500,
                      repetitionIndex: 2,
                      metricName: `metric_${indId}`,
                      metricValue: sc === 2 ? 0.31 : 0.16,
                      thresholdExceeded: sc === 2 ? 0.25 : 0.12,
                      messageId: `Saran sistem sintetis untuk ${indId} (skor ${sc}).`,
                    },
                  ]
                : [],
          };
        });

        analysisResults.push({
          id: `anl_seed_${row.code.toLowerCase()}_${exercise}_post`,
          sessionId: postSessionId,
          fps: 24,
          repetitions: [
            { index: 1, startMs: 450, endMs: 3400, metrics: { romDeg: 47 } },
            { index: 2, startMs: 3800, endMs: 6750, metrics: { romDeg: 48 } },
            { index: 3, startMs: 7100, endMs: 10100, metrics: { romDeg: 47 } },
          ],
          suggestedScores: postSuggested,
          createdAt,
        });

        raterScores.push({
          id: `scr_seed_${row.code.toLowerCase()}_${exercise}_post_r1`,
          sessionId: postSessionId,
          raterId: rater1.id,
          indicatorScores: postMap,
          notes: 'Penilaian pasca koreksi (POST) — data contoh sintetis.',
          finalizedAt: createdAt,
        });
      }
    });
  });

  await db.transaction(
    'rw',
    [
      db.raters,
      db.participants,
      db.sessions,
      db.analysisResults,
      db.raterScores,
      db.correctionInterventions,
    ],
    async () => {
      await db.raters.bulkPut([rater1, rater2]);
      await db.participants.bulkPut(participants);
      await db.sessions.bulkPut(sessions);
      await db.analysisResults.bulkPut(analysisResults);
      await db.raterScores.bulkPut(raterScores);
      await db.correctionInterventions.bulkPut(interventions);
    },
  );

  return {
    participantsCount: participants.length,
    sessionsCount: sessions.length,
  };
}
