import { skylineBase } from '../track/roadDepth';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../camera/FollowCamera';
import { jumpView, landingFlags } from '../camera/jumpView';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { QANAT, WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import { DESERT_TRACK, sampleTrackHeight } from '../track/desertTrackData';
import { TUTORIAL_TRACK } from '../track/tutorialTrackData';

describe('Framing the landing', () => {
  const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
  const tracks = [FRIDAY_TRACK, BRIDGE_TRACK, WINDCATCHER_TRACK, DESERT_TRACK, TUTORIAL_TRACK];
  it('keeps both markers on the landing, clear of the takeoff and pits', () => {
    for (const track of tracks) for (const zone of track.jumpZones!) {
      const [first, last] = landingFlags(zone);
      expect(first).toBeGreaterThan(zone.landingStartX);
      expect(last).toBeLessThan(zone.landingEndX);
      expect(last - first).toBeGreaterThan(2.5);
      expect(jumpView(track, zone.takeoffX)?.blend).toBe(1);
      expect(jumpView(track, zone.landingEndX + 21)).toBeUndefined();
    }
  });
  it.each([[640, 320, 30], [844, 390, 60], [1280, 720, 120], [1024, 768, 60]])(
    'shows the target before takeoff and eases out at %ix%i, %i Hz', (w, h, hz) => {
      const camera = new FollowCamera();
      camera.setViewport(w, h);
      for (const track of tracks) for (const zone of track.jumpZones!) {
        const at = (x: number) => sampleTrackHeight(track, x);
        const start = zone.takeoffX - 35;
        camera.reset(start, at(start) + .72);
        let previous = 0, transitions = 0, active = false;
        let change = 0, visibleAt = 0;
        for (let x = start; x < zone.landingEndX + 26; x += 13 / hz) {
          const y = at(x) + .72;
          const view = camera.update(x, y, 13, 1 / hz, 0, true, Infinity, track);
          if (camera.inJumpView !== active) { transitions++; active = !active; }
          if (previous) change = Math.max(change, Math.abs(view.scale / previous - 1) * hz);
          previous = view.scale;
          if (x >= zone.takeoffX - 4 && x < zone.takeoffX - 3) {
            const [target] = landingFlags(zone);
            visibleAt = .5 + (target - view.worldX) * ppm * view.scale / w;
            expect(.5 + (x - view.worldX) * ppm * view.scale / w).toBeGreaterThan(.20);
            expect(active).toBe(true);
          }
        }
        expect(visibleAt).toBeGreaterThan(.5);
        expect(visibleAt).toBeLessThan(.98);
        expect(change).toBeLessThan(.87);
        expect(transitions).toBe(2);
        expect(camera.inJumpView).toBe(false);
      }
    });
  it('preserves the view when stopping on the lower route and resets for a restart', () => {
    const c = new FollowCamera();
    const x = QANAT.floorStartX + 1, y = sampleTrackHeight(WINDCATCHER_TRACK, x) + .72;
    c.setViewport(844, 390);
    c.reset(x, y);
    const settle = () => c.update(x, y, 0, 1/60, 0, true, Infinity, WINDCATCHER_TRACK);
    for (let i = 0; i < 240; i++) settle();
    const v = settle();
    expect(c.inJumpView).toBe(true);
    expect(.5 + (v.worldY - y) * ppm * v.scale / 390).toBeLessThan(.65);
    expect(settle().worldY).toBeCloseTo(v.worldY, 4);
    c.reset(4, .72);
    expect(c.inJumpView).toBe(false);
  });
});

describe('Destination visibility', () => {
  it('keeps the ground behind the distant town on the long descent and at the qanat', () => {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const at = (x: number) => sampleTrackHeight(WINDCATCHER_TRACK, x);
    const height = 390;
    for (const [x, y, scale] of [[379, 12.5, 1.11], [463, 8.87, .78], [847, 2.8, 1.12]]) {
      const half = 844 / (2 * ppm * scale);
      const base = skylineBase(x, y, half, scale * ppm, height, at);
      for (let i = 0; i <= 140; i++) {
        const screenY = height / 2 + (y - at(x + (i / 70 - 1) * half)) * ppm * scale;
        expect(base).toBeGreaterThan(Math.min(height, screenY));
      }
    }
  });
});
