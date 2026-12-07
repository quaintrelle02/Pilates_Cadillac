import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  Camera,
  Film,
  Lock,
  Square,
  Trash2,
  Unlock,
  Upload,
  Video,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import type { CameraView, ConditionType, ExerciseType } from '../../core/exercises/types';
import { estimateImageBrightness } from '../../core/metrics/calibration';
import { sessionRepo } from '../../db/repositories';
import { db } from '../../db/schema';
import type { Session } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';

export function SessionsPage() {
  const { settings, pushToast } = useAppStore();

  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.orderBy('createdAt').reverse().toArray(), []);

  const [participantId, setParticipantId] = useState('');
  const [exercise, setExercise] = useState<ExerciseType>('rollBack');
  const [condition, setCondition] = useState<ConditionType>('PRE');

  // Protocol fields
  const [repetitionsPlanned, setRepetitionsPlanned] = useState(settings.repetitionsDefault);
  const [springSetting, setSpringSetting] = useState(EXERCISES.rollBack.defaultProtocol.springSetting);
  const [startPosition, setStartPosition] = useState(EXERCISES.rollBack.defaultProtocol.startPosition);
  const [cameraView, setCameraView] = useState<CameraView>(EXERCISES.rollBack.defaultProtocol.cameraView);
  const [cameraDistanceNote, setCameraDistanceNote] = useState(
    EXERCISES.rollBack.defaultProtocol.cameraDistanceNote,
  );
  const [cameraAngleNote, setCameraAngleNote] = useState(
    EXERCISES.rollBack.defaultProtocol.cameraAngleNote,
  );
  const [instructionText, setInstructionText] = useState(
    EXERCISES.rollBack.defaultProtocol.instructionText,
  );

  // PRE -> POST lock & override
  const [unlockOverride, setUnlockOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  // Video source state
  const [inputMode, setInputMode] = useState<'upload' | 'recorded'>('upload');
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);

  // Webcam recording state
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [brightnessLabel, setBrightnessLabel] = useState<string>('Belum diukur');

  const [deletingSession, setDeletingSession] = useState<Session | null>(null);

  const consentedParticipants = useMemo(
    () => (participants ?? []).filter((p) => p.consent),
    [participants],
  );

  useEffect(() => {
    if (!participantId && consentedParticipants.length > 0) {
      setParticipantId(consentedParticipants[0].id);
    }
  }, [participantId, consentedParticipants]);

  const matchingPreSession = useMemo(() => {
    if (condition !== 'POST' || !participantId || !sessions) return undefined;
    return sessions.find(
      (s) => s.participantId === participantId && s.exercise === exercise && s.condition === 'PRE',
    );
  }, [condition, participantId, exercise, sessions]);

  const isLockedByPre = condition === 'POST' && Boolean(matchingPreSession) && !unlockOverride;

  // Sync protocol fields when exercise or matchingPreSession changes
  useEffect(() => {
    if (condition === 'POST' && matchingPreSession && !unlockOverride) {
      setRepetitionsPlanned(matchingPreSession.repetitionsPlanned);
      setSpringSetting(matchingPreSession.springSetting);
      setStartPosition(matchingPreSession.startPosition);
      setCameraView(matchingPreSession.cameraView);
      setCameraDistanceNote(matchingPreSession.cameraDistanceNote);
      setCameraAngleNote(matchingPreSession.cameraAngleNote);
      setInstructionText(matchingPreSession.instructionText);
      return;
    }

    const def = EXERCISES[exercise].defaultProtocol;
    setRepetitionsPlanned(settings.repetitionsDefault);
    setSpringSetting(def.springSetting);
    setStartPosition(def.startPosition);
    setCameraView(def.cameraView);
    setCameraDistanceNote(def.cameraDistanceNote);
    setCameraAngleNote(def.cameraAngleNote);
    setInstructionText(def.instructionText);
  }, [exercise, condition, matchingPreSession, unlockOverride, settings.repetitionsDefault]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [pendingPreviewUrl]);

  const handleVideoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingBlob(file);
    setPendingPreviewUrl(URL.createObjectURL(file));
    pushToast('info', `Video "${file.name}" siap disimpan ke sesi.`);
  };

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  };

  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
        await videoPreviewRef.current.play();
      }
    } catch {
      pushToast(
        'error',
        'Izin kamera ditolak atau kamera tidak ditemukan. Gunakan mode Upload Video.',
      );
    }
  };

  const checkPreviewBrightness = () => {
    const v = videoPreviewRef.current;
    if (!v || v.videoWidth === 0) return;
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const luma = estimateImageBrightness(ctx.getImageData(0, 0, c.width, c.height));
    setBrightnessLabel(
      luma < 55
        ? `Redup (${Math.round(luma)}) — tambah cahaya`
        : luma > 220
          ? `Terlalu terang (${Math.round(luma)})`
          : `Baik (${Math.round(luma)})`,
    );
  };

  const handleStartRecording = () => {
    if (!streamRef.current) return;
    checkPreviewBrightness();
    setCountdown(3);
    let current = 3;
    const timer = window.setInterval(() => {
      current -= 1;
      if (current > 0) {
        setCountdown(current);
      } else {
        window.clearInterval(timer);
        setCountdown(null);
        chunksRef.current = [];
        const recorder = new MediaRecorder(streamRef.current!);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'video/webm' });
          if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
          setPendingBlob(blob);
          setPendingPreviewUrl(URL.createObjectURL(blob));
          setIsRecording(false);
          pushToast('success', 'Rekaman webcam selesai dan siap disimpan ke sesi.');
        };
        recorderRef.current = recorder;
        recorder.start();
        setIsRecording(true);
      }
    }, 1000);
  };

  const handleStopRecording = () => {
    recorderRef.current?.stop();
  };

  const handleCreateSession = async () => {
    if (!participantId) {
      pushToast('warning', 'Pilih peserta ber-consent terlebih dahulu.');
      return;
    }
    if (condition === 'POST' && unlockOverride && !overrideReason.trim()) {
      pushToast('warning', 'Alasan override wajib diisi jika mengubah protokol PRE pada sesi POST.');
      return;
    }

    try {
      const created = await sessionRepo.create({
        participantId,
        exercise,
        condition,
        repetitionsPlanned,
        springSetting,
        startPosition,
        cameraView,
        cameraDistanceNote,
        cameraAngleNote,
        instructionText,
        overrideReason: unlockOverride ? overrideReason.trim() : undefined,
        source: inputMode,
      });

      if (pendingBlob && settings.saveVideoBlob) {
        await sessionRepo.saveVideoBlob(created.id, pendingBlob);
      }

      setPendingBlob(null);
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
        setPendingPreviewUrl(null);
      }
      setUnlockOverride(false);
      setOverrideReason('');
      pushToast('success', `Sesi ${EXERCISES[exercise].nameId} (${condition}) berhasil disimpan.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat sesi.');
    }
  };

  const participantMap = useMemo(
    () => new Map((participants ?? []).map((p) => [p.id, p])),
    [participants],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Sesi, Standardisasi &amp; Rekaman</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Pengaturan pegas, posisi awal, sudut kamera, dan instruksi dijaga identik antara PRE dan
          POST. Hanya peserta ber-consent yang dapat direkam.
        </p>
      </div>

      {consentedParticipants.length === 0 ? (
        <EmptyState
          title="Belum Ada Peserta dengan Informed Consent"
          description="Tambahkan peserta dengan status Informed Consent aktif di menu Peserta sebelum membuat sesi atau merekam video."
          icon={<Video className="h-6 w-6" />}
          action={
            <Link
              to="/participants"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Buka Manajemen Peserta
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Standardization Form */}
          <Card
            floralAccent
            title="1. Pemilihan &amp; Standardisasi Protokol"
            subtitle={EXERCISES[exercise].recommendedCameraNotesId}
          >
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium">Peserta (Consent Aktif)</label>
                  <select
                    value={participantId}
                    onChange={(e) => setParticipantId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {consentedParticipants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} ({p.experienceLevel})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium">Gerakan</label>
                  <select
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
                  <label className="block text-xs font-medium">Kondisi</label>
                  <select
                    value={condition}
                    onChange={(e) => {
                      setCondition(e.target.value as ConditionType);
                      setUnlockOverride(false);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="PRE">PRE (Sebelum Koreksi)</option>
                    <option value="POST">POST (Setelah Koreksi)</option>
                  </select>
                </div>
              </div>

              {condition === 'POST' && matchingPreSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-200 bg-sage-50/80 px-3 py-2 text-xs text-sage-900 dark:border-sage-800 dark:bg-sage-950/30 dark:text-sage-200">
                  <span className="inline-flex items-center gap-1.5">
                    {isLockedByPre ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    {isLockedByPre
                      ? 'Protokol otomatis disalin & dikunci sesuai sesi PRE.'
                      : 'Mode override aktif — wajib catat alasan.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUnlockOverride((v) => !v)}
                    className="font-semibold underline"
                  >
                    {isLockedByPre ? 'Buka Kunci (Override)' : 'Kunci Kembali'}
                  </button>
                </div>
              )}

              {condition === 'POST' && unlockOverride && (
                <div>
                  <label className="block text-xs font-medium text-blush-800 dark:text-blush-300">
                    Alasan Override Protokol PRE *
                  </label>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Contoh: penyesuaian pegas karena kelelahan atau sudut kamera bergeser"
                    className="mt-1 w-full rounded-xl border border-blush-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium">Pengaturan Pegas</label>
                  <input
                    type="text"
                    value={springSetting}
                    readOnly={isLockedByPre}
                    onChange={(e) => setSpringSetting(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs read-only:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:read-only:bg-slate-800/50"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium">Sudut Kamera</label>
                    <select
                      value={cameraView}
                      disabled={isLockedByPre}
                      onChange={(e) => setCameraView(e.target.value as CameraView)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="side">Tampak Samping</option>
                      <option value="front">Tampak Depan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium">Repetisi</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={repetitionsPlanned}
                      readOnly={isLockedByPre}
                      onChange={(e) => setRepetitionsPlanned(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs read-only:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium">Posisi Awal &amp; Jarak/Sudut</label>
                <textarea
                  rows={2}
                  value={startPosition}
                  readOnly={isLockedByPre}
                  onChange={(e) => setStartPosition(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs read-only:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-medium">Instruksi Baku Peserta</label>
                <textarea
                  rows={2}
                  value={instructionText}
                  readOnly={isLockedByPre}
                  onChange={(e) => setInstructionText(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs read-only:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </Card>

          {/* Video Upload or Webcam Recording */}
          <Card title="2. Rekam via Webcam atau Upload Video">
            <div className="mb-4 inline-flex rounded-xl border border-blush-200 bg-blush-50/40 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  stopWebcam();
                  setInputMode('upload');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  inputMode === 'upload' ? 'bg-sage-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Video
              </button>
              <button
                type="button"
                onClick={() => setInputMode('recorded')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  inputMode === 'recorded' ? 'bg-sage-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                Rekam Webcam
              </button>
            </div>

            {inputMode === 'upload' ? (
              <div className="space-y-3">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blush-300 bg-blush-50/30 p-6 text-center hover:bg-blush-50/60 dark:border-slate-700 dark:bg-slate-800/30">
                  <Upload className="mb-2 h-7 w-7 text-sage-600" />
                  <span className="text-sm font-medium">Pilih file video (.mp4 / .webm)</span>
                  <span className="mt-1 text-xs text-slate-500">
                    Diproses 100% lokal di browser; tidak diunggah ke server.
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/*"
                    onChange={handleVideoFileChange}
                    className="hidden"
                  />
                </label>

                {pendingPreviewUrl && (
                  <video
                    src={pendingPreviewUrl}
                    controls
                    className="max-h-56 w-full rounded-xl bg-black"
                  />
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-xl bg-slate-900">
                  <video
                    ref={videoPreviewRef}
                    muted
                    playsInline
                    className="h-56 w-full object-cover"
                  />
                  {/* Silhouette guide overlay */}
                  <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-dashed border-sage-300/70">
                    <span className="absolute left-2 top-2 rounded bg-black/55 px-2 py-0.5 text-[11px] text-white">
                      Panduan Bingkai: pastikan seluruh tubuh (kepala–kaki) terlihat •{' '}
                      {cameraView === 'side' ? 'Tampak Samping' : 'Tampak Depan'}
                    </span>
                  </div>
                  {countdown !== null && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-5xl font-bold text-white">
                      {countdown}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    Pencahayaan: <strong>{brightnessLabel}</strong>
                  </span>
                  <div className="flex gap-2">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={startWebcam}
                        className="rounded-xl bg-sage-600 px-3 py-1.5 font-semibold text-white hover:bg-sage-700"
                      >
                        Aktifkan Kamera
                      </button>
                    ) : !isRecording ? (
                      <>
                        <button
                          type="button"
                          onClick={handleStartRecording}
                          className="rounded-xl bg-blush-600 px-3 py-1.5 font-semibold text-white hover:bg-blush-700"
                        >
                          Mulai Rekam (Hitung Mundur 3s)
                        </button>
                        <button
                          type="button"
                          onClick={stopWebcam}
                          className="rounded-xl border border-slate-300 px-3 py-1.5 font-medium"
                        >
                          Tutup Kamera
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 font-semibold text-white"
                      >
                        <Square className="h-3.5 w-3.5" />
                        Stop Rekam
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleCreateSession}
              className="mt-5 w-full rounded-xl bg-gradient-to-r from-sage-600 to-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
            >
              Simpan Sesi {EXERCISES[exercise].nameId} ({condition})
            </button>
          </Card>
        </div>
      )}

      {/* Session List */}
      <Card title="Daftar Sesi Terdaftar">
        {(sessions ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada sesi tersimpan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-blush-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Peserta</th>
                  <th className="py-2 pr-3">Gerakan</th>
                  <th className="py-2 pr-3">Kondisi</th>
                  <th className="py-2 pr-3">Sumber &amp; Video</th>
                  <th className="py-2 pr-3">Sudut</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blush-100 dark:divide-slate-800">
                {(sessions ?? []).map((s) => {
                  const p = participantMap.get(s.participantId);
                  return (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-semibold">{p?.code ?? '??'}</td>
                      <td className="py-2.5 pr-3">{EXERCISES[s.exercise].nameId}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={s.condition === 'PRE' ? 'info' : 'success'}>
                          {s.condition}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        {s.source} {s.videoBlobId ? '• Video tersimpan' : '• Tanpa blob'}
                      </td>
                      <td className="py-2.5 pr-3">
                        {s.cameraView === 'side' ? 'Samping' : 'Depan'}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/analysis?sessionId=${s.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-sage-200 bg-sage-50 px-2.5 py-1 text-xs font-medium text-sage-800 hover:bg-sage-100"
                          >
                            <Film className="h-3.5 w-3.5" />
                            Analisis
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeletingSession(s)}
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Hapus sesi"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deletingSession)}
        title="Hapus Sesi Ini?"
        description="Video, seri landmark, hasil analisis, dan skor penilai untuk sesi ini akan ikut terhapus."
        confirmLabel="Hapus"
        cancelLabel="Batal"
        danger
        onConfirm={async () => {
          if (!deletingSession) return;
          await sessionRepo.deleteCascade(deletingSession.id);
          setDeletingSession(null);
          pushToast('info', 'Sesi dihapus.');
        }}
        onCancel={() => setDeletingSession(null)}
      />
    </div>
  );
}
