import { farShoulderOffset, uprightBaseY } from '../track/roadDepth';
import { bankHeight, routePlan, valleyFrame } from '../track/routePlan';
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
  it.each([[640, 320], [826, 389], [1280, 720]])(
    'shows the pit above the full motorcycle gauge on approach at %ix%i', (w, h) => {
      for (const saw of DESERT_TRACK.hazardSaws!) {
        const c = new FollowCamera();
        const start = saw.x - 36;
        const rideY = (x: number) => sampleTrackHeight(DESERT_TRACK, x) + .72;
        c.setViewport(w, h);
        c.reset(start, rideY(start));
        let centered = false;
        for (let x = start; x < saw.x - 3; x += 12 / 60) {
          const v = c.update(x, rideY(x), 12, 1 / 60, 0, true, Infinity, DESERT_TRACK);
          const ppmScreen = v.scale * ppm;
          if (Math.abs(v.worldX - saw.x) * ppmScreen < w * .045) {
            centered = true;
            const bottom = h / 2 + (v.worldY - saw.y + saw.radius) * ppmScreen;
            expect(bottom).toBeLessThan(h - w * .26 * .552 - 5);
            expect(h / 2 + (v.worldY - rideY(x)) * ppmScreen).toBeGreaterThan(h * .3);
          }
        }
        expect(centered).toBe(true);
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

describe('Grounded scenery', () => {
  it('keeps the valley fixed and covers the full descent and qanat at any zoom', () => {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const at = (x: number) => sampleTrackHeight(WINDCATCHER_TRACK, x);
    for (const [viewportWidth, viewportHeight] of [[640, 320], [844, 390], [1600, 540]]) {
      for (const [x, y, scale] of [[379, 12.5, 1.11], [463, 8.87, .78], [847, 2.8, 1.12]]) {
        const cam = { worldX: x, worldY: y, scale, viewportWidth, viewportHeight };
        const frame = valleyFrame(cam, WINDCATCHER_TRACK);
        const zoomOut = { ...cam, worldY: y + 1.5, scale: scale * .62 };
        expect(valleyFrame(zoomOut, WINDCATCHER_TRACK)).toEqual(frame);
        expect(valleyFrame({ ...cam, worldX: x + 1 }, WINDCATCHER_TRACK).x).toBeLessThan(frame.x);
        expect(frame.x).toBeLessThanOrEqual(0);
        expect(frame.x + frame.width).toBeGreaterThanOrEqual(viewportWidth);
        expect(frame.y + frame.height * 520 / 724).toBeLessThan(.79 * viewportHeight);
        const half = viewportWidth / (2 * ppm * scale);
        for (let i = 0; i <= 140; i++) {
          const screenY = viewportHeight / 2 + (y - at(x + (i / 70 - 1) * half)) * ppm * scale;
          expect(frame.y + frame.height).toBeGreaterThan(Math.min(viewportHeight, screenY));
        }
      }
    }
  });

  it('overlaps the full painted edge including the pool at 76 m to go', () => {
    for (const track of [FRIDAY_TRACK, BRIDGE_TRACK, WINDCATCHER_TRACK, DESERT_TRACK]) {
      for (const view of routePlan(track)) {
        const heights = Array.from({length: 401}, (_, i) => bankHeight(view.width * (i / 400 - .5), view));
        expect(Math.max(...heights)).toBeLessThan(-2);
        // Only the two exposed ends of the lake and kaluts rise above the
        // low bank. Preserve the shallow overlap across the entire oasis.
        const lake = view.art === 'saltLake';
        const rim = lake ? 175 : view.art === 'kaluts' ? 87 : 0;
        const inset = Math.ceil(400 * rim / view.width);
        expect(Math.min(...heights.slice(inset, heights.length - inset))).toBeGreaterThan(-15);
        if (rim) {
          for (const edge of [heights[0], heights[400]]) {
            expect(edge).toBeLessThan(lake ? -89 : -30);
            expect(edge).toBeGreaterThan(lake ? -105 : -44);
          }
        }
      }
    }
  });

  it('plants both sides of an upright shrub on rising and falling shoulders', () => {
    for (const slope of [-.63, 0, .71]) {
      const lip = (x: number) => x * slope + farShoulderOffset(x);
      for (let x = 0; x <= 1600; x += 43) {
        const base = uprightBaseY(x, 22, wx => lip(wx) + 5);
        for (let dx = -11; dx <= 11; dx++) expect(base).toBeGreaterThan(lip(x + dx));
      }
    }
  });
});
