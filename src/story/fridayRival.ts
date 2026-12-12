import type { ControlState } from '../input/InputManager';
import { PhysicsWorld, type DriverState, type PhysicsSnapshot } from '../physics/PhysicsWorld';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';
import { sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { FRIDAY_TRACK } from './fridayTrack';
import { BRIDGE_JUMP } from './bridgeTrack';

const coast: ControlState = {
  throttle: false, brake: false, leanLeft: false, leanRight: false, anyActive: false,
};

export const fridayRunoffControls: ControlState = { ...coast, throttle: true, anyActive: true };

export class FridayRival {
  private readonly world: PhysicsWorld;
  private heldAtCrest = false;
  private releaseUntil = 0;
  private elapsed = 0;
  pose: PhysicsSnapshot;
  controls = coast;

  constructor(private readonly track: TrackDefinition = FRIDAY_TRACK) {
    const sport = vehiclePhysics('sport');
    const pace = track.bridgeRavine ? 1.04 : 1;
    this.world = new PhysicsWorld(track, {
      ...sport,
      drive: {
        ...sport.drive,
        maxMotorTorque: sport.drive.maxMotorTorque * pace,
        targetWheelOmega: sport.drive.targetWheelOmega * pace,
        speedGovernorMps: sport.drive.speedGovernorMps === undefined
          ? undefined : sport.drive.speedGovernorMps * pace,
      },
    });
    this.world.reset({ startX: track.startX - 1.3 });
    this.pose = this.world.step(0, coast, false);
  }

  get finishMs(): number | undefined { return this.world.timing.finishMs; }

  step(dt: number, started: boolean): void {
    if (!started || this.pose.crashedReason || this.pose.chassis.x >= this.track.maxX - 2) return;
    if (this.pose.finished) this.controls = fridayRunoffControls;
    this.pose = this.world.step(dt, this.controls, true, this.pose.finished, this.drive);
  }

  private readonly drive = (state: DriverState, dt: number): ControlState => {
    this.elapsed += dt;
    this.controls = this.raceControls(state);
    return this.controls;
  };

  private raceControls(snap: DriverState): ControlState {
    const air = !snap.frontGrounded && !snap.rearGrounded;
    const bridge = this.track.bridgeRavine;
    if (!this.heldAtCrest && snap.chassis.x >= (bridge ? bridge.startX - 6 : 128)) {
      this.heldAtCrest = true;
      this.releaseUntil = this.elapsed + (bridge ? .84 : .62);
    }
    if (bridge && this.elapsed > .42) {
      const x = snap.chassis.x;
      const slope = Math.atan2(sampleTrackHeight(this.track, x + .9) - sampleTrackHeight(this.track, x - .9), 1.8);
      const pitchError = snap.chassis.angle - slope;
      if (air) {
        const throttle = pitchError < -.09;
        const brake = pitchError > .11;
        return { ...coast, throttle, brake, anyActive: throttle || brake };
      }
      const target = x >= bridge.startX - 9 && x < bridge.startX ? 9.6
        : x >= BRIDGE_JUMP.takeoffX - 21 && x < BRIDGE_JUMP.takeoffX ? 8.6
        : Infinity;
      const brake = snap.chassisVelX > target + .65;
      const throttle = this.elapsed >= this.releaseUntil && snap.chassisVelX < target;
      return { ...coast, throttle, brake, anyActive: throttle || brake };
    }
    const throttle = this.elapsed > .42 && this.elapsed >= this.releaseUntil && (!air || snap.chassis.angle < .04);
    const brake = air && snap.chassis.angle > .18;
    return { ...coast, throttle, brake, anyActive: throttle || brake };
  }
}
