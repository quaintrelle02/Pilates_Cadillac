import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit2, Plus, Sparkles, Trash2, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { EXERCISE_ORDER, EXERCISES } from '../../core/exercises/metadata';
import type { ConditionType, ExerciseType } from '../../core/exercises/types';
import { computeTotalScore } from '../../core/scoring/categories';
import { participantRepo } from '../../db/repositories';
import { db } from '../../db/schema';
import { seedDemoData } from '../../db/seed';
import type { Participant } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';
import { ParticipantFormModal } from './ParticipantFormModal';

export function ParticipantsPage() {
  const { t, pushToast } = useAppStore();
  const participants = useLiveQuery(() => db.participants.orderBy('code').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const raterScores = useLiveQuery(() => db.raterScores.toArray(), []);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Participant | null>(null);
  const [deleting, setDeleting] = useState<Participant | null>(null);
  const [seeding, setSeeding] = useState(false);

  const handleSave = async (data: Omit<Participant, 'id' | 'createdAt'>) => {
    if (editing) {
      await participantRepo.update(editing.id, data);
      pushToast('success', `Data peserta ${data.code} diperbarui.`);
    } else {
      await participantRepo.create(data);
      pushToast('success', `Peserta ${data.code} berhasil ditambahkan.`);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    await participantRepo.deleteCascade(deleting.id);
    pushToast('info', `Peserta ${deleting.code} dan seluruh datanya telah dihapus.`);
    setDeleting(null);
  };

  const handleLoadSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoData();
      pushToast(
        'success',
        `Berhasil memuat ${res.participantsCount} peserta & ${res.sessionsCount} sesi contoh.`,
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    } finally {
      setSeeding(false);
    }
  };

  const getCellStatus = (
    participantId: string,
    exercise: ExerciseType,
    condition: ConditionType,
  ) => {
    const session = (sessions ?? []).find(
      (s) =>
        s.participantId === participantId &&
        s.exercise === exercise &&
        s.condition === condition,
    );
    if (!session) return { state: 'missing' as const };

    const scores = (raterScores ?? []).filter((r) => r.sessionId === session.id);
    if (scores.length === 0) return { state: 'recorded' as const };

    const indIds = EXERCISES[exercise].indicators.map((ind) => ind.id);
    const total = computeTotalScore(scores[0].indicatorScores, indIds);
    return { state: 'scored' as const, total };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.participants.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.participants.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          {t.participants.addParticipant}
        </button>
      </div>

      {participants !== undefined && participants.length === 0 ? (
        <EmptyState
          title={t.common.noData}
          description="Belum ada peserta terdaftar. Tambahkan peserta baru dengan kode anonim (mis. P01) atau muat data contoh sintetis."
          icon={<Users className="h-6 w-6" />}
          action={
            <>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" />
                {t.participants.addParticipant}
              </button>
              <button
                type="button"
                onClick={handleLoadSeed}
                disabled={seeding}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Sparkles className="h-4 w-4" />
                {t.common.loadSeedData}
              </button>
            </>
          }
        />
      ) : (
        <>
          <Card title="Daftar Peserta">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Kode</th>
                    <th className="py-2.5 pr-4">Pengalaman</th>
                    <th className="py-2.5 pr-4">Usia</th>
                    <th className="py-2.5 pr-4">Informed Consent</th>
                    <th className="py-2.5 pr-4">Catatan</th>
                    <th className="py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(participants ?? []).map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 font-semibold">{p.code}</td>
                      <td className="py-3 pr-4">
                        {t.participants.levels[p.experienceLevel]} ({p.experienceMonths} bln)
                      </td>
                      <td className="py-3 pr-4">{p.age ?? '—'}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={p.consent ? 'success' : 'danger'}>
                          {p.consent ? t.common.consentYes : t.common.consentNo}
                        </Badge>
                      </td>
                      <td className="max-w-xs truncate py-3 pr-4 text-xs text-slate-500 dark:text-slate-400">
                        {p.notes ?? '—'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(p);
                              setModalOpen(true);
                            }}
                            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            title={t.common.edit}
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(p)}
                            className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title={t.common.delete}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title={t.participants.matrixTitle}
            subtitle="Status tiap sesi: Kosong (—), Sesi ada (Video/Sesi), atau Sudah Dinilai (S_total 0–6)."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-3">Kode</th>
                    {EXERCISE_ORDER.map((ex) => (
                      <th key={ex} colSpan={2} className="border-l border-slate-200 px-3 py-2 text-center dark:border-slate-800">
                        {EXERCISES[ex].nameId}
                      </th>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <th className="py-1.5 pr-3"></th>
                    {EXERCISE_ORDER.map((ex) => (
                      <FragmentHeaders key={ex} />
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(participants ?? []).map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold">{p.code}</td>
                      {EXERCISE_ORDER.map((ex) =>
                        (['PRE', 'POST'] as ConditionType[]).map((cond) => {
                          const cell = getCellStatus(p.id, ex, cond);
                          return (
                            <td
                              key={`${ex}-${cond}`}
                              className="border-l border-slate-100 px-2 py-2.5 text-center dark:border-slate-800"
                            >
                              {cell.state === 'missing' && (
                                <span className="text-slate-400">—</span>
                              )}
                              {cell.state === 'recorded' && (
                                <Badge variant="warning">Sesi</Badge>
                              )}
                              {cell.state === 'scored' && (
                                <Badge variant="success">S={cell.total}</Badge>
                              )}
                            </td>
                          );
                        }),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {modalOpen && (
        <ParticipantFormModal
          open={modalOpen}
          initial={editing}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSave}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={t.participants.deleteConfirmTitle}
        description={t.participants.deleteConfirmBody}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function FragmentHeaders() {
  return (
    <>
      <th className="border-l border-slate-200 px-2 py-1.5 text-center dark:border-slate-800">
        PRE
      </th>
      <th className="px-2 py-1.5 text-center">POST</th>
    </>
  );
}
