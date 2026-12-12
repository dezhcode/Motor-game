import { describe, expect, it } from 'vitest';
import { createInitialEngineAudioState, motorcycleThrottleMix, stepEngineAudioMix } from '../effects/EngineAudioModel';
import { airGuide } from '../game/RaceTelemetry';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { DESERT_TRACK } from '../track/desertTrackData';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

const gas = { throttle: true, brake: false, leanLeft: false, leanRight: false, anyActive: true };
const both = { ...gas, brake: true };
const coast = { ...gas, throttle: false, anyActive: false };

// Repeat the same run up to the lip. Vary only the pedal timing in flight.
function firstJump(hz: number, correct: boolean) {
  const cfg = vehiclePhysics('motorcycle');
  const world = new PhysicsWorld(DESERT_TRACK, cfg);
  const lip = DESERT_TRACK.jumpZones![0].takeoffX;
  let pose = world.step(0, gas, false);
  let air = 0, peak = 0, rate = 0, bump = 0, spin = 0;
  let landing: string | undefined;
  for (let i = 0; i < 25 * hz && !pose.crashedReason && pose.chassis.x < lip + 17; i++) {
    const { x, angle } = pose.chassis;
    const flying = !pose.rearGrounded && !pose.frontGrounded;
    if (flying && x < lip - 2) bump = Math.max(bump, angle);
    if (flying && x >= lip - 2) {
      air += 1 / hz;
      peak = Math.max(peak, angle);
      spin = Math.max(spin, pose.rearDriveRatio ?? 0);
      rate = Math.min(rate, pose.chassisAngularVelocity);
    }
    if (x > lip && pose.motorcycleLanding) landing ??= pose.motorcycleLanding.quality;
    const pedal = !correct || air < .38 || !flying ? gas : air < .65 ? both : coast;
    pose = world.step(1 / hz, pedal, true);
  }
  return { peak, bump, rate, spin, landing, crash: pose.crashedReason, x: pose.chassis.x - lip };
}

describe('Airborne motorcycle controls', () => {
  it.each([30, 60, 120])('can invert and can recover using both pedals at %i Hz', hz => {
    const held = firstJump(hz, false);
    expect(held.bump).toBeLessThan(Math.PI / 3);
    expect(held.peak).toBeGreaterThan(Math.PI);
    expect(held.spin).toBeGreaterThan(1.15);
    expect(held.crash).toBe('head_impact');
    const saved = firstJump(hz, true);
    expect(saved.peak).toBeGreaterThan(.55);
    expect(saved.peak).toBeLessThan(1.1);
    expect(saved.rate).toBeLessThan(-2);
    expect(saved.landing).toBe('clean');
    expect(saved.crash).toBeFalsy();
    expect(saved.x).toBeGreaterThan(16);
  });

  it('keeps the landing cue through a steep pitch but avoids a last-second reversal when inverted', () => {
    const pose = new PhysicsWorld(DESERT_TRACK, vehiclePhysics('motorcycle')).step(0, coast, false);
    const sample = { ...pose, rearGrounded: false, frontGrounded: false, chassisVelX: 9,
      chassis: { x: 5, y: 3, angle: 1.46 }, chassisAngularVelocity: 3 };
    expect(airGuide(DESERT_TRACK, sample, -10)?.correction).toBe('brake');
    const upsideDown = { ...sample, chassis: { ...sample.chassis, angle: Math.PI + .02 }, chassisVelY: -8 };
    expect(airGuide(DESERT_TRACK, upsideDown, -10)).toBeUndefined();
  });
});

function sound() {
  const state = createInitialEngineAudioState();
  let load = 0;
  return function step(rear: boolean, front: boolean, spin: number, pedal = gas) {
    const mix = stepEngineAudioMix(state, pedal.throttle, pedal.brake, 9, true, 1 / 60, rear, front, 0, false, 0, spin);
    const drive = motorcycleThrottleMix(load, mix, pedal.throttle && !pedal.brake, 1 / 60, 0);
    load = drive.load;
    return { ...drive, ...mix };
  };
}

describe('Unloaded motorcycle engine', () => {
  it('responds to drive-wheel speed even with the front planted, holding the gear in flight', () => {
    const free = sound(), slow = sound(), wheelie = sound();
    expect(free(false, true, 1.24).unloadedRev).toBe(0);
    const samples = Array.from({ length: 50 }, () => {
      const frontOnly = free(false, true, 1.24);
      const lowSpin = slow(false, false, .4);
      const loaded = wheelie(true, false, 1);
      return { frontOnly, lowSpin, loaded };
    });
    const { frontOnly, lowSpin, loaded } = samples.at(-1)!;
    expect(frontOnly.playbackRate).toBeGreaterThan(loaded.playbackRate + .25);
    expect(frontOnly.playbackRate).toBeGreaterThan(lowSpin.playbackRate + .12);
    expect(frontOnly.filterHz).toBeGreaterThan(loaded.filterHz);
    expect(loaded.unloadedRev).toBe(0);
    expect(samples.every(s => s.frontOnly.gear === 1)).toBe(true);
    expect(samples.some(s => s.frontOnly.limiterCut > .8)).toBe(true);
  });

  it('winds down on release, touch down and braking, without cutting instantly', () => {
    const release = sound(), braking = sound(), landing = sound();
    for (let i = 0; i < 30; i++) {
      release(false, false, 1.24);
      braking(false, false, 1.24);
      landing(false, false, 1.24);
    }
    expect(landing(true, true, 1).unloadedRev).toBeGreaterThan(.6);
    expect(braking(false, false, 1.24, both).unloadedRev).toBeLessThan(release(false, false, 1.24, coast).unloadedRev);
    for (let i = 0; i < 12; i++) {
      release(false, false, 1.24, coast);
      braking(false, false, 0, both);
      landing(true, true, 1);
    }
    expect(braking(false, false, 0, both).unloadedRev).toBeLessThan(.01);
    expect(release(false, false, 1.24, coast).unloadedRev).toBeLessThan(.08);
    expect(landing(true, true, 1).unloadedRev).toBeLessThan(.04);
  });
});
