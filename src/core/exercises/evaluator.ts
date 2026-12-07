import type {
  AggregationRule,
  ErrorScore,
  ExerciseType,
  IndicatorId,
  IndicatorThreshold,
  ThresholdConfig,
} from './types';
import type { RepetitionSegment } from './segmentation';
import type {
  RepetitionSummary,
  ScoreEvidence,
  SuggestedIndicatorScore,
} from '../scoring/categories';
import { aggregateRepetitionScores } from '../scoring/aggregation';
import { computeSmoothnessJerk, type FrameMetrics } from '../metrics/biomechanics';
import { computeLandmarkQuality } from '../pose/landmarks';
import type { PoseFrameRecord } from '../../db/types';

export interface IndicatorFrameExtractor {
  indicatorId: IndicatorId;
  extractValue: (m: FrameMetrics, smoothness: number) => number;
  describe: (val: number, threshold: number) => string;
}

export const EXERCISE_METRIC_EXTRACTORS: Record<ExerciseType, IndicatorFrameExtractor[]> = {
  rollBack: [
    {
      indicatorId: 'RB1',
      extractValue: (m, smoothness) =>
        Number((smoothness * 0.6 + (m.lumbarCurveIncreaseDeg / 45) * 0.4).toFixed(4)),
      describe: (val, thr) =>
        `Instabilitas/akselerasi fleksi tulang belakang = ${val.toFixed(2)} (ambang ${thr})`,
    },
    {
      indicatorId: 'RB2',
      extractValue: (m) => m.shoulderElevationDropRatio,
      describe: (val, thr) =>
        `Bahu naik (penurunan jarak telinga-bahu ${Math.round(val * 100)}%, ambang ${Math.round(thr * 100)}%)`,
    },
    {
      indicatorId: 'RB3',
      extractValue: (m) => Math.max(m.pelvicShiftNorm, m.pelvicRotationProxy * 0.5),
      describe: (val, thr) =>
        `Pergeseran/rotasi panggul ternormalisasi = ${val.toFixed(2)} (ambang ${thr})`,
    },
  ],
  legSprings: [
    {
      indicatorId: 'LS1',
      extractValue: (m) =>
        Math.max(m.pelvicTiltFrontDeg, m.pelvicShiftNorm * 50, m.pelvicRotationProxy * 30),
      describe: (val, thr) =>
        `Ketidakstabilan/kemiringan panggul = ${val.toFixed(1)}° (ambang ${thr})`,
    },
    {
      indicatorId: 'LS2',
      extractValue: (m) => {
        const maxHip = Math.max(m.hipAngleLeftDeg, m.hipAngleRightDeg, 1);
        return Math.abs(m.hipAngleLeftDeg - m.hipAngleRightDeg) / maxHip;
      },
      describe: (val, thr) =>
        `Ketidaksimetrisan tungkai kiri-kanan = ${Math.round(val * 100)}% (ambang ${Math.round(thr * 100)}%)`,
    },
    {
      indicatorId: 'LS3',
      extractValue: (m) => m.lumbarCurveIncreaseDeg,
      describe: (val, thr) =>
        `Peningkatan lengkung lumbar = ${val.toFixed(1)}° vs baseline (ambang ${thr}°)`,
    },
  ],
  swan: [
    {
      indicatorId: 'SW1',
      extractValue: (m, smoothness) =>
        Number((m.lumbarExtensionDominance * 0.75 + smoothness * 0.25).toFixed(4)),
      describe: (val, thr) =>
        `Dominasi ekstensi di lumbar / kelancaran = ${val.toFixed(2)} (ambang ${thr})`,
    },
    {
      indicatorId: 'SW2',
      extractValue: (m) => Math.max(m.shoulderElevationDropRatio, m.shoulderLevelDiff),
      describe: (val, thr) =>
        `Elevasi/ketidaksejajaran bahu = ${Math.round(val * 100)}% (ambang ${Math.round(thr * 100)}%)`,
    },
    {
      indicatorId: 'SW3',
      extractValue: (m, smoothness) =>
        Number((smoothness * 0.65 + m.pelvicShiftNorm * 0.5).toFixed(4)),
      describe: (val, thr) =>
        `Kompensasi batang tubuh = ${val.toFixed(2)} (ambang ${thr})`,
    },
  ],
};

function evaluateSingleRepetition(
  repFrames: Array<{ frameIndex: number; timestampMs: number; value: number }>,
  rule: IndicatorThreshold,
  repIndex: number,
  describeFn: (val: number, threshold: number) => string,
): { score: ErrorScore; peakValue: number; evidence?: ScoreEvidence } {
  if (repFrames.length === 0) {
    return { score: 0, peakValue: 0 };
  }

  let peakFrame = repFrames[0];
  let mildDurationMs = 0;
  let severeDurationMs = 0;

  for (let i = 0; i < repFrames.length; i++) {
    const cur = repFrames[i];
    if (cur.value > peakFrame.value) peakFrame = cur;
    const dtMs = i > 0 ? Math.max(0, cur.timestampMs - repFrames[i - 1].timestampMs) : 40;
    if (cur.value >= rule.severeThreshold) {
      severeDurationMs += dtMs;
    } else if (cur.value >= rule.mildThreshold) {
      mildDurationMs += dtMs;
    }
  }

  const minDurMs = rule.minDurationSec * 1000;
  let score: ErrorScore = 0;
  let thresholdExceeded = 0;

  if (peakFrame.value >= rule.severeThreshold || mildDurationMs + severeDurationMs >= minDurMs * 2) {
    score = 2;
    thresholdExceeded = rule.severeThreshold;
  } else if (peakFrame.value >= rule.mildThreshold) {
    score = 1;
    thresholdExceeded = rule.mildThreshold;
  }

  const evidence: ScoreEvidence | undefined =
    score > 0
      ? {
          frameIndex: peakFrame.frameIndex,
          timestampMs: peakFrame.timestampMs,
          repetitionIndex: repIndex,
          metricName: rule.metricKey,
          metricValue: Number(peakFrame.value.toFixed(3)),
          thresholdExceeded,
          messageId: describeFn(peakFrame.value, thresholdExceeded),
        }
      : undefined;

  return { score, peakValue: peakFrame.value, evidence };
}

export interface ExerciseEvaluationOutput {
  repetitions: RepetitionSummary[];
  suggestedScores: Partial<Record<IndicatorId, SuggestedIndicatorScore>>;
}

export function evaluateExercise(
  exercise: ExerciseType,
  frames: PoseFrameRecord[],
  frameMetrics: FrameMetrics[],
  segments: RepetitionSegment[],
  thresholds: ThresholdConfig,
  aggregationRule: AggregationRule = 'median',
): ExerciseEvaluationOutput {
  const extractors = EXERCISE_METRIC_EXTRACTORS[exercise];
  const dtSec =
    frames.length >= 2
      ? Math.max(0.01, (frames[frames.length - 1].timestampMs - frames[0].timestampMs) / ((frames.length - 1) * 1000))
      : 1 / 24;

  const avgVisibility =
    frames.length > 0
      ? frames.reduce((s, f) => s + computeLandmarkQuality(f.landmarks).avgVisibility, 0) /
        frames.length
      : 0;

  // Bila belum ada segmen terdeteksi, perlakukan seluruh rentang sebagai 1 segmen evaluasi
  const effectiveSegments: RepetitionSegment[] =
    segments.length > 0
      ? segments
      : frames.length > 0
        ? [
            {
              index: 1,
              startMs: frames[0].timestampMs,
              endMs: frames[frames.length - 1].timestampMs,
              peakMs: frames[Math.floor(frames.length / 2)].timestampMs,
              startFrame: 0,
              endFrame: frames.length - 1,
              romDeg: 0,
            },
          ]
        : [];

  const repSummaries: RepetitionSummary[] = effectiveSegments.map((seg) => ({
    index: seg.index,
    startMs: seg.startMs,
    endMs: seg.endMs,
    metrics: { romDeg: seg.romDeg },
    indicatorScores: {},
  }));

  const suggestedScores: Partial<Record<IndicatorId, SuggestedIndicatorScore>> = {};

  for (const extractor of extractors) {
    const rule = thresholds.indicators[extractor.indicatorId];
    const perRepScores: ErrorScore[] = [];
    const evidences: ScoreEvidence[] = [];

    effectiveSegments.forEach((seg, sIdx) => {
      const sliceSignals = frameMetrics
        .slice(seg.startFrame, seg.endFrame + 1)
        .map((m) => (exercise === 'legSprings' ? m.hipKneeMeanDeg : m.trunkAngleDeg));
      const smoothness = computeSmoothnessJerk(sliceSignals, dtSec);

      const repSeries = [];
      for (let f = seg.startFrame; f <= seg.endFrame; f++) {
        if (!frames[f] || !frameMetrics[f]) continue;
        repSeries.push({
          frameIndex: frames[f].frameIndex,
          timestampMs: frames[f].timestampMs,
          value: extractor.extractValue(frameMetrics[f], smoothness),
        });
      }

      const evalRep = evaluateSingleRepetition(repSeries, rule, seg.index, extractor.describe);
      perRepScores.push(evalRep.score);
      repSummaries[sIdx].metrics[rule.metricKey] = Number(evalRep.peakValue.toFixed(3));
      repSummaries[sIdx].indicatorScores![extractor.indicatorId] = evalRep.score;
      if (evalRep.evidence) evidences.push(evalRep.evidence);
    });

    let finalScore = aggregateRepetitionScores(perRepScores, aggregationRule);

    // Aturan berulang: jika kesalahan >= X% repetisi, naikkan menjadi skor 2
    const errorRepCount = perRepScores.filter((s) => s >= 1).length;
    const errorPct = perRepScores.length > 0 ? (errorRepCount / perRepScores.length) * 100 : 0;
    if (errorPct >= rule.repeatPercentThreshold && finalScore === 1) {
      finalScore = 2;
    }

    suggestedScores[extractor.indicatorId] = {
      score: finalScore,
      confidence: Number(Math.min(1, Math.max(0.1, avgVisibility)).toFixed(2)),
      evidence: evidences,
    };
  }

  return {
    repetitions: repSummaries,
    suggestedScores,
  };
}
