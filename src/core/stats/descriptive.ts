export interface DescriptiveStats {
  n: number;
  median: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  min: number | null;
  max: number | null;
  mean: number | null;
}

export interface SymmetryCheckResult {
  skewness: number | null;
  isStronglyAsymmetric: boolean;
  warningId: string | null;
}

/**
 * Kuartil dengan metode linear interpolation (R quantile type=7 / Excel PERCENTILE.INC):
 * h = p * (n - 1), interpolasi linear antara indeks floor(h) dan ceil(h).
 */
export function quantileLinear(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) {
    throw new Error('Array kosong tidak memiliki kuartil.');
  }
  if (sortedValues.length === 1) return sortedValues[0];
  const clampedP = Math.min(1, Math.max(0, p));
  const h = clampedP * (sortedValues.length - 1);
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  const frac = h - lo;
  return sortedValues[lo] + frac * (sortedValues[hi] - sortedValues[lo]);
}

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  const valid = values.filter((v) => Number.isFinite(v));
  const n = valid.length;
  if (n === 0) {
    return {
      n: 0,
      median: null,
      q1: null,
      q3: null,
      iqr: null,
      min: null,
      max: null,
      mean: null,
    };
  }

  const sorted = [...valid].sort((a, b) => a - b);
  const q1 = quantileLinear(sorted, 0.25);
  const median = quantileLinear(sorted, 0.5);
  const q3 = quantileLinear(sorted, 0.75);
  const mean = sorted.reduce((acc, v) => acc + v, 0) / n;

  return {
    n,
    median,
    q1,
    q3,
    iqr: q3 - q1,
    min: sorted[0],
    max: sorted[n - 1],
    mean,
  };
}

/**
 * Adjusted Fisher-Pearson sample skewness (G1).
 */
export function computeSkewness(values: number[]): number | null {
  const n = values.length;
  if (n < 3) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let m2 = 0;
  let m3 = 0;
  for (const v of values) {
    const d = v - mean;
    m2 += d * d;
    m3 += d * d * d;
  }
  const variance = m2 / (n - 1);
  if (variance <= 1e-12) return 0;
  const sd = Math.sqrt(variance);
  const sumZ3 = m3 / (sd * sd * sd);
  return (n / ((n - 1) * (n - 2))) * sumZ3;
}

export function checkSymmetryAssumption(differences: number[]): SymmetryCheckResult {
  const skewness = computeSkewness(differences);
  const isStronglyAsymmetric = skewness !== null && Math.abs(skewness) > 1.0;
  return {
    skewness,
    isStronglyAsymmetric,
    warningId: isStronglyAsymmetric
      ? `Distribusi selisih berpasangan tampak asimetris kuat (skewness = ${skewness!.toFixed(2)}). Pertimbangkan Uji Tanda (Sign Test) sebagai alternatif.`
      : null,
  };
}
