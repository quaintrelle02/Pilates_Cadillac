import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { jsPDF } from 'jspdf';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileText, Printer, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import type { ExerciseType } from '../../core/exercises/types';
import {
  classifyErrorScore,
  computeDeltaS,
  computeTotalScore,
  type PairedParticipantScore,
} from '../../core/scoring/categories';
import {
  analyzeCohortByExercise,
  formatMedianIqr,
  formatPValue,
} from '../../core/stats/analyzeCohort';
import { quantileLinear } from '../../core/stats/descriptive';
import { backupRepo, type BackupPayload } from '../../db/repositories';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';

type ReportTab = 'participant' | 'cohort' | 'export';

function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const { pushToast } = useAppStore();
  const [tab, setTab] = useState<ReportTab>('participant');
  const [selectedParticipantId, setSelectedParticipantId] = useState('');
  const [selectedLandmarkSessionId, setSelectedLandmarkSessionId] = useState('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const raters = useLiveQuery(() => db.raters.toArray(), []);
  const raterScores = useLiveQuery(() => db.raterScores.toArray(), []);
  const interventions = useLiveQuery(() => db.correctionInterventions.toArray(), []);
  const analyses = useLiveQuery(() => db.analysisResults.toArray(), []);
  const landmarkSeriesList = useLiveQuery(() => db.landmarkSeries.toArray(), []);

  useEffect(() => {
    if (!selectedParticipantId && participants && participants.length > 0) {
      setSelectedParticipantId(participants[0].id);
    }
  }, [participants, selectedParticipantId]);

  useEffect(() => {
    if (!selectedLandmarkSessionId && landmarkSeriesList && landmarkSeriesList.length > 0) {
      setSelectedLandmarkSessionId(landmarkSeriesList[0].sessionId);
    }
  }, [landmarkSeriesList, selectedLandmarkSessionId]);

  const raterMap = useMemo(
    () => new Map((raters ?? []).map((r) => [r.id, r])),
    [raters],
  );
  const participantMap = useMemo(
    () => new Map((participants ?? []).map((p) => [p.id, p])),
    [participants],
  );

  // Hitung skor final per sesi (median antar penilai)
  const sessionTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions ?? []) {
      const scores = (raterScores ?? []).filter((r) => r.sessionId === s.id);
      if (scores.length === 0) continue;
      const indIds = EXERCISES[s.exercise].indicators.map((i) => i.id);
      const totals = scores
        .map((rs) => computeTotalScore(rs.indicatorScores, indIds))
        .sort((a, b) => a - b);
      map.set(s.id, Math.round(quantileLinear(totals, 0.5)));
    }
    return map;
  }, [sessions, raterScores]);

  const cohortStats = useMemo(() => {
    const pairsByEx: Record<ExerciseType, PairedParticipantScore[]> = {
      rollBack: [],
      legSprings: [],
      swan: [],
    };
    for (const ex of EXERCISE_ORDER) {
      for (const p of participants ?? []) {
        const pre = (sessions ?? []).find(
          (s) => s.participantId === p.id && s.exercise === ex && s.condition === 'PRE',
        );
        const post = (sessions ?? []).find(
          (s) => s.participantId === p.id && s.exercise === ex && s.condition === 'POST',
        );
        if (!pre || !post) continue;
        const preVal = sessionTotals.get(pre.id);
        const postVal = sessionTotals.get(post.id);
        if (preVal === undefined || postVal === undefined) continue;
        pairsByEx[ex].push({
          participantId: p.id,
          participantCode: p.code,
          exercise: ex,
          preScore: preVal,
          postScore: postVal,
          deltaS: computeDeltaS(preVal, postVal).delta,
        });
      }
    }
    return analyzeCohortByExercise(pairsByEx);
  }, [participants, sessions, sessionTotals]);

  const selectedParticipant = participantMap.get(selectedParticipantId);

  const participantReportRows = useMemo(() => {
    if (!selectedParticipantId) return [];
    return EXERCISE_ORDER.map((ex) => {
      const preSession = (sessions ?? []).find(
        (s) => s.participantId === selectedParticipantId && s.exercise === ex && s.condition === 'PRE',
      );
      const postSession = (sessions ?? []).find(
        (s) => s.participantId === selectedParticipantId && s.exercise === ex && s.condition === 'POST',
      );
      const preTotal = preSession ? sessionTotals.get(preSession.id) : undefined;
      const postTotal = postSession ? sessionTotals.get(postSession.id) : undefined;
      const preRater = preSession
        ? (raterScores ?? []).find((r) => r.sessionId === preSession.id)
        : undefined;
      const postRater = postSession
        ? (raterScores ?? []).find((r) => r.sessionId === postSession.id)
        : undefined;
      const preAnalysis = preSession
        ? (analyses ?? []).find((a) => a.sessionId === preSession.id)
        : undefined;

      return {
        exercise: ex,
        name: EXERCISES[ex].nameId,
        preSession,
        postSession,
        preTotal,
        postTotal,
        delta:
          preTotal !== undefined && postTotal !== undefined
            ? computeDeltaS(preTotal, postTotal)
            : null,
        preRater,
        postRater,
        preAnalysis,
      };
    });
  }, [selectedParticipantId, sessions, sessionTotals, raterScores, analyses]);

  const participantInterventions = useMemo(
    () => (interventions ?? []).filter((i) => i.participantId === selectedParticipantId),
    [interventions, selectedParticipantId],
  );

  const handleExportParticipantPdf = () => {
    if (!selectedParticipant) return;
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`Laporan Evaluasi Pilates Cadillac — ${selectedParticipant.code}`, 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Pengalaman: ${selectedParticipant.experienceLevel} (${selectedParticipant.experienceMonths} bln) | Consent: ${selectedParticipant.consent ? 'Ya' : 'Tidak'}`,
      14,
      26,
    );

    let y = 36;
    participantReportRows.forEach((row) => {
      doc.setFontSize(11);
      doc.text(
        `${row.name}: PRE=${row.preTotal ?? '-'} | POST=${row.postTotal ?? '-'} | ΔS=${row.delta?.delta ?? '-'}`,
        14,
        y,
      );
      y += 7;
      if (row.preRater?.notes) {
        doc.setFontSize(9);
        doc.text(`Catatan PRE: ${row.preRater.notes.slice(0, 85)}`, 18, y);
        y += 6;
      }
      if (row.postRater?.notes) {
        doc.setFontSize(9);
        doc.text(`Catatan POST: ${row.postRater.notes.slice(0, 85)}`, 18, y);
        y += 6;
      }
      y += 2;
    });

    y += 4;
    doc.setFontSize(8);
    doc.text(
      'Disclaimer: Klasifikasi tingkat kesalahan bersifat operasional (bukan batas klinis tervalidasi).',
      14,
      Math.min(280, y),
    );
    doc.save(`laporan-${selectedParticipant.code.toLowerCase()}.pdf`);
    pushToast('success', 'Laporan PDF peserta berhasil diunduh.');
  };

  const handleExportCohortPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(13);
    doc.text('Laporan Kohort Penelitian Pilates Cadillac (Kelompok 9 - TB-47-02)', 14, 18);
    doc.setFontSize(9);
    doc.text('Uji Wilcoxon Signed-Rank (dua sisi) + Koreksi Holm (alpha = 0,05)', 14, 25);

    let y = 36;
    EXERCISE_ORDER.forEach((ex) => {
      const r = cohortStats[ex];
      doc.setFontSize(11);
      doc.text(`${r.exerciseName} (n = ${r.pairs.length})`, 14, y);
      y += 6;
      doc.setFontSize(9);
      doc.text(
        `PRE Med(IQR): ${formatMedianIqr(r.preStats)} | POST Med(IQR): ${formatMedianIqr(r.postStats)}`,
        16,
        y,
      );
      y += 5;
      doc.text(
        `p mentah: ${formatPValue(r.wilcoxon.pValue)} | p Holm: ${formatPValue(r.wilcoxonHolmP)} | r_rb: ${r.effectSize.rankBiserial?.toFixed(3) ?? '-'}`,
        16,
        y,
      );
      y += 9;
    });

    doc.setFontSize(8);
    doc.text(
      'Catatan: Desain tanpa kelompok kontrol; klasifikasi kesalahan bersifat operasional.',
      14,
      Math.min(280, y + 6),
    );
    doc.save('laporan-kohort-pilates-cadillac.pdf');
    pushToast('success', 'Laporan PDF kohort berhasil diunduh.');
  };

  const handleExportCsvLong = () => {
    const lines = ['participant,exercise,condition,indicator,score,rater'];
    for (const rs of raterScores ?? []) {
      const session = (sessions ?? []).find((s) => s.id === rs.sessionId);
      if (!session) continue;
      const participant = participantMap.get(session.participantId);
      const rater = raterMap.get(rs.raterId);
      EXERCISES[session.exercise].indicators.forEach((ind) => {
        const val = rs.indicatorScores[ind.id];
        if (val !== undefined) {
          lines.push(
            [
              participant?.code ?? session.participantId,
              session.exercise,
              session.condition,
              ind.id,
              String(val),
              rater?.code ?? rs.raterId,
            ].join(','),
          );
        }
      });
    }
    downloadTextFile('pilates-cadillac-long-scores.csv', lines.join('\n'));
    pushToast('success', 'CSV long-format berhasil diunduh.');
  };

  const handleExportCsvSummary = () => {
    const lines = [
      'participant,exercise,s_pre,s_post,delta_s,category_pre,category_post',
    ];
    for (const ex of EXERCISE_ORDER) {
      for (const pair of cohortStats[ex].pairs) {
        lines.push(
          [
            pair.participantCode,
            ex,
            String(pair.preScore),
            String(pair.postScore),
            String(pair.deltaS),
            `"${classifyErrorScore(pair.preScore).labelId}"`,
            `"${classifyErrorScore(pair.postScore).labelId}"`,
          ].join(','),
        );
      }
    }
    downloadTextFile('pilates-cadillac-summary-delta.csv', lines.join('\n'));
    pushToast('success', 'CSV ringkasan S_total & ΔS berhasil diunduh.');
  };

  const handleExportLandmarks = (format: 'json' | 'csv') => {
    const record = (landmarkSeriesList ?? []).find(
      (l) => l.sessionId === selectedLandmarkSessionId,
    );
    if (!record) {
      pushToast('warning', 'Sesi terpilih tidak memiliki data landmark mentah.');
      return;
    }
    if (format === 'json') {
      downloadTextFile(
        `landmarks-${record.sessionId}.json`,
        JSON.stringify(record, null, 2),
        'application/json',
      );
    } else {
      const rows = ['frameIndex,timestampMs,landmarkIndex,x,y,z,visibility'];
      record.frames.forEach((f) => {
        f.landmarks.forEach((pt, idx) => {
          rows.push(
            [
              f.frameIndex,
              f.timestampMs,
              idx,
              pt.x.toFixed(5),
              pt.y.toFixed(5),
              pt.z.toFixed(5),
              (pt.visibility ?? 1).toFixed(4),
            ].join(','),
          );
        });
      });
      downloadTextFile(`landmarks-${record.sessionId}.csv`, rows.join('\n'));
    }
    pushToast('success', `Landmark mentah diekspor (${format.toUpperCase()}).`);
  };

  const handleBackupJson = async () => {
    const payload = await backupRepo.exportJson();
    downloadTextFile(
      `pilates-cadillac-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    pushToast('success', 'Backup JSON lengkap berhasil diunduh.');
  };

  const handleRestoreJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text()) as BackupPayload;
      await backupRepo.importJson(payload);
      pushToast('success', 'Database lokal berhasil dipulihkan dari backup JSON.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memulihkan JSON.');
    } finally {
      e.target.value = '';
    }
  };

  if (participants !== undefined && participants.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Laporan &amp; Ekspor Data</h1>
        <EmptyState
          title="Belum Ada Data untuk Dilaporkan"
          description="Tambahkan peserta atau muat data contoh di Dashboard untuk membuat laporan per peserta, laporan kohort, dan ekspor CSV/PDF."
          icon={<FileText className="h-6 w-6" />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Laporan &amp; Ekspor Data</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Cetak laporan per peserta, laporan penelitian kohort, ekspor CSV/PDF, serta landmark
            mentah.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-blush-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          {(
            [
              { id: 'participant', label: 'Per Peserta' },
              { id: 'cohort', label: 'Kohort Penelitian' },
              { id: 'export', label: 'Ekspor & Backup' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === item.id ? 'bg-sage-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Participant Report */}
      {tab === 'participant' && (
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <select
              value={selectedParticipantId}
              onChange={(e) => setSelectedParticipantId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {(participants ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.experienceLevel} ({p.experienceMonths} bln)
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blush-200 bg-blush-50 px-3 py-2 text-xs font-semibold text-blush-900"
              >
                <Printer className="h-4 w-4" />
                Cetak HTML
              </button>
              <button
                type="button"
                onClick={handleExportParticipantPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-4 w-4" />
                Unduh PDF
              </button>
            </div>
          </div>

          {selectedParticipant && (
            <Card
              floralAccent
              title={`Laporan Evaluasi Peserta ${selectedParticipant.code}`}
              subtitle={`Tingkat pengalaman: ${selectedParticipant.experienceLevel} (${selectedParticipant.experienceMonths} bulan) • Usia: ${selectedParticipant.age ?? '—'} • Informed Consent: ${selectedParticipant.consent ? 'Disetujui' : 'Belum'}`}
            >
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-blush-200 text-slate-500">
                        <th className="py-2 pr-3">Gerakan</th>
                        <th className="py-2 pr-3">S_pre</th>
                        <th className="py-2 pr-3">S_post</th>
                        <th className="py-2 pr-3">ΔS</th>
                        <th className="py-2">Kategori POST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blush-100">
                      {participantReportRows.map((row) => (
                        <tr key={row.exercise}>
                          <td className="py-2.5 pr-3 font-semibold">{row.name}</td>
                          <td className="py-2.5 pr-3">{row.preTotal ?? '—'}</td>
                          <td className="py-2.5 pr-3">{row.postTotal ?? '—'}</td>
                          <td className="py-2.5 pr-3 font-semibold">
                            {row.delta ? row.delta.delta : '—'}
                          </td>
                          <td className="py-2.5">
                            {row.postTotal !== undefined ? (
                              <Badge variant={classifyErrorScore(row.postTotal).badgeVariant}>
                                {classifyErrorScore(row.postTotal).labelId}
                              </Badge>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={participantReportRows.map((r) => ({
                        name: r.name,
                        PRE: r.preTotal ?? 0,
                        POST: r.postTotal ?? 0,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 6]} allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="PRE" fill="#EEA5BD" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="POST" fill="#7AB392" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-blush-100 bg-blush-50/30 p-3 text-xs">
                  <h3 className="font-semibold">Intervensi Koreksi yang Diberikan</h3>
                  {participantInterventions.length === 0 ? (
                    <p className="mt-1 text-slate-500">Belum ada intervensi tercatat.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5">
                      {participantInterventions.map((intItem) => (
                        <li key={intItem.id}>
                          <strong>
                            {EXERCISES[intItem.exercise].nameId} (
                            {intItem.errorsIdentified.join(', ')})
                          </strong>
                          : {intItem.instructionText}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-sage-100 bg-sage-50/30 p-3 text-xs">
                  <h3 className="font-semibold">Catatan Penilai &amp; Bukti Frame</h3>
                  <ul className="mt-1.5 space-y-1.5">
                    {participantReportRows.map((r) => (
                      <li key={r.exercise}>
                        <strong>{r.name}</strong>: {r.preRater?.notes || '—'} /{' '}
                        {r.postRater?.notes || '—'}
                        {r.preAnalysis &&
                          Object.values(r.preAnalysis.suggestedScores).some(
                            (s) => (s?.evidence.length ?? 0) > 0,
                          ) && (
                            <span className="block text-[11px] text-slate-500">
                              Bukti otomatis PRE:{' '}
                              {Object.values(r.preAnalysis.suggestedScores)
                                .flatMap((s) => s?.evidence ?? [])
                                .map((ev) => `frame #${ev.frameIndex}`)
                                .join(', ')}
                            </span>
                          )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Cohort Report */}
      {tab === 'cohort' && (
        <div className="space-y-6">
          <div className="no-print flex justify-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blush-200 bg-blush-50 px-3 py-2 text-xs font-semibold text-blush-900"
            >
              <Printer className="h-4 w-4" />
              Cetak HTML
            </button>
            <button
              type="button"
              onClick={handleExportCohortPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Unduh PDF Kohort
            </button>
          </div>

          <Card
            floralAccent
            title="Laporan Kohort Penelitian (PRE vs POST)"
            subtitle="Uji Wilcoxon Signed-Rank Berpasangan + Koreksi Holm-Bonferroni (α = 0,05)."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-blush-200 text-slate-500">
                    <th className="py-2 pr-3">Gerakan</th>
                    <th className="py-2 pr-3">n</th>
                    <th className="py-2 pr-3">PRE Median (IQR)</th>
                    <th className="py-2 pr-3">POST Median (IQR)</th>
                    <th className="py-2 pr-3">p Mentah / Holm</th>
                    <th className="py-2">Interpretasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blush-100">
                  {EXERCISE_ORDER.map((ex) => {
                    const row = cohortStats[ex];
                    return (
                      <tr key={ex} className="align-top">
                        <td className="py-2.5 pr-3 font-semibold">{row.exerciseName}</td>
                        <td className="py-2.5 pr-3">{row.pairs.length}</td>
                        <td className="py-2.5 pr-3">{formatMedianIqr(row.preStats)}</td>
                        <td className="py-2.5 pr-3">{formatMedianIqr(row.postStats)}</td>
                        <td className="py-2.5 pr-3">
                          {formatPValue(row.wilcoxon.pValue)} / {formatPValue(row.wilcoxonHolmP)}
                        </td>
                        <td className="py-2.5">{row.interpretationWilcoxon}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-6 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={EXERCISE_ORDER.map((ex) => ({
                    name: cohortStats[ex].exerciseName,
                    PRE: cohortStats[ex].preStats.median ?? 0,
                    POST: cohortStats[ex].postStats.median ?? 0,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 6]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="PRE" name="Median PRE" fill="#EEA5BD" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="POST" name="Median POST" fill="#7AB392" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {/* Export Center */}
      {tab === 'export' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Ekspor Data Penelitian (CSV)">
            <div className="space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Ekspor data mentah maupun ringkasan untuk pengolahan statistik eksternal (R, SPSS,
                atau Python).
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportCsvLong}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-3.5 py-2 font-semibold text-white"
                >
                  <Download className="h-4 w-4" />
                  Ekspor CSV Long Format (per Indikator)
                </button>
                <button
                  type="button"
                  onClick={handleExportCsvSummary}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sage-300 bg-sage-50 px-3.5 py-2 font-semibold text-sage-900"
                >
                  <Download className="h-4 w-4" />
                  Ekspor CSV Ringkasan S_total &amp; ΔS
                </button>
              </div>
            </div>
          </Card>

          <Card title="Ekspor Landmark Mentah &amp; Backup Penuh">
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-medium">Pilih Sesi dengan Landmark Mentah</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <select
                    value={selectedLandmarkSessionId}
                    onChange={(e) => setSelectedLandmarkSessionId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {(landmarkSeriesList ?? []).length === 0 ? (
                      <option value="">Belum ada seri landmark dari analisis video/live</option>
                    ) : (
                      (landmarkSeriesList ?? []).map((lm) => (
                        <option key={lm.id} value={lm.sessionId}>
                          {lm.sessionId} ({lm.frames.length} frame @ {lm.fps} fps)
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleExportLandmarks('csv')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-medium"
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportLandmarks('json')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-medium"
                  >
                    JSON
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-blush-100 pt-3">
                <button
                  type="button"
                  onClick={handleBackupJson}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blush-300 bg-blush-50 px-3.5 py-2 font-semibold text-blush-900"
                >
                  <Download className="h-4 w-4" />
                  Backup JSON Lengkap
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 font-semibold"
                >
                  <Upload className="h-4 w-4" />
                  Restore JSON
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleRestoreJson}
                  className="hidden"
                />
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
