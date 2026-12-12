import { rideJump } from './testRider';
import { describe, expect, it, vi } from 'vitest';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { loadBestTimeMs, saveBestTimeIfFaster } from '../storage/bestTimeStorage';
import { BRIDGE_DIALOGUE, BRIDGE_PANELS } from '../story/bridgeDialogue';
import { BRIDGE_TIME_TARGET_MS } from '../story/bridgeGoals';
import { BRIDGE_JUMP, BRIDGE_TRACK } from '../story/bridgeTrack';
import { FridayRival } from '../story/fridayRival';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { isWoodenRoad, sampleTrackHeight } from '../track/desertTrackData';
import { groundedRockPlacement } from '../track/roadDepth';
import { RideCollectibles, trackFuelStops } from '../track/RideCollectibles';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

describe('wooden bridge stage', () => {
  it('joins its lowered approach and exit to a continuous, rideable deck', () => {
    const track = BRIDGE_TRACK;
    const { startX, endX, bedY } = track.bridgeRavine!;
    const deckY = sampleTrackHeight(track, startX);
    expect(sampleTrackHeight(track, startX - 8) - deckY).toBeCloseTo(.75);
    expect(sampleTrackHeight(track, endX + 13)).toBeGreaterThan(deckY);
    expect(deckY - bedY).toBeGreaterThan(5);
    for (let x = startX; x < endX; x += .25) {
      expect(isWoodenRoad(track, x)).toBe(true);
      expect(sampleTrackHeight(track, x)).toBeCloseTo(deckY);
    }
    for (const x of [startX, endX]) {
      expect(Math.abs(sampleTrackHeight(track, x - .05) - sampleTrackHeight(track, x + .05))).toBeLessThan(.01);
    }
  });

  it('lets the starter bike and Raha finish, with fuel between the technical sections', () => {
    const gas = { throttle: true, brake: false, leanLeft: false, leanRight: false, anyActive: true };
    const player = new PhysicsWorld(BRIDGE_TRACK, vehiclePhysics('motorcycle'));
    const rival = new FridayRival(BRIDGE_TRACK);
    const pickups = new RideCollectibles(BRIDGE_TRACK);
    let snap = player.step(0, gas, false);
    let crossedOnWheels = false;
    let playerFinish = 0;
    let rahaFinish = 0;
    for (let frame = 0; frame < 60 * 120; frame++) {
      if (!snap.finished && !snap.crashedReason) {
        const controls = pickups.fuel > 0 ? rideJump(snap, gas) : { ...gas, throttle: false, anyActive: false };
        snap = player.step(1 / 60, controls, true);
        pickups.update(1 / 60, snap.chassis.x, snap.chassis.y, controls.throttle, true);
      }
      if (snap.chassis.x > 105 && snap.chassis.x < 109 && snap.rearGrounded && snap.frontGrounded) {
        crossedOnWheels = true;
      }
      rival.step(1 / 60, true);
      if (snap.finished && !playerFinish) playerFinish = (frame + 1) / 60;
      if (rival.pose.finished && !rahaFinish) rahaFinish = (frame + 1) / 60;
      if (playerFinish && rahaFinish) break;
    }
    expect(crossedOnWheels).toBe(true);
    expect(snap, `player x=${snap.chassis.x}, fuel=${pickups.fuel}`).toMatchObject({ finished: true, crashedReason: null });
    expect(rival.pose, `Raha x=${rival.pose.chassis.x}`).toMatchObject({ finished: true, crashedReason: null });
    expect(pickups.pickups.filter(pickup => pickup.kind === 'fuel').every(pickup => pickup.collected)).toBe(true);
    expect(playerFinish - rahaFinish).toBeGreaterThan(.8);
    expect(playerFinish - rahaFinish).toBeLessThan(6);
  });

  it('rewards a controlled landing after the mountain and lets the upgraded starter beat Raha', () => {
    const run = (engine: number, technique: 'hold' | 'late' | 'controlled') => {
      const adjustPitch = technique === 'controlled';
      const player = new PhysicsWorld(BRIDGE_TRACK, vehiclePhysics('motorcycle', {
        engine, suspension: 1, tires: 1, fuel: 1,
      }));
      const pickups = new RideCollectibles(BRIDGE_TRACK);
      const rival = new FridayRival(BRIDGE_TRACK);
      const gas = { throttle: true, brake: false, leanLeft: false, leanRight: false, anyActive: true };
      let snap = player.step(0, gas, false);
      let landing;
      let landingSpeed = 0;
      let landedAt = -1;
      for (let frame = 1; frame <= 60 * 100; frame++) {
        const x = snap.chassis.x;
        const ridingJump = adjustPitch && x >= BRIDGE_JUMP.takeoffX - 19 && x < BRIDGE_JUMP.landingEndX + 2;
        const grounded = snap.frontGrounded || snap.rearGrounded;
        const projectedPitch = snap.chassis.angle + snap.chassisAngularVelocity * .30;
        const brake = ridingJump && (grounded
          ? x < BRIDGE_JUMP.takeoffX - 2 && snap.chassisVelX > 11.6
          : projectedPitch > -.12);
        const throttle = pickups.fuel > 0 && (!ridingJump || (grounded
          ? snap.chassisVelX < 11 : projectedPitch < -.24));
        const input = { ...gas, throttle, brake, anyActive: throttle || brake };
        const pedals = technique === 'late' ? rideJump(snap, input, .46) : input;
        snap = player.step(1 / 60, pedals, true);
        pickups.update(1 / 60, snap.chassis.x, snap.chassis.y, pedals.throttle, true);
        const contact = snap.motorcycleLanding;
        if (contact && contact.x >= BRIDGE_JUMP.landingStartX && contact.x <= BRIDGE_JUMP.landingEndX) {
          landing = contact.quality;
          landedAt = frame;
        }
        // Compare the penalty after the suspension finishes absorbing the impact.
        if (landedAt >= 0 && frame === landedAt + 15) landingSpeed = snap.chassisVelX;
        rival.step(1 / 60, true);
        if (snap.finished || snap.crashedReason) {
          return { landing, landingSpeed, time: frame * 1000 / 60,
            finished: snap.finished, crash: snap.crashedReason, ahead: !rival.pose.finished };
        }
      }
      throw new Error('Bridge course timed out');
    };

    const fullThrottle = run(1, 'hold');
    expect(fullThrottle).toMatchObject({ finished: false, crash: 'head_impact' });
    const rough = run(1, 'late');
    expect(rough).toMatchObject({ finished: true, landing: 'rough' });
    const controlled = run(1, 'controlled');
    expect(controlled).toMatchObject({ finished: true, landing: 'clean' });
    expect(controlled.landingSpeed).toBeGreaterThan(rough.landingSpeed + 1);
    expect(controlled.time).toBeLessThan(BRIDGE_TIME_TARGET_MS);
    expect(run(2, 'controlled')).toMatchObject({ finished: true, landing: 'clean', ahead: true });
  }, 15_000); // Four two-rider runs at 120 Hz.

  it('rotates roadside rocks with the incline and embeds both edges in the shoulder', () => {
    for (const slope of [-.45, .35]) {
      const roadY = (x: number) => slope * x;
      const shoulderY = (x: number) => roadY(x) - 18 + 2 * Math.sin(x / 15);
      const { y, rotation } = groundedRockPlacement(110, 80, roadY, shoulderY);
      expect(rotation).toBeCloseTo(Math.atan(slope));
      for (const x of [-1, -.5, 0, .5, 1].map(side => side * 40 * Math.cos(rotation))) {
        expect(y + Math.tan(rotation) * x).toBeGreaterThan(shoulderY(110 + x));
      }
    }
  });

  it('runs over 700 m with at least 150 m of clear space between coin groups', () => {
    const { startX, finishX } = BRIDGE_TRACK;
    expect(finishX - startX).toBe(780);
    expect(sampleTrackHeight(BRIDGE_TRACK, 381)).toBeGreaterThan(17);
    const coins = new RideCollectibles(BRIDGE_TRACK).pickups.filter(pickup => pickup.kind === 'coin');
    expect(coins).toHaveLength(35);
    for (let index = 7; index < coins.length; index += 7) {
      expect(coins[index].x - coins[index - 1].x).toBeGreaterThanOrEqual(150);
    }
  });

  it('drains the base story tank by distance and puts a full refill five metres before empty', () => {
    for (const track of [FRIDAY_TRACK, BRIDGE_TRACK]) {
      let last = track.startX;
      for (const x of trackFuelStops(track)) {
        expect(x - last).toBe(95);
        last = x;
      }
      expect(track.finishX - last).toBeLessThanOrEqual(100);
      const ride = new RideCollectibles(track);
      const can = ride.pickups.find(pickup => pickup.kind === 'fuel')!;
      ride.update(60, track.startX, 50, true, true);
      expect(ride.fuel).toBe(1);
      ride.update(0, can.x - 2, 50, false, true);
      expect(ride.fuel).toBeCloseTo(.07);
      ride.update(0, can.x - 2, can.y, false, false);
      const refills = ride.update(.10, can.x, can.y, true, true);
      expect(refills.find(pickup => pickup.kind === 'fuel')?.amount).toBeCloseTo(.95);
      expect(ride.fuel).toBeCloseTo(1);
      ride.reset();
      ride.update(0, track.startX, 50, true, true);
      ride.update(0, track.startX + 99, 50, true, true);
      expect(ride.fuel).toBeCloseTo(.01);
      ride.update(0, track.startX + 100, 50, true, true);
      expect(ride.fuel).toBeCloseTo(0);
    }
  });

  it('keeps the new race time separate from the existing vehicle record', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => data.get(key), setItem: (key: string, value: string) => data.set(key, value) },
    });
    try {
      saveBestTimeIfFaster(24_000);
      saveBestTimeIfFaster(31_000, 'motorcycle', 'wooden-bridge');
      expect(saveBestTimeIfFaster(34_000, 'motorcycle', 'wooden-bridge').isNewRecord).toBe(false);
      expect(loadBestTimeMs()).toBe(24_000);
      expect(loadBestTimeMs('motorcycle', 'wooden-bridge')).toBe(31_000);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the revised Persian lines in their matching shots', () => {
    expect(BRIDGE_PANELS.map(panel => panel.dialogue.length)).toEqual([2, 3, 3, 6]);
    expect(BRIDGE_PANELS.flatMap(panel => panel.dialogue)).toEqual(BRIDGE_DIALOGUE);
    expect(BRIDGE_PANELS.map(panel => panel.dialogue[0].speaker)).toEqual(['raha', 'raha', 'raha', 'arash']);
    expect(BRIDGE_DIALOGUE[0].line).toBe('تازه‌واردی؟');
    expect(BRIDGE_PANELS[1].dialogue[1].line).toContain('آرش.');
    expect(BRIDGE_PANELS[2].dialogue[1].line).toBe('خاله‌م چسبونده. گفته اگه کج شد، دست نزن. خودم درستش می‌کنم.');
    expect(BRIDGE_PANELS[3].dialogue[0].line).toBe('این همون پُله؟!');
    expect(BRIDGE_PANELS[3].dialogue.at(-1)?.line).toBe('قبوله، شماره هفده.');
    expect(BRIDGE_DIALOGUE.every((cue, i) => cue.end > cue.start &&
      (i === 0 || cue.start > BRIDGE_DIALOGUE[i - 1].end))).toBe(true);
  });
});
