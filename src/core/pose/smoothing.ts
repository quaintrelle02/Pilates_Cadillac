import type { NormalizedLandmarkPoint, SmoothingSettings } from '../../db/types';

function smoothingAlpha(cutoff: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * Math.max(1e-4, cutoff));
  return 1 / (1 + tau / Math.max(1e-4, dtSec));
}

export class OneEuroFilter1D {
  private prevValue: number | null = null;
  private prevDerivative = 0;
  private prevTimeSec: number | null = null;

  constructor(
    private minCutoff = 1.0,
    private beta = 0.05,
    private dCutoff = 1.0,
  ) {}

  filter(value: number, timestampSec: number): number {
    if (this.prevValue === null || this.prevTimeSec === null) {
      this.prevValue = value;
      this.prevDerivative = 0;
      this.prevTimeSec = timestampSec;
      return value;
    }

    const dt = Math.max(1e-4, timestampSec - this.prevTimeSec);
    const dx = (value - this.prevValue) / dt;
    const alphaD = smoothingAlpha(this.dCutoff, dt);
    const edx = alphaD * dx + (1 - alphaD) * this.prevDerivative;

    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const alpha = smoothingAlpha(cutoff, dt);
    const filtered = alpha * value + (1 - alpha) * this.prevValue;

    this.prevValue = filtered;
    this.prevDerivative = edx;
    this.prevTimeSec = timestampSec;
    return filtered;
  }

  reset(): void {
    this.prevValue = null;
    this.prevDerivative = 0;
    this.prevTimeSec = null;
  }
}

export class EmaFilter1D {
  private prevValue: number | null = null;

  constructor(private alpha = 0.35) {}

  filter(value: number): number {
    if (this.prevValue === null) {
      this.prevValue = value;
      return value;
    }
    const filtered = this.alpha * value + (1 - this.alpha) * this.prevValue;
    this.prevValue = filtered;
    return filtered;
  }

  reset(): void {
    this.prevValue = null;
  }
}

interface AxisFilters {
  x: OneEuroFilter1D | EmaFilter1D;
  y: OneEuroFilter1D | EmaFilter1D;
  z: OneEuroFilter1D | EmaFilter1D;
}

export class PoseLandmarkSmoother {
  private filters: AxisFilters[] = [];

  constructor(private config: SmoothingSettings) {
    this.initFilters(33);
  }

  private createAxisFilter(): OneEuroFilter1D | EmaFilter1D {
    return this.config.method === 'oneEuro'
      ? new OneEuroFilter1D(this.config.minCutoff, this.config.beta)
      : new EmaFilter1D(this.config.emaAlpha);
  }

  private initFilters(count: number): void {
    this.filters = Array.from({ length: count }, () => ({
      x: this.createAxisFilter(),
      y: this.createAxisFilter(),
      z: this.createAxisFilter(),
    }));
  }

  smoothFrame(
    landmarks: NormalizedLandmarkPoint[],
    timestampMs: number,
  ): NormalizedLandmarkPoint[] {
    if (landmarks.length !== this.filters.length) {
      this.initFilters(landmarks.length);
    }
    const tSec = timestampMs / 1000;
    return landmarks.map((pt, idx) => {
      const f = this.filters[idx];
      const filterVal = (flt: OneEuroFilter1D | EmaFilter1D, v: number) =>
        flt instanceof OneEuroFilter1D ? flt.filter(v, tSec) : flt.filter(v);
      return {
        x: filterVal(f.x, pt.x),
        y: filterVal(f.y, pt.y),
        z: filterVal(f.z, pt.z),
        visibility: pt.visibility,
      };
    });
  }

  reset(): void {
    this.filters.forEach((f) => {
      f.x.reset();
      f.y.reset();
      f.z.reset();
    });
  }
}
