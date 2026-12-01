import { describe, expect, it } from 'vitest';
import type { ControlState } from '../input/InputManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import type { TrackDefinition } from '../track/desertTrackData';
import { isCar, VEHICLE_IDS, vehiclePhysics } from '../vehicles/vehicleCatalog';
import { motorcycleGeometry } from '../physics/motorcycleGeometry';

const flat: TrackDefinition = {
  points: [{ x: -20, y: 0 }, { x: 360, y: 0 }],
  startX: 4, startY: .72, finishX: 342, minX: -20, maxX: 360, hints: [],
};
const bridge: TrackDefinition = {
  ...flat, roadFeatures: [{ kind: 'bridge', startX: -20, endX: 360 }],
};
const coast: ControlState = {
  throttle: false, brake: false, leanLeft: false, leanRight: false, anyActive: false,
};
const gas: ControlState = { ...coast, throttle: true, anyActive: true };
const dt = 1 / 60;

function measureLaunch(world: PhysicsWorld) {
  for (let frame = 0; frame < 90; frame++) world.step(dt, coast, true);
  let breakaway = 0;
  let sustained = 0;
  let spinningFrames = 0;
  for (let frame = 0; frame < 180; frame++) {
    const snap = world.step(dt, gas, true);
    if (frame < 36) {
      breakaway = Math.max(breakaway, snap.rearSlipMps);
      if (snap.rearSlipMps > 1) spinningFrames++;
    }
    if (frame >= 60) sustained = Math.max(sustained, snap.rearSlipMps);
    if (!snap.rearGrounded) expect(snap.rearSlipMps).toBe(0);
  }
  return { breakaway, sustained, spinningFrames };
}

describe.each(VEHICLE_IDS)('%s desert handling', vehicle => {
  it('allows a brief, limited spin on loose sand and grips a wooden deck', () => {
    const config = vehiclePhysics(vehicle);
    const sand = measureLaunch(new PhysicsWorld(flat, config));
    const wood = measureLaunch(new PhysicsWorld(bridge, config));
    const car = isCar(vehicle);
    expect(sand.breakaway).toBeGreaterThan(car ? .45 : 3.8);
    expect(sand.breakaway).toBeLessThan(car ? 2 : 5.7);
    if (!car) expect(sand.spinningFrames).toBeGreaterThan(8);
    expect(sand.sustained).toBeLessThan(.35);
    expect(wood.breakaway).toBeLessThan(.15);
  });

  it('compresses both suspension units and keeps the motorcycle hub on the swingarm arc', () => {
    const config = vehiclePhysics(vehicle);
    const car = isCar(vehicle);
    const world = new PhysicsWorld({ ...flat, startY: 2.8 }, config);
    let peakRear = 0;
    let peakFront = 0;
    const pivot = motorcycleGeometry(config.wheels, config.suspension.rideHeightExtension).swingarm;
    const armLength = Math.hypot(config.wheels.rearOffsetX - pivot.x, config.wheels.rearOffsetY - pivot.y);
    let rotatedRear = false;
    let firstContact: number | undefined;
    let snap = world.step(0, coast, true);
    for (let frame = 0; frame < 180; frame++) {
      snap = world.step(dt, coast, true);
      peakRear = Math.max(peakRear, snap.suspensionCompressionRear);
      peakFront = Math.max(peakFront, snap.suspensionCompressionFront);
      if (snap.rearGrounded || snap.frontGrounded) firstContact ??= frame;
      expect(snap.chassisGrounded).toBe(false);
      if (!car) {
        const cos = Math.cos(snap.chassis.angle);
        const sin = Math.sin(snap.chassis.angle);
        const localOffset = ({ x, y }: { x: number; y: number }) => {
          const dx = x - snap.chassis.x, dy = y - snap.chassis.y;
          return { x: dx * cos + dy * sin, y: dy * cos - dx * sin };
        };
        const rear = localOffset(snap.rearWheel);
        const rearError = Math.abs(Math.hypot(rear.x - pivot.x, rear.y - pivot.y) - armLength);
        const front = localOffset(snap.frontWheel);
        const axis = config.suspension.frontAxis!;
        const dx = front.x - config.wheels.frontOffsetX;
        const dy = front.y - config.wheels.frontOffsetY;
        // The impact substep can momentarily displace wheels before the joint solver recovers.
        const landing = firstContact !== undefined && frame - firstContact < 8;
        expect(rearError).toBeLessThan(landing ? .065 : .005);
        expect(Math.abs(dx * axis.y - dy * axis.x)).toBeLessThan(landing ? .021 : .006);
        rotatedRear ||= Math.abs(snap.rearWheel.angle - snap.chassis.angle) > .025;
      }
    }
    for (const peak of [peakRear, peakFront]) {
      expect(peak).toBeGreaterThan(car ? .15 : .095);
      expect(peak).toBeLessThan(config.suspension.maxCompression + .04);
    }
    expect(snap.suspensionCompressionRear).toBeLessThan(peakRear * .45);
    if (!car) expect(rotatedRear).toBe(true);
    expect(snap.suspensionCompressionFront).toBeLessThan(peakFront * .45);
    expect(Math.abs(snap.chassisVelY)).toBeLessThan(.08);
  });
});

describe('motorcycle grade response', () => {
  function speedOnGrade(grade: number, throttle: boolean, engine = 1): number {
    const track: TrackDefinition = {
      ...flat,
      points: [{ x: -20, y: 35 }, { x: 17, y: 35 }, { x: 111, y: 35 + 94 * grade }, { x: 360, y: 35 + 94 * grade }],
      startY: 35.72,
    };
    const world = new PhysicsWorld(track, vehiclePhysics('motorcycle', {
      engine, suspension: 1, tires: 1, fuel: 1,
    }));
    let pose = world.step(0, gas, false);
    for (let frame = 0; frame < 60 * 12; frame++) {
      pose = world.step(dt, throttle || pose.chassis.x <= 23 ? gas : coast, true);
      expect(pose.crashedReason).toBeNull();
      if (pose.chassis.x >= 55) return pose.chassisVelX;
    }
    throw new Error('Motorcycle did not reach the measurement point');
  }

  it('loads the engine on a climb and rewards more engine power', () => {
    const flatSpeed = speedOnGrade(0, true);
    const climbSpeed = speedOnGrade(.25, true);
    expect(climbSpeed).toBeLessThan(flatSpeed - .75);
    expect(speedOnGrade(.25, true, 4)).toBeGreaterThan(climbSpeed + .50);
  });

  it('picks up speed on a descent with the throttle held and when coasting', () => {
    const flatSpeed = speedOnGrade(0, true);
    const downhill = speedOnGrade(-.25, true);
    expect(downhill).toBeGreaterThan(flatSpeed + 2);
    expect(speedOnGrade(-.25, false)).toBeGreaterThan(speedOnGrade(0, false) + 3);
  });
});

it('lets the driven rear tire overspeed briefly on packed dirt', () => {
  const packedDirt = { ...flat, softSandRanges: [] };
  const config = vehiclePhysics('motorcycle');
  const simulated = measureLaunch(new PhysicsWorld(packedDirt, config));
  expect(simulated.breakaway).toBeGreaterThan(1.35);
  expect(simulated.breakaway).toBeLessThan(3.9);
  expect(simulated.sustained).toBeLessThan(.35);
});

describe('physical effects of garage upgrades', () => {
  it('lets better tires turn the launch into forward motion sooner', () => {
    const stock = measureLaunch(new PhysicsWorld(flat, vehiclePhysics('motorcycle')));
    const upgraded = measureLaunch(new PhysicsWorld(flat, vehiclePhysics('motorcycle', { tires: 3 })));
    expect(upgraded.spinningFrames).toBeLessThan(stock.spinningFrames);
    expect(upgraded.breakaway).toBeLessThan(stock.breakaway);
  });

  it('shortens the stopping distance with brake upgrades alone', () => {
    const brake = { ...coast, brake: true, anyActive: true };
    const stoppingDistance = (brakes: number) => {
      const world = new PhysicsWorld(bridge, vehiclePhysics('motorcycle', { brakes }));
      world.reset({ startX: flat.startX, startVx: 11 });
      for (let frame = 0; frame < 180; frame++) {
        const snap = world.step(dt, brake, true);
        expect(snap.crashedReason).toBeNull();
        if (snap.chassisVelX <= .6) return snap.chassis.x - flat.startX;
      }
      throw new Error('Bike did not stop');
    };
    const base = stoppingDistance(1);
    expect(stoppingDistance(3)).toBeLessThan(base * .93);
  });
});
