import type { ControlState } from '../input/InputManager';
import { PhysicsWorld, type PhysicsSnapshot } from '../physics/PhysicsWorld';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';
import type { TrackDefinition } from '../track/desertTrackData';
import { FRIDAY_TRACK } from './fridayTrack';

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
    const pace = track.bridgeRavine ? 1.055 : 1;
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

  step(dt: number, started: boolean): void {
    if (this.pose.crashedReason || this.pose.chassis.x >= this.track.maxX - 2) return;
    this.elapsed += started ? dt : 0;
    this.controls = this.pose.finished ? fridayRunoffControls : started ? this.raceControls(this.pose) : coast;
    this.pose = this.world.step(dt, this.controls, true, this.pose.finished);
  }

  private raceControls(snap: PhysicsSnapshot): ControlState {
    const air = !snap.frontGrounded && !snap.rearGrounded;
    const bridge = this.track.bridgeRavine;
    if (!this.heldAtCrest && snap.chassis.x >= (bridge ? bridge.startX - 6 : 128)) {
      this.heldAtCrest = true;
      this.releaseUntil = this.elapsed + (bridge ? .84 : .62);
    }
    const throttle = this.elapsed > .42 && this.elapsed >= this.releaseUntil && (!air || snap.chassis.angle < .04);
    const brake = air && snap.chassis.angle > .18;
    return { ...coast, throttle, brake, anyActive: throttle || brake };
  }
}
