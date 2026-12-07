import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ImagePlus, Trash2 } from 'lucide-react';
import type { ErrorScore, IndicatorId } from '../../core/exercises/types';
import { createId } from '../../db/repositories';
import { db } from '../../db/schema';
import type { RubricVisualExample } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';

interface RubricVisualGuideProps {
  indicatorId: IndicatorId;
  rubric: Record<ErrorScore, string>;
}

/**
 * Ilustrasi skematis SVG bawaan untuk setiap kategori 0/1/2 agar penilai punya acuan visual konsisten,
 * ditambah slot unggah gambar/klip contoh oleh penilai.
 */
function DefaultPostureSchematic({ score }: { score: ErrorScore }) {
  const color = score === 0 ? '#497F62' : score === 1 ? '#D97706' : '#C55C80';
  const tiltAngle = score === 0 ? 0 : score === 1 ? 8 : 18;
  return (
    <svg viewBox="0 0 120 72" className="h-16 w-full rounded-lg bg-white/80 dark:bg-slate-900">
      <line x1="15" y1="60" x2="105" y2="60" stroke="#CBD5E1" strokeWidth="2" />
      <g transform={`rotate(${tiltAngle} 60 54)`}>
        <circle cx="60" cy="18" r="6" fill={color} opacity="0.85" />
        <line x1="60" y1="24" x2="60" y2="54" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
        <line x1="44" y1="30" x2="76" y2="30" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <text x="6" y="14" className="fill-slate-400 text-[9px] font-semibold">
        Skor {score}
      </text>
    </svg>
  );
}

export function RubricVisualGuide({ indicatorId, rubric }: RubricVisualGuideProps) {
  const { pushToast } = useAppStore();
  const examples = useLiveQuery(
    () => db.rubricExamples.where('indicatorId').equals(indicatorId).toArray(),
    [indicatorId],
  );
  const [uploadingScore, setUploadingScore] = useState<ErrorScore | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploadingScore === null) return;
    if (file.size > 2 * 1024 * 1024) {
      pushToast('warning', 'Ukuran gambar contoh maksimal 2 MB agar IndexedDB tetap ringan.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const existing = (examples ?? []).find((ex) => ex.score === uploadingScore);
      const record: RubricVisualExample = {
        id: existing?.id ?? createId('exm'),
        indicatorId,
        score: uploadingScore,
        caption: `Contoh visual ${indicatorId} skor ${uploadingScore}`,
        imageDataUrl: dataUrl,
        updatedAt: new Date().toISOString(),
      };
      await db.rubricExamples.put(record);
      pushToast('success', `Contoh visual ${indicatorId} (skor ${uploadingScore}) disimpan.`);
      setUploadingScore(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemove = async (id: string) => {
    await db.rubricExamples.delete(id);
    pushToast('info', 'Gambar contoh dihapus; kembali ke skema bawaan.');
  };

  return (
    <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
      {([0, 1, 2] as ErrorScore[]).map((scoreVal) => {
        const uploaded = (examples ?? []).find((ex) => ex.score === scoreVal);
        return (
          <div
            key={scoreVal}
            className="flex flex-col justify-between rounded-xl border border-blush-200/70 bg-blush-50/30 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/30"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold">
                  Skor {scoreVal}{' '}
                  {scoreVal === 0 ? '(OK)' : scoreVal === 1 ? '(Ringan)' : '(Jelas)'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadingScore(scoreVal);
                      fileRef.current?.click();
                    }}
                    className="rounded p-1 text-slate-500 hover:bg-white hover:text-sage-700 dark:hover:bg-slate-800"
                    title="Unggah foto contoh untuk kategori ini"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                  </button>
                  {uploaded && (
                    <button
                      type="button"
                      onClick={() => handleRemove(uploaded.id)}
                      className="rounded p-1 text-rose-500 hover:bg-white dark:hover:bg-slate-800"
                      title="Hapus contoh unggahan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {uploaded ? (
                <img
                  src={uploaded.imageDataUrl}
                  alt={uploaded.caption}
                  className="h-20 w-full rounded-lg object-cover"
                />
              ) : (
                <DefaultPostureSchematic score={scoreVal} />
              )}
              <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                {rubric[scoreVal]}
              </p>
            </div>
          </div>
        );
      })}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={handleUpload}
        className="hidden"
      />
    </div>
  );
}
