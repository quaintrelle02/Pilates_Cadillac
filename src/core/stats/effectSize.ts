export type EffectMagnitude = 'negligible' | 'small' | 'medium' | 'large';

export interface EffectSizeResult {
  rankBiserial: number | null;
  magnitude: EffectMagnitude | null;
  labelId: string;
}

/**
 * Rank-biserial correlation untuk Wilcoxon Signed-Rank:
 * r_rb = (W+ - W-) / (W+ + W-)
 * Nilai positif berarti kecenderungan perbaikan (skor kesalahan PRE > POST).
 */
export function rankBiserialCorrelation(wPlus: number, wMinus: number): EffectSizeResult {
  const denom = wPlus + wMinus;
  if (denom <= 0) {
    return {
      rankBiserial: null,
      magnitude: null,
      labelId: 'Tidak dapat dihitung (W+ + W- = 0)',
    };
  }

  const r = (wPlus - wMinus) / denom;
  const absR = Math.abs(r);

  let magnitude: EffectMagnitude;
  let labelId: string;
  if (absR < 0.1) {
    magnitude = 'negligible';
    labelId = 'Sangat kecil (panduan umum)';
  } else if (absR < 0.3) {
    magnitude = 'small';
    labelId = 'Kecil (panduan umum)';
  } else if (absR < 0.5) {
    magnitude = 'medium';
    labelId = 'Sedang (panduan umum)';
  } else {
    magnitude = 'large';
    labelId = 'Besar (panduan umum)';
  }

  return {
    rankBiserial: r,
    magnitude,
    labelId,
  };
}
