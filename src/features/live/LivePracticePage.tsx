import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Activity, Camera, Save, Square, Volume2, VolumeX } from 'lucide-react';
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { DEFAULT_CORRECTION_LIBRARY } from '../../core/corrections/library.default';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import { evaluateExercise, EXERCISE_METRIC_EXTRACTORS } from '../../core/exercises/evaluator';
import { getPrimarySignalKey, segmentRepetitions } from '../../core/exercises/segmentation';
import type {
  CameraView,
  ConditionType,
  ErrorScore,
  ExerciseType,
  IndicatorId,
} from '../../core/exercises/types';
import {
  computeROM,
  extractFrameMetrics,
  type BaselineMetrics,
  type FrameMetrics,
} from '../../core/metrics/biomechanics';
import { checkCameraQuality, computeBaselineFromFrames } from '../../core/metrics/calibration';
import {
  drawSkeletonOverlay,
  type BodySegmentGroup,
  type SegmentAlertLevel,
} from '../../core/pose/landmarks';
import { createPoseLandmarker, type PoseModelVariant } from '../../core/pose/loader';
import { PoseLandmarkSmoother } from '../../core/pose/smoothing';
import { classifyErrorScore, computeTotalScore } from '../../core/scoring/categories';
import { analysisRepo, sessionRepo } from '../../db/repositories';
import { db } from '../../db/schema';
import type { NormalizedLandmarkPoint, PoseFrameRecord } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';

type LivePhase = 'idle' | 'calibrating' | 'countdown' | 'running' | 'summary';

const LIVE_SHORT_CUES: Record<IndicatorId, string> = {
  RB1: 'Kontrol tempo tulang belakang',
  RB2: 'Turunkan bahu menjauh dari telinga',
  RB3: 'Jaga panggul tetap stabil',
  LS1: 'Jaga panggul tetap stabil',
  LS2: 'Gerak kedua kaki sama besar',
  LS3: 'Jaga tulang rusuk dan lumbar tetap netral',
  SW1: 'Panjangkan dada, hindari menekuk pinggang',
  SW2: 'Turunkan bahu menjauh dari telinga',
  SW3: 'Perlambat dan jaga kontrol batang tubuh',
};

export function LivePracticePage() {
  const { settings, pushToast } = useAppStore();
  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const consentedParticipants = useMemo(
    () => (participants ?? []).filter((p) => p.consent),
    [participants],
  );

  const [exercise, setExercise] = useState<ExerciseType>('rollBack');
  const [cameraView, setCameraView] = useState<CameraView>('side');
  const [modelVariant, setModelVariant] = useState<PoseModelVariant>(settings.poseModel);
  const [frameSkip, setFrameSkip] = useState<number>(1);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [phase, setPhase] = useState<LivePhase>('idle');

  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [liveFps, setLiveFps] = useState<number>(0);
  const [repCount, setRepCount] = useState<number>(0);
  const [currentAngleDeg, setCurrentAngleDeg] = useState<number>(0);
  const [runningRomDeg, setRunningRomDeg] = useState<number>(0);
  const [liveScores, setLiveScores] = useState<Partial<Record<IndicatorId, ErrorScore>>>({});
  const [activeAlerts, setActiveAlerts] = useState<string[]>([]);
  const [cameraWarning, setCameraWarning] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Save as research session state
  const [saveParticipantId, setSaveParticipantId] = useState('');
  const [saveCondition, setSaveCondition] = useState<ConditionType>('PRE');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<LivePhase>('idle');

  const calibrationFramesRef = useRef<PoseFrameRecord[]>([]);
  const baselineRef = useRef<BaselineMetrics | null>(null);
  const recordedFramesRef = useRef<PoseFrameRecord[]>([]);
  const recordedMetricsRef = useRef<FrameMetrics[]>([]);
  const smootherRef = useRef<PoseLandmarkSmoother>(new PoseLandmarkSmoother(settings.smoothing));
  const lastSpokenAtRef = useRef<Map<string, number>>(new Map());
  const fpsCounterRef = useRef({ frames: 0, lastTs: performance.now() });
  const lastDetectTsRef = useRef<number>(0);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const setPhaseSynced = (next: LivePhase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  useEffect(() => {
    if (!saveParticipantId && consentedParticipants.length > 0) {
      setSaveParticipantId(consentedParticipants[0].id);
    }
  }, [consentedParticipants, saveParticipantId]);

  useEffect(() => {
    setCameraView(EXERCISES[exercise].primaryCameraView);
  }, [exercise]);

  const speakCue = (text: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = Date.now();
    const last = lastSpokenAtRef.current.get(text) ?? 0;
    if (now - last < 4500) return; // debounce 4.5 detik agar tidak spam
    lastSpokenAtRef.current.set(text, now);
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = settings.language === 'en' ? 'en-US' : 'id-ID';
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  };

  const cleanupMedia = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (landmarkerRef.current) {
      landmarkerRef.current.close();
      landmarkerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && phaseRef.current === 'running') {
        setCameraWarning('Tab tidak aktif — umpan balik suara dijeda sementara.');
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cleanupMedia();
    };
  }, []);

  const handleStartLive = async () => {
    setCameraError(null);
    setCameraWarning(null);
    calibrationFramesRef.current = [];
    baselineRef.current = null;
    recordedFramesRef.current = [];
    recordedMetricsRef.current = [];
    smootherRef.current = new PoseLandmarkSmoother(settings.smoothing);
    setRepCount(0);
    setLiveScores({});
    setActiveAlerts([]);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: modelVariant === 'lite' ? 640 : 960 },
          height: { ideal: modelVariant === 'lite' ? 360 : 540 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCameraError(
        'Izin kamera ditolak atau webcam tidak tersedia. Periksa izin browser lalu coba lagi.',
      );
      return;
    }

    try {
      const { landmarker } = await createPoseLandmarker(modelVariant, 'VIDEO');
      landmarkerRef.current = landmarker;
    } catch (err) {
      cleanupMedia();
      const detail = err instanceof Error ? ` (${err.message})` : '';
      setCameraError(
        `Gagal memuat model MediaPipe PoseLandmarker. Periksa koneksi internet atau aset model lokal.${detail}`,
      );
      return;
    }

    setPhaseSynced('calibrating');
    const calibStart = performance.now();
    let frameTick = 0;

    const loop = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const lm = landmarkerRef.current;
      if (!video || !canvas || !lm || !streamRef.current) return;

      const curPhase = phaseRef.current;
      if (curPhase === 'idle' || curPhase === 'summary') return;

      frameTick += 1;
      const nowMs = performance.now();

      if (video.readyState >= 2 && video.videoWidth > 0 && frameTick % frameSkip === 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const detectTs = Math.max(lastDetectTsRef.current + 1, Math.round(nowMs));
        lastDetectTsRef.current = detectTs;
        const res = lm.detectForVideo(video, detectTs);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }

        fpsCounterRef.current.frames += 1;
        if (nowMs - fpsCounterRef.current.lastTs >= 1000) {
          setLiveFps(fpsCounterRef.current.frames);
          fpsCounterRef.current = { frames: 0, lastTs: nowMs };
        }

        if (res.landmarks && res.landmarks.length > 0) {
          const rawLm: NormalizedLandmarkPoint[] = res.landmarks[0].map((p) => ({
            x: p.x,
            y: p.y,
            z: p.z,
            visibility: p.visibility,
          }));
          const smoothed = smootherRef.current.smoothFrame(rawLm, nowMs);
          const worldLm = res.worldLandmarks?.[0]?.map((p) => ({
            x: p.x,
            y: p.y,
            z: p.z,
            visibility: p.visibility,
          }));

          const quality = checkCameraQuality(smoothed, cameraView);
          setCameraWarning(quality.warnings[0] ?? null);

          if (curPhase === 'calibrating') {
            calibrationFramesRef.current.push({
              frameIndex: calibrationFramesRef.current.length,
              timestampMs: Math.round(nowMs - calibStart),
              landmarks: smoothed,
              worldLandmarks: worldLm,
            });
            if (ctx) drawSkeletonOverlay(ctx, smoothed, canvas.width, canvas.height);

            if (nowMs - calibStart >= 1500) {
              baselineRef.current = computeBaselineFromFrames(calibrationFramesRef.current, 1500);
              setPhaseSynced('countdown');
              setCountdownNum(3);
              let c = 3;
              const cdTimer = window.setInterval(() => {
                c -= 1;
                if (c > 0) {
                  setCountdownNum(c);
                } else {
                  window.clearInterval(cdTimer);
                  setPhaseSynced('running');
                  speakCue('Mulai latihan');
                }
              }, 1000);
            }
          } else if (curPhase === 'running') {
            const relTs = recordedFramesRef.current.length === 0
              ? 0
              : Math.round(nowMs - calibStart - 4500);
            const metrics = extractFrameMetrics(
              smoothed,
              worldLm,
              baselineRef.current ?? undefined,
            );
            const frameIdx = recordedFramesRef.current.length;
            recordedFramesRef.current.push({
              frameIndex: frameIdx,
              timestampMs: Math.max(0, relTs),
              landmarks: smoothed,
              worldLandmarks: worldLm,
              metrics: metrics as unknown as Record<string, number>,
            });
            recordedMetricsRef.current.push(metrics);

            const sigKey = getPrimarySignalKey(exercise);
            const signalArr = recordedMetricsRef.current.map((m) => m[sigKey]);
            const tsArr = recordedFramesRef.current.map((f) => f.timestampMs);

            setCurrentAngleDeg(Math.round(metrics[sigKey]));
            setRunningRomDeg(Math.round(computeROM(signalArr)));

            // Hitung repetisi berjalan tiap ~10 frame
            if (frameIdx % 8 === 0 && signalArr.length >= 6) {
              const segs = segmentRepetitions(signalArr, tsArr, { minDurationMs: 850 });
              setRepCount(segs.length);
            }

            // Evaluasi frame instan untuk warna segmen & cue real-time
            const extractors = EXERCISE_METRIC_EXTRACTORS[exercise];
            const frameScores: Partial<Record<IndicatorId, ErrorScore>> = {};
            const warningsNow: string[] = [];
            const segAlerts: Partial<Record<BodySegmentGroup, SegmentAlertLevel>> = {};

            for (const ext of extractors) {
              const rule = settings.thresholds.indicators[ext.indicatorId];
              const val = ext.extractValue(metrics, 0);
              let sc: ErrorScore = 0;
              if (val >= rule.severeThreshold) sc = 2;
              else if (val >= rule.mildThreshold) sc = 1;
              frameScores[ext.indicatorId] = sc;

              const alertLevel: SegmentAlertLevel =
                sc === 2 ? 'severe' : sc === 1 ? 'mild' : 'ok';
              if (ext.indicatorId.endsWith('1')) segAlerts.spine = alertLevel;
              if (ext.indicatorId.endsWith('2')) {
                if (exercise === 'legSprings') segAlerts.legs = alertLevel;
                else segAlerts.shoulders = alertLevel;
              }
              if (ext.indicatorId.endsWith('3')) segAlerts.pelvis = alertLevel;

              if (sc >= 1) {
                const msg = LIVE_SHORT_CUES[ext.indicatorId];
                warningsNow.push(msg);
                if (sc === 2) speakCue(msg);
              }
            }

            setLiveScores(frameScores);
            setActiveAlerts(warningsNow);
            if (ctx) drawSkeletonOverlay(ctx, smoothed, canvas.width, canvas.height, segAlerts);
          } else if (ctx) {
            drawSkeletonOverlay(ctx, smoothed, canvas.width, canvas.height);
          }
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  };

  const handleStopLive = () => {
    cleanupMedia();
    setPhaseSynced('summary');
  };

  const summaryEvaluation = useMemo(() => {
    if (phase !== 'summary' || recordedFramesRef.current.length === 0) return null;
    const frames = recordedFramesRef.current;
    const metrics = recordedMetricsRef.current;
    const sigKey = getPrimarySignalKey(exercise);
    const segments = segmentRepetitions(
      metrics.map((m) => m[sigKey]),
      frames.map((f) => f.timestampMs),
    );
    return evaluateExercise(
      exercise,
      frames,
      metrics,
      segments,
      settings.thresholds,
      settings.aggregationRule,
    );
  }, [phase, exercise, settings]);

  const handleSaveAsResearchSession = async () => {
    if (!saveParticipantId || !summaryEvaluation) {
      pushToast('warning', 'Pilih peserta ber-consent terlebih dahulu.');
      return;
    }
    const proto = EXERCISES[exercise].defaultProtocol;
    const createdSession = await sessionRepo.create({
      participantId: saveParticipantId,
      exercise,
      condition: saveCondition,
      repetitionsPlanned: Math.max(1, summaryEvaluation.repetitions.length),
      springSetting: proto.springSetting,
      startPosition: proto.startPosition,
      cameraView,
      cameraDistanceNote: proto.cameraDistanceNote,
      cameraAngleNote: proto.cameraAngleNote,
      instructionText: proto.instructionText,
      source: 'live',
    });

    await analysisRepo.saveAnalysis(
      {
        sessionId: createdSession.id,
        fps: Math.max(10, liveFps || 15),
        repetitions: summaryEvaluation.repetitions,
        suggestedScores: summaryEvaluation.suggestedScores,
      },
      {
        sessionId: createdSession.id,
        fps: Math.max(10, liveFps || 15),
        frames: recordedFramesRef.current,
        baselineMetrics: (baselineRef.current ?? {}) as unknown as Record<string, number>,
      },
    );

    pushToast(
      'success',
      `Sesi Live berhasil disimpan sebagai sesi penelitian ${EXERCISES[exercise].nameId} (${saveCondition}).`,
    );
  };

  const indicatorIds = EXERCISES[exercise].indicators.map((i) => i.id);
  const runningTotal = computeTotalScore(liveScores, indicatorIds);
  const runningCategory = classifyErrorScore(runningTotal);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mode Latihan Langsung (Live)</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Umpan balik postur real-time di browser dengan penghitungan repetisi, warna segmen, dan
            panduan suara opsional.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setVoiceEnabled((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            voiceEnabled
              ? 'border-sage-300 bg-sage-50 text-sage-800'
              : 'border-slate-300 bg-white text-slate-600'
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          {voiceEnabled ? 'Suara Aktif (Debounce 4.5s)' : 'Suara Mati'}
        </button>
      </div>

      {/* Controls */}
      <Card title="Pengaturan Sesi Live">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium">Gerakan</label>
            <select
              disabled={phase === 'running' || phase === 'calibrating'}
              value={exercise}
              onChange={(e) => setExercise(e.target.value as ExerciseType)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {EXERCISE_ORDER.map((ex) => (
                <option key={ex} value={ex}>
                  {EXERCISES[ex].nameId}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium">Sudut Kamera</label>
            <select
              disabled={phase === 'running'}
              value={cameraView}
              onChange={(e) => setCameraView(e.target.value as CameraView)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="side">Tampak Samping</option>
              <option value="front">Tampak Depan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium">Model Pose</label>
            <select
              disabled={phase === 'running'}
              value={modelVariant}
              onChange={(e) => setModelVariant(e.target.value as PoseModelVariant)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="lite">Lite (Target ≥ 15 FPS)</option>
              <option value="full">Full (Presisi Tinggi)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium">Frame Skipping</label>
            <select
              value={frameSkip}
              onChange={(e) => setFrameSkip(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value={1}>Setiap Frame (1x)</option>
              <option value={2}>Lewati 1 Frame (2x Hemat CPU)</option>
            </select>
          </div>
          <div className="flex items-end">
            {phase === 'idle' || phase === 'summary' ? (
              <button
                type="button"
                onClick={handleStartLive}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sage-600 to-brand-600 px-4 py-2 text-sm font-semibold text-white"
              >
                <Camera className="h-4 w-4" />
                Mulai Live
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopLive}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
              >
                <Square className="h-4 w-4" />
                Selesai &amp; Ringkas
              </button>
            )}
          </div>
        </div>
      </Card>

      {cameraError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {cameraError}
        </div>
      )}

      {/* Video + Live HUD */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-950">
            <video ref={videoRef} muted playsInline className="h-full w-full object-contain" />
            <canvas
              ref={canvasRef}
              width={640}
              height={360}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            {phase === 'calibrating' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
                <Activity className="mb-2 h-8 w-8 animate-pulse text-sage-300" />
                <p className="text-lg font-bold">Kalibrasi Posisi Awal (Baseline)...</p>
                <p className="text-xs text-slate-200">Tetap diam di posisi awal selama 1,5 detik.</p>
              </div>
            )}
            {phase === 'countdown' && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-6xl font-bold text-white">
                {countdownNum}
              </div>
            )}
            {phase === 'running' && (
              <div className="absolute left-3 top-3 flex gap-2">
                <span className="rounded-lg bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
                  {liveFps} FPS
                </span>
                <span className="rounded-lg bg-sage-700/90 px-2.5 py-1 text-xs font-semibold text-white">
                  Repetisi: {repCount}
                </span>
              </div>
            )}
          </div>
          {cameraWarning && (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              Peringatan kamera: {cameraWarning}
            </p>
          )}
        </Card>

        {/* Live telemetry */}
        <Card title="Panel Umpan Balik Real-Time" floralAccent>
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-sage-200 bg-sage-50/70 p-3">
                <span className="text-slate-500">Sudut Utama</span>
                <p className="mt-0.5 text-xl font-bold">{currentAngleDeg}°</p>
              </div>
              <div className="rounded-xl border border-blush-200 bg-blush-50/70 p-3">
                <span className="text-slate-500">ROM Berjalan</span>
                <p className="mt-0.5 text-xl font-bold">{runningRomDeg}°</p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 text-center dark:border-slate-800">
              <span className="text-slate-500">Skor Sementara (S_total)</span>
              <p className="mt-1 text-2xl font-bold">{runningTotal} / 6</p>
              <Badge variant={runningCategory.badgeVariant}>{runningCategory.labelId}</Badge>
            </div>

            <div className="space-y-1.5">
              {EXERCISES[exercise].indicators.map((ind) => {
                const sc = liveScores[ind.id] ?? 0;
                return (
                  <div
                    key={ind.id}
                    className="flex items-center justify-between rounded-lg border border-blush-100 px-2.5 py-1.5"
                  >
                    <span>
                      <strong>{ind.id}</strong> — {ind.nameId}
                    </span>
                    <Badge variant={sc === 0 ? 'success' : sc === 1 ? 'warning' : 'danger'}>
                      {sc}
                    </Badge>
                  </div>
                );
              })}
            </div>

            {activeAlerts.length > 0 && (
              <div className="rounded-xl border border-blush-300 bg-blush-50 p-3 text-blush-900">
                <p className="font-semibold">Koreksi Seketika:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {activeAlerts.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* End-of-session summary */}
      {phase === 'summary' && summaryEvaluation && (
        <Card title="Ringkasan Sesi Latihan Langsung" floralAccent>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3 text-xs">
              <p>
                Total repetisi terdeteksi: <strong>{summaryEvaluation.repetitions.length}</strong>
              </p>
              <div className="space-y-2">
                {EXERCISES[exercise].indicators.map((ind) => {
                  const sug = summaryEvaluation.suggestedScores[ind.id];
                  const sc = sug?.score ?? 0;
                  return (
                    <div
                      key={ind.id}
                      className="rounded-xl border border-blush-200/80 bg-blush-50/30 p-3"
                    >
                      <div className="flex items-center justify-between">
                        <strong>
                          {ind.id} — {ind.nameId}
                        </strong>
                        <Badge variant={sc === 0 ? 'success' : sc === 1 ? 'warning' : 'danger'}>
                          Skor Saran: {sc}
                        </Badge>
                      </div>
                      {sc >= 1 && (
                        <p className="mt-1 text-sage-800">
                          Saran koreksi: {DEFAULT_CORRECTION_LIBRARY[ind.id].verbalCue}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-sage-200 bg-sage-50/50 p-4 text-xs">
              <h3 className="text-sm font-semibold">Simpan sebagai Sesi Penelitian</h3>
              {consentedParticipants.length === 0 ? (
                <p className="text-slate-600">
                  Belum ada peserta dengan Informed Consent aktif. Tambahkan peserta di menu Peserta
                  terlebih dahulu.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium">Peserta</label>
                      <select
                        value={saveParticipantId}
                        onChange={(e) => setSaveParticipantId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      >
                        {consentedParticipants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium">Kondisi</label>
                      <select
                        value={saveCondition}
                        onChange={(e) => setSaveCondition(e.target.value as ConditionType)}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      >
                        <option value="PRE">PRE</option>
                        <option value="POST">POST</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAsResearchSession}
                    className="inline-flex items-center gap-2 rounded-xl bg-sage-600 px-4 py-2 font-semibold text-white hover:bg-sage-700"
                  >
                    <Save className="h-4 w-4" />
                    Simpan sebagai Sesi {saveCondition}
                  </button>
                </>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
