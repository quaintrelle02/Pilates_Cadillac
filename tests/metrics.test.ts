import { describe, expect, it } from 'vitest';
import thresholdsDefault from '../src/core/exercises/thresholds.default.json';
import { evaluateExercise } from '../src/core/exercises/evaluator';
import { segmentRepetitions } from '../src/core/exercises/segmentation';
import type { ThresholdConfig } from '../src/core/exercises/types';
import {
  angle2D,
  angle3D,
  computeSmoothnessJerk,
  extractFrameMetrics,
  legSymmetryIndex,
  pelvicTiltFront,
  shoulderElevationDrop,
  trunkAngleVsVertical,
} from '../src/core/metrics/biomechanics';
import { computeBaselineFromFrames } from '../src/core/metrics/calibration';
import { OneEuroFilter1D } from '../src/core/pose/smoothing';
import type { NormalizedLandmarkPoint, PoseFrameRecord } from '../src/db/types';

function makeLandmarks(overrides: Partial<Record<number, Partial<NormalizedLandmarkPoint>>> = {}): NormalizedLandmarkPoint[] {
  const pts: NormalizedLandmarkPoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  // Pose tegak default
  pts[7] = { x: 0.48, y: 0.15, z: 0, visibility: 0.95 }; // EAR_L
  pts[8] = { x: 0.52, y: 0.15, z: 0, visibility: 0.95 }; // EAR_R
  pts[11] = { x: 0.45, y: 0.25, z: 0, visibility: 0.95 }; // SHOULDER_L
  pts[12] = { x: 0.55, y: 0.25, z: 0, visibility: 0.95 }; // SHOULDER_R
  pts[23] = { x: 0.46, y: 0.55, z: 0, visibility: 0.95 }; // HIP_L
  pts[24] = { x: 0.54, y: 0.55, z: 0, visibility: 0.95 }; // HIP_R
  pts[25] = { x: 0.46, y: 0.72, z: 0, visibility: 0.95 }; // KNEE_L
  pts[26] = { x: 0.54, y: 0.72, z: 0, visibility: 0.95 }; // KNEE_R
  pts[27] = { x: 0.46, y: 0.9, z: 0, visibility: 0.95 }; // ANKLE_L
  pts[28] = { x: 0.54, y: 0.9, z: 0, visibility: 0.95 }; // ANKLE_R

  Object.entries(overrides).forEach(([idxStr, patch]) => {
    const idx = Number(idxStr);
    pts[idx] = { ...pts[idx], ...patch };
  });
  return pts;
}

describe('Biomechanics metrics & smoothing', () => {
  it('computes 2D and 3D joint angles accurately', () => {
    expect(angle2D({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90, 5);
    expect(angle2D({ x: 0, y: -1 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(180, 5);
    expect(
      angle3D(
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 1 },
      ),
    ).toBeCloseTo(90, 5);
  });

  it('measures trunkAngleVsVertical, shoulderElevationDrop, and pelvicTiltFront', () => {
    const upright = makeLandmarks();
    expect(trunkAngleVsVertical(upright)).toBeCloseTo(0, 4);
    expect(pelvicTiltFront(upright)).toBeCloseTo(0, 4);

    const baseline = computeBaselineFromFrames([
      { frameIndex: 0, timestampMs: 0, landmarks: upright },
    ])!;
    // Bahu naik mendekati telinga (y bahu berkurang dari 0.25 menjadi 0.19)
    const shrugged = makeLandmarks({
      11: { x: 0.45, y: 0.19 },
      12: { x: 0.55, y: 0.19 },
    });
    expect(shoulderElevationDrop(shrugged, baseline)).toBeGreaterThan(0.35);

    const tilted = makeLandmarks({
      23: { x: 0.46, y: 0.52 },
      24: { x: 0.54, y: 0.58 },
    });
    expect(pelvicTiltFront(tilted)).toBeGreaterThan(20);
  });

  it('computes legSymmetryIndex and normalized smoothness jerk', () => {
    const ts = [0, 500, 1000, 1500, 2000];
    const sym = legSymmetryIndex([170, 130, 100, 130, 170], [170, 130, 100, 130, 170], ts);
    expect(sym.symmetryIndex).toBeCloseTo(1, 5);
    expect(sym.asymmetryRatio).toBeCloseTo(0, 5);

    const asym = legSymmetryIndex([170, 130, 90, 130, 170], [170, 160, 150, 160, 170], ts);
    expect(asym.asymmetryRatio).toBeGreaterThan(0.5);

    const smooth = computeSmoothnessJerk([0, 10, 20, 30, 40, 30, 20, 10, 0], 0.1);
    const jerky = computeSmoothnessJerk([0, 35, 5, 40, 2, 38, 10, 32, 0], 0.1);
    expect(jerky).toBeGreaterThan(smooth);
  });

  it('reduces jitter with OneEuroFilter1D', () => {
    const f = new OneEuroFilter1D(1.0, 0.05);
    const noisy = [0.5, 0.56, 0.47, 0.53, 0.48, 0.51];
    const out = noisy.map((v, i) => f.filter(v, i * 0.04));
    expect(Math.abs(out[1] - 0.5)).toBeLessThan(Math.abs(noisy[1] - 0.5));
  });
});

describe('Repetition segmentation & exercise evaluator', () => {
  it('segments 3 clean repetitions using hysteresis & minDuration', () => {
    const timestamps = Array.from({ length: 91 }, (_, i) => i * 100); // 0..9000ms
    const signal = timestamps.map((ms) => {
      const phase = (ms % 3000) / 3000;
      return 10 + 40 * Math.sin(Math.PI * phase);
    });
    const segs = segmentRepetitions(signal, timestamps, { minDurationMs: 1200 });
    expect(segs.length).toBe(3);
    expect(segs[0].romDeg).toBeGreaterThan(30);
  });

  it('flags severe shoulder elevation (RB2 = 2) on Roll Back across repetitions', () => {
    const upright = makeLandmarks();
    const shrugged = makeLandmarks({
      11: { x: 0.45, y: 0.17 },
      12: { x: 0.55, y: 0.17 },
    });

    const frames: PoseFrameRecord[] = [];
    for (let i = 0; i < 60; i++) {
      const ms = i * 100;
      const isActive = i >= 10 && i <= 50;
      frames.push({
        frameIndex: i,
        timestampMs: ms,
        landmarks: isActive ? shrugged : upright,
      });
    }

    const baseline = computeBaselineFromFrames(frames, 500)!;
    const metrics = frames.map((f) => extractFrameMetrics(f.landmarks, undefined, baseline));
    const segments = [
      { index: 1, startMs: 1000, endMs: 2800, peakMs: 1800, startFrame: 10, endFrame: 28, romDeg: 35 },
      { index: 2, startMs: 3000, endMs: 4800, peakMs: 3800, startFrame: 30, endFrame: 48, romDeg: 35 },
    ];

    const evaluation = evaluateExercise(
      'rollBack',
      frames,
      metrics,
      segments,
      thresholdsDefault as ThresholdConfig,
      'median',
    );

    expect(evaluation.suggestedScores.RB2?.score).toBe(2);
    expect(evaluation.suggestedScores.RB2?.evidence.length).toBeGreaterThan(0);
    expect(evaluation.suggestedScores.RB2?.confidence).toBeGreaterThan(0.8);
  });
});
