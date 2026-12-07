export type ExerciseType = 'rollBack' | 'legSprings' | 'swan';

export type IndicatorId =
  | 'RB1'
  | 'RB2'
  | 'RB3'
  | 'LS1'
  | 'LS2'
  | 'LS3'
  | 'SW1'
  | 'SW2'
  | 'SW3';

export type ConditionType = 'PRE' | 'POST';
export type CameraView = 'side' | 'front';
export type ExperienceLevel = 'pemula' | 'menengah' | 'mahir';
export type ErrorScore = 0 | 1 | 2;
export type VideoSource = 'upload' | 'recorded' | 'live';
export type AggregationRule = 'median' | 'mode' | 'max';
export type SmoothingMethod = 'oneEuro' | 'ema';
export type InterventionMethod = 'verbal' | 'visual' | 'tactile-cue' | 'other';

export interface IndicatorDefinition {
  id: IndicatorId;
  exercise: ExerciseType;
  nameId: string;
  nameEn: string;
  descriptionId: string;
  descriptionEn: string;
  parameterGroup:
    | 'spinalControl'
    | 'shoulderAlignment'
    | 'pelvicStability'
    | 'movementSymmetry'
    | 'movementControl';
  rubric: {
    0: string;
    1: string;
    2: string;
  };
  rubricEn: {
    0: string;
    1: string;
    2: string;
  };
}

export interface ExerciseProtocolDefaults {
  springSetting: string;
  startPosition: string;
  cameraView: CameraView;
  cameraDistanceNote: string;
  cameraAngleNote: string;
  instructionText: string;
  repetitionsPlanned: number;
}

export interface ExerciseMetadata {
  id: ExerciseType;
  nameId: string;
  nameEn: string;
  focusId: string;
  focusEn: string;
  primaryCameraView: CameraView;
  recommendedCameraNotesId: string;
  indicators: IndicatorDefinition[];
  defaultProtocol: ExerciseProtocolDefaults;
}

export interface IndicatorThreshold {
  indicatorId: IndicatorId;
  metricKey: string;
  metricLabelId: string;
  unit: string;
  mildThreshold: number;
  severeThreshold: number;
  repeatPercentThreshold: number;
  minDurationSec: number;
  calibrationStatus: string;
}

export interface ThresholdConfig {
  version: string;
  calibrationNotice: string;
  indicators: Record<IndicatorId, IndicatorThreshold>;
}
