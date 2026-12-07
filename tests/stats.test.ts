import { describe, expect, it } from 'vitest';
import {
  checkSymmetryAssumption,
  computeDescriptiveStats,
  computeSkewness,
  quantileLinear,
} from '../src/core/stats/descriptive';
import { rankBiserialCorrelation } from '../src/core/stats/effectSize';
import { spearmanCorrelation, weightedCohensKappa } from '../src/core/stats/exploratory';
import { holmCorrection } from '../src/core/stats/holm';
import { signTest } from '../src/core/stats/signTest';
import { wilcoxonSignedRank } from '../src/core/stats/wilcoxon';

describe('Descriptive statistics & quartiles', () => {
  it('computes linear interpolation quartiles (R type=7) accurately', () => {
    const sorted = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(quantileLinear(sorted, 0.25)).toBeCloseTo(2.75, 6);
    expect(quantileLinear(sorted, 0.5)).toBeCloseTo(4.5, 6);
    expect(quantileLinear(sorted, 0.75)).toBeCloseTo(6.25, 6);

    const stats = computeDescriptiveStats([8, 2, 6, 1, 4, 7, 3, 5]);
    expect(stats.n).toBe(8);
    expect(stats.min).toBe(1);
    expect(stats.max).toBe(8);
    expect(stats.median).toBeCloseTo(4.5, 6);
    expect(stats.iqr).toBeCloseTo(3.5, 6);
  });

  it('detects strong asymmetry via sample skewness', () => {
    const skewed = [0, 0, 0, 0, 0, 1, 5];
    const skew = computeSkewness(skewed);
    expect(skew).not.toBeNull();
    expect(skew!).toBeGreaterThan(1.0);
    expect(checkSymmetryAssumption(skewed).isStronglyAsymmetric).toBe(true);
  });
});

describe('Wilcoxon Signed-Rank Test (paired, two-sided)', () => {
  it('matches exact R wilcox.test without ties or zeros (n = 6, all positive)', () => {
    // R: wilcox.test(c(2,3,4,5,6,7), c(1,1,1,1,1,1), paired=TRUE, exact=TRUE)
    // diff = [1,2,3,4,5,6], W+ = 21, W- = 0, p = 2 / 2^6 = 0.03125
    const res = wilcoxonSignedRank([2, 3, 4, 5, 6, 7], [1, 1, 1, 1, 1, 1]);
    expect(res.nEffective).toBe(6);
    expect(res.zerosDiscarded).toBe(0);
    expect(res.wPlus).toBe(21);
    expect(res.wMinus).toBe(0);
    expect(res.wStatistic).toBe(0);
    expect(res.methodUsed).toBe('exact');
    expect(res.pValue).toBeCloseTo(0.03125, 6);
  });

  it('matches exact R wilcox.test with mixed signs and no ties (n = 7)', () => {
    // R: pre = c(10, 12, 15, 8, 9, 14, 11), post = c(7, 13, 10, 4, 3, 8, 9)
    // d = [3, -1, 5, 4, 6, 6.5? wait: use distinct |d| = [3, -1, 5, 4, 6, 7, 2]]
    // Let pre = [10, 10, 15, 8, 9, 14, 11], post = [7, 11, 10, 4, 3, 7, 9]
    // d = [3, -1, 5, 4, 6, 7, 2] -> ranks of |d|: 3->3, 1->1, 5->5, 4->4, 6->6, 7->7, 2->2
    // W- = 1, W+ = 27 -> exact two-sided p: subsets with W <= 1 are {} (0) and {1} (1), plus mirror {2..7} and {1..7} -> 4 / 128 = 0.03125
    const res = wilcoxonSignedRank([10, 10, 15, 8, 9, 14, 11], [7, 11, 10, 4, 3, 7, 9]);
    expect(res.wMinus).toBe(1);
    expect(res.wPlus).toBe(27);
    expect(res.wStatistic).toBe(1);
    expect(res.pValue).toBeCloseTo(4 / 128, 6);
  });

  it('handles zeros discarded and ties with exact permutation DP', () => {
    // pre =  [5, 4, 3, 2, 4, 3, 2]
    // post = [3, 2, 3, 1, 2, 1, 2]
    // d    = [2, 2, 0, 1, 2, 2, 0] -> 2 zeros discarded, nEffective = 5
    // |d|  = [2, 2, 1, 2, 2] -> ranks: 1->1, 2->avg(2,3,4,5)=3.5
    // All 5 non-zero diffs are positive: W+ = 15, W- = 0, exact p = 2 / 32 = 0.0625
    const res = wilcoxonSignedRank([5, 4, 3, 2, 4, 3, 2], [3, 2, 3, 1, 2, 1, 2]);
    expect(res.zerosDiscarded).toBe(2);
    expect(res.nEffective).toBe(5);
    expect(res.hasTies).toBe(true);
    expect(res.tieGroupSizes).toEqual([4]);
    expect(res.methodUsed).toBe('exact-permutation');
    expect(res.pValue).toBeCloseTo(0.0625, 6);
    expect(res.warnings.some((w) => w.includes('n efektif = 5'))).toBe(true);
  });

  it('uses normal approximation with tie & continuity correction when nEffective > 25', () => {
    const pre = Array.from({ length: 30 }, (_, i) => 4 + (i % 2));
    const post = Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? 4 : 2));
    const res = wilcoxonSignedRank(pre, post);
    expect(res.nEffective).toBeGreaterThan(25);
    expect(res.methodUsed).toBe('normal-approx');
    expect(res.pValue).not.toBeNull();
    expect(res.pValue!).toBeLessThan(0.001);
  });

  it('returns insufficient when all differences are zero', () => {
    const res = wilcoxonSignedRank([2, 3, 1], [2, 3, 1]);
    expect(res.methodUsed).toBe('insufficient');
    expect(res.pValue).toBeNull();
    expect(res.zerosDiscarded).toBe(3);
  });
});

describe('Holm-Bonferroni, Effect Size, Sign Test & Exploratory', () => {
  it('computes Holm step-down adjusted p-values preserving order and monotonicity', () => {
    // Sorted: 0.01 (*3 = 0.03), 0.04 (*2 = 0.08), 0.03 (*1? no: 0.01, 0.03, 0.04)
    // p = [0.04, 0.01, 0.03] -> sorted [0.01, 0.03, 0.04]
    // adj: 0.01*3=0.03, 0.03*2=0.06, 0.04*1=0.04 -> monotonic max -> 0.06!
    const adj = holmCorrection([0.04, 0.01, 0.03]);
    expect(adj[1]).toBeCloseTo(0.03, 6);
    expect(adj[2]).toBeCloseTo(0.06, 6);
    expect(adj[0]).toBeCloseTo(0.06, 6);

    const withNull = holmCorrection([0.02, null, 0.03]);
    expect(withNull[0]).toBeCloseTo(0.04, 6);
    expect(withNull[1]).toBeNull();
    expect(withNull[2]).toBeCloseTo(0.04, 6);
  });

  it('computes exact two-sided Sign Test (binomial p = 0.5)', () => {
    // 6 positive, 0 negative, 1 zero -> nEff = 6, k = 0 -> 2 * (0.5^6) = 0.03125
    const res = signTest([3, 4, 2, 5, 3, 4, 2], [1, 2, 1, 2, 1, 2, 2]);
    expect(res.nPositive).toBe(6);
    expect(res.nNegative).toBe(0);
    expect(res.zerosDiscarded).toBe(1);
    expect(res.pValue).toBeCloseTo(0.03125, 6);
  });

  it('computes rank-biserial correlation r_rb', () => {
    const rb = rankBiserialCorrelation(18, 3);
    expect(rb.rankBiserial).toBeCloseTo((18 - 3) / 21, 6);
    expect(rb.magnitude).toBe('large');
  });

  it('computes Spearman correlation and weighted Cohen kappa', () => {
    const sp = spearmanCorrelation([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
    expect(sp.rho).toBeCloseTo(1, 6);

    const kappa = weightedCohensKappa([0, 1, 2, 1, 0], [0, 1, 2, 2, 0]);
    expect(kappa.percentAgreement).toBeCloseTo(80, 6);
    expect(kappa.weightedKappa).toBeGreaterThan(0.7);
  });
});
