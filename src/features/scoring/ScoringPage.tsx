import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ClipboardCheck, Plus, Sparkles, UserCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { FloralDivider } from '../../components/ui/WellnessMotifs';
import { DEFAULT_CORRECTION_LIBRARY } from '../../core/corrections/library.default';
import { EXERCISES } from '../../core/exercises/metadata';
import type { ErrorScore, IndicatorId } from '../../core/exercises/types';
import { computeConsensusScores, computeInterRaterAgreement } from '../../core/scoring/aggregation';
import {
  classifyErrorScore,
  computeDeltaS,
  computeTotalScore,
} from '../../core/scoring/categories';
import { interventionRepo, raterRepo, raterScoreRepo } from '../../db/repositories';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { RubricVisualGuide } from './RubricVisualGuide';

export function ScoringPage() {
  const { activeRater, setActiveRater, pushToast } = useAppStore();

  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.orderBy('createdAt').reverse().toArray(), []);
  const raters = useLiveQuery(() => db.raters.orderBy('code').toArray(), []);
  const allRaterScores = useLiveQuery(() => db.raterScores.toArray(), []);
  const allAnalyses = useLiveQuery(() => db.analysisResults.toArray(), []);

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [scoresDraft, setScoresDraft] = useState<Partial<Record<IndicatorId, ErrorScore>>>({});
  const [notesDraft, setNotesDraft] = useState('');
  const [newRaterCode, setNewRaterCode] = useState('');
  const [newRaterName, setNewRaterName] = useState('');
  const [showAddRater, setShowAddRater] = useState(false);
  const [showVisuals, setShowVisuals] = useState<Record<string, boolean>>({});
  const [justSavedErrors, setJustSavedErrors] = useState<IndicatorId[]>([]);

  const participantMap = useMemo(
    () => new Map((participants ?? []).map((p) => [p.id, p])),
    [participants],
  );

  // Auto-select first session
  useEffect(() => {
    if (!selectedSessionId && sessions && sessions.length > 0) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const selectedSession = useMemo(
    () => (sessions ?? []).find((s) => s.id === selectedSessionId),
    [sessions, selectedSessionId],
  );

  const selectedAnalysis = useMemo(
    () => (allAnalyses ?? []).find((a) => a.sessionId === selectedSessionId),
    [allAnalyses, selectedSessionId],
  );

  const scoresForSelectedSession = useMemo(
    () => (allRaterScores ?? []).filter((r) => r.sessionId === selectedSessionId),
    [allRaterScores, selectedSessionId],
  );

  // Populate draft when session or activeRater changes
  useEffect(() => {
    if (!selectedSession) return;
    const indIds = EXERCISES[selectedSession.exercise].indicators.map((i) => i.id);
    const existing = scoresForSelectedSession.find(
      (r) => r.raterId === (activeRater?.id ?? 'rater_utama'),
    );

    if (existing) {
      setScoresDraft({ ...existing.indicatorScores });
      setNotesDraft(existing.notes);
    } else {
      const initScores: Partial<Record<IndicatorId, ErrorScore>> = {};
      indIds.forEach((id) => {
        initScores[id] = selectedAnalysis?.suggestedScores[id]?.score ?? 0;
      });
      setScoresDraft(initScores);
      setNotesDraft('');
    }
    setJustSavedErrors([]);
  }, [selectedSession, activeRater, scoresForSelectedSession, selectedAnalysis]);

  const exerciseMeta = selectedSession ? EXERCISES[selectedSession.exercise] : null;
  const indicatorIds = useMemo(
    () => (exerciseMeta ? exerciseMeta.indicators.map((i) => i.id) : []),
    [exerciseMeta],
  );

  const totalScore = computeTotalScore(scoresDraft, indicatorIds);
  const categoryInfo = classifyErrorScore(totalScore);

  // Pair PRE/POST comparison for this participant + exercise
  const pairedComparison = useMemo(() => {
    if (!selectedSession || !sessions || !allRaterScores) return null;
    const oppositeCond = selectedSession.condition === 'PRE' ? 'POST' : 'PRE';
    const oppositeSession = sessions.find(
      (s) =>
        s.participantId === selectedSession.participantId &&
        s.exercise === selectedSession.exercise &&
        s.condition === oppositeCond,
    );
    if (!oppositeSession) return null;
    const oppositeRater = allRaterScores.find(
      (r) => r.sessionId === oppositeSession.id && r.raterId === (activeRater?.id ?? 'rater_utama'),
    ) ?? allRaterScores.find((r) => r.sessionId === oppositeSession.id);
    if (!oppositeRater) return null;
    const oppTotal = computeTotalScore(oppositeRater.indicatorScores, indicatorIds);
    const sPre = selectedSession.condition === 'PRE' ? totalScore : oppTotal;
    const sPost = selectedSession.condition === 'POST' ? totalScore : oppTotal;
    return {
      sPre,
      sPost,
      delta: computeDeltaS(sPre, sPost),
    };
  }, [selectedSession, sessions, allRaterScores, activeRater, indicatorIds, totalScore]);

  // Inter-rater agreement across all sessions between first 2 raters
  const interRaterSummary = useMemo(() => {
    if (!raters || raters.length < 2 || !allRaterScores || !sessions) return null;
    const r1 = raters[0];
    const r2 = raters[1];
    const r1Scores = allRaterScores.filter((s) => s.raterId === r1.id);
    const r2Scores = allRaterScores.filter((s) => s.raterId === r2.id);
    const sessionExMap = new Map(sessions.map((s) => [s.id, s.exercise]));
    const agreement = computeInterRaterAgreement(r1Scores, r2Scores, (sid) => {
      const ex = sessionExMap.get(sid);
      return ex ? EXERCISES[ex].indicators.map((i) => i.id) : [];
    });
    return { r1, r2, agreement };
  }, [raters, allRaterScores, sessions]);

  const consensusScores = useMemo(
    () => computeConsensusScores(scoresForSelectedSession, indicatorIds),
    [scoresForSelectedSession, indicatorIds],
  );

  const handleAcceptSystemSuggestions = () => {
    if (!selectedAnalysis) {
      pushToast('info', 'Belum ada analisis video otomatis untuk sesi ini.');
      return;
    }
    const next: Partial<Record<IndicatorId, ErrorScore>> = {};
    indicatorIds.forEach((id) => {
      next[id] = selectedAnalysis.suggestedScores[id]?.score ?? 0;
    });
    setScoresDraft(next);
    pushToast('success', 'Saran skor sistem diterapkan ke form penilai.');
  };

  const handleSaveScore = async () => {
    if (!selectedSession || !activeRater) return;
    await raterScoreRepo.upsert({
      sessionId: selectedSession.id,
      raterId: activeRater.id,
      indicatorScores: scoresDraft,
      notes: notesDraft.trim(),
    });
    const flagged = indicatorIds.filter((id) => (scoresDraft[id] ?? 0) >= 1);
    setJustSavedErrors(flagged);
    pushToast(
      'success',
      `Skor ${activeRater.code} tersimpan (S_total = ${totalScore}, ${categoryInfo.labelId}).`,
    );
  };

  const handleAddRater = async () => {
    if (!newRaterCode.trim()) return;
    try {
      const created = await raterRepo.create(newRaterCode, newRaterName);
      setActiveRater(created);
      setNewRaterCode('');
      setNewRaterName('');
      setShowAddRater(false);
      pushToast('success', `Penilai ${created.code} ditambahkan & diaktifkan.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menambah penilai.');
    }
  };

  const handleRecordIntervention = async () => {
    if (!selectedSession || justSavedErrors.length === 0) return;
    const cues = justSavedErrors
      .map((id) => `${id}: ${DEFAULT_CORRECTION_LIBRARY[id].verbalCue}`)
      .join(' | ');
    await interventionRepo.create({
      participantId: selectedSession.participantId,
      exercise: selectedSession.exercise,
      errorsIdentified: justSavedErrors,
      method: 'verbal',
      instructionText: cues,
    });
    pushToast(
      'success',
      `Intervensi koreksi untuk indikator ${justSavedErrors.join(', ')} dicatat.`,
    );
  };

  if (sessions !== undefined && sessions.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Penilaian Rubrik &amp; Multi-Penilai</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Penilai manusia meninjau saran sistem dan menetapkan skor final 0–2 per indikator.
          </p>
        </div>
        <EmptyState
          title="Belum Ada Sesi untuk Dinilai"
          description="Buat sesi rekaman/upload di menu Sesi & Rekaman, atau muat data contoh di Dashboard terlebih dahulu."
          icon={<ClipboardCheck className="h-6 w-6" />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Penilaian Rubrik &amp; Multi-Penilai</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Hasil otomatis adalah <strong>saran skor</strong>. Skor final ditetapkan penilai manusia
            untuk menjaga validitas metodologi observasi rubrik.
          </p>
        </div>

        {/* Rater switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-blush-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
            <UserCheck className="h-4 w-4 text-sage-600" />
            <span>Penilai:</span>
            <select
              value={activeRater?.id ?? ''}
              onChange={(e) => {
                const found = (raters ?? []).find((r) => r.id === e.target.value);
                if (found) setActiveRater(found);
              }}
              className="bg-transparent font-semibold focus:outline-none"
              aria-label="Pilih penilai aktif"
            >
              {(raters ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name ?? 'Penilai'}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => setShowAddRater((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-sage-200 bg-sage-50 px-3 py-1.5 text-xs font-medium text-sage-800 hover:bg-sage-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Penilai
          </button>
        </div>
      </div>

      {showAddRater && (
        <Card title="Tambah Penilai Baru">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium">Kode Penilai (mis. R2)</label>
              <input
                type="text"
                value={newRaterCode}
                onChange={(e) => setNewRaterCode(e.target.value)}
                placeholder="R2"
                className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm uppercase dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">Nama/Label (opsional)</label>
              <input
                type="text"
                value={newRaterName}
                onChange={(e) => setNewRaterName(e.target.value)}
                placeholder="Instruktur Pendamping"
                className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="button"
              onClick={handleAddRater}
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Simpan Penilai
            </button>
          </div>
        </Card>
      )}

      {/* Session Picker */}
      <Card title="Pilih Sesi untuk Dinilai">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="w-full max-w-xl rounded-xl border border-blush-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            aria-label="Pilih sesi"
          >
            {(sessions ?? []).map((s) => {
              const p = participantMap.get(s.participantId);
              const exName = EXERCISES[s.exercise].nameId;
              const scoredByActive = (allRaterScores ?? []).some(
                (r) => r.sessionId === s.id && r.raterId === activeRater?.id,
              );
              return (
                <option key={s.id} value={s.id}>
                  {p?.code ?? '??'} • {exName} • {s.condition} ({s.source}){' '}
                  {scoredByActive ? '✓ Sudah dinilai' : '• Belum dinilai'}
                </option>
              );
            })}
          </select>

          {selectedAnalysis && (
            <button
              type="button"
              onClick={handleAcceptSystemSuggestions}
              className="inline-flex items-center gap-2 rounded-xl border border-blush-300 bg-blush-50 px-3.5 py-2 text-xs font-semibold text-blush-900 hover:bg-blush-100 dark:border-blush-800 dark:bg-blush-950/40 dark:text-blush-200"
            >
              <Sparkles className="h-4 w-4" />
              Terima Saran Sistem
            </button>
          )}
        </div>
      </Card>

      {selectedSession && exerciseMeta && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Rubric 3 indicators */}
          <div className="space-y-4 lg:col-span-2">
            {exerciseMeta.indicators.map((ind) => {
              const currentScore = scoresDraft[ind.id] ?? 0;
              const suggestion = selectedAnalysis?.suggestedScores[ind.id];
              const isVisualOpen = showVisuals[ind.id] ?? true;

              return (
                <Card key={ind.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="info">{ind.id}</Badge>
                        <h3 className="text-base font-semibold">{ind.nameId}</h3>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {ind.descriptionId}
                      </p>
                    </div>

                    {suggestion && (
                      <div className="rounded-xl border border-sage-200 bg-sage-50/80 px-3 py-1.5 text-right text-xs dark:border-sage-800 dark:bg-sage-950/30">
                        <span className="font-semibold text-sage-800 dark:text-sage-200">
                          Saran Sistem: Skor {suggestion.score}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          Kepercayaan: {Math.round(suggestion.confidence * 100)}%
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Score buttons 0 / 1 / 2 */}
                  <div className="mt-4 grid grid-cols-3 gap-2.5">
                    {([0, 1, 2] as ErrorScore[]).map((val) => {
                      const active = currentScore === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            setScoresDraft((prev) => ({ ...prev, [ind.id]: val }))
                          }
                          className={`rounded-xl border px-3 py-2.5 text-left transition-all ${
                            active
                              ? val === 0
                                ? 'border-sage-500 bg-sage-100/90 text-sage-950 ring-2 ring-sage-400/50 dark:bg-sage-900/50 dark:text-sage-100'
                                : val === 1
                                  ? 'border-amber-400 bg-amber-50 text-amber-950 ring-2 ring-amber-300/60 dark:bg-amber-950/40 dark:text-amber-100'
                                  : 'border-blush-500 bg-blush-100 text-blush-950 ring-2 ring-blush-400/60 dark:bg-blush-950/50 dark:text-blush-100'
                              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold">Skor {val}</span>
                            {active && <Check className="h-4 w-4" />}
                          </div>
                          <span className="mt-0.5 block text-[11px] opacity-80">
                            {val === 0
                              ? 'Tidak ada kesalahan'
                              : val === 1
                                ? 'Kesalahan ringan'
                                : 'Kesalahan jelas'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {suggestion && suggestion.evidence.length > 0 && (
                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                      <span className="font-semibold">Bukti deteksi sistem: </span>
                      {suggestion.evidence[0].messageId} (frame #{suggestion.evidence[0].frameIndex}
                      )
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-blush-100 pt-2 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-500">
                      Contoh Visual &amp; Panduan Rubrik (seragam untuk semua penilai)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setShowVisuals((prev) => ({ ...prev, [ind.id]: !isVisualOpen }))
                      }
                      className="text-xs font-semibold text-sage-700 hover:underline dark:text-sage-300"
                    >
                      {isVisualOpen ? 'Sembunyikan' : 'Tampilkan'}
                    </button>
                  </div>
                  {isVisualOpen && (
                    <RubricVisualGuide indicatorId={ind.id} rubric={ind.rubric} />
                  )}
                </Card>
              );
            })}
          </div>

          {/* Right Summary & Save */}
          <div className="space-y-4">
            <Card title="Ringkasan Skor Sesi" floralAccent>
              <div className="space-y-3">
                <div className="rounded-xl border border-blush-200 bg-gradient-to-br from-blush-50/70 to-sage-50/70 p-4 text-center dark:border-slate-800 dark:from-slate-800 dark:to-slate-800">
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Total Skor Gerakan (S_total)
                  </p>
                  <p className="mt-1 text-4xl font-bold text-slate-900 dark:text-white">
                    {totalScore} <span className="text-base font-normal text-slate-500">/ 6</span>
                  </p>
                  <div className="mt-2">
                    <Badge variant={categoryInfo.badgeVariant}>{categoryInfo.labelId}</Badge>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Klasifikasi operasional yang diusulkan — bukan batas klinis tervalidasi.
                  </p>
                </div>

                {pairedComparison && (
                  <div className="rounded-xl border border-sage-200 bg-sage-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="font-semibold">Perbandingan Pasangan PRE vs POST</p>
                    <p className="mt-1">
                      PRE: <strong>{pairedComparison.sPre}</strong> • POST:{' '}
                      <strong>{pairedComparison.sPost}</strong>
                    </p>
                    <p className="mt-0.5 font-semibold text-sage-800 dark:text-sage-300">
                      ΔS = {pairedComparison.delta.delta} ({pairedComparison.delta.labelId})
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium" htmlFor="rater-notes">
                    Catatan Penilai
                  </label>
                  <textarea
                    id="rater-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Catat observasi postur, alasan menerima/mengubah saran sistem, atau kondisi alat."
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sage-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSaveScore}
                  className="w-full rounded-xl bg-gradient-to-r from-sage-600 to-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
                >
                  Simpan Skor Final ({activeRater?.code ?? 'R1'})
                </button>
              </div>
            </Card>

            {/* Correction suggestions triggered upon saving score >= 1 */}
            {justSavedErrors.length > 0 && (
              <Card title="Saran Koreksi Otomatis">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Terdeteksi skor kesalahan ≥ 1 pada:{' '}
                  <strong>{justSavedErrors.join(', ')}</strong>.
                </p>
                <ul className="mt-2 space-y-2 text-xs">
                  {justSavedErrors.map((id) => (
                    <li
                      key={id}
                      className="rounded-lg border border-blush-200 bg-blush-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <strong className="block text-blush-900 dark:text-blush-200">
                        {id} — {EXERCISES[selectedSession.exercise].indicators.find((i) => i.id === id)?.nameId}
                      </strong>
                      <span className="mt-0.5 block text-slate-700 dark:text-slate-300">
                        {DEFAULT_CORRECTION_LIBRARY[id].verbalCue}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={handleRecordIntervention}
                  className="mt-3 w-full rounded-xl border border-sage-300 bg-sage-50 px-3 py-2 text-xs font-semibold text-sage-900 hover:bg-sage-100 dark:border-sage-800 dark:bg-sage-950/40 dark:text-sage-200"
                >
                  Catat sebagai Intervensi Koreksi
                </button>
              </Card>
            )}

            {/* Multi-rater Consensus & Agreement */}
            <Card title="Multi-Penilai &amp; Konsensus">
              <div className="space-y-2 text-xs">
                <p className="text-slate-600 dark:text-slate-400">
                  Penilai pada sesi ini:{' '}
                  <strong>{scoresForSelectedSession.length}</strong>
                </p>
                {scoresForSelectedSession.length > 0 && (
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/50">
                    <p className="font-semibold">Skor Konsensus (Median Penilai):</p>
                    <p className="mt-1">
                      {indicatorIds.map((id) => `${id}=${consensusScores[id] ?? 0}`).join(' • ')} (
                      Total = {computeTotalScore(consensusScores, indicatorIds)})
                    </p>
                  </div>
                )}

                {interRaterSummary ? (
                  <div className="rounded-lg border border-sage-200 bg-sage-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="font-semibold">
                      Kesepakatan {interRaterSummary.r1.code} vs {interRaterSummary.r2.code}
                    </p>
                    <p className="mt-1">
                      Pasangan indikator bersama: {interRaterSummary.agreement.n}
                    </p>
                    <p>
                      Persentase kesepakatan:{' '}
                      <strong>
                        {interRaterSummary.agreement.percentAgreement !== null
                          ? `${interRaterSummary.agreement.percentAgreement.toFixed(1)}%`
                          : 'Belum ada sesi bersama'}
                      </strong>
                    </p>
                    <p>
                      Weighted Cohen&apos;s Kappa:{' '}
                      <strong>
                        {interRaterSummary.agreement.weightedKappa !== null
                          ? interRaterSummary.agreement.weightedKappa.toFixed(3)
                          : '—'}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <p className="text-slate-500">
                    Tambahkan penilai kedua (mis. R2) untuk melihat persentase kesepakatan &amp;
                    weighted Cohen&apos;s kappa.
                  </p>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      <FloralDivider label="Rubrik Terstandar Kelompok 9" />
    </div>
  );
}
