import type { CameraView } from '../exercises/types';
import type { NormalizedLandmarkPoint, PoseFrameRecord } from '../../db/types';
import { computeLandmarkQuality, distance2D, LANDMARK_INDEX, midpoint } from '../pose/landmarks';
import {
  type BaselineMetrics,
  earToShoulderNormalized,
  lumbarCurveProxy,
  trunkAngleVsVertical,
} from './biomechanics';

export function computeBaselineFromFrames(
  frames: PoseFrameRecord[],
  windowMs = 1500,
): BaselineMetrics | null {
  if (frames.length === 0) return null;
  const startTs = frames[0].timestampMs;
  const subset = frames.filter((f) => f.timestampMs - startTs <= windowMs);
  const used = subset.length > 0 ? subset : [frames[0]];

  let torsoSum = 0;
  let shoulderWSum = 0;
  let hipWSum = 0;
  let midHipXSum = 0;
  let midHipYSum = 0;
  let earShoulderSum = 0;
  let lumbarSum = 0;
  let trunkSum = 0;
  let hipWorldZSum = 0;

  for (const frame of used) {
    const lm = frame.landmarks;
    const { earShoulderDistNorm, torsoLength } = earToShoulderNormalized(lm);
    const shoulderW = distance2D(lm[LANDMARK_INDEX.SHOULDER_L], lm[LANDMARK_INDEX.SHOULDER_R]);
    const hipW = distance2D(lm[LANDMARK_INDEX.HIP_L], lm[LANDMARK_INDEX.HIP_R]);
    const midHip = midpoint(lm[LANDMARK_INDEX.HIP_L], lm[LANDMARK_INDEX.HIP_R]);
    const lumbar = lumbarCurveProxy(lm);
    const trunk = trunkAngleVsVertical(lm);

    torsoSum += torsoLength;
    shoulderWSum += shoulderW;
    hipWSum += hipW;
    midHipXSum += midHip.x;
    midHipYSum += midHip.y;
    earShoulderSum += earShoulderDistNorm;
    lumbarSum += lumbar.lumbarAngleDeg;
    trunkSum += trunk;

    if (frame.worldLandmarks && frame.worldLandmarks.length >= 25) {
      hipWorldZSum += Math.abs(
        frame.worldLandmarks[LANDMARK_INDEX.HIP_L].z -
          frame.worldLandmarks[LANDMARK_INDEX.HIP_R].z,
      );
    }
  }

  const n = used.length;
  return {
    torsoLength: torsoSum / n,
    shoulderWidth: shoulderWSum / n,
    hipWidth: hipWSum / n,
    midHipX: midHipXSum / n,
    midHipY: midHipYSum / n,
    earShoulderDistNorm: earShoulderSum / n,
    lumbarAngleDeg: lumbarSum / n,
    trunkAngleDeg: trunkSum / n,
    hipWorldZDiff: hipWorldZSum / n,
  };
}

export interface CameraQualityCheckResult {
  ok: boolean;
  warnings: string[];
  detectedView: CameraView;
  avgVisibility: number;
}

/**
 * Kalibrasi sudut kamera: mengecek rasio lebar bahu terhadap tinggi torso,
 * visibilitas seluruh tubuh (kepala hingga pergelangan kaki), dan kualitas landmark.
 */
export function checkCameraQuality(
  landmarks: NormalizedLandmarkPoint[],
  expectedView: CameraView,
): CameraQualityCheckResult {
  const quality = computeLandmarkQuality(landmarks);
  const warnings: string[] = [];

  if (landmarks.length < 33) {
    return {
      ok: false,
      warnings: ['Tubuh belum terdeteksi di kamera. Pastikan seluruh tubuh masuk bingkai.'],
      detectedView: expectedView,
      avgVisibility: 0,
    };
  }

  if (!quality.isUsable) {
    warnings.push(
      `Visibilitas landmark rendah (${Math.round(quality.avgVisibility * 100)}%). Perbaiki pencahayaan atau pastikan alat Cadillac tidak menutupi tubuh.`,
    );
  }

  // Cek apakah kaki dan telinga berada di dalam bingkai [0..1]
  const ear = landmarks[LANDMARK_INDEX.EAR_L];
  const ankle = landmarks[LANDMARK_INDEX.ANKLE_L];
  const outOfFrame =
    ear.y < 0.02 || ear.y > 0.98 || ankle.y < 0.02 || ankle.y > 0.98 || ankle.x < 0.02 || ankle.x > 0.98;
  if (outOfFrame) {
    warnings.push('Sebagian tubuh (kepala/kaki) hampir keluar bingkai. Mundurkan kamera 0,5 m.');
  }

  const shoulderW = distance2D(
    landmarks[LANDMARK_INDEX.SHOULDER_L],
    landmarks[LANDMARK_INDEX.SHOULDER_R],
  );
  const { torsoLength } = earToShoulderNormalized(landmarks);
  const widthToTorso = shoulderW / Math.max(0.05, torsoLength);
  const detectedView: CameraView = widthToTorso >= 0.42 ? 'front' : 'side';

  if (expectedView === 'side' && widthToTorso > 0.58) {
    warnings.push(
      'Sudut kamera terlihat terlalu menghadap depan padahal protokol meminta TAMPAK SAMPING (90°).',
    );
  } else if (expectedView === 'front' && widthToTorso < 0.25) {
    warnings.push(
      'Sudut kamera terlihat terlalu menyamping padahal protokol meminta TAMPAK DEPAN.',
    );
  }

  return {
    ok: warnings.length === 0,
    warnings,
    detectedView,
    avgVisibility: quality.avgVisibility,
  };
}

/**
 * Estimasi kecerahan rata-rata (0..255) dari ImageData kanvas untuk memberi peringatan pencahayaan gelap.
 */
export function estimateImageBrightness(imageData: ImageData): number {
  const data = imageData.data;
  let sum = 0;
  let count = 0;
  // Sample tiap 16 piksel agar cepat
  for (let i = 0; i < data.length; i += 64) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    sum += 0.299 * r + 0.587 * g + 0.114 * b;
    count += 1;
  }
  return count > 0 ? sum / count : 128;
}
