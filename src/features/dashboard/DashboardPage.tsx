import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { FloralDivider } from '../../components/ui/WellnessMotifs';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import type { ExerciseType } from '../../core/exercises/types';
import { computeDeltaS, computeTotalScore } from '../../core/scoring/categories';
import { db } from '../../db/schema';
import { seedDemoData } from '../../db/seed';
import { useAppStore } from '../../stores/useAppStore';

function computeSimpleMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function DashboardPage() {
  const { t, pushToast } = useAppStore();
  const [seeding, setSeeding] = useState(false);

  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const raterScores = useLiveQuery(() => db.raterScores.toArray(), []);
  const interventions = useLiveQuery(() => db.correctionInterventions.toArray(), []);
  const analyses = useLiveQuery(() => db.analysisResults.toArray(), []);

  const stats = useMemo(() => {
    const pList = participants ?? [];
    const sList = sessions ?? [];
    const rList = raterScores ?? [];
    const iList = interventions ?? [];
    const aList = analyses ?? [];

    const consentedCount = pList.filter((p) => p.consent).length;
    const scoredSessionIds = new Set(rList.map((r) => r.sessionId));

    const exerciseCounts: Record<ExerciseType, { pre: number; post: number }> = {
      rollBack: { pre: 0, post: 0 },
      legSprings: { pre: 0, post: 0 },
      swan: { pre: 0, post: 0 },
    };

    for (const s of sList) {
      if (s.condition === 'PRE') exerciseCounts[s.exercise].pre += 1;
      else exerciseCounts[s.exercise].post += 1;
    }

    // Hitung median ΔS per gerakan dari skor penilai (ambil rata-rata/skor pertama per sesi di Fase 1)
    const sessionScoreMap = new Map<string, number>();
    for (const s of sList) {
      const scoresForSession = rList.filter((r) => r.sessionId === s.id);
      if (scoresForSession.length === 0) continue;
      const indicatorIds = EXERCISES[s.exercise].indicators.map((ind) => ind.id);
      const totals = scoresForSession.map((rs) =>
        computeTotalScore(rs.indicatorScores, indicatorIds),
      );
      const med = computeSimpleMedian(totals);
      if (med !== null) sessionScoreMap.set(s.id, med);
    }

    const medianDeltaByExercise: Record<ExerciseType, { median: number | null; n: number }> = {
      rollBack: { median: null, n: 0 },
      legSprings: { median: null, n: 0 },
      swan: { median: null, n: 0 },
    };

    const completenessAlerts: string[] = [];

    for (const ex of EXERCISE_ORDER) {
      const deltas: number[] = [];
      for (const p of pList) {
        const pre = sList.find(
          (s) => s.participantId === p.id && s.exercise === ex && s.condition === 'PRE',
        );
        const post = sList.find(
          (s) => s.participantId === p.id && s.exercise === ex && s.condition === 'POST',
        );

        if (p.consent) {
          if (!pre) {
            completenessAlerts.push(`${p.code} belum punya sesi PRE ${EXERCISES[ex].nameId}`);
          } else if (!scoredSessionIds.has(pre.id)) {
            completenessAlerts.push(`${p.code} sesi PRE ${EXERCISES[ex].nameId} belum dinilai`);
          }
          if (!post) {
            completenessAlerts.push(`${p.code} belum punya sesi POST ${EXERCISES[ex].nameId}`);
          } else if (!scoredSessionIds.has(post.id)) {
            completenessAlerts.push(`${p.code} sesi POST ${EXERCISES[ex].nameId} belum dinilai`);
          }
        }

        if (pre && post) {
          const preVal = sessionScoreMap.get(pre.id);
          const postVal = sessionScoreMap.get(post.id);
          if (preVal !== undefined && postVal !== undefined) {
            deltas.push(computeDeltaS(preVal, postVal).delta);
          }
        }
      }

      medianDeltaByExercise[ex] = {
        median: computeSimpleMedian(deltas),
        n: deltas.length,
      };
    }

    const hasPre = sList.some((s) => s.condition === 'PRE');
    const hasPost = sList.some((s) => s.condition === 'POST');
    const hasAnalysis = aList.length > 0;
    const hasScores = rList.length > 0;
    const hasInterventions = iList.length > 0;
    const hasPairedStats = EXERCISE_ORDER.some((ex) => medianDeltaByExercise[ex].n >= 2);

    const steps = [
      { label: '1. Pemilihan Peserta', done: consentedCount > 0 },
      { label: '2. Standardisasi', done: sList.length > 0 },
      { label: '3. Video Awal (PRE)', done: hasPre },
      { label: '4. Identifikasi Kesalahan', done: hasAnalysis || hasScores },
      { label: '5. Intervensi Koreksi', done: hasInterventions },
      { label: '6. Video Setelah Koreksi', done: hasPost },
      { label: '7. Penilaian Rubrik', done: hasScores },
      { label: '8. Analisis Statistik', done: hasPairedStats },
    ];

    return {
      totalParticipants: pList.length,
      consentedCount,
      totalSessions: sList.length,
      scoredCount: scoredSessionIds.size,
      interventionsCount: iList.length,
      exerciseCounts,
      medianDeltaByExercise,
      completenessAlerts,
      steps,
    };
  }, [participants, sessions, raterScores, interventions, analyses]);

  const handleLoadSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoData();
      pushToast(
        'success',
        `Berhasil memuat ${res.participantsCount} peserta & ${res.sessionsCount} sesi contoh sintetis.`,
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    } finally {
      setSeeding(false);
    }
  };

  if (participants !== undefined && participants.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.dashboard.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.dashboard.subtitle}</p>
        </div>

        <EmptyState
          title={t.dashboard.emptyTitle}
          description={t.dashboard.emptyDescription}
          icon={<Database className="h-6 w-6" />}
          action={
            <>
              <button
                type="button"
                onClick={handleLoadSeed}
                disabled={seeding}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {seeding ? t.common.loading : t.common.loadSeedData}
              </button>
              <Link
                to="/participants"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Users className="h-4 w-4" />
                {t.participants.addParticipant}
              </Link>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.dashboard.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.dashboard.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/participants"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Kelola Peserta
          </Link>
          <Link
            to="/statistics"
            className="rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Lihat Statistik
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {t.dashboard.totalParticipants}
            </span>
            <Users className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold">{stats.totalParticipants}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.consentedCount} ber-consent aktif
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {t.dashboard.totalSessions}
            </span>
            <Video className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold">{stats.totalSessions}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            RB {stats.exerciseCounts.rollBack.pre}/{stats.exerciseCounts.rollBack.post} • LS{' '}
            {stats.exerciseCounts.legSprings.pre}/{stats.exerciseCounts.legSprings.post} • SW{' '}
            {stats.exerciseCounts.swan.pre}/{stats.exerciseCounts.swan.post}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {t.dashboard.scoredSessions}
            </span>
            <ClipboardCheck className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold">{stats.scoredCount}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Dari {stats.totalSessions} sesi terekam
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {t.dashboard.interventionsCount}
            </span>
            <Sparkles className="h-5 w-5 text-brand-600" />
          </div>
          <p className="mt-2 text-3xl font-bold">{stats.interventionsCount}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Catatan koreksi spesifik gerakan
          </p>
        </Card>
      </div>

      {/* 8-step research procedure stepper */}
      <FloralDivider label="Alur Penelitian & Keseimbangan Gerak" />
      <Card title={t.dashboard.procedureTitle} floralAccent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stats.steps.map((step) => (
            <div
              key={step.label}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${
                step.done
                  ? 'border-sage-200 bg-sage-50/90 text-sage-900 dark:border-sage-900/60 dark:bg-sage-950/30 dark:text-sage-200'
                  : 'border-blush-200/80 bg-blush-50/40 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400'
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <span className="h-4 w-4 shrink-0 rounded-full border-2 border-slate-300 dark:border-slate-600" />
              )}
              <span className="font-medium">{step.label}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Median ΔS per exercise */}
        <Card
          title={t.dashboard.medianDeltaTitle}
          subtitle="ΔS > 0 berarti skor kesalahan menurun setelah koreksi (membaik)."
        >
          <div className="space-y-3">
            {EXERCISE_ORDER.map((ex) => {
              const info = stats.medianDeltaByExercise[ex];
              return (
                <div
                  key={ex}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 dark:border-slate-800"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {EXERCISES[ex].nameId}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pasangan PRE–POST dinilai: n = {info.n}
                    </p>
                  </div>
                  <div className="text-right">
                    {info.median === null ? (
                      <Badge variant="neutral">Belum cukup data</Badge>
                    ) : (
                      <Badge
                        variant={
                          info.median > 0 ? 'success' : info.median < 0 ? 'danger' : 'warning'
                        }
                      >
                        Median ΔS = {info.median > 0 ? `+${info.median}` : info.median}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Completeness warnings */}
        <Card
          title={t.dashboard.completenessAlertsTitle}
          subtitle="Memastikan setiap peserta memiliki pasangan lengkap 3 gerakan × PRE & POST."
        >
          {stats.completenessAlerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{t.dashboard.allComplete}</span>
            </div>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {stats.completenessAlerts.map((alert) => (
                <li
                  key={alert}
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{alert}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
