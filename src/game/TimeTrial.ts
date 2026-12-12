import { DESERT_TRACK, type TrackDefinition } from '../track/desertTrackData';
import type { MotorcycleLanding } from '../physics/PhysicsWorld';

export const TRIAL_START_MS = 12_000;
export const GATE_BONUS_MS = 7_000;
export const JUMP_BONUS_MS = 1_000;

export const TIME_TRIAL_TRACK: TrackDefinition = {
  ...DESERT_TRACK,
  paintedFinish: true,
  checkpointPoleXs: [],
};

export interface TrialState {
  remainingMs: number;
  gates: number;
  nextGateM: number | null;
  cleanJumps: number;
  expired: boolean;
  bonusMs: number;
}

/** First crossing wins. Reversing, bouncing or reaching a gate late cannot add time. */
export class TimeTrial {
  private deadline = TRIAL_START_MS;
  private gates = 0;
  private readonly jumps = new Set<number>();
  private bonus = 0;
  private showUntil = 0;
  private expired = false;

  update(elapsedMs: number, x: number, splits: readonly number[], landing?: MotorcycleLanding): TrialState {
    let award = 0;
    while (!this.expired && this.gates < splits.length && this.gates < 3) {
      const crossing = splits[this.gates];
      if (crossing > this.deadline) break;
      this.gates++;
      this.deadline += GATE_BONUS_MS;
      award += GATE_BONUS_MS;
    }
    if (!this.expired && landing?.quality === 'clean' && landing.airSeconds >= .75 &&
      landing.timeMs <= this.deadline) {
      const gap = TIME_TRIAL_TRACK.hazardSaws?.find(h => landing.x > h.x && landing.x <= h.x + 24);
      if (gap && !this.jumps.has(gap.x)) {
        this.jumps.add(gap.x);
        this.deadline += JUMP_BONUS_MS;
        award += JUMP_BONUS_MS;
      }
    }
    if (award) {
      this.bonus = award;
      this.showUntil = elapsedMs + 1350;
    }
    this.expired ||= elapsedMs > this.deadline;
    const { startX, finishX } = TIME_TRIAL_TRACK;
    const nextX = startX + (finishX - startX) * (this.gates + 1) / 4;
    return {
      remainingMs: Math.max(0, this.deadline - elapsedMs), gates: this.gates,
      nextGateM: this.gates === 3 ? null : Math.max(0, Math.ceil(nextX - x)),
      cleanJumps: this.jumps.size, expired: this.expired,
      bonusMs: elapsedMs < this.showUntil ? this.bonus : 0,
    };
  }
}
