import { describe, expect, it, vi } from 'vitest';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { loadBestTimeMs, saveBestTimeIfFaster } from '../storage/bestTimeStorage';
import { BRIDGE_DIALOGUE, BRIDGE_PANELS } from '../story/bridgeDialogue';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FridayRival } from '../story/fridayRival';
import { isWoodenRoad, sampleTrackHeight } from '../track/desertTrackData';
import { RideCollectibles } from '../track/RideCollectibles';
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
    for (let frame = 0; frame < 60 * 55; frame++) {
      if (!snap.finished && !snap.crashedReason) {
        snap = player.step(1 / 60, gas, true);
        pickups.update(1 / 60, snap.chassis.x, snap.chassis.y, true, true);
      }
      if (snap.chassis.x > 105 && snap.chassis.x < 109 && snap.rearGrounded && snap.frontGrounded) {
        crossedOnWheels = true;
      }
      rival.step(1 / 60, true);
      if (snap.finished && rival.pose.finished) break;
    }
    expect(crossedOnWheels).toBe(true);
    expect(snap).toMatchObject({ finished: true, crashedReason: null });
    expect(rival.pose).toMatchObject({ finished: true, crashedReason: null });
    expect(pickups.pickups.filter(pickup => pickup.kind === 'fuel').every(pickup => pickup.collected)).toBe(true);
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

  it('keeps each Persian dialogue cue in its original shot and order', () => {
    expect(BRIDGE_PANELS.map(panel => panel.dialogue.length)).toEqual([2, 3, 3, 6]);
    expect(BRIDGE_PANELS.flatMap(panel => panel.dialogue)).toEqual(BRIDGE_DIALOGUE);
    expect(BRIDGE_PANELS.map(panel => panel.dialogue[0].speaker)).toEqual(['raha', 'raha', 'raha', 'arash']);
    expect(BRIDGE_DIALOGUE[0].line).toBe('تازه‌واردی؟');
    expect(BRIDGE_DIALOGUE.at(-1)?.line).toBe('قبوله، هفده.');
    expect(BRIDGE_DIALOGUE.every((cue, i) => cue.end > cue.start &&
      (i === 0 || cue.start > BRIDGE_DIALOGUE[i - 1].end))).toBe(true);
  });
});
