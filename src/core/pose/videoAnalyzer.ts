import type { CameraView, ExerciseType } from '../exercises/types';
import { evaluateExercise } from '../exercises/evaluator';
import { getPrimarySignalKey, segmentRepetitions } from '../exercises/segmentation';
import { extractFrameMetrics, type FrameMetrics } from '../metrics/biomechanics';
import {
  checkCameraQuality,
  computeBaselineFromFrames,
  estimateImageBrightness,
} from '../metrics/calibration';
import { createPoseLandmarker } from './loader';
import { PoseLandmarkSmoother } from './smoothing';
import type { AnalysisResult, AppSettings, NormalizedLandmarkPoint, PoseFrameRecord } from '../../db/types';

export interface VideoAnalysisOutput {
  frames: PoseFrameRecord[];
  baselineMetrics: Record<string, number>;
  analysis: Omit<AnalysisResult, 'id' | 'createdAt'>;
}

function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Gagal memposisikan frame video saat analisis.'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = timeSec;
  });
}

export async function analyzeVideoFile(
  videoUrl: string,
  sessionId: string,
  exercise: ExerciseType,
  expectedView: CameraView,
  settings: AppSettings,
  onProgress?: (pct: number, statusText: string) => void,
): Promise<VideoAnalysisOutput> {
  onProgress?.(5, 'Memuat video...');
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Video gagal dimuat untuk analisis.'));
  });

  const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  const fps = Math.min(24, Math.max(10, settings.targetFps));
  const totalFrames = Math.max(5, Math.min(450, Math.floor(durationSec * fps)));

  const canvas = document.createElement('canvas');
  canvas.width = Math.min(640, video.videoWidth || 640);
  canvas.height = Math.round(
    (canvas.width * (video.videoHeight || 480)) / Math.max(1, video.videoWidth || 640),
  );
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Kanvas 2D tidak tersedia di browser ini.');

  onProgress?.(12, 'Memuat model MediaPipe PoseLandmarker...');
  const { landmarker } = await createPoseLandmarker(settings.poseModel, 'IMAGE');
  const smoother = new PoseLandmarkSmoother(settings.smoothing);

  const rawFrames: PoseFrameRecord[] = [];
  const warningsSet = new Set<string>();
  let darkFrameCount = 0;

  try {
    for (let i = 0; i < totalFrames; i++) {
      const tSec = (i / Math.max(1, totalFrames - 1)) * Math.max(0.05, durationSec - 0.04);
      await seekVideoTo(video, tSec);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      if (i % 10 === 0) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        if (estimateImageBrightness(imgData) < 48) {
          darkFrameCount += 1;
        }
      }

      const timestampMs = Math.round(tSec * 1000);
      const detection = landmarker.detect(canvas);
      if (detection.landmarks && detection.landmarks.length > 0) {
        const rawLm: NormalizedLandmarkPoint[] = detection.landmarks[0].map((p) => ({
          x: p.x,
          y: p.y,
          z: p.z,
          visibility: p.visibility,
        }));
        const smoothed = smoother.smoothFrame(rawLm, timestampMs);
        const worldLm = detection.worldLandmarks?.[0]?.map((p) => ({
          x: p.x,
          y: p.y,
          z: p.z,
          visibility: p.visibility,
        }));

        if (i === 0 || i === Math.floor(totalFrames / 2)) {
          const quality = checkCameraQuality(smoothed, expectedView);
          quality.warnings.forEach((w) => warningsSet.add(w));
        }

        rawFrames.push({
          frameIndex: i,
          timestampMs,
          landmarks: smoothed,
          worldLandmarks: worldLm,
        });
      }

      const pct = 15 + Math.round(((i + 1) / totalFrames) * 75);
      onProgress?.(pct, `Menganalisis frame ${i + 1} / ${totalFrames}...`);
    }
  } finally {
    landmarker.close();
  }

  if (darkFrameCount > 2) {
    warningsSet.add('Pencahayaan video tampak redup sehingga visibilitas landmark dapat menurun.');
  }

  if (rawFrames.length < 5) {
    warningsSet.add(
      'Pose tubuh tidak terdeteksi secara memadai pada video ini. Periksa pencahayaan dan sudut kamera.',
    );
  }

  onProgress?.(94, 'Menghitung metrik biomekanika & segmentasi repetisi...');
  const baseline = computeBaselineFromFrames(rawFrames, 1500);
  const frameMetrics: FrameMetrics[] = rawFrames.map((f) => {
    const m = extractFrameMetrics(f.landmarks, f.worldLandmarks, baseline ?? undefined);
    f.metrics = m as unknown as Record<string, number>;
    return m;
  });

  const signalKey = getPrimarySignalKey(exercise);
  const signal = frameMetrics.map((m) => m[signalKey]);
  const timestamps = rawFrames.map((f) => f.timestampMs);
  const segments = segmentRepetitions(signal, timestamps);

  const evaluation = evaluateExercise(
    exercise,
    rawFrames,
    frameMetrics,
    segments,
    settings.thresholds,
    settings.aggregationRule,
  );

  onProgress?.(100, 'Analisis selesai.');

  return {
    frames: rawFrames,
    baselineMetrics: (baseline ?? {}) as unknown as Record<string, number>,
    analysis: {
      sessionId,
      fps,
      repetitions: evaluation.repetitions,
      suggestedScores: evaluation.suggestedScores,
      cameraQualityWarnings: Array.from(warningsSet),
    },
  };
}
