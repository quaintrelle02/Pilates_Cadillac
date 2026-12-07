import type {
  AggregationRule,
  CameraView,
  ConditionType,
  ErrorScore,
  ExerciseType,
  ExperienceLevel,
  IndicatorId,
  InterventionMethod,
  SmoothingMethod,
  ThresholdConfig,
  VideoSource,
} from '../core/exercises/types';
import type { RepetitionSummary, SuggestedIndicatorScore } from '../core/scoring/categories';

export interface Participant {
  id: string;
  code: string;
  experienceLevel: ExperienceLevel;
  experienceMonths: number;
  age?: number;
  notes?: string;
  consent: boolean;
  createdAt: string;
}

export interface Session {
  id: string;
  participantId: string;
  exercise: ExerciseType;
  condition: ConditionType;
  repetitionsPlanned: number;
  springSetting: string;
  startPosition: string;
  cameraView: CameraView;
  cameraDistanceNote: string;
  cameraAngleNote: string;
  instructionText: string;
  overrideReason?: string;
  createdAt: string;
  videoBlobId?: string;
  source: VideoSource;
}

export interface VideoBlobRecord {
  id: string;
  sessionId: string;
  mimeType: string;
  blob: Blob;
  sizeBytes: number;
  createdAt: string;
}

export interface NormalizedLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PoseFrameRecord {
  frameIndex: number;
  timestampMs: number;
  landmarks: NormalizedLandmarkPoint[];
  worldLandmarks?: NormalizedLandmarkPoint[];
  metrics?: Record<string, number>;
}

export interface LandmarkSeriesRecord {
  id: string;
  sessionId: string;
  fps: number;
  frames: PoseFrameRecord[];
  baselineMetrics?: Record<string, number>;
  createdAt: string;
}

export interface AnalysisResult {
  id: string;
  sessionId: string;
  fps: number;
  landmarkSeriesRef?: string;
  repetitions: RepetitionSummary[];
  suggestedScores: Partial<Record<IndicatorId, SuggestedIndicatorScore>>;
  cameraQualityWarnings?: string[];
  createdAt: string;
}

export interface Rater {
  id: string;
  code: string;
  name?: string;
  createdAt: string;
}

export interface RaterScore {
  id: string;
  sessionId: string;
  raterId: string;
  indicatorScores: Partial<Record<IndicatorId, ErrorScore>>;
  notes: string;
  finalizedAt: string;
}

export interface CorrectionIntervention {
  id: string;
  participantId: string;
  exercise: ExerciseType;
  errorsIdentified: IndicatorId[];
  method: InterventionMethod;
  instructionText: string;
  createdAt: string;
}

export interface RubricVisualExample {
  id: string;
  indicatorId: IndicatorId;
  score: ErrorScore;
  caption: string;
  imageDataUrl: string;
  updatedAt: string;
}

export interface CorrectionLibraryEntry {
  indicatorId: IndicatorId;
  exercise: ExerciseType;
  errorDescription: string;
  possibleCauses: string;
  verbalCue: string;
  visualCue: string;
  regressionModification: string;
  safetyNote: string;
  reviewStatus: string;
  updatedAt: string;
}

export interface SmoothingSettings {
  method: SmoothingMethod;
  minCutoff: number;
  beta: number;
  emaAlpha: number;
}

export interface AppSettings {
  id: string;
  thresholds: ThresholdConfig;
  repetitionsDefault: number;
  smoothing: SmoothingSettings;
  aggregationRule: AggregationRule;
  language: 'id' | 'en';
  darkMode: boolean;
  saveVideoBlob: boolean;
  poseModel: 'lite' | 'full';
  targetFps: number;
}
