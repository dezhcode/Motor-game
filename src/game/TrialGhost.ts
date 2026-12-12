import type { PhysicsSnapshot, RideTick } from '../physics/PhysicsWorld';
import { isCar, type VehicleId } from '../vehicles/vehicleCatalog';

// One visual trace per vehicle on the timed desert course. Fixed 30 Hz
// keyframes are independent of screen refresh, pauses and the next tune.
const FPS = 30;
const MAX_SECONDS = 36;
// v2 follows the new ridge and finish rollers. A v1 pose would pass
// through the ground. Personal times and garage progress stay separate.
const key = (vehicle: VehicleId) => 'kavirsavar_trial_trace_v2_' + vehicle;
type Frame = number[];
export interface Trace { time: number; frames: Frame[] }
const SCALE = 1000;

export class GhostRecorder {
  private frames: Frame[] = [];
  record(t: RideTick) {
    if (t.timeMs + 1e-5 < this.frames.length * 1000 / FPS || t.timeMs > MAX_SECONDS * 1000) return;
    const { chassis: c, rearWheel: r, frontWheel: f, riderPose: rider } = t;
    const row = [c.x, c.y, c.angle, r.x, r.y, r.angle, f.x, f.y, f.angle, t.chassisVelX];
    if (rider) {
      for (const p of [rider.hip, rider.shoulder, rider.elbow, rider.knee, rider.neck]) row.push(p.x, p.y);
      row.push(rider.helmetAngle);
    }
    this.frames.push(row.map(n => Math.round(n * SCALE)));
  }

  save(vehicle: VehicleId, finishMs: number): boolean {
    const time = Math.round(finishMs);
    const previous = loadTrace(vehicle);
    if (previous && previous.time <= time) return false;
    const trace = { time, frames: this.frames };
    if (!validTrace(trace, vehicle)) return false;
    try {
      window.localStorage.setItem(key(vehicle), JSON.stringify(trace));
      return true;
    } catch { return false; }
  }
}

function validTrace(trace: Trace, vehicle: VehicleId): boolean {
  if (!trace || !Number.isSafeInteger(trace.time) || trace.time <= 0 || trace.time > MAX_SECONDS * 1000 ||
    !Array.isArray(trace.frames) || trace.frames.length < 2 ||
    Math.abs(trace.frames.length - (1 + trace.time * FPS / 1000)) > 1.2) return false;
  const size = isCar(vehicle) ? 10 : 21;
  return trace.frames.every(row => Array.isArray(row) && row.length === size &&
    row.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 8_000_000) &&
    row[0] >= -12000 && row[0] <= 340000 && Math.abs(row[1]) < 80000);
}

export function loadTrace(vehicle: VehicleId): Trace | undefined {
  try {
    const raw = window.localStorage.getItem(key(vehicle));
    if (!raw || raw.length > 256_000) return;
    const trace: Trace = JSON.parse(raw);
    if (validTrace(trace, vehicle)) return trace;
  } catch { /* An unreadable trace never invalidates a personal time. */ }
}

export type GhostPose = Pick<PhysicsSnapshot, 'chassis' | 'rearWheel' | 'frontWheel' | 'riderPose' |
  'chassisVelX' | 'chassisVelY' | 'chassisAngularVelocity' | 'rearGrounded' | 'frontGrounded' |
  'chassisGrounded' | 'justLandedStrength' | 'justHitObstacleStrength' | 'crashedReason'>;

export function ghostPose(trace: Trace, elapsedMs: number): GhostPose {
  const cursor = Math.max(0, Math.min(elapsedMs * FPS / 1000, trace.frames.length - 1));
  const i = Math.floor(cursor), f = cursor - i;
  const a = trace.frames[i], b = trace.frames[i + 1] ?? a;
  const n = (k: number) => (a[k] + f * (b[k] - a[k])) / SCALE;
  const xy = (k: number) => ({ x: n(k), y: n(k + 1) });
  const pose = (k: number) => ({ ...xy(k), angle: n(k + 2) });
  return {
    chassis: pose(0), rearWheel: pose(3), frontWheel: pose(6), chassisVelX: n(9),
    riderPose: a.length === 21 ? { hip: xy(10), shoulder: xy(12), elbow: xy(14), knee: xy(16),
      neck: xy(18), helmetAngle: n(20) } : undefined,
    chassisVelY: 0, chassisAngularVelocity: 0, rearGrounded: false, frontGrounded: false,
    chassisGrounded: false, justLandedStrength: 0, justHitObstacleStrength: 0, crashedReason: null,
  };
}
