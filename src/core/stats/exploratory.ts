import { assignAverageRanks, normalTwoSidedPValue } from './wilcoxon';

export interface SpearmanResult {
  n: number;
  rho: number | null;
  pValueApprox: number | null;
}

export function spearmanCorrelation(x: number[], y: number[]): SpearmanResult {
  if (x.length !== y.length) {
    throw new Error('Panjang vektor x dan y harus sama.');
  }
  const n = x.length;
  if (n < 3) {
    return { n, rho: null, pValueApprox: null };
  }

  const rx = assignAverageRanks(x).ranks;
  const ry = assignAverageRanks(y).ranks;

  const meanX = rx.reduce((a, b) => a + b, 0) / n;
  const meanY = ry.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i] - meanX;
    const dy = ry[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  if (denX <= 1e-12 || denY <= 1e-12) {
    return { n, rho: null, pValueApprox: null };
  }

  const rho = Math.max(-1, Math.min(1, num / Math.sqrt(denX * denY)));
  let pValueApprox: number | null = null;
  if (Math.abs(rho) >= 1 - 1e-12) {
    pValueApprox = 0;
  } else if (n > 3) {
    const z = Math.atanh(rho) * Math.sqrt(n - 3);
    pValueApprox = normalTwoSidedPValue(Math.abs(z));
  }

  return { n, rho, pValueApprox };
}

export interface AgreementResult {
  n: number;
  percentAgreement: number | null;
  weightedKappa: number | null;
}

/**
 * Kesepakatan persen & Quadratic Weighted Cohen's Kappa untuk skor ordinal (mis. 0, 1, 2).
 */
export function weightedCohensKappa(
  raterA: number[],
  raterB: number[],
  categories: number[] = [0, 1, 2],
): AgreementResult {
  if (raterA.length !== raterB.length) {
    throw new Error('Panjang skor penilai A dan B harus sama.');
  }
  const n = raterA.length;
  if (n === 0) {
    return { n: 0, percentAgreement: null, weightedKappa: null };
  }

  const k = categories.length;
  const indexMap = new Map<number, number>(categories.map((c, idx) => [c, idx]));

  const observed = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  let exactMatches = 0;

  for (let idx = 0; idx < n; idx++) {
    const i = indexMap.get(raterA[idx]);
    const j = indexMap.get(raterB[idx]);
    if (i === undefined || j === undefined) continue;
    observed[i][j] += 1;
    if (i === j) exactMatches += 1;
  }

  const percentAgreement = (exactMatches / n) * 100;
  const rowTotals = observed.map((row) => row.reduce((a, b) => a + b, 0));
  const colTotals = Array.from({ length: k }, (_, c) =>
    observed.reduce((sum, row) => sum + row[c], 0),
  );

  const maxDistSq = Math.max(1, (k - 1) * (k - 1));
  let num = 0;
  let den = 0;

  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const weight = ((i - j) * (i - j)) / maxDistSq;
      const expected = (rowTotals[i] * colTotals[j]) / n;
      num += weight * observed[i][j];
      den += weight * expected;
    }
  }

  const weightedKappa = den <= 1e-12 ? (exactMatches === n ? 1 : 0) : 1 - num / den;

  return { n, percentAgreement, weightedKappa };
}
