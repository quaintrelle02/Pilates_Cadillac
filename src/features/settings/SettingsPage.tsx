import { useRef, useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { AggregationRule, IndicatorId, SmoothingMethod } from '../../core/exercises/types';
import { backupRepo, settingsRepo, type BackupPayload } from '../../db/repositories';
import { db } from '../../db/schema';
import { seedDemoData } from '../../db/seed';
import type { AppSettings } from '../../db/types';
import { useAppStore } from '../../stores/useAppStore';

export function SettingsPage() {
  const { settings, updateSettings, t, pushToast } = useAppStore();
  const [draft, setDraft] = useState<AppSettings>(structuredClone(settings));
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = async () => {
    await updateSettings(draft);
    pushToast('success', t.settings.savedSuccess);
  };

  const handleResetDefaults = async () => {
    const defaults = await settingsRepo.resetDefaults();
    setDraft(structuredClone(defaults));
    await updateSettings(defaults);
    pushToast('info', 'Seluruh pengaturan & ambang dikembalikan ke nilai default.');
  };

  const handleCalibrateFromData = async () => {
    const analyses = await db.analysisResults.toArray();
    if (analyses.length < 3) {
      pushToast(
        'warning',
        'Minimal diperlukan 3 hasil analisis video nyata (metrik per frame/repetisi) untuk kalibrasi persentil.',
      );
      return;
    }
    // Hitung persentil ke-50 (ringan) & ke-85 (jelas) dari metrik repetisi jika tersedia
    const nextDraft = structuredClone(draft);
    let updatedCount = 0;

    (Object.keys(nextDraft.thresholds.indicators) as IndicatorId[]).forEach((indId) => {
      const rule = nextDraft.thresholds.indicators[indId];
      const vals = analyses
        .flatMap((a) => a.repetitions.map((r) => r.metrics[rule.metricKey]))
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
        .sort((a, b) => a - b);

      if (vals.length >= 3) {
        const p50 = vals[Math.floor(vals.length * 0.5)];
        const p85 = vals[Math.floor(vals.length * 0.85)];
        rule.mildThreshold = Number(p50.toFixed(3));
        rule.severeThreshold = Number(Math.max(p85, p50 * 1.25).toFixed(3));
        rule.calibrationStatus = `Dikalibrasi dari ${vals.length} repetisi lokal`;
        updatedCount += 1;
      }
    });

    if (updatedCount === 0) {
      pushToast(
        'info',
        'Sesi contoh tidak memiliki metrik video mentah untuk kalibrasi. Jalankan Analisis Video pada rekaman nyata terlebih dahulu.',
      );
      return;
    }

    setDraft(nextDraft);
    await updateSettings(nextDraft);
    pushToast('success', `Kalibrasi otomatis memperbarui ${updatedCount} ambang indikator.`);
  };

  const handleExportBackup = async () => {
    const payload = await backupRepo.exportJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pilates-cadillac-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'File backup JSON berhasil diunduh.');
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await backupRepo.importJson(parsed);
      const reloaded = await settingsRepo.get();
      setDraft(structuredClone(reloaded));
      await updateSettings(reloaded);
      pushToast('success', 'Backup JSON berhasil dipulihkan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memulihkan backup.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadSeed = async () => {
    try {
      const res = await seedDemoData();
      pushToast(
        'success',
        `Memuat ${res.participantsCount} peserta & ${res.sessionsCount} sesi contoh.`,
      );
    } catch (err) {
      pushToast('warning', err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    }
  };

  const handleClearAll = async () => {
    await backupRepo.clearAllData();
    setConfirmClear(false);
    pushToast('info', 'Seluruh data peserta, sesi, skor, dan video lokal telah dihapus.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.settings.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.settings.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
            {t.common.resetDefaults}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Save className="h-4 w-4" />
            {t.common.save}
          </button>
        </div>
      </div>

      {/* General */}
      <Card title={t.settings.generalSection}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-sm font-medium" htmlFor="set-lang">
              {t.common.language}
            </label>
            <select
              id="set-lang"
              value={draft.language}
              onChange={(e) =>
                setDraft({ ...draft, language: e.target.value as 'id' | 'en' })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium" htmlFor="set-reps">
              Repetisi Default per Kondisi
            </label>
            <input
              id="set-reps"
              type="number"
              min={1}
              max={20}
              value={draft.repetitionsDefault}
              onChange={(e) =>
                setDraft({ ...draft, repetitionsDefault: Math.max(1, Number(e.target.value)) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-sm font-medium" htmlFor="set-agg">
              Aturan Agregasi Skor Repetisi
            </label>
            <select
              id="set-agg"
              value={draft.aggregationRule}
              onChange={(e) =>
                setDraft({ ...draft, aggregationRule: e.target.value as AggregationRule })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="median">Median (Default)</option>
              <option value="mode">Modus</option>
              <option value="max">Maksimum (Konservatif)</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
              <input
                type="checkbox"
                checked={draft.saveVideoBlob}
                onChange={(e) => setDraft({ ...draft, saveVideoBlob: e.target.checked })}
                className="h-4 w-4 rounded text-brand-600"
              />
              <span>Simpan blob video di IndexedDB</span>
            </label>
          </div>
        </div>
      </Card>

      {/* Pose & Smoothing */}
      <Card title={t.settings.poseSection}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-sm font-medium" htmlFor="set-model">
              Model PoseLandmarker
            </label>
            <select
              id="set-model"
              value={draft.poseModel}
              onChange={(e) =>
                setDraft({ ...draft, poseModel: e.target.value as 'lite' | 'full' })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="full">Full (Akurasi lebih tinggi)</option>
              <option value="lite">Lite (Lebih cepat untuk Live)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium" htmlFor="set-fps">
              Target Sampling (FPS)
            </label>
            <input
              id="set-fps"
              type="number"
              min={10}
              max={30}
              value={draft.targetFps}
              onChange={(e) =>
                setDraft({ ...draft, targetFps: Math.min(30, Math.max(10, Number(e.target.value))) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-sm font-medium" htmlFor="set-smooth">
              Metode Smoothing
            </label>
            <select
              id="set-smooth"
              value={draft.smoothing.method}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  smoothing: {
                    ...draft.smoothing,
                    method: e.target.value as SmoothingMethod,
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="oneEuro">One Euro Filter (Adaptif)</option>
              <option value="ema">Exponential Moving Average (EMA)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium" htmlFor="set-cutoff">
              {draft.smoothing.method === 'oneEuro' ? 'One Euro minCutoff' : 'EMA Alpha (0–1)'}
            </label>
            <input
              id="set-cutoff"
              type="number"
              step="0.05"
              min="0.05"
              max="5"
              value={
                draft.smoothing.method === 'oneEuro'
                  ? draft.smoothing.minCutoff
                  : draft.smoothing.emaAlpha
              }
              onChange={(e) => {
                const val = Number(e.target.value);
                setDraft({
                  ...draft,
                  smoothing:
                    draft.smoothing.method === 'oneEuro'
                      ? { ...draft.smoothing, minCutoff: val }
                      : { ...draft.smoothing, emaAlpha: val },
                });
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
      </Card>

      {/* Thresholds */}
      <Card
        title={t.settings.thresholdsSection}
        subtitle={t.settings.thresholdWarning}
        action={
          <button
            type="button"
            onClick={handleCalibrateFromData}
            className="rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-200"
          >
            Kalibrasi dari Data
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3">Indikator</th>
                <th className="py-2 pr-3">Metrik</th>
                <th className="py-2 pr-3">Ambang Ringan (1)</th>
                <th className="py-2 pr-3">Ambang Jelas (2)</th>
                <th className="py-2 pr-3">Berulang (% Rep)</th>
                <th className="py-2">Status Kalibrasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(Object.keys(draft.thresholds.indicators) as IndicatorId[]).map((indId) => {
                const row = draft.thresholds.indicators[indId];
                const updateRow = (patch: Partial<typeof row>) => {
                  const next = structuredClone(draft);
                  next.thresholds.indicators[indId] = { ...row, ...patch };
                  setDraft(next);
                };
                return (
                  <tr key={indId}>
                    <td className="py-2.5 pr-3 font-semibold">{indId}</td>
                    <td className="py-2.5 pr-3">
                      <span className="block font-medium">{row.metricLabelId}</span>
                      <span className="text-xs text-slate-500">Satuan: {row.unit}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.mildThreshold}
                        onChange={(e) => updateRow({ mildThreshold: Number(e.target.value) })}
                        className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        step="0.01"
                        value={row.severeThreshold}
                        onChange={(e) => updateRow({ severeThreshold: Number(e.target.value) })}
                        className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={row.repeatPercentThreshold}
                        onChange={(e) =>
                          updateRow({ repeatPercentThreshold: Number(e.target.value) })
                        }
                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800"
                      />
                    </td>
                    <td className="py-2.5 text-xs text-slate-500 dark:text-slate-400">
                      {row.calibrationStatus}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Backup & Privacy */}
      <Card title={t.settings.backupSection}>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-4 w-4" />
            Ekspor Backup JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-4 w-4" />
            Pulihkan Backup JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportBackup}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleLoadSeed}
            className="inline-flex items-center gap-2 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-medium text-brand-800 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-200"
          >
            <Sparkles className="h-4 w-4" />
            {t.common.loadSeedData}
          </button>

          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
            {t.common.clearAllData}
          </button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmClear}
        title="Hapus Seluruh Data Lokal?"
        description="Tindakan ini akan menghapus seluruh peserta, sesi, blob video, landmark, skor penilai, dan riwayat intervensi dari IndexedDB secara permanen."
        confirmLabel={t.common.clearAllData}
        cancelLabel={t.common.cancel}
        danger
        onConfirm={handleClearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
