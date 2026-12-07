export interface SignTestResult {
  nTotal: number;
  nEffective: number;
  nPositive: number; // d_i > 0 (membaik)
  nNegative: number; // d_i < 0 (memburuk)
  zerosDiscarded: number;
  pValue: number | null;
  warnings: string[];
}

function logFactorial(n: number): number {
  let sum = 0;
  for (let i = 2; i <= n; i++) {
    sum += Math.log(i);
  }
  return sum;
}

function binomialPmfHalf(n: number, k: number): number {
  const logC = logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  return Math.exp(logC - n * Math.LN2);
}

/**
 * Uji Tanda Berpasangan (Binomial dua sisi, p = 0,5) dengan pasangan nol dibuang.
 */
export function signTest(pre: number[], post: number[]): SignTestResult {
  if (pre.length !== post.length) {
    throw new Error('Panjang array pre dan post harus sama.');
  }

  let nPositive = 0;
  let nNegative = 0;
  let zerosDiscarded = 0;

  for (let i = 0; i < pre.length; i++) {
    const d = pre[i] - post[i];
    if (Math.abs(d) <= 1e-12) {
      zerosDiscarded += 1;
    } else if (d > 0) {
      nPositive += 1;
    } else {
      nNegative += 1;
    }
  }

  const nEffective = nPositive + nNegative;
  const warnings: string[] = [];

  if (zerosDiscarded > 0) {
    warnings.push(`${zerosDiscarded} pasangan dengan ΔS = 0 dibuang pada Uji Tanda.`);
  }

  if (nEffective === 0) {
    warnings.push('Semua pasangan bernilai ΔS = 0 sehingga Uji Tanda tidak dapat dihitung.');
    return {
      nTotal: pre.length,
      nEffective: 0,
      nPositive: 0,
      nNegative: 0,
      zerosDiscarded,
      pValue: null,
      warnings,
    };
  }

  if (nEffective < 6) {
    warnings.push(
      `n efektif = ${nEffective} (< 6): p-value dua sisi minimum pada Uji Tanda tidak dapat < 0,05.`,
    );
  }

  const kMin = Math.min(nPositive, nNegative);
  let tailSum = 0;
  for (let k = 0; k <= kMin; k++) {
    tailSum += binomialPmfHalf(nEffective, k);
  }
  const pValue = Math.min(1, Math.max(0, 2 * tailSum));

  return {
    nTotal: pre.length,
    nEffective,
    nPositive,
    nNegative,
    zerosDiscarded,
    pValue,
    warnings,
  };
}
