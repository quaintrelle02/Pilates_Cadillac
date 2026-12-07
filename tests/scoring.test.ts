import { describe, expect, it } from 'vitest';
import {
  classifyErrorScore,
  computeDeltaS,
  computeTotalScore,
} from '../src/core/scoring/categories';

describe('Scoring helpers (Phase 1)', () => {
  it('computes S_total across 3 indicators (range 0-6)', () => {
    expect(computeTotalScore({ RB1: 0, RB2: 0, RB3: 0 }, ['RB1', 'RB2', 'RB3'])).toBe(0);
    expect(computeTotalScore({ RB1: 2, RB2: 1, RB3: 2 }, ['RB1', 'RB2', 'RB3'])).toBe(5);
  });

  it('classifies error categories according to operational thresholds', () => {
    expect(classifyErrorScore(0).category).toBe('none');
    expect(classifyErrorScore(1).category).toBe('low');
    expect(classifyErrorScore(2).category).toBe('low');
    expect(classifyErrorScore(3).category).toBe('moderate');
    expect(classifyErrorScore(4).category).toBe('moderate');
    expect(classifyErrorScore(5).category).toBe('high');
    expect(classifyErrorScore(6).category).toBe('high');
  });

  it('computes ΔS = S_pre - S_post accurately', () => {
    const improved = computeDeltaS(5, 2);
    expect(improved.delta).toBe(3);
    expect(improved.direction).toBe('improved');

    const unchanged = computeDeltaS(3, 3);
    expect(unchanged.delta).toBe(0);
    expect(unchanged.direction).toBe('unchanged');

    const worsened = computeDeltaS(1, 3);
    expect(worsened.delta).toBe(-2);
    expect(worsened.direction).toBe('worsened');
  });
});
