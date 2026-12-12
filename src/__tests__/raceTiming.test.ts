import { afterEach, describe, expect, it, vi } from 'vitest';
import { FollowCamera } from '../camera/FollowCamera';
import { RaceSplits, airGuide, racePlace } from '../game/RaceTelemetry';
import { TIME_TRIAL_TRACK, TimeTrial } from '../game/TimeTrial';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { RaceTiming } from '../physics/RaceTiming';
import { loadBestTimeMs, saveBestTimeIfFaster } from '../storage/bestTimeStorage';
import { FridayRival } from '../story/fridayRival';
import { DESERT_TRACK, type TrackDefinition } from '../track/desertTrackData';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

const rest = { throttle: false, brake: false, leanLeft: false, leanRight: false, anyActive: false };
const gas = { ...rest, throttle: true, anyActive: true };
const brake = { ...rest, brake: true, anyActive: true };
const road: TrackDefinition = {
  points: [{ x: -10, y: 0 }, { x: 150, y: 0 }], startX: 0, startY: .72, minX: -10, maxX: 150, finishX: 100, hints: [],
  roadFeatures: [{ kind: 'sign', signKind: 'speed', speedLimitKmh: 32, startX: 40, endX: 40 }],
};

afterEach(() => vi.unstubAllGlobals());

describe('Race timing', () => {
  it('uses first crossing speed, quarter splits and the front tire, not an early sensor overlap', () => {
    const t = new RaceTiming(road);
    t.advance(2, 0, 20, 0, 10, 1, 21);
    t.advance(4, 20, 60, 10, 6, 21, 61);
    expect(t.gateKmh).toBeCloseTo(28.8);
    expect(t.splitsMs).toEqual([2500, 5000]);
    t.advance(1, 60, 38, -22, -22, 61, 39);
    t.advance(5, 38, 98.8, 14, 14, 39, 99.8);
    expect(t.gateKmh).toBeCloseTo(28.8);
    expect(t.finishMs).toBeUndefined();
    t.advance(.04, 98.8, 99.2, 10, 10, 99.8, 100.2);
    expect(t.finishMs).toBeCloseTo(12020);
    t.advance(.04, 99.2, 100, 10, 10, 100.2, 101);
    expect(t.finishMs).toBeCloseTo(12020);
    expect(racePlace(t.finishMs!, 12019)).toBe(2);
    expect(racePlace(t.finishMs!, 12021)).toBe(1);
    t.reset();
    expect(t.finishMs).toBeUndefined();
    expect(t.splitsMs).toHaveLength(0);
  });

  it('keeps Raha on the same solver ticks even with different starting waits and frame rates', () => {
    const times = [30, 60, 90, 120].map(fps => {
      const rival = new FridayRival();
      for (let i = 0; i < fps / 2; i++) rival.step(1 / fps, false);
      for (let i = 0; i < 25 * fps && !rival.pose.finished; i++) rival.step(1 / fps, true);
      expect(rival.pose.finished).toBe(true);
      return rival.finishMs;
    });
    expect(new Set(times).size).toBe(1);
  }, 15000);

  it('compares against the latest complete run for the same vehicle and mode', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    } });
    const lap = () => new RaceSplits('bridge', 'motorcycle');
    lap().complete([9000, 17000, 25000], 34000);
    lap().complete([8000], 11000);
    expect(lap().current([8500], 9000)?.deltaMs).toBe(-500);
    expect(lap().current([8500], 12000)).toBeUndefined();
    expect(new RaceSplits('race', 'motorcycle').current([8500], 9000)?.deltaMs).toBeUndefined();
    expect(new RaceSplits('bridge', 'sport').current([8500], 9000)?.deltaMs).toBeUndefined();
    expect(lap().complete([9500, 18000, 25500], 35000)).toBe(1000);
    saveBestTimeIfFaster(32000, 'motorcycle', 'time-trial');
    expect(loadBestTimeMs('motorcycle', 'time-trial')).toBe(32000);
    expect(loadBestTimeMs('motorcycle')).toBeNull();
    expect(saveBestTimeIfFaster(31999.84, 'motorcycle', 'time-trial').isNewRecord).toBe(false);
  });
});

describe('Time trial', () => {
  it('grants each gate and each gap once, and never revives a late run', () => {
    const trial = new TimeTrial();
    const landing = { quality: 'clean' as const, airSeconds: 1.1, pitchError: 0, timeMs: 17950, x: 184 };
    expect(trial.update(9000, 87, [9000]).remainingMs).toBe(10000);
    expect(trial.update(10000, 85, [9000]).remainingMs).toBe(9000);
    expect(trial.update(18000, 184, [9000, 16000], landing)).toMatchObject({remainingMs: 9000, cleanJumps: 1});
    expect(trial.update(18200, 184, [9000, 16000], landing).remainingMs).toBe(8800);
    expect(trial.update(27001, 253, [9000, 16000, 27001])).toMatchObject({ expired: true, gates: 2 });
    expect(trial.update(28000, 275, [9000, 16000, 27001], {...landing, x: 275}).remainingMs).toBe(0);
  });

  it('allows an on-time crossing on the last physics step before a frame ends', () => {
    const state = new TimeTrial().update(12015, 88, [11999]);
    expect(state).toMatchObject({ expired: false, gates: 1, remainingMs: 6985 });
    expect(new TimeTrial().update(12015, 88, [12001]).expired).toBe(true);
  });

  it('lets a stock motorcycle finish and rewards both controlled long jumps', () => {
    const world = new PhysicsWorld(TIME_TRIAL_TRACK, vehiclePhysics('motorcycle'));
    const trial = new TimeTrial();
    let snap = world.step(0, rest, false);
    let state = trial.update(0, 4, []);
    for (let i = 0; i < 2400 && !snap.finished && !state.expired; i++) {
      const airborne = !snap.rearGrounded && !snap.frontGrounded;
      const controls = !airborne || snap.chassis.angle < .04 ? gas : snap.chassis.angle > .16 ? brake : rest;
      snap = world.step(1 / 60, controls, true);
      const { finishMs, elapsedMs, splitsMs } = world.timing;
      state = trial.update(finishMs ?? elapsedMs, snap.chassis.x, splitsMs, snap.motorcycleLanding);
    }
    expect(snap.finished).toBe(true);
    expect(state).toMatchObject({ gates: 3, cleanJumps: 2, expired: false, nextGateM: null });
    expect(state.remainingMs).toBeGreaterThan(2000);
  }, 10000);
});

describe('Riding feedback', () => {
  it('holds still on the original brake press and reverses only after another sustained press', () => {
    const world = new PhysicsWorld(road, vehiclePhysics('motorcycle'));
    for (let i = 0; i < 180; i++) world.step(1 / 60, gas, true);
    for (let i = 0; i < 180; i++) world.step(1 / 60, brake, true);
    const stopped = world.step(1 / 60, brake, true);
    expect(Math.abs(stopped.chassisVelX)).toBeLessThan(.15);
    for (let i = 0; i < 30; i++) world.step(1 / 60, brake, true);
    expect(world.step(1 / 60, rest, true).chassis.x).toBeCloseTo(stopped.chassis.x, 1);
    for (let i = 0; i < 60; i++) world.step(1 / 60, brake, true);
    expect(world.step(1 / 60, brake, true).chassisVelX).toBeLessThan(-1);
  });
  it('gives pitch advice only in free flight, without altering the simulation', () => {
    const world = new PhysicsWorld({...road, startY: 3}, vehiclePhysics('motorcycle'));
    const pose = world.step(0, rest, false);
    const sample = { ...pose, chassisVelX: 10 };
    expect(airGuide(road, sample, -10)?.correction).toBe('steady');
    expect(airGuide(road, {...sample, chassisAngularVelocity: 2}, -10)?.correction).toBe('brake');
    expect(airGuide(road, {...sample, chassisAngularVelocity: -2}, -10)?.correction).toBe('throttle');
    expect(airGuide(road, {...sample, rearGrounded: true}, -10)).toBeUndefined();
    expect(world.step(0, rest, false).chassis).toEqual(pose.chassis);
  });
  it('opens the landing view before the edge of the second gap', () => {
    const cam = new FollowCamera();
    cam.setViewport(844, 390);
    const view = (track: TrackDefinition) => {
      cam.reset(254, 5);
      let v = cam.update(254, 5, 12, .01, 0, true, Infinity, track);
      for (let i = 0; i < 60; i++) v = cam.update(254 + i * .13, 5, 12, 1 / 60, 0, true, Infinity, track);
      return v;
    };
    const flatView = view(road), jumpView = view(DESERT_TRACK);
    expect(jumpView.scale).toBeLessThan(flatView.scale);
    expect(jumpView.worldY).toBeLessThan(flatView.worldY);
  });
});
