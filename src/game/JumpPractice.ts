import type { PhysicsConfig } from '../config/physicsConfig';
import type { ControlState } from '../input/InputManager';
import { PhysicsWorld, type PhysicsSnapshot, type RideTick } from '../physics/PhysicsWorld';
import type { TrackDefinition } from '../track/desertTrackData';

const encode = (c: ControlState) => +c.throttle | (+c.brake << 1) | (+c.leanLeft << 2) | (+c.leanRight << 3);
const inputs: ControlState[] = Array.from({ length: 16 }, (_, value) => ({
  throttle: !!(value & 1), brake: !!(value & 2), leanLeft: !!(value & 4), leanRight: !!(value & 8), anyActive: !!value,
}));

export interface Launch { tick: number; x: number }
export type PracticeResult = 'clean' | 'rough' | 'passed' | 'crash' | 'stopped';
export interface PracticeHud {
  stage: 'loading' | 'ready' | 'riding' | 'done';
  toLip: number;
  rewindProgress: number;
  result?: PracticeResult;
  distance: number;
}

// Control changes are recorded on physics ticks. Rebuilding a second world
// preserves velocities, suspension, props and lane choice without serializing
// Planck internals or touching the paused run.
export class JumpMemory {
  private readonly changes: { tick: number; input: number }[] = [];
  private tick = 0;
  private air?: Launch;
  private maxX = -Infinity;
  private lastLip = -Infinity;
  launch?: Launch;

  constructor(readonly course: TrackDefinition, readonly config: PhysicsConfig) {}

  record(t: RideTick) {
    const input = encode(t.controls);
    if (this.changes.at(-1)?.input !== input) this.changes.push({ tick: this.tick, input });
    const x = t.chassis.x;
    this.tick++;
    if (t.frontGrounded || t.rearGrounded) this.air = undefined;
    else this.air ??= { tick: this.tick, x };
    const lift = this.air;
    if (x > this.maxX) {
      for (const zone of t.road.jumpZones ?? []) {
        if (x >= zone.takeoffX && this.maxX < zone.takeoffX) {
          this.launch = lift && lift.x > x - 3 ? lift : { tick: this.tick, x };
          this.lastLip = x;
        }
      }
      // Also allow meaningful free jumps. Ignore a small secondary bounce
      // that could replace the authored jump on the results screen.
      if (lift && lift.x > this.lastLip + 20 && x - lift.x >= 4 &&
          (this.tick - lift.tick) * this.config.world.fixedDt >= .36) this.launch = lift;
      this.maxX = x;
    }
  }

  get targetTick() {
    return Math.max(0, (this.launch?.tick ?? 0) - Math.round(4 / this.config.world.fixedDt));
  }

  start() {
    if (!this.launch) return;
    return new JumpPractice(this.course, this.config, this.changes, this.targetTick, this.launch.x);
  }
}

export class JumpPractice {
  readonly world: PhysicsWorld;
  private cursor = 0;
  private next = 0;
  private stage: PracticeHud['stage'] = 'loading';
  private result?: PracticeResult;
  private landedAt?: number;
  private liftX?: number;
  private distance = 0;
  private elapsed = 0;
  pose: PhysicsSnapshot;

  constructor(course: TrackDefinition, private config: PhysicsConfig,
    private changes: readonly { tick: number; input: number }[], private target: number, readonly lipX: number) {
    this.world = new PhysicsWorld(course, config);
    this.pose = this.world.step(0, inputs[0], false);
  }

  get loading() { return this.stage === 'loading'; }
  get ready() { return this.stage === 'ready'; }
  get done() { return this.stage === 'done'; }

  // Budget the CPU work over multiple animation frames on slower phones.
  reconstruct(budgetMs = 8) {
    const start = performance.now();
    while (this.cursor < this.target) {
      if (this.changes[this.next + 1]?.tick === this.cursor) this.next++;
      this.pose = this.world.step(this.config.world.fixedDt, inputs[this.changes[this.next].input], true);
      this.cursor++;
      if (this.cursor % 32 === 0 && performance.now() - start >= budgetMs) return;
    }
    this.stage = 'ready';
  }

  ride(dt: number, controls: ControlState) {
    if (this.stage === 'ready' && controls.anyActive) this.stage = 'riding';
    if (this.stage !== 'riding') return;
    this.elapsed += dt;
    const s = this.pose = this.world.step(dt, controls, true);
    const x = s.chassis.x;
    if (x > this.lipX - 3 && !s.rearGrounded && !s.frontGrounded) this.liftX ??= x;
    if ((s.rearGrounded || s.frontGrounded) && this.liftX !== undefined && this.landedAt === undefined) {
      if (x > this.lipX + 1 && x - this.liftX > 1.2) {
        this.distance = x - this.liftX;
        this.landedAt = this.elapsed;
        this.result = s.motorcycleLanding?.quality ?? 'passed';
      }
      this.liftX = undefined;
    }
    if (s.crashedReason) this.result = 'crash';
    else if (this.elapsed >= 18) this.result ??= 'stopped';
    else if (s.finished || x > this.lipX + 23) this.result ??= 'passed';
    else if (this.landedAt === undefined || this.elapsed - this.landedAt < .5) return;
    this.stage = 'done';
  }

  snapshot(): PracticeHud {
    return { stage: this.stage, toLip: Math.max(0, this.lipX - this.pose.chassis.x),
      rewindProgress: this.target ? this.cursor / this.target : 1,
      result: this.done ? this.result : undefined, distance: this.distance };
  }
}
