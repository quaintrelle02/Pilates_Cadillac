import type { ExerciseType } from './types';

export interface RepetitionSegment {
  index: number;
  startMs: number;
  endMs: number;
  peakMs: number;
  startFrame: number;
  endFrame: number;
  romDeg: number;
}

export interface SegmentationOptions {
  hysteresisDeg?: number;
  minDurationMs?: number;
  minProminenceDeg?: number;
}

export function getPrimarySignalKey(exercise: ExerciseType): 'trunkAngleDeg' | 'hipKneeMeanDeg' {
  if (exercise === 'legSprings') return 'hipKneeMeanDeg';
  return 'trunkAngleDeg';
}

/**
 * Segmentasi repetisi otomatis berbasis puncak/lembah dengan histeresis dan durasi minimum.
 * Bekerja untuk sinyal yang naik-turun maupun turun-naik secara periodik.
 */
export function segmentRepetitions(
  signal: number[],
  timestampsMs: number[],
  options: SegmentationOptions = {},
): RepetitionSegment[] {
  const n = signal.length;
  if (n < 5 || timestampsMs.length !== n) return [];

  const minVal = Math.min(...signal);
  const maxVal = Math.max(...signal);
  const totalSpan = maxVal - minVal;

  const minProminence = options.minProminenceDeg ?? Math.max(6, totalSpan * 0.28);
  const hysteresis = options.hysteresisDeg ?? Math.max(3, minProminence * 0.4);
  const minDurationMs = options.minDurationMs ?? 900;

  if (totalSpan < minProminence) {
    return [];
  }

  // Tentukan arah gerak awal relatif terhadap titik awal sinyal
  const startVal = signal[0];
  const goingUpFirst = Math.abs(maxVal - startVal) >= Math.abs(startVal - minVal);

  const segments: RepetitionSegment[] = [];
  let state: 'rest' | 'excursion' = 'rest';
  let repStartIdx = 0;
  let extremeVal = startVal;
  let extremeIdx = 0;

  for (let i = 1; i < n; i++) {
    const v = signal[i];
    if (goingUpFirst) {
      if (state === 'rest') {
        if (v - startVal >= hysteresis) {
          state = 'excursion';
          repStartIdx = Math.max(0, i - 2);
          extremeVal = v;
          extremeIdx = i;
        }
      } else {
        if (v > extremeVal) {
          extremeVal = v;
          extremeIdx = i;
        } else if (
          extremeVal - startVal >= minProminence &&
          v <= startVal + hysteresis
        ) {
          const duration = timestampsMs[i] - timestampsMs[repStartIdx];
          if (duration >= minDurationMs) {
            segments.push({
              index: segments.length + 1,
              startMs: timestampsMs[repStartIdx],
              endMs: timestampsMs[i],
              peakMs: timestampsMs[extremeIdx],
              startFrame: repStartIdx,
              endFrame: i,
              romDeg: Number((extremeVal - startVal).toFixed(2)),
            });
          }
          state = 'rest';
        }
      }
    } else {
      if (state === 'rest') {
        if (startVal - v >= hysteresis) {
          state = 'excursion';
          repStartIdx = Math.max(0, i - 2);
          extremeVal = v;
          extremeIdx = i;
        }
      } else {
        if (v < extremeVal) {
          extremeVal = v;
          extremeIdx = i;
        } else if (
          startVal - extremeVal >= minProminence &&
          v >= startVal - hysteresis
        ) {
          const duration = timestampsMs[i] - timestampsMs[repStartIdx];
          if (duration >= minDurationMs) {
            segments.push({
              index: segments.length + 1,
              startMs: timestampsMs[repStartIdx],
              endMs: timestampsMs[i],
              peakMs: timestampsMs[extremeIdx],
              startFrame: repStartIdx,
              endFrame: i,
              romDeg: Number((startVal - extremeVal).toFixed(2)),
            });
          }
          state = 'rest';
        }
      }
    }
  }

  return segments;
}
