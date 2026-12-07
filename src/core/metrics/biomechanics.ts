import type { NormalizedLandmarkPoint } from '../../db/types';
import { distance2D, LANDMARK_INDEX, midpoint } from '../pose/landmarks';

export interface BaselineMetrics {
  torsoLength: number;
  shoulderWidth: number;
  hipWidth: number;
  midHipX: number;
  midHipY: number;
  earShoulderDistNorm: number;
  lumbarAngleDeg: number;
  trunkAngleDeg: number;
  hipWorldZDiff: number;
}

export interface FrameMetrics {
  trunkAngleDeg: number;
  shoulderElevationDropRatio: number;
  shoulderLevelDiff: number;
  pelvicTiltFrontDeg: number;
  pelvicShiftNorm: number;
  pelvicRotationProxy: number;
  lumbarAngleDeg: number;
  lumbarCurveIncreaseDeg: number;
  hipAngleLeftDeg: number;
  hipAngleRightDeg: number;
  hipKneeMeanDeg: number;
  lumbarExtensionDominance: number;
  torsoLength: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Menghitung sudut pada titik B (dalam derajat 0..180) dari vektor BA dan BC secara 2D.
 */
export function angle2D(
  a: Pick<NormalizedLandmarkPoint, 'x' | 'y'>,
  b: Pick<NormalizedLandmarkPoint, 'x' | 'y'>,
  c: Pick<NormalizedLandmarkPoint, 'x' | 'y'>,
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const mag1 = Math.hypot(bax, bay);
  const mag2 = Math.hypot(bcx, bcy);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0;
  const cos = clamp((bax * bcx + bay * bcy) / (mag1 * mag2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Menghitung sudut pada titik B secara 3D (world landmarks).
 */
export function angle3D(
  a: NormalizedLandmarkPoint,
  b: NormalizedLandmarkPoint,
  c: NormalizedLandmarkPoint,
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = a.z - b.z;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = c.z - b.z;
  const mag1 = Math.hypot(bax, bay, baz);
  const mag2 = Math.hypot(bcx, bcy, bcz);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 0;
  const cos = clamp((bax * bcx + bay * bcy + baz * bcz) / (mag1 * mag2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Sudut garis mid-hip -> mid-shoulder terhadap vertikal (derajat, tampak samping).
 * 0° = tegak lurus vertikal, 90° = horizontal (terlentang/tengkurap).
 */
export function trunkAngleVsVertical(landmarks: NormalizedLandmarkPoint[]): number {
  const midHip = midpoint(landmarks[LANDMARK_INDEX.HIP_L], landmarks[LANDMARK_INDEX.HIP_R]);
  const midShoulder = midpoint(
    landmarks[LANDMARK_INDEX.SHOULDER_L],
    landmarks[LANDMARK_INDEX.SHOULDER_R],
  );
  const dx = midShoulder.x - midHip.x;
  // Di koordinat gambar y bertambah ke bawah, sehingga arah atas adalah (midHip.y - midShoulder.y)
  const dyUp = midHip.y - midShoulder.y;
  const mag = Math.hypot(dx, dyUp);
  if (mag < 1e-6) return 0;
  const cos = clamp(dyUp / mag, -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Jarak vertikal telinga-bahu dinormalisasi panjang torso.
 */
export function earToShoulderNormalized(landmarks: NormalizedLandmarkPoint[]): {
  earShoulderDistNorm: number;
  torsoLength: number;
} {
  const midEar = midpoint(landmarks[LANDMARK_INDEX.EAR_L], landmarks[LANDMARK_INDEX.EAR_R]);
  const midShoulder = midpoint(
    landmarks[LANDMARK_INDEX.SHOULDER_L],
    landmarks[LANDMARK_INDEX.SHOULDER_R],
  );
  const midHip = midpoint(landmarks[LANDMARK_INDEX.HIP_L], landmarks[LANDMARK_INDEX.HIP_R]);
  const torsoLength = Math.max(0.05, distance2D(midShoulder, midHip));
  const verticalDist = Math.abs(midShoulder.y - midEar.y);
  return {
    earShoulderDistNorm: verticalDist / torsoLength,
    torsoLength,
  };
}

/**
 * Penurunan jarak telinga-bahu dibanding baseline (nilai positif = bahu naik ke telinga).
 */
export function shoulderElevationDrop(
  landmarks: NormalizedLandmarkPoint[],
  baseline?: BaselineMetrics,
): number {
  const { earShoulderDistNorm } = earToShoulderNormalized(landmarks);
  if (!baseline || baseline.earShoulderDistNorm <= 1e-4) return 0;
  const drop = (baseline.earShoulderDistNorm - earShoulderDistNorm) / baseline.earShoulderDistNorm;
  return Math.max(0, drop);
}

/**
 * Selisih tinggi bahu kiri-kanan dinormalisasi lebar bahu (tampak depan).
 */
export function shoulderLevelDiff(landmarks: NormalizedLandmarkPoint[]): number {
  const sL = landmarks[LANDMARK_INDEX.SHOULDER_L];
  const sR = landmarks[LANDMARK_INDEX.SHOULDER_R];
  const width = Math.max(0.04, distance2D(sL, sR));
  return Math.abs(sL.y - sR.y) / width;
}

/**
 * Kemiringan garis pinggul kiri-kanan terhadap horizontal (derajat, tampak depan).
 */
export function pelvicTiltFront(landmarks: NormalizedLandmarkPoint[]): number {
  const hL = landmarks[LANDMARK_INDEX.HIP_L];
  const hR = landmarks[LANDMARK_INDEX.HIP_R];
  const dx = Math.abs(hR.x - hL.x);
  const dy = Math.abs(hR.y - hL.y);
  if (dx < 1e-5 && dy < 1e-5) return 0;
  return (Math.atan2(dy, Math.max(1e-4, dx)) * 180) / Math.PI;
}

/**
 * Pergeseran titik tengah pinggul terhadap baseline, dinormalisasi panjang torso.
 */
export function pelvicShift(
  landmarks: NormalizedLandmarkPoint[],
  baseline?: BaselineMetrics,
): number {
  if (!baseline) return 0;
  const midHip = midpoint(landmarks[LANDMARK_INDEX.HIP_L], landmarks[LANDMARK_INDEX.HIP_R]);
  const disp = Math.hypot(midHip.x - baseline.midHipX, midHip.y - baseline.midHipY);
  return disp / Math.max(0.05, baseline.torsoLength);
}

/**
 * Proxy rotasi panggul: perubahan lebar proyeksi pinggul vs baseline ATAU selisih kedalaman z (world).
 */
export function pelvicRotationProxy(
  landmarks: NormalizedLandmarkPoint[],
  worldLandmarks?: NormalizedLandmarkPoint[],
  baseline?: BaselineMetrics,
): number {
  if (worldLandmarks && worldLandmarks.length >= 25) {
    const whL = worldLandmarks[LANDMARK_INDEX.HIP_L];
    const whR = worldLandmarks[LANDMARK_INDEX.HIP_R];
    const zDiff = Math.abs(whL.z - whR.z);
    const baseZ = baseline?.hipWorldZDiff ?? 0;
    return Math.abs(zDiff - baseZ) * 10; // skala rasio setara ~0..1
  }
  const hipWidth = distance2D(
    landmarks[LANDMARK_INDEX.HIP_L],
    landmarks[LANDMARK_INDEX.HIP_R],
  );
  if (!baseline || baseline.hipWidth <= 1e-4) return 0;
  return Math.abs(hipWidth - baseline.hipWidth) / baseline.hipWidth;
}

/**
 * Proxy sudut lumbar dari bahu-pinggul-lutut (sisi) dan deviasi terhadap baseline.
 */
export function lumbarCurveProxy(
  landmarks: NormalizedLandmarkPoint[],
  baseline?: BaselineMetrics,
): { lumbarAngleDeg: number; increaseDeg: number } {
  const midShoulder = midpoint(
    landmarks[LANDMARK_INDEX.SHOULDER_L],
    landmarks[LANDMARK_INDEX.SHOULDER_R],
  );
  const midHip = midpoint(landmarks[LANDMARK_INDEX.HIP_L], landmarks[LANDMARK_INDEX.HIP_R]);
  const midKnee = midpoint(landmarks[LANDMARK_INDEX.KNEE_L], landmarks[LANDMARK_INDEX.KNEE_R]);
  const lumbarAngleDeg = angle2D(midShoulder, midHip, midKnee);
  const increaseDeg = baseline ? Math.abs(lumbarAngleDeg - baseline.lumbarAngleDeg) : 0;
  return { lumbarAngleDeg, increaseDeg };
}

/**
 * Rasio distribusi ekstensi pada Swan (mendeteksi ekstensi terpusat di lumbar vs torakal).
 * Mengukur perbandingan deviasi segmen bawah (bahu-pinggul-lutut) terhadap pemanjangan atas (telinga-bahu-pinggul).
 */
export function spinalFlexionExtensionRatio(
  landmarks: NormalizedLandmarkPoint[],
  baseline?: BaselineMetrics,
): number {
  const midEar = midpoint(landmarks[LANDMARK_INDEX.EAR_L], landmarks[LANDMARK_INDEX.EAR_R]);
  const midShoulder = midpoint(
    landmarks[LANDMARK_INDEX.SHOULDER_L],
    landmarks[LANDMARK_INDEX.SHOULDER_R],
  );
  const midHip = midpoint(landmarks[LANDMARK_INDEX.HIP_L], landmarks[LANDMARK_INDEX.HIP_R]);
  const midKnee = midpoint(landmarks[LANDMARK_INDEX.KNEE_L], landmarks[LANDMARK_INDEX.KNEE_R]);

  const upperAngle = angle2D(midEar, midShoulder, midHip);
  const lowerAngle = angle2D(midShoulder, midHip, midKnee);

  // Pada posisi tengkurap netral, kedua sudut mendekati 180°; fleksi/hinging menurunkan sudut.
  const upperExt = Math.max(0, 180 - upperAngle);
  const lowerExt = Math.max(0, 180 - lowerAngle);
  const baseBias = baseline ? Math.max(0, 180 - baseline.lumbarAngleDeg) * 0.25 : 0;

  const total = upperExt + lowerExt;
  if (total < 8) return 0;
  // Nilai besar menandakan ekstensi terkonsentrasi di segmen bawah (lumbar) dibanding atas (torakal)
  return clamp((lowerExt - upperExt - baseBias) / total, 0, 1);
}

export interface LegSymmetryResult {
  symmetryIndex: number; // 0..1 (1 = simetris sempurna)
  asymmetryRatio: number; // 0..1 (0 = simetris sempurna)
  romLeft: number;
  romRight: number;
  phaseDiffMs: number;
}

export function legSymmetryIndex(
  leftAngles: number[],
  rightAngles: number[],
  timestampsMs: number[],
): LegSymmetryResult {
  const romLeft = computeROM(leftAngles);
  const romRight = computeROM(rightAngles);
  const maxRom = Math.max(romLeft, romRight, 1e-4);
  const amplitudeSym = 1 - Math.abs(romLeft - romRight) / maxRom;

  let peakIdxL = 0;
  let peakIdxR = 0;
  for (let i = 1; i < leftAngles.length; i++) {
    if (leftAngles[i] < leftAngles[peakIdxL]) peakIdxL = i;
    if (rightAngles[i] < rightAngles[peakIdxR]) peakIdxR = i;
  }
  const phaseDiffMs =
    timestampsMs.length > Math.max(peakIdxL, peakIdxR)
      ? Math.abs(timestampsMs[peakIdxL] - timestampsMs[peakIdxR])
      : 0;

  const durationMs =
    timestampsMs.length >= 2
      ? Math.max(500, timestampsMs[timestampsMs.length - 1] - timestampsMs[0])
      : 1000;
  const phasePenalty = Math.min(0.4, phaseDiffMs / durationMs);
  const symmetryIndex = clamp(amplitudeSym - phasePenalty, 0, 1);

  return {
    symmetryIndex,
    asymmetryRatio: 1 - symmetryIndex,
    romLeft,
    romRight,
    phaseDiffMs,
  };
}

export function computeROM(values: number[]): number {
  if (values.length === 0) return 0;
  let min = values[0];
  let max = values[0];
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return max - min;
}

/**
 * Kelancaran gerak berbasis rata-rata jerk ternormalisasi + rasio pembalikan arah kecepatan.
 * Nilai lebih tinggi menandakan gerakan lebih tersentak / kurang lancar.
 */
export function computeSmoothnessJerk(values: number[], dtSec: number): number {
  if (values.length < 4 || dtSec <= 0) return 0;
  const vel: number[] = [];
  for (let i = 1; i < values.length; i++) {
    vel.push((values[i] - values[i - 1]) / dtSec);
  }
  const acc: number[] = [];
  for (let i = 1; i < vel.length; i++) {
    acc.push((vel[i] - vel[i - 1]) / dtSec);
  }
  const jerk: number[] = [];
  for (let i = 1; i < acc.length; i++) {
    jerk.push(Math.abs((acc[i] - acc[i - 1]) / dtSec));
  }
  const rom = Math.max(1, computeROM(values));
  const meanJerk = jerk.reduce((a, b) => a + b, 0) / Math.max(1, jerk.length);
  // Normalisasi ke skala praktis (~0..1)
  return clamp(meanJerk / (rom * 120), 0, 2);
}

export function extractFrameMetrics(
  landmarks: NormalizedLandmarkPoint[],
  worldLandmarks?: NormalizedLandmarkPoint[],
  baseline?: BaselineMetrics,
): FrameMetrics {
  const { torsoLength } = earToShoulderNormalized(landmarks);
  const trunkAngleDeg = trunkAngleVsVertical(landmarks);
  const shoulderElevationDropRatio = shoulderElevationDrop(landmarks, baseline);
  const sLevelDiff = shoulderLevelDiff(landmarks);
  const pTilt = pelvicTiltFront(landmarks);
  const pShift = pelvicShift(landmarks, baseline);
  const pRot = pelvicRotationProxy(landmarks, worldLandmarks, baseline);
  const lumbar = lumbarCurveProxy(landmarks, baseline);
  const lumbarExtDom = spinalFlexionExtensionRatio(landmarks, baseline);

  const hipAngleLeftDeg = angle2D(
    landmarks[LANDMARK_INDEX.SHOULDER_L],
    landmarks[LANDMARK_INDEX.HIP_L],
    landmarks[LANDMARK_INDEX.ANKLE_L],
  );
  const hipAngleRightDeg = angle2D(
    landmarks[LANDMARK_INDEX.SHOULDER_R],
    landmarks[LANDMARK_INDEX.HIP_R],
    landmarks[LANDMARK_INDEX.ANKLE_R],
  );

  return {
    trunkAngleDeg,
    shoulderElevationDropRatio,
    shoulderLevelDiff: sLevelDiff,
    pelvicTiltFrontDeg: pTilt,
    pelvicShiftNorm: pShift,
    pelvicRotationProxy: pRot,
    lumbarAngleDeg: lumbar.lumbarAngleDeg,
    lumbarCurveIncreaseDeg: lumbar.increaseDeg,
    hipAngleLeftDeg,
    hipAngleRightDeg,
    hipKneeMeanDeg: (hipAngleLeftDeg + hipAngleRightDeg) / 2,
    lumbarExtensionDominance: lumbarExtDom,
    torsoLength,
  };
}
