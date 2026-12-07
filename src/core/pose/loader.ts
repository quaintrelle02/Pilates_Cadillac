import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export type PoseModelVariant = 'lite' | 'full';
export type PoseRunningMode = 'VIDEO' | 'IMAGE';

const CDN_WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const CDN_MODEL_URLS: Record<PoseModelVariant, string> = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};

async function checkLocalAssetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') ?? '';
    // Vite SPA fallback mengembalikan index.html (text/html) untuk path yang tidak ada
    if (contentType.includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

async function createWithDelegateFallback(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  modelAssetPath: string,
  runningMode: PoseRunningMode,
): Promise<PoseLandmarker> {
  try {
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: 'GPU' },
      runningMode,
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  } catch {
    return PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: 'CPU' },
      runningMode,
      numPoses: 1,
      minPoseDetectionConfidence: 0.45,
      minPosePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }
}

export async function createPoseLandmarker(
  variant: PoseModelVariant = 'full',
  runningMode: PoseRunningMode = 'VIDEO',
): Promise<{ landmarker: PoseLandmarker; assetSource: 'local' | 'cdn' }> {
  const localWasmTest = '/wasm/vision_wasm_internal.js';
  const localModelPath = `/models/pose_landmarker_${variant}.task`;

  const [hasLocalWasm, hasLocalModel] = await Promise.all([
    checkLocalAssetExists(localWasmTest),
    checkLocalAssetExists(localModelPath),
  ]);

  const wasmPath = hasLocalWasm ? '/wasm' : CDN_WASM_ROOT;
  const modelAssetPath = hasLocalModel ? localModelPath : CDN_MODEL_URLS[variant];

  const vision = await FilesetResolver.forVisionTasks(wasmPath);

  try {
    const landmarker = await createWithDelegateFallback(vision, modelAssetPath, runningMode);
    return {
      landmarker,
      assetSource: hasLocalWasm && hasLocalModel ? 'local' : 'cdn',
    };
  } catch (primaryErr) {
    // Jika aset lokal bermasalah, coba fallback ke CDN resmi sebelum gagal
    if (hasLocalWasm || hasLocalModel) {
      const cdnVision = await FilesetResolver.forVisionTasks(CDN_WASM_ROOT);
      const landmarker = await createWithDelegateFallback(
        cdnVision,
        CDN_MODEL_URLS[variant],
        runningMode,
      );
      return { landmarker, assetSource: 'cdn' };
    }
    throw primaryErr;
  }
}
