/**
 * Koreksi pengujian berganda metode Holm-Bonferroni (step-down).
 * Mempertahankan posisi indeks termasuk nilai null.
 */
export function holmCorrection(pValues: Array<number | null>): Array<number | null> {
  const validEntries = pValues
    .map((p, index) => ({ p, index }))
    .filter((item): item is { p: number; index: number } => item.p !== null && Number.isFinite(item.p));

  const adjusted = new Array<number | null>(pValues.length).fill(null);
  const m = validEntries.length;
  if (m === 0) return adjusted;

  const sorted = [...validEntries].sort((a, b) => a.p - b.p);
  let runningMax = 0;

  for (let rank = 0; rank < m; rank++) {
    const rawAdj = (m - rank) * sorted[rank].p;
    runningMax = Math.max(runningMax, rawAdj);
    adjusted[sorted[rank].index] = Math.min(1, Math.max(0, runningMax));
  }

  return adjusted;
}
