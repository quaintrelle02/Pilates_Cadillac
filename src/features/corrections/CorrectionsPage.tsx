import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit2, Plus, RotateCcw, Save, Sparkles } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { FloralDivider } from '../../components/ui/WellnessMotifs';
import { DEFAULT_CORRECTION_LIBRARY } from '../../core/corrections/library.default';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import type { ExerciseType, IndicatorId, InterventionMethod } from '../../core/exercises/types';
import { interventionRepo } from '../../db/repositories';
import { db } from '../../db/schema';
import type { CorrectionLibraryEntry } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';

export function CorrectionsPage() {
  const { pushToast } = useAppStore();

  const customLibrary = useLiveQuery(() => db.correctionLibrary.toArray(), []);
  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const interventions = useLiveQuery(
    () => db.correctionInterventions.orderBy('createdAt').reverse().toArray(),
    [],
  );

  const [filterExercise, setFilterExercise] = useState<ExerciseType | 'all'>('all');
  const [editingEntry, setEditingEntry] = useState<CorrectionLibraryEntry | null>(null);

  // Intervention logging state
  const [intParticipantId, setIntParticipantId] = useState('');
  const [intExercise, setIntExercise] = useState<ExerciseType>('rollBack');
  const [intErrors, setIntErrors] = useState<IndicatorId[]>(['RB1']);
  const [intMethod, setIntMethod] = useState<InterventionMethod>('verbal');
  const [intText, setIntText] = useState('');

  useEffect(() => {
    if (!intParticipantId && participants && participants.length > 0) {
      setIntParticipantId(participants[0].id);
    }
  }, [participants, intParticipantId]);

  const mergedLibrary = useMemo(() => {
    const customMap = new Map((customLibrary ?? []).map((item) => [item.indicatorId, item]));
    const list: CorrectionLibraryEntry[] = [];
    for (const ex of EXERCISE_ORDER) {
      for (const ind of EXERCISES[ex].indicators) {
        const stored = customMap.get(ind.id);
        if (stored) {
          list.push(stored);
        } else {
          list.push({
            ...DEFAULT_CORRECTION_LIBRARY[ind.id],
            updatedAt: '',
          });
        }
      }
    }
    return filterExercise === 'all' ? list : list.filter((i) => i.exercise === filterExercise);
  }, [customLibrary, filterExercise]);

  useEffect(() => {
    const indIds = EXERCISES[intExercise].indicators.map((i) => i.id);
    setIntErrors([indIds[0]]);
    setIntText(DEFAULT_CORRECTION_LIBRARY[indIds[0]].verbalCue);
  }, [intExercise]);

  const handleSaveEntry = async () => {
    if (!editingEntry) return;
    await db.correctionLibrary.put({
      ...editingEntry,
      updatedAt: new Date().toISOString(),
    });
    setEditingEntry(null);
    pushToast('success', `Entri pustaka koreksi ${editingEntry.indicatorId} diperbarui.`);
  };

  const handleResetEntry = async (indicatorId: IndicatorId) => {
    await db.correctionLibrary.delete(indicatorId);
    pushToast('info', `Entri ${indicatorId} dikembalikan ke draf default.`);
  };

  const handleToggleErrorIndicator = (id: IndicatorId) => {
    setIntErrors((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSaveIntervention = async (e: FormEvent) => {
    e.preventDefault();
    if (!intParticipantId) {
      pushToast('warning', 'Pilih peserta terlebih dahulu.');
      return;
    }
    if (intErrors.length === 0) {
      pushToast('warning', 'Pilih minimal 1 indikator kesalahan yang dikoreksi.');
      return;
    }
    if (!intText.trim()) {
      pushToast('warning', 'Isi teks instruksi koreksi.');
      return;
    }
    await interventionRepo.create({
      participantId: intParticipantId,
      exercise: intExercise,
      errorsIdentified: intErrors,
      method: intMethod,
      instructionText: intText.trim(),
    });
    pushToast('success', 'Intervensi koreksi berhasil dicatat.');
  };

  const participantMap = useMemo(
    () => new Map((participants ?? []).map((p) => [p.id, p])),
    [participants],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pustaka Teknik Koreksi Spesifik &amp; Intervensi
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Setiap teknik koreksi bersifat spesifik per gerakan &amp; indikator. Seluruh konten
            berstatus <strong>draf — perlu ditinjau instruktur Pilates bersertifikat</strong> dan
            bukan klaim terapi medis.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['all', ...EXERCISE_ORDER] as const).map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setFilterExercise(ex)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                filterExercise === ex
                  ? 'bg-sage-600 text-white'
                  : 'border border-blush-200 bg-white text-slate-700 hover:bg-blush-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {ex === 'all' ? 'Semua Gerakan' : EXERCISES[ex].nameId}
            </button>
          ))}
        </div>
      </div>

      {/* Knowledge Base Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {mergedLibrary.map((entry) => {
          const indMeta = EXERCISES[entry.exercise].indicators.find(
            (i) => i.id === entry.indicatorId,
          );
          return (
            <Card
              key={entry.indicatorId}
              className="flex flex-col justify-between"
              floralAccent
            >
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="info">{entry.indicatorId}</Badge>
                      <Badge variant="success">{EXERCISES[entry.exercise].nameId}</Badge>
                    </div>
                    <h2 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {indMeta?.nameId}
                    </h2>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingEntry(structuredClone(entry))}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-blush-50 hover:text-blush-700"
                      title="Edit entri pustaka"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    {entry.updatedAt && (
                      <button
                        type="button"
                        onClick={() => handleResetEntry(entry.indicatorId)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        title="Kembalikan ke draf default"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Kesalahan:{' '}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {entry.errorDescription}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Penyebab Umum:{' '}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {entry.possibleCauses}
                  </span>
                </div>
                <div className="rounded-xl border border-sage-200 bg-sage-50/70 p-2.5 dark:border-sage-900 dark:bg-sage-950/30">
                  <span className="block font-semibold text-sage-800 dark:text-sage-200">
                    Cue Verbal:
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">{entry.verbalCue}</span>
                </div>
                <div className="rounded-xl border border-blush-200 bg-blush-50/60 p-2.5 dark:border-blush-900 dark:bg-blush-950/30">
                  <span className="block font-semibold text-blush-800 dark:text-blush-200">
                    Cue Visual &amp; Modifikasi:
                  </span>
                  <span className="block text-slate-700 dark:text-slate-300">
                    {entry.visualCue}
                  </span>
                  <span className="mt-1 block text-slate-600 dark:text-slate-400">
                    Regresi: {entry.regressionModification}
                  </span>
                </div>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Keselamatan: {entry.safetyNote}
                </p>
              </div>
              <p className="mt-3 border-t border-blush-100 pt-2 text-[10px] italic text-slate-500 dark:border-slate-800">
                Status: {entry.reviewStatus}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Edit Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-blush-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold">
              Sunting Pustaka Koreksi — {editingEntry.indicatorId}
            </h2>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium">Deskripsi Kesalahan</label>
                <textarea
                  rows={2}
                  value={editingEntry.errorDescription}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, errorDescription: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium">Kemungkinan Penyebab</label>
                <textarea
                  rows={2}
                  value={editingEntry.possibleCauses}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, possibleCauses: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium">Cue Verbal</label>
                <textarea
                  rows={2}
                  value={editingEntry.verbalCue}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, verbalCue: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium">Cue Visual</label>
                <textarea
                  rows={2}
                  value={editingEntry.visualCue}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, visualCue: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium">Modifikasi / Regresi Latihan</label>
                <textarea
                  rows={2}
                  value={editingEntry.regressionModification}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, regressionModification: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium">Catatan Keselamatan</label>
                <textarea
                  rows={2}
                  value={editingEntry.safetyNote}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, safetyNote: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-medium">Status Tinjauan</label>
                <input
                  type="text"
                  value={editingEntry.reviewStatus}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, reviewStatus: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEntry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Simpan Perubahan
              </button>
            </div>
          </div>
        </div>
      )}

      <FloralDivider label="Pencatatan Intervensi Koreksi (PRE → POST)" />

      {/* Intervention Form & Log */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Catat Intervensi Koreksi Peserta">
          <form onSubmit={handleSaveIntervention} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-medium">Peserta</label>
                <select
                  value={intParticipantId}
                  onChange={(e) => setIntParticipantId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {(participants ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium">Gerakan</label>
                <select
                  value={intExercise}
                  onChange={(e) => setIntExercise(e.target.value as ExerciseType)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {EXERCISE_ORDER.map((ex) => (
                    <option key={ex} value={ex}>
                      {EXERCISES[ex].nameId}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium">Metode Koreksi</label>
                <select
                  value={intMethod}
                  onChange={(e) => setIntMethod(e.target.value as InterventionMethod)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="verbal">Cue Verbal</option>
                  <option value="visual">Cue Visual (Cermin/Video)</option>
                  <option value="tactile-cue">Tactile Cue</option>
                  <option value="other">Lainnya</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block font-medium">Indikator Kesalahan yang Dikoreksi</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {EXERCISES[intExercise].indicators.map((ind) => {
                  const selected = intErrors.includes(ind.id);
                  return (
                    <button
                      key={ind.id}
                      type="button"
                      onClick={() => handleToggleErrorIndicator(ind.id)}
                      className={`rounded-xl border px-3 py-1.5 font-medium ${
                        selected
                          ? 'border-sage-500 bg-sage-100 text-sage-900'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {ind.id} — {ind.nameId}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-medium">Instruksi Koreksi yang Diberikan</label>
              <textarea
                rows={3}
                value={intText}
                onChange={(e) => setIntText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2 font-semibold text-white hover:bg-sage-700"
            >
              <Plus className="h-4 w-4" />
              Simpan Intervensi Koreksi
            </button>
          </form>
        </Card>

        <Card title="Riwayat Intervensi Koreksi">
          {(interventions ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada intervensi koreksi tercatat.</p>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1 text-xs">
              {(interventions ?? []).map((item) => {
                const p = participantMap.get(item.participantId);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-blush-200/80 bg-blush-50/30 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {p?.code ?? '??'} • {EXERCISES[item.exercise].nameId}
                      </span>
                      <div className="flex gap-1">
                        <Badge variant="info">{item.method}</Badge>
                        {item.errorsIdentified.map((errId) => (
                          <Badge key={errId} variant="warning">
                            {errId}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                      <Sparkles className="mr-1 inline h-3 w-3 text-sage-600" />
                      {item.instructionText}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
