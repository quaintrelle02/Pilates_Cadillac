import Dexie, { type Table } from 'dexie';
import type {
  AnalysisResult,
  AppSettings,
  CorrectionIntervention,
  CorrectionLibraryEntry,
  LandmarkSeriesRecord,
  Participant,
  Rater,
  RaterScore,
  RubricVisualExample,
  Session,
  VideoBlobRecord,
} from './types';

export class PilatesCadillacDB extends Dexie {
  participants!: Table<Participant, string>;
  sessions!: Table<Session, string>;
  videoBlobs!: Table<VideoBlobRecord, string>;
  landmarkSeries!: Table<LandmarkSeriesRecord, string>;
  analysisResults!: Table<AnalysisResult, string>;
  raters!: Table<Rater, string>;
  raterScores!: Table<RaterScore, string>;
  correctionInterventions!: Table<CorrectionIntervention, string>;
  rubricExamples!: Table<RubricVisualExample, string>;
  correctionLibrary!: Table<CorrectionLibraryEntry, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('PilatesCadillacMonitorDB');

    this.version(1).stores({
      participants: 'id, &code, experienceLevel, consent, createdAt',
      sessions: 'id, participantId, exercise, condition, [participantId+exercise+condition], createdAt',
      videoBlobs: 'id, sessionId, createdAt',
      landmarkSeries: 'id, sessionId, createdAt',
      analysisResults: 'id, sessionId, createdAt',
      raters: 'id, &code, createdAt',
      raterScores: 'id, sessionId, raterId, [sessionId+raterId], finalizedAt',
      correctionInterventions: 'id, participantId, exercise, [participantId+exercise], createdAt',
      rubricExamples: 'id, indicatorId, [indicatorId+score]',
      correctionLibrary: 'indicatorId, exercise',
      settings: 'id',
    });
  }
}

export const db = new PilatesCadillacDB();
