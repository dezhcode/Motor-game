import type { PhysicsSnapshot } from '../physics/PhysicsWorld';
import type { VehicleId } from '../vehicles/vehicleCatalog';
import { sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';

export interface RaceSplit {
  quarter: number;
  timeMs: number;
  deltaMs?: number;
}

// A previous completed run is always a usable reference, including for players
// whose old best time predates split recording. Never replace it on retry.
export class RaceSplits {
  private readonly key: string;
  private readonly previous: number[] = [];

  constructor(mode: string, vehicle: VehicleId) {
    this.key = 'kavirsavar_splits_v1_' + mode + '_' + vehicle;
    try {
      const times = JSON.parse(window.localStorage.getItem(this.key) ?? 'null');
      if (Array.isArray(times) && times.length === 4 && times.every((v, i) =>
        Number.isFinite(v) && v > (times[i - 1] ?? 0))) this.previous = times;
    } catch { /* Old or unavailable storage must not block racing. */ }
  }

  current(splits: readonly number[], elapsedMs: number): RaceSplit | undefined {
    const quarter = splits.length;
    const timeMs = splits[quarter - 1];
    if (!quarter || elapsedMs - timeMs > 2600) return;
    const reference = this.previous[quarter - 1];
    return { quarter, timeMs, deltaMs: reference === undefined ? undefined : timeMs - reference };
  }

  complete(splits: readonly number[], finishMs: number): number | undefined {
    if (splits.length !== 3) return;
    try {
      window.localStorage.setItem(this.key, JSON.stringify([...splits, finishMs]));
    } catch { /* Session-only play is supported. */ }
    return this.previous.length ? finishMs - this.previous[3] : undefined;
  }
}

export function racePlace(finishMs: number, rivalFinishMs?: number): 1 | 2 {
  return rivalFinishMs !== undefined && rivalFinishMs < finishMs ? 2 : 1;
}

export interface AirGuide { pitch: number; road: number; correction: 'brake' | 'throttle' | 'steady' }

/** Estimate the touchdown slope for a short visual cue. No forces or inputs are changed. */
export function airGuide(track: TrackDefinition, snap: PhysicsSnapshot, gravity: number): AirGuide | undefined {
  const { chassis, chassisVelX: vx, chassisVelY: vy } = snap;
  if (snap.frontGrounded || snap.rearGrounded || vx < 3) return;
  const floor = chassis.y - .78;
  if (floor - sampleTrackHeight(track, chassis.x) < .22) return;
  let x = chassis.x;
  let t = 0;
  for (let i = 1; i <= 24; i++) {
    t = i * .055;
    x = chassis.x + vx * t;
    if (floor + vy * t + .5 * gravity * t * t <= sampleTrackHeight(track, x)) break;
  }
  const road = Math.atan2(sampleTrackHeight(track, x + .75) - sampleTrackHeight(track, x - .75), 1.5);
  // Keep showing the controls through a steep pitch. The solver may carry
  // accumulated rotations, so compare to the nearest upright landing.
  const pitch = Math.atan2(Math.sin(chassis.angle), Math.cos(chassis.angle));
  const tilt = pitch - road;
  const error = Math.atan2(Math.sin(tilt), Math.cos(tilt));
  // Don't flash a contradictory pedal as the rider passes upside down
  // with too little time left to rotate back onto the tires.
  const availableTurn = t * Math.max(5.5, Math.abs(snap.chassisAngularVelocity));
  if (Math.abs(error) > Math.PI / 2 && Math.abs(error) > availableTurn + .25) return;
  const predictedError = error + snap.chassisAngularVelocity * Math.min(.16, t);
  return { pitch, road, correction: predictedError > .19 ? 'brake'
    : predictedError < -.19 ? 'throttle' : 'steady' };
}
