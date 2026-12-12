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
const gas = { ...idle, throttle: true, anyActive: true };
const brake = { ...idle, brake: true, anyActive: true };

describe('articulated motorcycle rider', () => {
  it('drives the rear wheel only and keeps the weight close to the seat', () => {
    const world = new PhysicsWorld({ ...flat, startY: 10 }, config);
    const rest = motorcycleGeometry(config.wheels, config.suspension.rideHeightExtension);
    expect(config.chassis.centerOfMassX).toBeLessThan(0);
    expect(Math.abs(config.chassis.centerOfMassX - rest.hip.x)).toBeLessThan(.18);

    let snap = world.step(0, idle, false);
    for (let frame = 0; frame < 16; frame++) snap = world.step(dt, gas, true);
    expect(snap.rearWheel.angle).toBeLessThan(-2);
    expect(Math.abs(snap.frontWheel.angle)).toBeLessThan(.3);
    expect(Math.abs(snap.chassisVelX)).toBeLessThan(.35);
  });

  it('leaves room below the footpeg and gets softer when the suspension is upgraded', () => {
    const world = new PhysicsWorld(flat, config);
    let snap = world.step(0, idle, false);
    for (let frame = 0; frame < 100; frame++) snap = world.step(dt, idle, true);
    const { peg } = motorcycleGeometry(config.wheels, config.suspension.rideHeightExtension);
    const pegY = snap.chassis.y + peg.x * Math.sin(snap.chassis.angle) + peg.y * Math.cos(snap.chassis.angle);
    expect(snap.frontGrounded && snap.rearGrounded).toBe(true);
    expect(pegY - Math.max(snap.frontWheel.y, snap.rearWheel.y)).toBeGreaterThan(.13);
    const tuned = vehiclePhysics('motorcycle', { suspension: 6 }).suspension;
    expect(tuned.frontFrequencyHz).toBeLessThan(config.suspension.frontFrequencyHz);
    expect(tuned.rearFrequencyHz).toBeLessThan(config.suspension.rearFrequencyHz);
    expect(tuned.rearDampingRatio).toBeGreaterThan(config.suspension.rearDampingRatio);
  });

  it('shortens float time while retaining a little lift and the same flat-road speed', () => {
    const standard: typeof config = {
      ...config, motorcycle: { ...config.motorcycle!, airborneGravityScale: 1 },
    };
    const contactFrame = (tune: typeof config) => {
      const falling = new PhysicsWorld({ ...flat, startY: 3.8 }, tune);
      for (let frame = 1; frame <= 180; frame++) {
        const pose = falling.step(dt, idle, true);
        if (pose.rearGrounded || pose.frontGrounded) return frame;
      }
      throw new Error('Bike did not land');
    };
    const previous = { ...config, motorcycle: { ...config.motorcycle!, airborneGravityScale: .85 } };
    expect(contactFrame(config)).toBeGreaterThan(contactFrame(standard));
    expect(contactFrame(config)).toBeLessThan(contactFrame(previous));

    const groundSpeed = (tune: typeof config) => {
      const ride = new PhysicsWorld(flat, tune);
      for (let frame = 0; frame < 60; frame++) ride.step(dt, idle, true);
      let pose = ride.step(dt, gas, true);
      for (let frame = 0; frame < 300; frame++) pose = ride.step(dt, gas, true);
      return pose.chassisVelX;
    };
    expect(groundSpeed(config)).toBeCloseTo(groundSpeed(standard), 2);
  });

  it('raises the front with gas and lowers it promptly when switching to brake mid-jump', () => {
    const world = new PhysicsWorld({ ...flat, startY: 15 }, vehiclePhysics('motorcycle', { engine: 2 }));
    let snap = world.step(0, idle, true);
    for (let frame = 0; frame < 20; frame++) snap = world.step(dt, gas, true);
    const raised = snap.frontWheel.y - snap.rearWheel.y;
    expect(raised).toBeGreaterThan(.13);
    expect(snap.chassisAngularVelocity).toBeGreaterThan(.3);
    for (let frame = 0; frame < 10; frame++) snap = world.step(dt, brake, true);
    expect(snap.chassisAngularVelocity).toBeLessThan(0);
    for (let frame = 0; frame < 13; frame++) snap = world.step(dt, brake, true);
    expect(snap.frontWheel.y - snap.rearWheel.y).toBeLessThan(raised - .04);
    expect(snap.frontGrounded || snap.rearGrounded).toBe(false);
    for (let frame = 0; frame < 10; frame++) snap = world.step(dt, gas, true);
    expect(snap.chassisAngularVelocity).toBeGreaterThan(0);
  });

  it('spins the rear on launch and keeps a more powerful engine controllable', () => {
    const launch = (engine: number) => {
      const world = new PhysicsWorld(flat, vehiclePhysics('motorcycle', { engine }));
      let snap = world.step(0, idle, true);
      for (let frame = 0; frame < 90; frame++) snap = world.step(dt, idle, true);
      let peakLift = 0, peakSlip = 0, angleAtLaunch = 0;
      for (let frame = 0; frame < 12 * 60 && snap.chassis.x < 85; frame++) {
        snap = world.step(dt, gas, true);
        expect(snap.crashedReason).toBeNull();
        if (frame < 55 && snap.rearGrounded) {
          peakLift = Math.max(peakLift, snap.frontWheel.y - snap.rearWheel.y);
          peakSlip = Math.max(peakSlip, snap.rearSlipMps);
          angleAtLaunch = snap.rearWheel.angle;
        }
      }
      expect(snap.chassis.x).toBeGreaterThanOrEqual(85);
      return { peakLift, peakSlip, angleAtLaunch };
    };
    const stock = launch(1);
    const tuned = launch(8);
    expect(stock.peakLift).toBeGreaterThan(.06);
    expect(stock.peakSlip).toBeGreaterThan(2.95);
    expect(tuned.peakLift).toBeGreaterThan(stock.peakLift + .07);
    expect(tuned.angleAtLaunch).toBeLessThan(stock.angleAtLaunch);
  });

  it('reduces unsupported time on the same rolling track as suspension improves', () => {
    const rolling = {
      ...flat,
      points: Array.from({ length: 921 }, (_, index) => {
        const x = -30 + index * .25;
        return { x, y: x < 20 ? 0 : .34 * (1 - Math.cos((x - 20) * Math.PI / 5)) };
      }),
    };
    const airFraction = (suspension: number) => {
      const world = new PhysicsWorld(rolling, vehiclePhysics('motorcycle', { suspension }));
      let snap = world.step(0, idle, true);
      let measuredFrames = 0, airborneFrames = 0;
      for (let frame = 0; frame < 1200 && snap.chassis.x < 109; frame++) {
        snap = world.step(dt, gas, true);
        expect(snap.crashedReason).toBeNull();
        if (snap.chassis.x <= 23) continue;
        measuredFrames++;
        if (!snap.rearGrounded && !snap.frontGrounded) airborneFrames++;
      }
      expect(snap.chassis.x).toBeGreaterThanOrEqual(109);
      return airborneFrames / measuredFrames;
    };
    const stock = airFraction(1), middle = airFraction(3), upgraded = airFraction(8);
    expect(middle).toBeLessThan(stock - .02);
    expect(upgraded).toBeLessThan(middle - .04);
  });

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
    expect(forward.chassisVelY).toBeCloseTo(config.world.gravityY * (config.motorcycle?.airborneGravityScale ?? 1) * 24 * dt, 0);
  });

  it('absorbs impact at the seat and restores its pose after reset', () => {
    const world = new PhysicsWorld({ ...flat, startY: 2.8 }, config);
    const rest = motorcycleGeometry(config.wheels, config.suspension.rideHeightExtension);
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
