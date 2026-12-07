import type { ConditionType, ErrorScore, ExerciseType, IndicatorId } from '../exercises/types';

export type ErrorCategory = 'none' | 'low' | 'moderate' | 'high';

export interface ScoreEvidence {
  frameIndex: number;
  timestampMs: number;
  repetitionIndex?: number;
  metricName: string;
  metricValue: number;
  thresholdExceeded: number;
  messageId: string;
}

export interface SuggestedIndicatorScore {
  score: ErrorScore;
  confidence: number; // 0..1
  evidence: ScoreEvidence[];
}

export interface RepetitionSummary {
  index: number;
  startMs: number;
  endMs: number;
  metrics: Record<string, number>;
  indicatorScores?: Partial<Record<IndicatorId, ErrorScore>>;
}

export interface ErrorCategoryInfo {
  category: ErrorCategory;
  labelId: string;
  labelEn: string;
  badgeVariant: 'success' | 'info' | 'warning' | 'danger';
  rangeText: string;
}

export function computeTotalScore(
  scores: Partial<Record<IndicatorId, ErrorScore>>,
  indicatorIds: IndicatorId[],
): number {
  return indicatorIds.reduce((sum, id) => sum + (scores[id] ?? 0), 0);
}

export function classifyErrorScore(totalScore: number): ErrorCategoryInfo {
  if (totalScore <= 0) {
    return {
      category: 'none',
      labelId: 'Tidak ditemukan kesalahan',
      labelEn: 'No errors observed',
      badgeVariant: 'success',
      rangeText: '0',
    };
  }
  if (totalScore <= 2) {
    return {
      category: 'low',
      labelId: 'Tingkat kesalahan rendah',
      labelEn: 'Low error level',
      badgeVariant: 'info',
      rangeText: '1–2',
    };
  }
  if (totalScore <= 4) {
    return {
      category: 'moderate',
      labelId: 'Tingkat kesalahan sedang',
      labelEn: 'Moderate error level',
      badgeVariant: 'warning',
      rangeText: '3–4',
    };
  }
  return {
    category: 'high',
    labelId: 'Tingkat kesalahan tinggi',
    labelEn: 'High error level',
    badgeVariant: 'danger',
    rangeText: '5–6',
  };
}

export interface DeltaResult {
  delta: number; // S_pre - S_post
  direction: 'improved' | 'unchanged' | 'worsened';
  labelId: string;
  labelEn: string;
}

export function computeDeltaS(sPre: number, sPost: number): DeltaResult {
  const delta = sPre - sPost;
  if (delta > 0) {
    return {
      delta,
      direction: 'improved',
      labelId: `Membaik (kesalahan berkurang ${delta} poin)`,
      labelEn: `Improved (error reduced by ${delta})`,
    };
  }
  if (delta < 0) {
    return {
      delta,
      direction: 'worsened',
      labelId: `Memburuk (kesalahan bertambah ${Math.abs(delta)} poin)`,
      labelEn: `Worsened (error increased by ${Math.abs(delta)})`,
    };
  }
  return {
    delta: 0,
    direction: 'unchanged',
    labelId: 'Tidak ada perubahan (ΔS = 0)',
    labelEn: 'No change (ΔS = 0)',
  };
}

export interface PairedParticipantScore {
  participantId: string;
  participantCode: string;
  exercise: ExerciseType;
  preScore: number;
  postScore: number;
  deltaS: number;
  conditionPreSessionId?: string;
  conditionPostSessionId?: string;
}

export function getConditionLabel(condition: ConditionType, lang: 'id' | 'en' = 'id'): string {
  if (lang === 'en') {
    return condition === 'PRE' ? 'Pre-Correction' : 'Post-Correction';
  }
  return condition === 'PRE' ? 'Sebelum Koreksi (PRE)' : 'Setelah Koreksi (POST)';
}
