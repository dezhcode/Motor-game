import { describe, expect, it } from 'vitest';
import type { ControlState } from '../input/InputManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { motorcycleGeometry } from '../physics/motorcycleGeometry';
import type { TrackDefinition } from '../track/desertTrackData';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

const config = vehiclePhysics('motorcycle');
const flat: TrackDefinition = {
  points: [{ x: -30, y: 0 }, { x: 200, y: 0 }],
  startX: 4, startY: .72, finishX: 180, minX: -30, maxX: 200, hints: [],
};
const idle: ControlState = {
  throttle: false, brake: false, leanLeft: false, leanRight: false, anyActive: false,
};
const dt = 1 / 60;

describe('articulated motorcycle rider', () => {
  it('moves the rider weight and chassis pitch in opposite directions in flight', () => {
    const run = (shift: Partial<ControlState>) => {
      const world = new PhysicsWorld({ ...flat, startY: 10 }, config);
      let snap = world.step(0, idle, false);
      for (let frame = 0; frame < 24; frame++) {
        snap = world.step(dt, { ...idle, ...shift, anyActive: true }, true);
      }
      expect(snap.frontGrounded || snap.rearGrounded).toBe(false);
      return snap;
    };
    const forward = run({ leanRight: true });
    const back = run({ leanLeft: true });
    expect(forward.riderPose!.shoulder.x).toBeGreaterThan(back.riderPose!.shoulder.x + .05);
    expect(back.chassis.angle - forward.chassis.angle).toBeGreaterThan(.5);
    expect(Math.abs(forward.chassisVelY - back.chassisVelY)).toBeLessThan(.35);
    expect(forward.chassisVelY).toBeCloseTo(config.world.gravityY * 24 * dt, 0);
  });

  it('absorbs impact at the seat and restores its pose after reset', () => {
    const world = new PhysicsWorld({ ...flat, startY: 2.8 }, config);
    const rest = motorcycleGeometry(config.wheels);
    let snap = world.step(0, idle, false);
    let lowestHip = snap.riderPose!.hip.y;
    for (let frame = 0; frame < 180; frame++) {
      snap = world.step(dt, idle, true);
      lowestHip = Math.min(lowestHip, snap.riderPose!.hip.y);
      expect(Math.abs(snap.riderPose!.hip.x - rest.hip.x)).toBeLessThan(.02);
      expect(Math.abs(snap.riderPose!.helmetAngle)).toBeLessThan(.7);
      expect(snap.crashedReason).toBeNull();
    }
    expect(rest.hip.y - lowestHip).toBeGreaterThan(.054);
    expect(rest.hip.y - lowestHip).toBeLessThan(.086);
    expect(snap.riderPose!.hip.y).toBeGreaterThan(lowestHip + .02);

    world.reset();
    snap = world.step(0, idle, false);
    expect(snap.riderPose!.neck.y).toBeCloseTo(rest.neck.y, 5);
    expect(snap.riderPose!.hip.y).toBeCloseTo(rest.hip.y, 5);
    expect(snap.suspensionCompressionFront).toBeCloseTo(0, 5);
    expect(snap.suspensionCompressionRear).toBeCloseTo(0, 5);
  });
});
