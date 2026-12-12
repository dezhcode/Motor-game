import type { TrackDefinition } from '../track/desertTrackData';

function fraction(from: number, to: number, line: number): number {
  return to > from ? Math.max(0, Math.min(1, (line - from) / (to - from))) : 1;
}

/** Record first crossings on the solver clock, independently of render interpolation. */
export class RaceTiming {
  private readonly gateX: number;
  private readonly sectorM: number;
  private readonly splits: number[] = [];
  private elapsed = 0;
  finishMs?: number;
  gateKmh?: number;

  constructor(private readonly track: TrackDefinition) {
    this.gateX = track.roadFeatures?.find(f => f.signKind === 'speed')?.startX ?? Infinity;
    this.sectorM = (track.finishX - track.startX) / 4;
  }

  get elapsedMs(): number { return this.elapsed * 1000; }
  get splitsMs(): readonly number[] { return this.splits; }

  reset(): void {
    this.elapsed = 0;
    this.splits.length = 0;
    this.finishMs = this.gateKmh = undefined;
  }

  advance(dt: number, lastX: number, x: number, lastVx: number, vx: number,
    lastTireEdge: number, tireEdge: number): void {
    if (this.finishMs !== undefined) return;
    if (this.gateKmh === undefined && lastX < this.gateX && x >= this.gateX) {
      const t = fraction(lastX, x, this.gateX);
      this.gateKmh = Math.max(0, lastVx + t * (vx - lastVx)) * 3.6;
    }
    while (this.splits.length < 3) {
      const line = this.track.startX + this.sectorM * (this.splits.length + 1);
      if (x < line) break;
      this.splits.push(1000 * (this.elapsed + dt * fraction(lastX, x, line)));
    }
    if (tireEdge >= this.track.finishX) {
      this.finishMs = 1000 * (this.elapsed + dt * fraction(lastTireEdge, tireEdge, this.track.finishX));
    }
    this.elapsed += dt;
  }
}
