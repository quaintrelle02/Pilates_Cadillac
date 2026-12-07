import type { NormalizedLandmarkPoint } from '../../db/types';

export const LANDMARK_INDEX = {
  NOSE: 0,
  EAR_L: 7,
  EAR_R: 8,
  SHOULDER_L: 11,
  SHOULDER_R: 12,
  ELBOW_L: 13,
  ELBOW_R: 14,
  WRIST_L: 15,
  WRIST_R: 16,
  HIP_L: 23,
  HIP_R: 24,
  KNEE_L: 25,
  KNEE_R: 26,
  ANKLE_L: 27,
  ANKLE_R: 28,
  HEEL_L: 29,
  HEEL_R: 30,
  FOOT_L: 31,
  FOOT_R: 32,
} as const;

export const KEY_PILATES_LANDMARKS: number[] = [
  LANDMARK_INDEX.EAR_L,
  LANDMARK_INDEX.EAR_R,
  LANDMARK_INDEX.SHOULDER_L,
  LANDMARK_INDEX.SHOULDER_R,
  LANDMARK_INDEX.ELBOW_L,
  LANDMARK_INDEX.ELBOW_R,
  LANDMARK_INDEX.WRIST_L,
  LANDMARK_INDEX.WRIST_R,
  LANDMARK_INDEX.HIP_L,
  LANDMARK_INDEX.HIP_R,
  LANDMARK_INDEX.KNEE_L,
  LANDMARK_INDEX.KNEE_R,
  LANDMARK_INDEX.ANKLE_L,
  LANDMARK_INDEX.ANKLE_R,
];

export type BodySegmentGroup = 'spine' | 'shoulders' | 'pelvis' | 'legs' | 'arms';

export interface SkeletonConnection {
  from: number;
  to: number;
  segment: BodySegmentGroup;
}

export const SKELETON_CONNECTIONS: SkeletonConnection[] = [
  { from: LANDMARK_INDEX.SHOULDER_L, to: LANDMARK_INDEX.SHOULDER_R, segment: 'shoulders' },
  { from: LANDMARK_INDEX.EAR_L, to: LANDMARK_INDEX.SHOULDER_L, segment: 'shoulders' },
  { from: LANDMARK_INDEX.EAR_R, to: LANDMARK_INDEX.SHOULDER_R, segment: 'shoulders' },
  { from: LANDMARK_INDEX.SHOULDER_L, to: LANDMARK_INDEX.ELBOW_L, segment: 'arms' },
  { from: LANDMARK_INDEX.ELBOW_L, to: LANDMARK_INDEX.WRIST_L, segment: 'arms' },
  { from: LANDMARK_INDEX.SHOULDER_R, to: LANDMARK_INDEX.ELBOW_R, segment: 'arms' },
  { from: LANDMARK_INDEX.ELBOW_R, to: LANDMARK_INDEX.WRIST_R, segment: 'arms' },
  { from: LANDMARK_INDEX.SHOULDER_L, to: LANDMARK_INDEX.HIP_L, segment: 'spine' },
  { from: LANDMARK_INDEX.SHOULDER_R, to: LANDMARK_INDEX.HIP_R, segment: 'spine' },
  { from: LANDMARK_INDEX.HIP_L, to: LANDMARK_INDEX.HIP_R, segment: 'pelvis' },
  { from: LANDMARK_INDEX.HIP_L, to: LANDMARK_INDEX.KNEE_L, segment: 'legs' },
  { from: LANDMARK_INDEX.KNEE_L, to: LANDMARK_INDEX.ANKLE_L, segment: 'legs' },
  { from: LANDMARK_INDEX.ANKLE_L, to: LANDMARK_INDEX.FOOT_L, segment: 'legs' },
  { from: LANDMARK_INDEX.HIP_R, to: LANDMARK_INDEX.KNEE_R, segment: 'legs' },
  { from: LANDMARK_INDEX.KNEE_R, to: LANDMARK_INDEX.ANKLE_R, segment: 'legs' },
  { from: LANDMARK_INDEX.ANKLE_R, to: LANDMARK_INDEX.FOOT_R, segment: 'legs' },
];

export function midpoint(
  a: NormalizedLandmarkPoint,
  b: NormalizedLandmarkPoint,
): NormalizedLandmarkPoint {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

export function distance2D(a: NormalizedLandmarkPoint, b: NormalizedLandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distance3D(a: NormalizedLandmarkPoint, b: NormalizedLandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export interface LandmarkQualityReport {
  avgVisibility: number;
  lowVisibilityIndices: number[];
  isUsable: boolean;
}

export function computeLandmarkQuality(
  landmarks: NormalizedLandmarkPoint[],
  minVisibility = 0.45,
): LandmarkQualityReport {
  if (landmarks.length < 33) {
    return { avgVisibility: 0, lowVisibilityIndices: KEY_PILATES_LANDMARKS, isUsable: false };
  }

  let sum = 0;
  const lowVisibilityIndices: number[] = [];
  for (const idx of KEY_PILATES_LANDMARKS) {
    const vis = landmarks[idx]?.visibility ?? 1;
    sum += vis;
    if (vis < minVisibility) {
      lowVisibilityIndices.push(idx);
    }
  }
  const avgVisibility = sum / KEY_PILATES_LANDMARKS.length;
  return {
    avgVisibility,
    lowVisibilityIndices,
    isUsable: avgVisibility >= minVisibility && lowVisibilityIndices.length <= 6,
  };
}

export type SegmentAlertLevel = 'ok' | 'mild' | 'severe';

const SEGMENT_COLORS: Record<SegmentAlertLevel, string> = {
  ok: '#5F9C7A',
  mild: '#F59E0B',
  severe: '#E11D48',
};

export function drawSkeletonOverlay(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmarkPoint[],
  width: number,
  height: number,
  segmentAlerts: Partial<Record<BodySegmentGroup, SegmentAlertLevel>> = {},
): void {
  if (landmarks.length < 33) return;
  ctx.save();
  ctx.lineCap = 'round';

  for (const conn of SKELETON_CONNECTIONS) {
    const p1 = landmarks[conn.from];
    const p2 = landmarks[conn.to];
    if (!p1 || !p2) continue;
    if ((p1.visibility ?? 1) < 0.25 || (p2.visibility ?? 1) < 0.25) continue;

    const level = segmentAlerts[conn.segment] ?? 'ok';
    ctx.strokeStyle = SEGMENT_COLORS[level];
    ctx.lineWidth = level === 'ok' ? 3 : 4.5;
    ctx.beginPath();
    ctx.moveTo(p1.x * width, p1.y * height);
    ctx.lineTo(p2.x * width, p2.y * height);
    ctx.stroke();
  }

  for (const idx of KEY_PILATES_LANDMARKS) {
    const p = landmarks[idx];
    if (!p || (p.visibility ?? 1) < 0.25) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#497F62';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
