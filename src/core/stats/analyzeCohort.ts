import { EXERCISE_ORDER, EXERCISES } from '../exercises/metadata';
import type { ExerciseType, IndicatorId } from '../exercises/types';
import type { PairedParticipantScore } from '../scoring/categories';
import {
  checkSymmetryAssumption,
  computeDescriptiveStats,
  type DescriptiveStats,
  type SymmetryCheckResult,
} from './descriptive';
import { rankBiserialCorrelation, type EffectSizeResult } from './effectSize';
import { holmCorrection } from './holm';
import { signTest, type SignTestResult } from './signTest';
import { wilcoxonSignedRank, type WilcoxonResult } from './wilcoxon';

export type PrimaryHypothesisMethod = 'wilcoxon' | 'sign';

export interface ExerciseStatsSummary {
  exercise: ExerciseType;
  exerciseName: string;
  pairs: PairedParticipantScore[];
  preStats: DescriptiveStats;
  postStats: DescriptiveStats;
  deltaStats: DescriptiveStats;
  improvedCount: number;
  unchangedCount: number;
  worsenedCount: number;
  wilcoxon: WilcoxonResult;
  sign: SignTestResult;
  wilcoxonHolmP: number | null;
  signHolmP: number | null;
  effectSize: EffectSizeResult;
  symmetry: SymmetryCheckResult;
  interpretationWilcoxon: string;
  interpretationSign: string;
}

const NON_CONTROL_LIMITATION =
  'Catatan keterbatasan: penelitian ini tidak menggunakan kelompok kontrol sehingga perubahan skor belum dapat dipastikan sepenuhnya disebabkan oleh instruksi koreksi (faktor belajar/pengulangan atau kelelahan dapat berperan).';

function buildInterpretation(
  pAdj: number | null,
  medianDelta: number | null,
  methodLabel: string,
): string {
  if (pAdj === null || medianDelta === null) {
    return `Data berpasangan belum mencukupi untuk menyimpulkan hasil uji ${methodLabel}. ${NON_CONTROL_LIMITATION}`;
  }
  const pText = pAdj < 0.001 ? '< 0,001' : pAdj.toFixed(4).replace('.', ',');
  if (pAdj < 0.05 && medianDelta > 0) {
    return `Signifikan secara statistik setelah koreksi Holm (${methodLabel}, p_Holm = ${pText}, median ΔS = +${medianDelta}), mendukung adanya perbaikan kualitas gerakan setelah instruksi koreksi. ${NON_CONTROL_LIMITATION}`;
  }
  if (pAdj < 0.05 && medianDelta < 0) {
    return `Signifikan secara statistik setelah koreksi Holm (${methodLabel}, p_Holm = ${pText}, median ΔS = ${medianDelta}), menunjukkan peningkatan skor kesalahan setelah sesi. ${NON_CONTROL_LIMITATION}`;
  }
  return `Belum ada bukti statistik yang cukup setelah koreksi Holm (${methodLabel}, p_Holm = ${pText}, α = 0,05) untuk menyatakan instruksi koreksi menghasilkan perubahan skor. ${NON_CONTROL_LIMITATION}`;
}

export function analyzeCohortByExercise(
  pairsByExercise: Record<ExerciseType, PairedParticipantScore[]>,
): Record<ExerciseType, ExerciseStatsSummary> {
  const rawWilcoxonP: Array<number | null> = [];
  const rawSignP: Array<number | null> = [];

  const intermediates = EXERCISE_ORDER.map((exercise) => {
    const pairs = pairsByExercise[exercise] ?? [];
    const preValues = pairs.map((p) => p.preScore);
    const postValues = pairs.map((p) => p.postScore);
    const deltaValues = pairs.map((p) => p.deltaS);

    const preStats = computeDescriptiveStats(preValues);
    const postStats = computeDescriptiveStats(postValues);
    const deltaStats = computeDescriptiveStats(deltaValues);

    const improvedCount = deltaValues.filter((d) => d > 0).length;
    const unchangedCount = deltaValues.filter((d) => d === 0).length;
    const worsenedCount = deltaValues.filter((d) => d < 0).length;

    const wilcoxon = wilcoxonSignedRank(preValues, postValues);
    const sign = signTest(preValues, postValues);
    const effectSize = rankBiserialCorrelation(wilcoxon.wPlus, wilcoxon.wMinus);
    const symmetry = checkSymmetryAssumption(deltaValues);

    rawWilcoxonP.push(wilcoxon.pValue);
    rawSignP.push(sign.pValue);

    return {
      exercise,
      pairs,
      preStats,
      postStats,
      deltaStats,
      improvedCount,
      unchangedCount,
      worsenedCount,
      wilcoxon,
      sign,
      effectSize,
      symmetry,
    };
  });

  const holmWilcoxon = holmCorrection(rawWilcoxonP);
  const holmSign = holmCorrection(rawSignP);

  const output = {} as Record<ExerciseType, ExerciseStatsSummary>;
  intermediates.forEach((item, idx) => {
    const wHolm = holmWilcoxon[idx];
    const sHolm = holmSign[idx];
    output[item.exercise] = {
      exercise: item.exercise,
      exerciseName: EXERCISES[item.exercise].nameId,
      pairs: item.pairs,
      preStats: item.preStats,
      postStats: item.postStats,
      deltaStats: item.deltaStats,
      improvedCount: item.improvedCount,
      unchangedCount: item.unchangedCount,
      worsenedCount: item.worsenedCount,
      wilcoxon: item.wilcoxon,
      sign: item.sign,
      wilcoxonHolmP: wHolm,
      signHolmP: sHolm,
      effectSize: item.effectSize,
      symmetry: item.symmetry,
      interpretationWilcoxon: buildInterpretation(wHolm, item.deltaStats.median, 'Wilcoxon'),
      interpretationSign: buildInterpretation(sHolm, item.deltaStats.median, 'Uji Tanda'),
    };
  });

  return output;
}

export function formatMedianIqr(stats: DescriptiveStats): string {
  if (stats.median === null || stats.q1 === null || stats.q3 === null || stats.iqr === null) {
    return '—';
  }
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ','));
  return `${fmt(stats.median)} (${fmt(stats.q1)}–${fmt(stats.q3)}; IQR ${fmt(stats.iqr)})`;
}

export function formatPValue(p: number | null): string {
  if (p === null) return '—';
  if (p < 0.001) return '< 0,001';
  return p.toFixed(4).replace('.', ',');
}

export interface IndicatorExploratoryRow {
  indicatorId: IndicatorId;
  exercise: ExerciseType;
  nameId: string;
  n: number;
  medianPre: number | null;
  medianPost: number | null;
  improvedCount: number;
  unchangedCount: number;
  worsenedCount: number;
  rawWilcoxonP: number | null;
}

export function formatPublicationTableTsv(
  results: Record<ExerciseType, ExerciseStatsSummary>,
  method: PrimaryHypothesisMethod,
): string {
  const header = [
    'Gerakan',
    'n',
    'Skor Sebelum Median (Q1-Q3; IQR)',
    'Skor Sesudah Median (Q1-Q3; IQR)',
    'Median ΔS',
    'p-value Mentah',
    'p-value Holm',
    'Effect Size (r_rb)',
    'Interpretasi',
  ].join('\t');

  const rows = EXERCISE_ORDER.map((ex) => {
    const r = results[ex];
    const pRaw = method === 'wilcoxon' ? r.wilcoxon.pValue : r.sign.pValue;
    const pHolm = method === 'wilcoxon' ? r.wilcoxonHolmP : r.signHolmP;
    const interp = method === 'wilcoxon' ? r.interpretationWilcoxon : r.interpretationSign;
    const rRb =
      r.effectSize.rankBiserial !== null ? r.effectSize.rankBiserial.toFixed(3) : '—';
    const medDelta =
      r.deltaStats.median !== null
        ? r.deltaStats.median > 0
          ? `+${r.deltaStats.median}`
          : String(r.deltaStats.median)
        : '—';
    return [
      r.exerciseName,
      String(r.pairs.length),
      formatMedianIqr(r.preStats),
      formatMedianIqr(r.postStats),
      medDelta,
      formatPValue(pRaw),
      formatPValue(pHolm),
      rRb,
      interp,
    ].join('\t');
  });

  return [header, ...rows].join('\n');
}
