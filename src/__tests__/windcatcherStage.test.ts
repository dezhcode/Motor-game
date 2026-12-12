import { rideJump } from './testRider';
import { describe, expect, it, vi } from 'vitest';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { FridayRival } from '../story/fridayRival';
import { FRIDAY_COMPLETE } from '../story/dustyFridays';
import { saveBestTimeIfFaster, loadBestTimeMs } from '../storage/bestTimeStorage';
import { campaignStageStatus, finishBridgeRace, GARAGE_KEY, loadGarage } from '../storage/garageStorage';
import { QANAT, WINDCATCHER_RECOMMENDED, WINDCATCHER_TRACK, WINDCATCHER_VILLAGE_ENTRY, qualifiedForCityRace } from '../story/windcatcherTrack';
import { RideCollectibles } from '../track/RideCollectibles';
import { roadSurfaceAt, sampleTrackHeight } from '../track/desertTrackData';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';
import type { UpgradeLevels } from '../vehicles/vehicleUpgrades';

const step = 1 / 60;

function ride(useLowRoute: boolean, balanceJump = false, manageEntry = false, levels?: Partial<UpgradeLevels>) {
  const world = new PhysicsWorld(WINDCATCHER_TRACK, vehiclePhysics('motorcycle', levels));
  const fuel = new RideCollectibles(WINDCATCHER_TRACK);
  const neutral = { throttle: false, brake: false, leanLeft: false, leanRight: false, anyActive: false };
  let snap = world.step(0, neutral, false);
  let frames = 0;
  let touchedQanatFloor = false;
  let collectedAfterQanat = false;
  let leftQanatAt = 0;
  let approachAt = 0;
  let landedX = 0;
  let entryKmh: number | null = null;
  while (!snap.finished && !snap.crashedReason && frames < 60 * 115) {
    const x = snap.chassis.x;
    const slowing = useLowRoute && x >= QANAT.lipX - 10 && x < QANAT.floorStartX;
    const inFlight = !snap.frontGrounded && !snap.rearGrounded;
    const approachingVillage = manageEntry && x >= 849 && x < WINDCATCHER_VILLAGE_ENTRY.x;
    const brake = (slowing && snap.chassisVelX > 4.9) ||
      (balanceJump && inFlight && x > QANAT.lipX && x < QANAT.floorEndX && snap.chassis.angle > .12) ||
      (approachingVillage && snap.chassisVelX > 8.6);
    const throttle = fuel.fuel > 0 && !brake && (!slowing || snap.chassisVelX < 4.3) &&
      (!approachingVillage || snap.chassisVelX < 8.1);
    const controls = { ...neutral, throttle, brake, anyActive: throttle || brake };
    const pedals = rideJump(snap, controls, balanceJump ? .02 : .12);
    snap = world.step(step, pedals, true);
    if (entryKmh === null && x < WINDCATCHER_VILLAGE_ENTRY.x && snap.chassis.x >= WINDCATCHER_VILLAGE_ENTRY.x) {
      entryKmh = Math.max(0, snap.chassisVelX) * 3.6;
    }
    const found = fuel.update(step, snap.chassis.x, snap.chassis.y, pedals.throttle, true);
    if (!approachAt && snap.chassis.x >= QANAT.lipX - 10) approachAt = frames * step;
    if (!leftQanatAt && snap.chassis.x >= QANAT.fuelX + 1) leftQanatAt = frames * step;
    if (snap.chassis.x >= QANAT.floorStartX && snap.chassis.x <= QANAT.floorEndX) {
      touchedQanatFloor ||= snap.frontGrounded || snap.rearGrounded;
    }
    if (snap.motorcycleLanding?.quality === 'clean' && snap.chassis.x >= QANAT.lipX && snap.chassis.x <= QANAT.fuelX) {
      landedX = snap.chassis.x;
    }
    collectedAfterQanat ||= found.some(pickup => pickup.x === QANAT.fuelX && pickup.kind === 'fuel');
    frames++;
  }
  return { snap, time: frames * step * 1000, leftQanatAt, approachAt, entryKmh,
    touchedQanatFloor, collectedAfterQanat, landedX };
}

describe('Windcatcher Bend', () => {
  it('uses 900 m of continuous terrain, village cobbles and a shared refill', () => {
    const track = WINDCATCHER_TRACK;
    expect(track.finishX - track.startX).toBe(900);
    expect(roadSurfaceAt(track, 32)).toBe('cobble');
    expect(roadSurfaceAt(track, 265)).toBe('sand');
    expect(roadSurfaceAt(track, 882)).toBe('cobble');
    expect(sampleTrackHeight(track, QANAT.lipX) - sampleTrackHeight(track, 464)).toBeGreaterThan(1.5);
    expect(sampleTrackHeight(track, QANAT.fuelX)).toBeCloseTo(sampleTrackHeight(track, 488));
  });

  it('lets the unupgraded bike jump the qanat or take the floor and collect the same fuel', () => {
    const jump = ride(false);
    const low = ride(true);
    expect(jump.snap.finished).toBe(true);
    expect(low.snap.finished).toBe(true);
    expect(jump.touchedQanatFloor).toBe(false);
    expect(low.touchedQanatFloor).toBe(true);
    expect(jump.collectedAfterQanat && low.collectedAfterQanat).toBe(true);
    expect((low.leftQanatAt - low.approachAt) - (jump.leftQanatAt - jump.approachAt)).toBeGreaterThan(.6);
    const controlled = ride(false, true);
    expect(controlled.landedX).toBeGreaterThanOrEqual(QANAT.landingStartX);
    expect(controlled.landedX).toBeLessThanOrEqual(QANAT.landingEndX);
    expect(controlled.snap.finished).toBe(true);
  }, 15_000);

  it('lets upgraded riders qualify through controlled entry and rejects full throttle', () => {
    const stock = ride(false, true, true);
    const flatOut = ride(false, false, false, WINDCATCHER_RECOMMENDED);
    const controlled = ride(false, true, true, WINDCATCHER_RECOMMENDED);
    expect(stock.snap.finished && flatOut.snap.finished && controlled.snap.finished).toBe(true);
    expect(stock.entryKmh).toBeLessThanOrEqual(WINDCATCHER_VILLAGE_ENTRY.limitKmh);
    expect(flatOut.entryKmh).toBeGreaterThan(WINDCATCHER_VILLAGE_ENTRY.limitKmh);
    expect(controlled.time).toBeLessThan(stock.time - 1_500);
    expect(qualifiedForCityRace(stock.time, stock.entryKmh)).toBe(false);
    expect(qualifiedForCityRace(flatOut.time, flatOut.entryKmh)).toBe(false);
    expect(qualifiedForCityRace(controlled.time, controlled.entryKmh)).toBe(true);
  }, 15_000);

  it('unlocks only after the bridge and preserves prior bridge records', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => data.get(key), setItem: (key: string, value: string) => data.set(key, value) },
    });
    try {
      data.set(GARAGE_KEY, JSON.stringify({ version: 1, friday: { scene: FRIDAY_COMPLETE, place: 2 } }));
      expect(campaignStageStatus(loadGarage()).windcatcher).toBe('locked');
      saveBestTimeIfFaster(84_000, 'motorcycle', 'wooden-bridge');
      expect(campaignStageStatus(loadGarage()).windcatcher).toBe('ready');
      data.delete(GARAGE_KEY);
      expect(campaignStageStatus(loadGarage()).windcatcher).toBe('locked');
      data.clear();
      data.set(GARAGE_KEY, JSON.stringify({ version: 1, friday: { scene: FRIDAY_COMPLETE, place: 2 } }));
      finishBridgeRace(2, 84_000, false);
      expect(campaignStageStatus(loadGarage()).windcatcher).toBe('ready');
      saveBestTimeIfFaster(80_000, 'motorcycle', 'windcatcher-bend');
      expect(loadBestTimeMs('motorcycle', 'wooden-bridge')).toBeNull();
      expect(loadBestTimeMs('motorcycle', 'windcatcher-bend')).toBe(80_000);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('lets Raha finish the same timed route', () => {
    const raha = new FridayRival(WINDCATCHER_TRACK);
    let frames = 0;
    while (!raha.pose.finished && !raha.pose.crashedReason && frames++ < 60 * 110) raha.step(step, true);
    expect(raha.pose.finished).toBe(true);
  });
});
