import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Copy, Download, Sparkles, BarChart3 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { FloralDivider } from '../../components/ui/WellnessMotifs';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import type { ExerciseType, IndicatorId } from '../../core/exercises/types';
import {
  computeDeltaS,
  computeTotalScore,
  type PairedParticipantScore,
} from '../../core/scoring/categories';
import {
  analyzeCohortByExercise,
  formatMedianIqr,
  formatPValue,
  formatPublicationTableTsv,
  type IndicatorExploratoryRow,
  type PrimaryHypothesisMethod,
} from '../../core/stats/analyzeCohort';
import { computeDescriptiveStats, quantileLinear } from '../../core/stats/descriptive';
import { spearmanCorrelation, weightedCohensKappa } from '../../core/stats/exploratory';
import { wilcoxonSignedRank } from '../../core/stats/wilcoxon';
import { db } from '../../db/schema';
import { seedDemoData } from '../../db/seed';
import { useAppStore } from '../../stores/useAppStore';
import { PairedSlopePlot } from './PairedSlopePlot';

function medianOfNumbers(vals: number[]): number {
  const sorted = [...vals].sort((a, b) => a - b);
  return quantileLinear(sorted, 0.5);
}

export function StatisticsPage() {
  const { pushToast } = useAppStore();
  const [method, setMethod] = useState<PrimaryHypothesisMethod>('wilcoxon');
  const [selectedExercise, setSelectedExercise] = useState<ExerciseType>('rollBack');
  const [seeding, setSeeding] = useState(false);

  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const raterScores = useLiveQuery(() => db.raterScores.toArray(), []);
  const analyses = useLiveQuery(() => db.analysisResults.toArray(), []);

  const computed = useMemo(() => {
    const pList = participants ?? [];
    const sList = sessions ?? [];
    const rList = raterScores ?? [];
    const aList = analyses ?? [];

    // Hitung skor final per sesi (median antar penilai jika >1 penilai)
    const sessionTotals = new Map<string, number>();
    const sessionIndicatorMedians = new Map<string, Partial<Record<IndicatorId, number>>>();

    for (const s of sList) {
      const scoresForSession = rList.filter((r) => r.sessionId === s.id);
      if (scoresForSession.length === 0) continue;
      const indIds = EXERCISES[s.exercise].indicators.map((ind) => ind.id);

      const totals = scoresForSession.map((rs) => computeTotalScore(rs.indicatorScores, indIds));
      sessionTotals.set(s.id, Math.round(medianOfNumbers(totals)));

      const indMedians: Partial<Record<IndicatorId, number>> = {};
      indIds.forEach((indId) => {
        const vals = scoresForSession
          .map((rs) => rs.indicatorScores[indId])
          .filter((v): v is 0 | 1 | 2 => v !== undefined);
        if (vals.length > 0) {
          indMedians[indId] = Math.round(medianOfNumbers(vals));
        }
      });
      sessionIndicatorMedians.set(s.id, indMedians);
    }

    const pairsByExercise: Record<ExerciseType, PairedParticipantScore[]> = {
      rollBack: [],
      legSprings: [],
      swan: [],
    };

    const indicatorPairs: Record<IndicatorId, { pre: number[]; post: number[] }> = {
      RB1: { pre: [], post: [] },
      RB2: { pre: [], post: [] },
      RB3: { pre: [], post: [] },
      LS1: { pre: [], post: [] },
      LS2: { pre: [], post: [] },
      LS3: { pre: [], post: [] },
      SW1: { pre: [], post: [] },
      SW2: { pre: [], post: [] },
      SW3: { pre: [], post: [] },
    };

    for (const ex of EXERCISE_ORDER) {
      const indIds = EXERCISES[ex].indicators.map((i) => i.id);
      for (const p of pList) {
        const pre = sList.find(
          (s) => s.participantId === p.id && s.exercise === ex && s.condition === 'PRE',
        );
        const post = sList.find(
          (s) => s.participantId === p.id && s.exercise === ex && s.condition === 'POST',
        );
        if (!pre || !post) continue;
        const preTotal = sessionTotals.get(pre.id);
        const postTotal = sessionTotals.get(post.id);
        if (preTotal === undefined || postTotal === undefined) continue;

        pairsByExercise[ex].push({
          participantId: p.id,
          participantCode: p.code,
          exercise: ex,
          preScore: preTotal,
          postScore: postTotal,
          deltaS: computeDeltaS(preTotal, postTotal).delta,
          conditionPreSessionId: pre.id,
          conditionPostSessionId: post.id,
        });

        const preInd = sessionIndicatorMedians.get(pre.id);
        const postInd = sessionIndicatorMedians.get(post.id);
        if (preInd && postInd) {
          indIds.forEach((indId) => {
            const vPre = preInd[indId];
            const vPost = postInd[indId];
            if (vPre !== undefined && vPost !== undefined) {
              indicatorPairs[indId].pre.push(vPre);
              indicatorPairs[indId].post.push(vPost);
            }
          });
        }
      }
    }

    const summaryByExercise = analyzeCohortByExercise(pairsByExercise);

    // Eksplorasi 1: per indikator
    const indicatorRows: IndicatorExploratoryRow[] = [];
    for (const ex of EXERCISE_ORDER) {
      for (const ind of EXERCISES[ex].indicators) {
        const { pre, post } = indicatorPairs[ind.id];
        const preDesc = computeDescriptiveStats(pre);
        const postDesc = computeDescriptiveStats(post);
        const deltas = pre.map((v, idx) => v - post[idx]);
        const w = wilcoxonSignedRank(pre, post);
        indicatorRows.push({
          indicatorId: ind.id,
          exercise: ex,
          nameId: ind.nameId,
          n: pre.length,
          medianPre: preDesc.median,
          medianPost: postDesc.median,
          improvedCount: deltas.filter((d) => d > 0).length,
          unchangedCount: deltas.filter((d) => d === 0).length,
          worsenedCount: deltas.filter((d) => d < 0).length,
          rawWilcoxonP: w.pValue,
        });
      }
    }

    // Eksplorasi 2: kesepakatan saran sistem vs penilai manusia
    const sysScores: number[] = [];
    const raterFinalScores: number[] = [];
    const romMetrics: number[] = [];
    const romSessionTotals: number[] = [];

    for (const s of sList) {
      const analysis = aList.find((a) => a.sessionId === s.id);
      const indMed = sessionIndicatorMedians.get(s.id);
      const total = sessionTotals.get(s.id);
      if (analysis && indMed) {
        EXERCISES[s.exercise].indicators.forEach((ind) => {
          const sug = analysis.suggestedScores[ind.id]?.score;
          const hum = indMed[ind.id];
          if (sug !== undefined && hum !== undefined) {
            sysScores.push(sug);
            raterFinalScores.push(hum);
          }
        });
      }
      if (analysis && total !== undefined && analysis.repetitions.length > 0) {
        const avgRom =
          analysis.repetitions.reduce((acc, r) => acc + (r.metrics.romDeg ?? 0), 0) /
          analysis.repetitions.length;
        if (Number.isFinite(avgRom) && avgRom > 0) {
          romMetrics.push(avgRom);
          romSessionTotals.push(total);
        }
      }
    }

    const systemAgreement = weightedCohensKappa(sysScores, raterFinalScores, [0, 1, 2]);
    const romVsScoreSpearman = spearmanCorrelation(romMetrics, romSessionTotals);

    const totalPairedAcrossAll = EXERCISE_ORDER.reduce(
      (acc, ex) => acc + pairsByExercise[ex].length,
      0,
    );

    return {
      summaryByExercise,
      indicatorRows,
      systemAgreement,
      romVsScoreSpearman,
      totalPairedAcrossAll,
    };
  }, [participants, sessions, raterScores, analyses]);

  const activeSummary = computed.summaryByExercise[selectedExercise];

  const histogramData = useMemo(() => {
    const counts = new Map<number, number>();
    for (let d = -6; d <= 6; d++) counts.set(d, 0);
    activeSummary.pairs.forEach((p) => {
      counts.set(p.deltaS, (counts.get(p.deltaS) ?? 0) + 1);
    });
    // Trim unused extreme tails while keeping [-2..+4] or min..max range readable
    const vals = activeSummary.pairs.map((p) => p.deltaS);
    const minD = vals.length ? Math.min(0, ...vals) : -2;
    const maxD = vals.length ? Math.max(3, ...vals) : 4;
    const rows = [];
    for (let d = minD; d <= maxD; d++) {
      rows.push({
        deltaLabel: d > 0 ? `+${d}` : String(d),
        delta: d,
        count: counts.get(d) ?? 0,
      });
    }
    return rows;
  }, [activeSummary]);

  const handleLoadSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoData();
      pushToast(
        'success',
        `Data contoh dimuat (${res.participantsCount} peserta, ${res.sessionsCount} sesi).`,
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCopyTable = async () => {
    const tsv = formatPublicationTableTsv(computed.summaryByExercise, method);
    try {
      await navigator.clipboard.writeText(tsv);
      pushToast('success', 'Tabel ringkasan hasil disalin ke clipboard (format TSV siap tempel).');
    } catch {
      pushToast('error', 'Gagal menyalin ke clipboard.');
    }
  };

  const handleExportCsv = () => {
    const tsv = formatPublicationTableTsv(computed.summaryByExercise, method);
    const csv = tsv
      .split('\n')
      .map((line) =>
        line
          .split('\t')
          .map((cell) => `"${cell.replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statistik-pilates-cadillac-${method}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'CSV ringkasan statistik berhasil diunduh.');
  };

  if (participants !== undefined && computed.totalPairedAcrossAll === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analisis Statistik Nonparametrik</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Evaluasi berpasangan PRE vs POST terpisah untuk Roll Back, Leg Springs, dan Swan.
          </p>
        </div>

        <EmptyState
          title="Belum Ada Pasangan Skor PRE & POST"
          description="Statistik memerlukan minimal 1 peserta dengan skor final PRE dan POST pada gerakan yang sama. Muat data contoh sintetis (~10 peserta) untuk langsung mendemokan uji Wilcoxon, Holm, dan grafik."
          icon={<BarChart3 className="h-6 w-6" />}
          action={
            <button
              type="button"
              onClick={handleLoadSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {seeding ? 'Memuat...' : 'Muat Data Contoh (~10 Peserta)'}
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analisis Statistik Nonparametrik</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Data ordinal berpasangan (S_total 0–6) dianalisis terpisah per gerakan dengan koreksi
            Holm-Bonferroni (α = 0,05). Metode kuartil: interpolasi linear (Type 7).
          </p>
        </div>

        {/* Toggle Wilcoxon vs Sign Test */}
        <div
          className="inline-flex rounded-xl border border-blush-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900"
          role="group"
          aria-label="Pilih metode uji statistik"
        >
          <button
            type="button"
            onClick={() => setMethod('wilcoxon')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              method === 'wilcoxon'
                ? 'bg-sage-600 text-white'
                : 'text-slate-600 hover:bg-blush-50 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Wilcoxon Signed-Rank (Utama)
          </button>
          <button
            type="button"
            onClick={() => setMethod('sign')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              method === 'sign'
                ? 'bg-sage-600 text-white'
                : 'text-slate-600 hover:bg-blush-50 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Uji Tanda / Sign Test (Alternatif)
          </button>
        </div>
      </div>

      {/* 8.6 Publication-ready Table */}
      <Card
        floralAccent
        title="Tabel Ringkasan Hasil Siap Salin (Format Dokumen)"
        subtitle={`Metode aktif: ${
          method === 'wilcoxon'
            ? 'Wilcoxon Signed-Rank dua sisi + koreksi Holm'
            : 'Uji Tanda Binomial dua sisi + koreksi Holm'
        }`}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyTable}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blush-200 bg-blush-50/70 px-3 py-1.5 text-xs font-medium text-blush-900 hover:bg-blush-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Copy className="h-3.5 w-3.5" />
              Salin ke Clipboard
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-sage-50/80 px-3 py-1.5 text-xs font-medium text-sage-900 hover:bg-sage-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-blush-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-3">Gerakan</th>
                <th className="py-2.5 pr-3">n</th>
                <th className="py-2.5 pr-3">Skor Sebelum Median (IQR)</th>
                <th className="py-2.5 pr-3">Skor Sesudah Median (IQR)</th>
                <th className="py-2.5 pr-3">p-value (Mentah &amp; Holm)</th>
                <th className="py-2.5 pr-3">Ukuran Efek (r_rb)</th>
                <th className="py-2.5">Interpretasi (Perubahan Skor)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blush-100 dark:divide-slate-800">
              {EXERCISE_ORDER.map((ex) => {
                const row = computed.summaryByExercise[ex];
                const pRaw = method === 'wilcoxon' ? row.wilcoxon.pValue : row.sign.pValue;
                const pHolm = method === 'wilcoxon' ? row.wilcoxonHolmP : row.signHolmP;
                const significant = pHolm !== null && pHolm < 0.05;
                return (
                  <tr key={ex} className="align-top">
                    <td className="py-3 pr-3 font-semibold">{row.exerciseName}</td>
                    <td className="py-3 pr-3">{row.pairs.length}</td>
                    <td className="py-3 pr-3">
                      <span className="block">{formatMedianIqr(row.preStats)}</span>
                      {row.preStats.min !== null && (
                        <span className="text-[11px] text-slate-500">
                          Min–Maks: {row.preStats.min}–{row.preStats.max}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="block">{formatMedianIqr(row.postStats)}</span>
                      {row.postStats.min !== null && (
                        <span className="text-[11px] text-slate-500">
                          Min–Maks: {row.postStats.min}–{row.postStats.max}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="space-y-1">
                        <span className="block text-xs text-slate-500">
                          Mentah: {formatPValue(pRaw)}
                        </span>
                        <Badge variant={significant ? 'success' : 'neutral'}>
                          Holm: {formatPValue(pHolm)}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      {row.effectSize.rankBiserial !== null ? (
                        <div>
                          <span className="font-semibold">
                            {row.effectSize.rankBiserial.toFixed(3)}
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {row.effectSize.labelId}
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="max-w-xs py-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {method === 'wilcoxon' ? row.interpretationWilcoxon : row.interpretationSign}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <FloralDivider label="Detail & Visualisasi per Gerakan" />

      {/* Exercise selector tabs */}
      <div className="flex flex-wrap gap-2">
        {EXERCISE_ORDER.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => setSelectedExercise(ex)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
              selectedExercise === ex
                ? 'bg-gradient-to-r from-sage-500 to-brand-600 text-white shadow-sm'
                : 'border border-blush-200 bg-white text-slate-700 hover:bg-blush-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {EXERCISES[ex].nameId} (n = {computed.summaryByExercise[ex].pairs.length})
          </button>
        ))}
      </div>

      {/* Selected exercise deep dive */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title={`Plot Berpasangan PRE → POST — ${activeSummary.exerciseName}`}
          subtitle="Setiap garis menghubungkan skor kesalahan seorang peserta sebelum & sesudah koreksi."
        >
          {activeSummary.pairs.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada pasangan skor untuk gerakan ini.</p>
          ) : (
            <PairedSlopePlot
              pairs={activeSummary.pairs}
              preStats={activeSummary.preStats}
              postStats={activeSummary.postStats}
              exerciseName={activeSummary.exerciseName}
            />
          )}
        </Card>

        <Card
          title={`Distribusi Perubahan Skor (ΔS) — ${activeSummary.exerciseName}`}
          subtitle="ΔS = S_pre − S_post. Nilai positif berarti kesalahan berkurang (membaik)."
        >
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histogramData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="deltaLabel" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value: number) => [`${value} peserta`, 'Jumlah']}
                  labelFormatter={(label) => `ΔS = ${label}`}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {histogramData.map((entry) => (
                    <Cell
                      key={entry.deltaLabel}
                      fill={
                        entry.delta > 0
                          ? '#7AB392'
                          : entry.delta < 0
                            ? '#EEA5BD'
                            : '#CBD5E1'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl border border-sage-200 bg-sage-50/70 p-2 dark:border-sage-900 dark:bg-sage-950/30">
              <p className="text-slate-500 dark:text-slate-400">Membaik (ΔS &gt; 0)</p>
              <p className="mt-0.5 text-base font-bold text-sage-800 dark:text-sage-300">
                {activeSummary.improvedCount} (
                {activeSummary.pairs.length
                  ? Math.round((activeSummary.improvedCount / activeSummary.pairs.length) * 100)
                  : 0}
                %)
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-slate-500 dark:text-slate-400">Tetap (ΔS = 0)</p>
              <p className="mt-0.5 text-base font-bold">{activeSummary.unchangedCount}</p>
            </div>
            <div className="rounded-xl border border-blush-200 bg-blush-50/70 p-2 dark:border-blush-900 dark:bg-blush-950/30">
              <p className="text-slate-500 dark:text-slate-400">Memburuk (ΔS &lt; 0)</p>
              <p className="mt-0.5 text-base font-bold text-blush-800 dark:text-blush-300">
                {activeSummary.worsenedCount}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Detailed statistical diagnostics */}
      <Card title={`Diagnostik Uji & Asumsi — ${activeSummary.exerciseName}`}>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-blush-100 bg-blush-50/40 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <h3 className="text-sm font-semibold">Wilcoxon Signed-Rank</h3>
            <dl className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <dt>n total / n efektif:</dt>
                <dd className="font-semibold">
                  {activeSummary.wilcoxon.nTotal} / {activeSummary.wilcoxon.nEffective}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>W+ (membaik) / W−:</dt>
                <dd className="font-semibold">
                  {activeSummary.wilcoxon.wPlus} / {activeSummary.wilcoxon.wMinus}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Statistik W:</dt>
                <dd className="font-semibold">{activeSummary.wilcoxon.wStatistic}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Metode p-value:</dt>
                <dd className="font-semibold">{activeSummary.wilcoxon.methodUsed}</dd>
              </div>
              <div className="flex justify-between">
                <dt>p mentah / Holm:</dt>
                <dd className="font-semibold">
                  {formatPValue(activeSummary.wilcoxon.pValue)} /{' '}
                  {formatPValue(activeSummary.wilcoxonHolmP)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-sage-100 bg-sage-50/40 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <h3 className="text-sm font-semibold">Uji Tanda (Alternatif)</h3>
            <dl className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <dt>n efektif (nol dibuang):</dt>
                <dd className="font-semibold">{activeSummary.sign.nEffective}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Positif / Negatif:</dt>
                <dd className="font-semibold">
                  {activeSummary.sign.nPositive} / {activeSummary.sign.nNegative}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>p mentah / Holm:</dt>
                <dd className="font-semibold">
                  {formatPValue(activeSummary.sign.pValue)} /{' '}
                  {formatPValue(activeSummary.signHolmP)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Median ΔS (IQR):</dt>
                <dd className="font-semibold">{formatMedianIqr(activeSummary.deltaStats)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Skewness selisih:</dt>
                <dd className="font-semibold">
                  {activeSummary.symmetry.skewness !== null
                    ? activeSummary.symmetry.skewness.toFixed(2)
                    : '—'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
            <h3 className="text-sm font-semibold">Peringatan Asumsi &amp; Daya Uji</h3>
            <ul className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-300">
              {activeSummary.symmetry.warningId && (
                <li className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{activeSummary.symmetry.warningId}</span>
                </li>
              )}
              {activeSummary.wilcoxon.warnings.map((w) => (
                <li key={w} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{w}</span>
                </li>
              ))}
              {!activeSummary.symmetry.warningId &&
                activeSummary.wilcoxon.warnings.length === 0 && (
                  <li className="text-sage-700 dark:text-sage-300">
                    Tidak ada pelanggaran asumsi simetri kuat atau masalah daya uji n &lt; 6.
                  </li>
                )}
            </ul>
          </div>
        </div>
      </Card>

      <FloralDivider label="Analisis Tambahan (Eksplorasi)" />

      {/* 8.7 Exploratory section */}
      <Card
        title="Pengujian Tambahan — Eksplorasi (Bukan Uji Hipotesis Utama)"
        subtitle="Dilaporkan untuk wawasan indikator spesifik & kesepakatan saran sistem vs penilai manusia (tanpa klaim konfirmatori)."
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 overflow-x-auto">
            <h3 className="mb-2 text-sm font-semibold">Perbandingan Skor per Indikator (0–2)</h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-blush-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-2">Indikator</th>
                  <th className="py-2 pr-2">n</th>
                  <th className="py-2 pr-2">Med PRE → POST</th>
                  <th className="py-2 pr-2">Membaik / Sama / Turun</th>
                  <th className="py-2">p Wilcoxon (mentah)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blush-100 dark:divide-slate-800">
                {computed.indicatorRows.map((ind) => (
                  <tr key={ind.indicatorId}>
                    <td className="py-2 pr-2">
                      <strong>{ind.indicatorId}</strong> — {ind.nameId}
                    </td>
                    <td className="py-2 pr-2">{ind.n}</td>
                    <td className="py-2 pr-2">
                      {ind.medianPre ?? '—'} → {ind.medianPost ?? '—'}
                    </td>
                    <td className="py-2 pr-2">
                      {ind.improvedCount} / {ind.unchangedCount} / {ind.worsenedCount}
                    </td>
                    <td className="py-2">{formatPValue(ind.rawWilcoxonP)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-blush-200/80 bg-blush-50/40 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <h3 className="text-sm font-semibold">Saran Sistem vs Skor Penilai</h3>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                Pasangan indikator dievaluasi: <strong>{computed.systemAgreement.n}</strong>
              </p>
              <p className="mt-1">
                Persentase Kesepakatan:{' '}
                <strong>
                  {computed.systemAgreement.percentAgreement !== null
                    ? `${computed.systemAgreement.percentAgreement.toFixed(1)}%`
                    : '—'}
                </strong>
              </p>
              <p className="mt-1">
                Weighted Cohen&apos;s Kappa:{' '}
                <strong>
                  {computed.systemAgreement.weightedKappa !== null
                    ? computed.systemAgreement.weightedKappa.toFixed(3)
                    : '—'}
                </strong>
              </p>
            </div>

            <div className="rounded-xl border border-sage-200/80 bg-sage-50/40 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <h3 className="text-sm font-semibold">Korelasi Metrik Video vs Skor (Spearman)</h3>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                Sampel sesi dengan metrik ROM: <strong>{computed.romVsScoreSpearman.n}</strong>
              </p>
              <p className="mt-1">
                Spearman ρ:{' '}
                <strong>
                  {computed.romVsScoreSpearman.rho !== null
                    ? computed.romVsScoreSpearman.rho.toFixed(3)
                    : 'Belum tersedia dari video nyata'}
                </strong>
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
