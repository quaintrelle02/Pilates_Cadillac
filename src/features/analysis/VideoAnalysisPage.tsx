import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ClipboardCheck, Film, Play, Sparkles } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { EXERCISES } from '../../core/exercises/metadata';
import { evaluateExercise } from '../../core/exercises/evaluator';
import type { IndicatorId } from '../../core/exercises/types';
import { extractFrameMetrics, type FrameMetrics } from '../../core/metrics/biomechanics';
import { computeBaselineFromFrames } from '../../core/metrics/calibration';
import { drawSkeletonOverlay, type BodySegmentGroup, type SegmentAlertLevel } from '../../core/pose/landmarks';
import { analyzeVideoFile } from '../../core/pose/videoAnalyzer';
import { analysisRepo, sessionRepo } from '../../db/repositories';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';

export function VideoAnalysisPage() {
  const [searchParams] = useSearchParams();
  const { settings, pushToast } = useAppStore();

  const participants = useLiveQuery(() => db.participants.toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.orderBy('createdAt').reverse().toArray(), []);
  const analyses = useLiveQuery(() => db.analysisResults.toArray(), []);

  const [selectedSessionId, setSelectedSessionId] = useState(searchParams.get('sessionId') ?? '');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [comparePostUrl, setComparePostUrl] = useState<string | null>(null);

  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [compareMode, setCompareMode] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const preCompareVideoRef = useRef<HTMLVideoElement | null>(null);
  const postCompareVideoRef = useRef<HTMLVideoElement | null>(null);

  const participantMap = useMemo(
    () => new Map((participants ?? []).map((p) => [p.id, p])),
    [participants],
  );

  useEffect(() => {
    if (!selectedSessionId && sessions && sessions.length > 0) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const selectedSession = useMemo(
    () => (sessions ?? []).find((s) => s.id === selectedSessionId),
    [sessions, selectedSessionId],
  );

  const currentAnalysis = useMemo(
    () => (analyses ?? []).find((a) => a.sessionId === selectedSessionId),
    [analyses, selectedSessionId],
  );

  const landmarkSeries = useLiveQuery(
    () =>
      selectedSessionId
        ? db.landmarkSeries.where('sessionId').equals(selectedSessionId).first()
        : undefined,
    [selectedSessionId],
  );

  const oppositeSession = useMemo(() => {
    if (!selectedSession || !sessions) return undefined;
    const oppCond = selectedSession.condition === 'PRE' ? 'POST' : 'PRE';
    return sessions.find(
      (s) =>
        s.participantId === selectedSession.participantId &&
        s.exercise === selectedSession.exercise &&
        s.condition === oppCond,
    );
  }, [selectedSession, sessions]);

  const oppositeAnalysis = useMemo(
    () =>
      oppositeSession
        ? (analyses ?? []).find((a) => a.sessionId === oppositeSession.id)
        : undefined,
    [oppositeSession, analyses],
  );

  // Load video blob URL for selected session & opposite session
  useEffect(() => {
    let revoked = false;
    let objUrl: string | null = null;
    let oppObjUrl: string | null = null;

    const loadBlobs = async () => {
      if (!selectedSessionId) {
        setVideoUrl(null);
        setComparePostUrl(null);
        return;
      }
      const vid = await sessionRepo.getVideoBlob(selectedSessionId);
      if (!revoked && vid) {
        objUrl = URL.createObjectURL(vid.blob);
        setVideoUrl(objUrl);
      } else if (!revoked) {
        setVideoUrl(null);
      }

      if (oppositeSession) {
        const oppVid = await sessionRepo.getVideoBlob(oppositeSession.id);
        if (!revoked && oppVid) {
          oppObjUrl = URL.createObjectURL(oppVid.blob);
          setComparePostUrl(oppObjUrl);
        } else if (!revoked) {
          setComparePostUrl(null);
        }
      } else if (!revoked) {
        setComparePostUrl(null);
      }
    };

    void loadBlobs();
    return () => {
      revoked = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
      if (oppObjUrl) URL.revokeObjectURL(oppObjUrl);
    };
  }, [selectedSessionId, oppositeSession]);

  // Draw skeleton overlay synced with video currentTime
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const frames = landmarkSeries?.frames;
    if (!frames || frames.length === 0) return;

    let closest = frames[0];
    let bestDiff = Math.abs(frames[0].timestampMs - currentTimeMs);
    for (const f of frames) {
      const diff = Math.abs(f.timestampMs - currentTimeMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = f;
      }
    }

    const alerts: Partial<Record<BodySegmentGroup, SegmentAlertLevel>> = {};
    if (currentAnalysis) {
      const scores = currentAnalysis.suggestedScores;
      const toAlert = (id: IndicatorId): SegmentAlertLevel =>
        (scores[id]?.score ?? 0) === 2 ? 'severe' : (scores[id]?.score ?? 0) === 1 ? 'mild' : 'ok';
      if (selectedSession?.exercise === 'rollBack') {
        alerts.spine = toAlert('RB1');
        alerts.shoulders = toAlert('RB2');
        alerts.pelvis = toAlert('RB3');
      } else if (selectedSession?.exercise === 'legSprings') {
        alerts.pelvis = toAlert('LS1');
        alerts.legs = toAlert('LS2');
        alerts.spine = toAlert('LS3');
      } else if (selectedSession?.exercise === 'swan') {
        alerts.spine = toAlert('SW1');
        alerts.shoulders = toAlert('SW2');
      }
    }

    drawSkeletonOverlay(ctx, closest.landmarks, canvas.width, canvas.height, alerts);
  }, [currentTimeMs, landmarkSeries, currentAnalysis, selectedSession]);

  const chartData = useMemo(() => {
    const frames = landmarkSeries?.frames ?? [];
    return frames.map((f) => ({
      timeSec: Number((f.timestampMs / 1000).toFixed(2)),
      timestampMs: f.timestampMs,
      trunkAngleDeg: Number((f.metrics?.trunkAngleDeg ?? 0).toFixed(1)),
      shoulderDropPct: Number(((f.metrics?.shoulderElevationDropRatio ?? 0) * 100).toFixed(1)),
      pelvicShiftPct: Number(((f.metrics?.pelvicShiftNorm ?? 0) * 100).toFixed(1)),
    }));
  }, [landmarkSeries]);

  const handleRunAnalysis = async () => {
    if (!selectedSession || !videoUrl) {
      pushToast('warning', 'Sesi ini belum memiliki file video. Unggah/rekam video di menu Sesi.');
      return;
    }
    setRunning(true);
    setProgressPct(2);
    setProgressText('Menyiapkan analisis...');
    try {
      const output = await analyzeVideoFile(
        videoUrl,
        selectedSession.id,
        selectedSession.exercise,
        selectedSession.cameraView,
        settings,
        (pct, txt) => {
          setProgressPct(pct);
          setProgressText(txt);
        },
      );

      await analysisRepo.saveAnalysis(output.analysis, {
        sessionId: selectedSession.id,
        fps: output.analysis.fps,
        frames: output.frames,
        baselineMetrics: output.baselineMetrics,
      });

      pushToast('success', 'Analisis pose & saran skor berhasil disimpan.');
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan analisis pose (periksa koneksi CDN / aset model lokal).',
      );
    } finally {
      setRunning(false);
    }
  };

  const handleJumpToTime = (ms: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = ms / 1000;
      setCurrentTimeMs(ms);
    }
  };

  const handleManualRepBoundaryAdjust = async (repIndex: number, deltaStartMs: number, deltaEndMs: number) => {
    if (!currentAnalysis || !landmarkSeries || !selectedSession) return;
    const updatedReps = currentAnalysis.repetitions.map((r) =>
      r.index === repIndex
        ? {
            ...r,
            startMs: Math.max(0, r.startMs + deltaStartMs),
            endMs: Math.max(r.startMs + 400, r.endMs + deltaEndMs),
          }
        : r,
    );

    const baseline = computeBaselineFromFrames(landmarkSeries.frames, 1500);
    const frameMetrics: FrameMetrics[] = landmarkSeries.frames.map((f) =>
      extractFrameMetrics(f.landmarks, f.worldLandmarks, baseline ?? undefined),
    );
    const segments = updatedReps.map((r) => {
      const startFrame = Math.max(
        0,
        landmarkSeries.frames.findIndex((f) => f.timestampMs >= r.startMs),
      );
      let endFrame = landmarkSeries.frames.length - 1;
      for (let i = landmarkSeries.frames.length - 1; i >= 0; i--) {
        if (landmarkSeries.frames[i].timestampMs <= r.endMs) {
          endFrame = i;
          break;
        }
      }
      return {
        index: r.index,
        startMs: r.startMs,
        endMs: r.endMs,
        peakMs: Math.round((r.startMs + r.endMs) / 2),
        startFrame,
        endFrame: Math.max(startFrame, endFrame),
        romDeg: r.metrics.romDeg ?? 0,
      };
    });

    const reEvaluated = evaluateExercise(
      selectedSession.exercise,
      landmarkSeries.frames,
      frameMetrics,
      segments,
      settings.thresholds,
      settings.aggregationRule,
    );

    await analysisRepo.saveAnalysis({
      ...currentAnalysis,
      repetitions: reEvaluated.repetitions,
      suggestedScores: reEvaluated.suggestedScores,
    });
    pushToast('success', `Batas repetisi #${repIndex} diperbarui & skor saran dihitung ulang.`);
  };

  const handleSyncComparePlay = async () => {
    if (preCompareVideoRef.current && postCompareVideoRef.current) {
      preCompareVideoRef.current.currentTime = 0;
      postCompareVideoRef.current.currentTime = 0;
      await Promise.allSettled([
        preCompareVideoRef.current.play(),
        postCompareVideoRef.current.play(),
      ]);
    }
  };

  if (sessions !== undefined && sessions.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Analisis Video &amp; Pose Estimation</h1>
        <EmptyState
          title="Belum Ada Sesi Video"
          description="Unggah atau rekam video terlebih dahulu di menu Sesi & Rekaman untuk menjalankan analisis pose."
          icon={<Film className="h-6 w-6" />}
          action={
            <Link
              to="/sessions"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white"
            >
              Ke Sesi &amp; Rekaman
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analisis Video &amp; Pose Estimation</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Pose estimation 2D satu kamera memiliki keterbatasan oklusi alat Cadillac; saran skor
            wajib ditinjau penilai di menu Penilaian.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {oppositeSession && (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className="rounded-xl border border-blush-200 bg-blush-50 px-3.5 py-2 text-xs font-semibold text-blush-900 hover:bg-blush-100"
            >
              {compareMode ? 'Tutup Perbandingan PRE vs POST' : 'Bandingkan PRE vs POST'}
            </button>
          )}
          <button
            type="button"
            disabled={running || !videoUrl}
            onClick={handleRunAnalysis}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sage-600 to-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {running ? 'Menganalisis...' : 'Jalankan Analisis Pose'}
          </button>
        </div>
      </div>

      {/* Session Selector */}
      <Card title="Pilih Sesi">
        <select
          value={selectedSessionId}
          onChange={(e) => setSelectedSessionId(e.target.value)}
          className="w-full max-w-xl rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          {(sessions ?? []).map((s) => {
            const p = participantMap.get(s.participantId);
            return (
              <option key={s.id} value={s.id}>
                {p?.code ?? '??'} • {EXERCISES[s.exercise].nameId} • {s.condition}{' '}
                {s.videoBlobId ? '(Video tersedia)' : '(Tanpa file video)'}
              </option>
            );
          })}
        </select>

        {running && (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-xs text-slate-600">
              <span>{progressText}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-blush-100">
              <div
                className="h-full bg-sage-600 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </Card>

      {/* Side-by-side PRE vs POST comparison */}
      {compareMode && selectedSession && oppositeSession && (
        <Card
          title="Perbandingan Berdampingan PRE vs POST"
          action={
            <button
              type="button"
              onClick={handleSyncComparePlay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Play className="h-3.5 w-3.5" />
              Putar Sinkron
            </button>
          }
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold">
                {selectedSession.condition} — {EXERCISES[selectedSession.exercise].nameId}
              </p>
              {videoUrl ? (
                <video ref={preCompareVideoRef} src={videoUrl} controls className="w-full rounded-xl bg-black" />
              ) : (
                <div className="rounded-xl bg-slate-100 p-6 text-center text-xs text-slate-500">
                  Tidak ada blob video untuk sesi {selectedSession.condition}.
                </div>
              )}
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold">
                {oppositeSession.condition} — {EXERCISES[oppositeSession.exercise].nameId}
              </p>
              {comparePostUrl ? (
                <video
                  ref={postCompareVideoRef}
                  src={comparePostUrl}
                  controls
                  className="w-full rounded-xl bg-black"
                />
              ) : (
                <div className="rounded-xl bg-slate-100 p-6 text-center text-xs text-slate-500">
                  Tidak ada blob video untuk sesi {oppositeSession.condition}.
                </div>
              )}
            </div>
          </div>

          {currentAnalysis && oppositeAnalysis && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-blush-200 text-slate-500">
                    <th className="py-2 pr-3">Indikator</th>
                    <th className="py-2 pr-3">Saran {selectedSession.condition}</th>
                    <th className="py-2">Saran {oppositeSession.condition}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blush-100">
                  {EXERCISES[selectedSession.exercise].indicators.map((ind) => (
                    <tr key={ind.id}>
                      <td className="py-2 pr-3 font-semibold">
                        {ind.id} — {ind.nameId}
                      </td>
                      <td className="py-2 pr-3">
                        Skor {currentAnalysis.suggestedScores[ind.id]?.score ?? 0}
                      </td>
                      <td className="py-2">
                        Skor {oppositeAnalysis.suggestedScores[ind.id]?.score ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Main Player + Suggestions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Pemutar Video &amp; Overlay Skeleton" className="lg:col-span-2">
          {videoUrl ? (
            <div className="relative overflow-hidden rounded-xl bg-black">
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                onTimeUpdate={(e) => setCurrentTimeMs(Math.round(e.currentTarget.currentTime * 1000))}
                className="max-h-96 w-full"
              />
              <canvas
                ref={canvasRef}
                width={640}
                height={360}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40">
              Sesi ini tidak memiliki file video lokal (mis. sesi contoh sintetis). Unggah atau
              rekam video di menu Sesi &amp; Rekaman untuk menjalankan pemutar dan deteksi pose.
            </div>
          )}

          {/* Synchronized metric chart */}
          {chartData.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Grafik Metrik Tersinkron (klik grafik untuk melompat ke frame)
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    onClick={(state) => {
                      const idx = state?.activeTooltipIndex;
                      if (typeof idx === 'number' && chartData[idx]) {
                        handleJumpToTime(chartData[idx].timestampMs);
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="timeSec" unit="s" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <ReferenceLine
                      x={Number((currentTimeMs / 1000).toFixed(2))}
                      stroke="#C55C80"
                      strokeDasharray="3 3"
                    />
                    <Line
                      type="monotone"
                      dataKey="trunkAngleDeg"
                      name="Sudut Trunk (°)"
                      stroke="#497F62"
                      dot={false}
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="shoulderDropPct"
                      name="Elevasi Bahu (%)"
                      stroke="#DF7D9E"
                      dot={false}
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </Card>

        {/* Suggested Scores & Evidence */}
        <Card title="Saran Skor Otomatis &amp; Bukti" floralAccent>
          {!currentAnalysis ? (
            <p className="text-xs text-slate-500">
              Klik <strong>Jalankan Analisis Pose</strong> untuk menghasilkan segmentasi repetisi
              dan saran skor.
            </p>
          ) : (
            <div className="space-y-3">
              {currentAnalysis.cameraQualityWarnings &&
                currentAnalysis.cameraQualityWarnings.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-900">
                    {currentAnalysis.cameraQualityWarnings.map((w) => (
                      <p key={w} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </p>
                    ))}
                  </div>
                )}

              {selectedSession &&
                EXERCISES[selectedSession.exercise].indicators.map((ind) => {
                  const sug = currentAnalysis.suggestedScores[ind.id];
                  return (
                    <div
                      key={ind.id}
                      className="rounded-xl border border-blush-200/80 bg-blush-50/30 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/30"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          {ind.id} — {ind.nameId}
                        </span>
                        <Badge
                          variant={
                            (sug?.score ?? 0) === 0
                              ? 'success'
                              : (sug?.score ?? 0) === 1
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          Saran: {sug?.score ?? 0}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Kepercayaan landmark:{' '}
                        {sug ? `${Math.round(sug.confidence * 100)}%` : '—'}
                      </p>
                      {sug?.evidence.map((ev, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleJumpToTime(ev.timestampMs)}
                          className="mt-1.5 block w-full rounded-lg bg-white px-2.5 py-1.5 text-left text-[11px] text-slate-700 hover:bg-sage-50 dark:bg-slate-900 dark:text-slate-300"
                        >
                          ▶ {(ev.timestampMs / 1000).toFixed(2)}s (Rep {ev.repetitionIndex ?? 1}):{' '}
                          {ev.messageId}
                        </button>
                      ))}
                    </div>
                  );
                })}

              {/* Repetitions timeline + manual override */}
              <div className="border-t border-blush-100 pt-3 dark:border-slate-800">
                <p className="mb-2 text-xs font-semibold">
                  Segmentasi Repetisi ({currentAnalysis.repetitions.length})
                </p>
                <div className="space-y-1.5">
                  {currentAnalysis.repetitions.map((rep) => (
                    <div
                      key={rep.index}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] dark:border-slate-800"
                    >
                      <button
                        type="button"
                        onClick={() => handleJumpToTime(rep.startMs)}
                        className="font-semibold text-sage-700 hover:underline dark:text-sage-300"
                      >
                        Rep #{rep.index}: {(rep.startMs / 1000).toFixed(1)}s–
                        {(rep.endMs / 1000).toFixed(1)}s
                      </button>
                      {landmarkSeries && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => handleManualRepBoundaryAdjust(rep.index, -200, 0)}
                            className="rounded border px-1.5 py-0.5 hover:bg-slate-100"
                            title="Majukan awal repetisi 0.2s"
                          >
                            −0.2s
                          </button>
                          <button
                            type="button"
                            onClick={() => handleManualRepBoundaryAdjust(rep.index, 0, 200)}
                            className="rounded border px-1.5 py-0.5 hover:bg-slate-100"
                            title="Perpanjang akhir repetisi 0.2s"
                          >
                            +0.2s
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <Link
                to="/scoring"
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sage-700"
              >
                <ClipboardCheck className="h-4 w-4" />
                Tinjau &amp; Tetapkan Skor Final Penilai
              </Link>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
