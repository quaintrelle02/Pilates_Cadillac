import { useState, type FormEvent } from 'react';
import type { ExperienceLevel } from '../../core/exercises/types';
import type { Participant } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';

interface ParticipantFormModalProps {
  open: boolean;
  initial?: Participant | null;
  onClose: () => void;
  onSubmit: (data: Omit<Participant, 'id' | 'createdAt'>) => Promise<void>;
}

export function ParticipantFormModal({
  open,
  initial,
  onClose,
  onSubmit,
}: ParticipantFormModalProps) {
  const { t } = useAppStore();
  const [code, setCode] = useState(initial?.code ?? '');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    initial?.experienceLevel ?? 'pemula',
  );
  const [experienceMonths, setExperienceMonths] = useState(
    initial?.experienceMonths?.toString() ?? '0',
  );
  const [age, setAge] = useState(initial?.age !== undefined ? String(initial.age) : '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [consent, setConsent] = useState(initial?.consent ?? false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim()) {
      setError('Kode peserta wajib diisi (contoh: P01).');
      return;
    }
    const parsedMonths = Number(experienceMonths);
    if (Number.isNaN(parsedMonths) || parsedMonths < 0) {
      setError('Lama latihan harus berupa angka >= 0.');
      return;
    }
    const parsedAge = age.trim() ? Number(age) : undefined;
    if (parsedAge !== undefined && (Number.isNaN(parsedAge) || parsedAge < 10 || parsedAge > 100)) {
      setError('Usia tidak valid.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        code: code.trim().toUpperCase(),
        experienceLevel,
        experienceMonths: parsedMonths,
        age: parsedAge,
        notes: notes.trim() || undefined,
        consent,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan peserta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">
          {initial ? t.participants.editParticipant : t.participants.addParticipant}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t.participants.subtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium" htmlFor="prt-code">
                {t.participants.code} *
              </label>
              <input
                id="prt-code"
                type="text"
                placeholder="P01"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium" htmlFor="prt-level">
                {t.participants.experienceLevel}
              </label>
              <select
                id="prt-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="pemula">{t.participants.levels.pemula}</option>
                <option value="menengah">{t.participants.levels.menengah}</option>
                <option value="mahir">{t.participants.levels.mahir}</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium" htmlFor="prt-months">
                {t.participants.experienceMonths}
              </label>
              <input
                id="prt-months"
                type="number"
                min={0}
                value={experienceMonths}
                onChange={(e) => setExperienceMonths(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-sm font-medium" htmlFor="prt-age">
                {t.participants.age}
              </label>
              <input
                id="prt-age"
                type="number"
                min={10}
                max={100}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium" htmlFor="prt-notes">
              {t.participants.notes}
            </label>
            <textarea
              id="prt-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan non-identitas pribadi (mis. riwayat latihan)"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              <strong className="block text-sm">{t.participants.consentLabel}</strong>
              {t.participants.consentRequiredHint}
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting ? t.common.loading : t.common.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
