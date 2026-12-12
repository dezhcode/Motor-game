import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAINTED_ART } from '../artwork/paintedManifest';
import { ROUTE_FRAMES } from '../artwork/routeArt';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { TIME_TRIAL_TRACK } from '../game/TimeTrial';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import { DESERT_TRACK } from '../track/desertTrackData';
import { fadeAtEdge, lanternLight, panoramaWidth, routePlan, TrainCrossing } from '../track/routePlan';
import { TUTORIAL_TRACK } from '../track/tutorialTrackData';

const rides = [FRIDAY_TRACK, BRIDGE_TRACK, WINDCATCHER_TRACK, TUTORIAL_TRACK, DESERT_TRACK, TIME_TRIAL_TRACK];

describe('Painted route landmarks', () => {
  it('packs six non-overlapping alpha frames into two offline atlases under 1 MB', () => {
    let bytes = 0;
    for (const key of ['routeLandmarks', 'routeLandscapes'] as const) {
      const data = readFileSync('public/assets/art/' + PAINTED_ART[key]);
      bytes += data.length;
      expect(data.toString('ascii', 8, 16)).toBe('WEBPVP8X');
      expect(data[20] & 16).toBe(16);
      const width = 1 + data.readUIntLE(24, 3), height = 1 + data.readUIntLE(27, 3);
      const frames = Object.values(ROUTE_FRAMES).filter(([atlas]) => atlas === key);
      expect(frames).toHaveLength(3);
      let bottom = 0;
      for (const [, x, y, w, h] of frames) {
        expect(x + w).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(bottom);
        bottom = y + h;
        expect(bottom).toBeLessThanOrEqual(height);
      }
    }
    expect(bytes).toBeLessThan(1_000_000);
  });

  it('gives each ride a distinct sequence with space at the big jumps', () => {
    const routes = rides.map(track => routePlan(track));
    expect(new Set(routes.map(views => views.map(v => v.art).join(','))).size).toBe(rides.length);
    for (const track of rides) {
      const views = routePlan(track);
      for (const view of views) {
        expect(view.x).toBeGreaterThan(track.startX);
        expect(view.x).toBeLessThan(track.finishX);
        expect(fadeAtEdge(0, view.radius)).toBe(1);
        for (const zone of track.jumpZones ?? []) {
          expect(view.x + view.radius <= zone.takeoffX - 4 ||
            view.x - view.radius >= zone.landingEndX + 5).toBe(true);
        }
      }
    }
  });

  it('keeps the salt horizon beyond both screen edges for the entire pass', () => {
    for (const [viewportWidth, viewportHeight] of [[640, 320], [844, 390], [1280, 720], [1600, 540]]) {
      for (const view of rides.flatMap(routePlan).filter(v => v.art === 'saltLake')) {
        const cam = { viewportWidth, viewportHeight, worldX: view.x, worldY: 0, scale: 1 };
        const travel = PHYSICS_CONFIG.world.pixelsPerMeter * view.radius * view.depth;
        expect((panoramaWidth(view, cam) - 2 * travel) * viewportHeight / 390).toBeGreaterThan(viewportWidth);
      }
    }
  });

  it('softens both transitions before culling an illustration', () => {
    expect([-44, -40, -33.5, 0, 33.5, 40, 44].map(x => fadeAtEdge(x, 40))).toEqual([0, 0, .5, 1, .5, 0, 0]);
  });
});

describe('Roadside events', () => {
  it('waits for a slow rider, freezes on pause and resets on replay', () => {
    const train = new TrainCrossing();
    const start = train.position(82, 3, false);
    const halfway = train.position(106, 5, false);
    expect(halfway).toBeLessThan(start);
    expect(train.position(106, 5, false)).toBe(halfway);
    expect(train.position(106, 15, false)).toBeLessThan(-1400);
    train.position(5, 16, false);
    train.position(81, 66, false);
    expect(train.position(82, 71, false)).toBe(start);
    expect(train.position(106, 73, false)).toBe(halfway);
  });

  it('keeps a stationary train in reduced motion', () => {
    const train = new TrainCrossing();
    const parked = train.position(95, 8, true);
    expect(parked).toBeGreaterThan(-390);
    expect(parked).toBeLessThan(0);
    expect(train.position(113, 11, true)).toBe(parked);
  });

  it('lights the nearest lanterns first and reaches full brightness before passing', () => {
    expect([10, 5, 3.25, 1.5, 0, -8].map(lanternLight)).toEqual([0, 0, .5, 1, 1, 1]);
  });
});
