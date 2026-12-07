/**
 * Fungsi erfc(x) berpresisi tinggi (Abramowitz & Stegun / Numerical Recipes)
 * untuk menghitung CDF distribusi normal standar.
 */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const ans =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t *
                                  (1.48851587 +
                                    t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? ans : 2 - ans;
}

export function normalTwoSidedPValue(absZ: number): number {
  if (!Number.isFinite(absZ) || absZ <= 0) return 1;
  return Math.min(1, Math.max(0, erfc(absZ / Math.SQRT2)));
}

export interface RankedItem {
  originalIndex: number;
  absValue: number;
  rank: number;
}

/**
 * Memberikan peringkat rata-rata (midranks) untuk nilai ties.
 */
export function assignAverageRanks(values: number[]): {
  ranks: number[];
  tieGroupSizes: number[];
} {
  const indexed = values.map((v, idx) => ({ v, idx })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  const tieGroupSizes: number[] = [];

  let i = 0;
  while (i < indexed.length) {
    let j = i + 1;
    while (j < indexed.length && Math.abs(indexed[j].v - indexed[i].v) <= 1e-12) {
      j += 1;
    }
    const count = j - i;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    if (count > 1) {
      tieGroupSizes.push(count);
    }
    i = j;
  }

  return { ranks, tieGroupSizes };
}

export type WilcoxonMethod = 'exact' | 'exact-permutation' | 'normal-approx' | 'insufficient';

export interface WilcoxonResult {
  nTotal: number;
  nEffective: number;
  zerosDiscarded: number;
  wPlus: number;
  wMinus: number;
  wStatistic: number;
  pValue: number | null;
  pValueNormalApprox: number | null;
  zScore: number | null;
  methodUsed: WilcoxonMethod;
  hasTies: boolean;
  tieGroupSizes: number[];
  warnings: string[];
}

/**
 * Menghitung p-value dua sisi EXACT dengan Dynamic Programming pada rank yang digandakan (2 * rank_i)
 * sehingga menangani ties sekalipun untuk nEffective <= 25.
 */
function exactPermutationTwoSidedP(ranks: number[], wStatistic: number): number {
  const doubledRanks = ranks.map((r) => Math.round(r * 2));
  const totalDoubled = doubledRanks.reduce((a, b) => a + b, 0);
  const targetDoubled = Math.round(wStatistic * 2);

  let dp = new Float64Array(totalDoubled + 1);
  dp[0] = 1.0;

  let runningSum = 0;
  for (const w of doubledRanks) {
    const next = new Float64Array(totalDoubled + 1);
    for (let s = 0; s <= runningSum; s++) {
      const prob = dp[s];
      if (prob === 0) continue;
      next[s] += 0.5 * prob;
      next[s + w] += 0.5 * prob;
    }
    dp = next;
    runningSum += w;
  }

  let twoSidedP = 0;
  for (let s = 0; s <= totalDoubled; s++) {
    if (s <= targetDoubled || s >= totalDoubled - targetDoubled) {
      twoSidedP += dp[s];
    }
  }

  return Math.min(1, Math.max(0, twoSidedP));
}

/**
 * Uji Wilcoxon Signed-Rank Berpasangan (dua sisi).
 * d_i = pre_i - post_i. Nilai d_i > 0 menunjukkan perbaikan (skor kesalahan menurun).
 */
export function wilcoxonSignedRank(pre: number[], post: number[]): WilcoxonResult {
  if (pre.length !== post.length) {
    throw new Error('Panjang array pre dan post harus sama.');
  }

  const nTotal = pre.length;
  const nonZeroDiffs: number[] = [];
  let zerosDiscarded = 0;

  for (let i = 0; i < nTotal; i++) {
    const d = pre[i] - post[i];
    if (Math.abs(d) <= 1e-12) {
      zerosDiscarded += 1;
    } else {
      nonZeroDiffs.push(d);
    }
  }

  const nEffective = nonZeroDiffs.length;
  const warnings: string[] = [];

  if (zerosDiscarded > 0) {
    warnings.push(
      `${zerosDiscarded} dari ${nTotal} pasangan memiliki selisih 0 (ΔS = 0) dan dibuang dari peringkat Wilcoxon.`,
    );
  }

  if (nEffective === 0) {
    warnings.push('Semua pasangan bernilai ΔS = 0 sehingga uji Wilcoxon tidak dapat dihitung.');
    return {
      nTotal,
      nEffective: 0,
      zerosDiscarded,
      wPlus: 0,
      wMinus: 0,
      wStatistic: 0,
      pValue: null,
      pValueNormalApprox: null,
      zScore: null,
      methodUsed: 'insufficient',
      hasTies: false,
      tieGroupSizes: [],
      warnings,
    };
  }

  const absDiffs = nonZeroDiffs.map((d) => Math.abs(d));
  const { ranks, tieGroupSizes } = assignAverageRanks(absDiffs);
  const hasTies = tieGroupSizes.length > 0;

  let wPlus = 0;
  let wMinus = 0;
  for (let i = 0; i < nEffective; i++) {
    if (nonZeroDiffs[i] > 0) {
      wPlus += ranks[i];
    } else {
      wMinus += ranks[i];
    }
  }
  const wStatistic = Math.min(wPlus, wMinus);

  if (nEffective < 6) {
    warnings.push(
      `n efektif = ${nEffective} (< 6): daya uji sangat rendah; p-value dua sisi minimum pada n < 6 secara matematis tidak dapat < 0,05.`,
    );
  }
  if (hasTies) {
    warnings.push(
      `Terdapat peringkat kembar (ties) pada ${tieGroupSizes.length} kelompok selisih; koreksi ties diterapkan.`,
    );
  }

  // Hitung aproksimasi normal dengan koreksi ties & koreksi kontinuitas
  const meanW = (nEffective * (nEffective + 1)) / 4;
  const tieAdjustment = tieGroupSizes.reduce((sum, t) => sum + (t * t * t - t), 0);
  const varW =
    (nEffective * (nEffective + 1) * (2 * nEffective + 1) - 0.5 * tieAdjustment) / 24;

  let zScore: number | null = null;
  let pValueNormalApprox: number | null = null;
  if (varW > 1e-12) {
    const sdW = Math.sqrt(varW);
    const diff = Math.abs(wStatistic - meanW);
    const correctedDiff = diff > 0.5 ? diff - 0.5 : 0;
    zScore = correctedDiff / sdW;
    pValueNormalApprox = normalTwoSidedPValue(zScore);
  } else {
    pValueNormalApprox = 1;
  }

  let pValue: number | null;
  let methodUsed: WilcoxonMethod;

  if (nEffective <= 25) {
    pValue = exactPermutationTwoSidedP(ranks, wStatistic);
    methodUsed = hasTies ? 'exact-permutation' : 'exact';
  } else {
    pValue = pValueNormalApprox;
    methodUsed = 'normal-approx';
  }

  return {
    nTotal,
    nEffective,
    zerosDiscarded,
    wPlus,
    wMinus,
    wStatistic,
    pValue,
    pValueNormalApprox,
    zScore,
    methodUsed,
    hasTies,
    tieGroupSizes,
    warnings,
  };
}
