import thresholdsDefault from '../core/exercises/thresholds.default.json';
import type { ThresholdConfig } from '../core/exercises/types';
import { db } from './schema';
import type {
  AnalysisResult,
  AppSettings,
  CorrectionIntervention,
  LandmarkSeriesRecord,
  Participant,
  Rater,
  RaterScore,
  Session,
  VideoBlobRecord,
} from './types';

export function createId(prefix = ''): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${raw}` : raw;
}

export function getDefaultSettings(): AppSettings {
  return {
    id: 'default',
    thresholds: structuredClone(thresholdsDefault) as ThresholdConfig,
    repetitionsDefault: 3,
    smoothing: {
      method: 'oneEuro',
      minCutoff: 1.0,
      beta: 0.05,
      emaAlpha: 0.35,
    },
    aggregationRule: 'median',
    language: 'id',
    darkMode: false,
    saveVideoBlob: true,
    poseModel: 'full',
    targetFps: 24,
  };
}

export const participantRepo = {
  async list(): Promise<Participant[]> {
    return db.participants.orderBy('code').toArray();
  },
  async getById(id: string): Promise<Participant | undefined> {
    return db.participants.get(id);
  },
  async getByCode(code: string): Promise<Participant | undefined> {
    return db.participants.where('code').equalsIgnoreCase(code.trim()).first();
  },
  async create(input: Omit<Participant, 'id' | 'createdAt'>): Promise<Participant> {
    const normalizedCode = input.code.trim().toUpperCase();
    const existing = await this.getByCode(normalizedCode);
    if (existing) {
      throw new Error(`Kode peserta "${normalizedCode}" sudah terdaftar.`);
    }
    const participant: Participant = {
      ...input,
      code: normalizedCode,
      id: createId('prt'),
      createdAt: new Date().toISOString(),
    };
    await db.participants.add(participant);
    return participant;
  },
  async update(
    id: string,
    patch: Partial<Omit<Participant, 'id' | 'createdAt'>>,
  ): Promise<Participant> {
    const existing = await db.participants.get(id);
    if (!existing) throw new Error('Peserta tidak ditemukan.');

    const nextCode = patch.code !== undefined ? patch.code.trim().toUpperCase() : existing.code;
    if (nextCode !== existing.code) {
      const duplicate = await this.getByCode(nextCode);
      if (duplicate && duplicate.id !== id) {
        throw new Error(`Kode peserta "${nextCode}" sudah digunakan peserta lain.`);
      }
    }

    const updated: Participant = { ...existing, ...patch, code: nextCode };
    await db.participants.put(updated);
    return updated;
  },
  async deleteCascade(participantId: string): Promise<void> {
    const sessions = await db.sessions.where('participantId').equals(participantId).toArray();
    const sessionIds = sessions.map((s) => s.id);

    await db.transaction(
      'rw',
      [
        db.participants,
        db.sessions,
        db.videoBlobs,
        db.landmarkSeries,
        db.analysisResults,
        db.raterScores,
        db.correctionInterventions,
      ],
      async () => {
        for (const sid of sessionIds) {
          await db.videoBlobs.where('sessionId').equals(sid).delete();
          await db.landmarkSeries.where('sessionId').equals(sid).delete();
          await db.analysisResults.where('sessionId').equals(sid).delete();
          await db.raterScores.where('sessionId').equals(sid).delete();
        }
        await db.sessions.where('participantId').equals(participantId).delete();
        await db.correctionInterventions.where('participantId').equals(participantId).delete();
        await db.participants.delete(participantId);
      },
    );
  },
};

export const sessionRepo = {
  async list(): Promise<Session[]> {
    return db.sessions.orderBy('createdAt').reverse().toArray();
  },
  async listByParticipant(participantId: string): Promise<Session[]> {
    return db.sessions.where('participantId').equals(participantId).toArray();
  },
  async getById(id: string): Promise<Session | undefined> {
    return db.sessions.get(id);
  },
  async create(input: Omit<Session, 'id' | 'createdAt'>): Promise<Session> {
    const participant = await db.participants.get(input.participantId);
    if (!participant) throw new Error('Peserta tidak ditemukan.');
    if (!participant.consent) {
      throw new Error('Peserta belum menyetujui informed consent. Rekaman/sesi tidak diizinkan.');
    }
    const session: Session = {
      ...input,
      id: createId('ses'),
      createdAt: new Date().toISOString(),
    };
    await db.sessions.add(session);
    return session;
  },
  async update(id: string, patch: Partial<Omit<Session, 'id' | 'createdAt'>>): Promise<Session> {
    const existing = await db.sessions.get(id);
    if (!existing) throw new Error('Sesi tidak ditemukan.');
    const updated = { ...existing, ...patch };
    await db.sessions.put(updated);
    return updated;
  },
  async deleteCascade(sessionId: string): Promise<void> {
    await db.transaction(
      'rw',
      [db.sessions, db.videoBlobs, db.landmarkSeries, db.analysisResults, db.raterScores],
      async () => {
        await db.videoBlobs.where('sessionId').equals(sessionId).delete();
        await db.landmarkSeries.where('sessionId').equals(sessionId).delete();
        await db.analysisResults.where('sessionId').equals(sessionId).delete();
        await db.raterScores.where('sessionId').equals(sessionId).delete();
        await db.sessions.delete(sessionId);
      },
    );
  },
  async saveVideoBlob(sessionId: string, blob: Blob): Promise<VideoBlobRecord> {
    const record: VideoBlobRecord = {
      id: createId('vid'),
      sessionId,
      mimeType: blob.type || 'video/webm',
      blob,
      sizeBytes: blob.size,
      createdAt: new Date().toISOString(),
    };
    await db.videoBlobs.put(record);
    await db.sessions.update(sessionId, { videoBlobId: record.id });
    return record;
  },
  async getVideoBlob(sessionId: string): Promise<VideoBlobRecord | undefined> {
    return db.videoBlobs.where('sessionId').equals(sessionId).first();
  },
};

export const analysisRepo = {
  async getBySession(sessionId: string): Promise<AnalysisResult | undefined> {
    return db.analysisResults.where('sessionId').equals(sessionId).first();
  },
  async list(): Promise<AnalysisResult[]> {
    return db.analysisResults.toArray();
  },
  async saveAnalysis(
    result: Omit<AnalysisResult, 'id' | 'createdAt'>,
    landmarks?: Omit<LandmarkSeriesRecord, 'id' | 'createdAt'>,
  ): Promise<AnalysisResult> {
    let landmarkRef = result.landmarkSeriesRef;
    if (landmarks) {
      const existingLm = await db.landmarkSeries
        .where('sessionId')
        .equals(result.sessionId)
        .first();
      const lmRecord: LandmarkSeriesRecord = {
        ...landmarks,
        id: existingLm?.id ?? createId('lmk'),
        createdAt: new Date().toISOString(),
      };
      await db.landmarkSeries.put(lmRecord);
      landmarkRef = lmRecord.id;
    }

    const existing = await this.getBySession(result.sessionId);
    const record: AnalysisResult = {
      ...result,
      landmarkSeriesRef: landmarkRef,
      id: existing?.id ?? createId('anl'),
      createdAt: new Date().toISOString(),
    };
    await db.analysisResults.put(record);
    return record;
  },
};

export const raterRepo = {
  async list(): Promise<Rater[]> {
    return db.raters.orderBy('code').toArray();
  },
  async ensureDefaultRater(): Promise<Rater> {
    const all = await db.raters.toArray();
    if (all.length > 0) return all[0];
    const defaultRater: Rater = {
      id: 'rater_utama',
      code: 'R1',
      name: 'Penilai Utama',
      createdAt: new Date().toISOString(),
    };
    await db.raters.put(defaultRater);
    return defaultRater;
  },
  async create(code: string, name?: string): Promise<Rater> {
    const rater: Rater = {
      id: createId('rtr'),
      code: code.trim().toUpperCase(),
      name: name?.trim(),
      createdAt: new Date().toISOString(),
    };
    await db.raters.add(rater);
    return rater;
  },
};

export const raterScoreRepo = {
  async list(): Promise<RaterScore[]> {
    return db.raterScores.toArray();
  },
  async listBySession(sessionId: string): Promise<RaterScore[]> {
    return db.raterScores.where('sessionId').equals(sessionId).toArray();
  },
  async upsert(input: Omit<RaterScore, 'id' | 'finalizedAt'>): Promise<RaterScore> {
    const existing = await db.raterScores
      .where('[sessionId+raterId]')
      .equals([input.sessionId, input.raterId])
      .first();
    const record: RaterScore = {
      ...input,
      id: existing?.id ?? createId('scr'),
      finalizedAt: new Date().toISOString(),
    };
    await db.raterScores.put(record);
    return record;
  },
};

export const interventionRepo = {
  async list(): Promise<CorrectionIntervention[]> {
    return db.correctionInterventions.orderBy('createdAt').reverse().toArray();
  },
  async create(
    input: Omit<CorrectionIntervention, 'id' | 'createdAt'>,
  ): Promise<CorrectionIntervention> {
    const record: CorrectionIntervention = {
      ...input,
      id: createId('int'),
      createdAt: new Date().toISOString(),
    };
    await db.correctionInterventions.add(record);
    return record;
  },
};

export const settingsRepo = {
  async get(): Promise<AppSettings> {
    const stored = await db.settings.get('default');
    if (!stored) {
      const defaults = getDefaultSettings();
      await db.settings.put(defaults);
      return defaults;
    }
    return stored;
  },
  async save(settings: AppSettings): Promise<AppSettings> {
    const record = { ...settings, id: 'default' };
    await db.settings.put(record);
    return record;
  },
  async resetDefaults(): Promise<AppSettings> {
    const defaults = getDefaultSettings();
    await db.settings.put(defaults);
    return defaults;
  },
};

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  participants: Participant[];
  sessions: Session[];
  analysisResults: AnalysisResult[];
  raters: Rater[];
  raterScores: RaterScore[];
  correctionInterventions: CorrectionIntervention[];
  settings: AppSettings[];
}

export const backupRepo = {
  async exportJson(): Promise<BackupPayload> {
    const [
      participants,
      sessions,
      analysisResults,
      raters,
      raterScores,
      correctionInterventions,
      settings,
    ] = await Promise.all([
      db.participants.toArray(),
      db.sessions.toArray(),
      db.analysisResults.toArray(),
      db.raters.toArray(),
      db.raterScores.toArray(),
      db.correctionInterventions.toArray(),
      db.settings.toArray(),
    ]);

    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      participants,
      sessions,
      analysisResults,
      raters,
      raterScores,
      correctionInterventions,
      settings,
    };
  },

  async importJson(payload: BackupPayload): Promise<void> {
    if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.participants)) {
      throw new Error('Format file backup JSON tidak valid.');
    }
    await db.transaction(
      'rw',
      [
        db.participants,
        db.sessions,
        db.analysisResults,
        db.raters,
        db.raterScores,
        db.correctionInterventions,
        db.settings,
      ],
      async () => {
        await Promise.all([
          db.participants.clear(),
          db.sessions.clear(),
          db.analysisResults.clear(),
          db.raters.clear(),
          db.raterScores.clear(),
          db.correctionInterventions.clear(),
          db.settings.clear(),
        ]);

        if (payload.participants.length) await db.participants.bulkPut(payload.participants);
        if (payload.sessions.length) await db.sessions.bulkPut(payload.sessions);
        if (payload.analysisResults.length)
          await db.analysisResults.bulkPut(payload.analysisResults);
        if (payload.raters.length) await db.raters.bulkPut(payload.raters);
        if (payload.raterScores.length) await db.raterScores.bulkPut(payload.raterScores);
        if (payload.correctionInterventions.length) {
          await db.correctionInterventions.bulkPut(payload.correctionInterventions);
        }
        if (payload.settings.length) await db.settings.bulkPut(payload.settings);
      },
    );
  },

  async clearAllData(): Promise<void> {
    await db.transaction(
      'rw',
      [
        db.participants,
        db.sessions,
        db.videoBlobs,
        db.landmarkSeries,
        db.analysisResults,
        db.raters,
        db.raterScores,
        db.correctionInterventions,
        db.rubricExamples,
      ],
      async () => {
        await Promise.all([
          db.participants.clear(),
          db.sessions.clear(),
          db.videoBlobs.clear(),
          db.landmarkSeries.clear(),
          db.analysisResults.clear(),
          db.raters.clear(),
          db.raterScores.clear(),
          db.correctionInterventions.clear(),
          db.rubricExamples.clear(),
        ]);
      },
    );
  },
};
