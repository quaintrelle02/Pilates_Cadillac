import type { AggregationRule, ErrorScore, IndicatorId } from '../exercises/types';
import { weightedCohensKappa, type AgreementResult } from '../stats/exploratory';
import { quantileLinear } from '../stats/descriptive';
import type { RaterScore } from '../../db/types';

/**
 * Mengagregasi skor repetisi (mis. 3 repetisi) menjadi satu skor 0..2 per indikator.
 */
export function aggregateRepetitionScores(
  scores: ErrorScore[],
  rule: AggregationRule = 'median',
): ErrorScore {
  if (scores.length === 0) return 0;

  if (rule === 'max') {
    return Math.max(...scores) as ErrorScore;
  }

  if (rule === 'mode') {
    const counts = new Map<ErrorScore, number>([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    for (const s of scores) {
      counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    // Jika seri, pilih skor yang lebih konservatif (lebih tinggi)
    let bestScore: ErrorScore = 0;
    let bestCount = -1;
    ([2, 1, 0] as ErrorScore[]).forEach((candidate) => {
      const c = counts.get(candidate) ?? 0;
      if (c > bestCount) {
        bestCount = c;
        bestScore = candidate;
      }
    });
    return bestScore;
  }

  // Default: median (untuk n ganjil seperti 3 repetisi selalu bilangan bulat 0, 1, atau 2)
  const sorted = [...scores].sort((a, b) => a - b);
  const med = quantileLinear(sorted, 0.5);
  return Math.min(2, Math.max(0, Math.round(med))) as ErrorScore;
}

/**
 * Menghitung skor konsensus (median dibulatkan) dari beberapa penilai untuk tiap indikator.
 */
export function computeConsensusScores(
  raterScores: RaterScore[],
  indicatorIds: IndicatorId[],
): Partial<Record<IndicatorId, ErrorScore>> {
  const result: Partial<Record<IndicatorId, ErrorScore>> = {};
  if (raterScores.length === 0) return result;

  for (const indId of indicatorIds) {
    const vals = raterScores
      .map((rs) => rs.indicatorScores[indId])
      .filter((v): v is ErrorScore => v !== undefined);
    if (vals.length > 0) {
      result[indId] = aggregateRepetitionScores(vals, 'median');
    }
  }
  return result;
}

/**
 * Menghitung kesepakatan antar dua penilai (persen kesepakatan & quadratic weighted Cohen's kappa)
 * pada sekumpulan indikator atau beberapa sesi yang dinilai keduanya.
 */
export function computeInterRaterAgreement(
  raterAScores: RaterScore[],
  raterBScores: RaterScore[],
  indicatorIdsForSession: (sessionId: string) => IndicatorId[],
): AgreementResult {
  const mapB = new Map<string, RaterScore>(raterBScores.map((r) => [r.sessionId, r]));
  const vecA: number[] = [];
  const vecB: number[] = [];

  for (const ra of raterAScores) {
    const rb = mapB.get(ra.sessionId);
    if (!rb) continue;
    for (const indId of indicatorIdsForSession(ra.sessionId)) {
      const va = ra.indicatorScores[indId];
      const vb = rb.indicatorScores[indId];
      if (va !== undefined && vb !== undefined) {
        vecA.push(va);
        vecB.push(vb);
      }
    }
  }

  return weightedCohensKappa(vecA, vecB, [0, 1, 2]);
}
