import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAINTED_ART } from '../artwork/paintedManifest';
import { ROUTE_FRAMES } from '../artwork/routeArt';
import { TIME_TRIAL_TRACK } from '../game/TimeTrial';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import { DESERT_TRACK } from '../track/desertTrackData';
import { bankHeight, inFrame, lanternLight, routePlan, sceneX, TrainCrossing } from '../track/routePlan';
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

  it('keeps every new waypoint inside its own transparent frame and reachable on a route', () => {
    const data = readFileSync('public/assets/art/' + PAINTED_ART.routeWaypoints);
    expect(data.length).toBeLessThan(600_000);
    expect(data.toString('ascii', 8, 16)).toBe('WEBPVP8X');
    expect(data[20] & 16).toBe(16);
    const width = 1 + data.readUIntLE(24, 3), height = 1 + data.readUIntLE(27, 3);
    const frames = Object.entries(ROUTE_FRAMES).filter(([, [key]]) => key === 'routeWaypoints');
    expect(frames).toHaveLength(6);
    const views = rides.flatMap(routePlan);
    for (const [name, [, x, y, w, h]] of frames) {
      expect(views.some(view => view.art === name)).toBe(true);
      expect(x + w).toBeLessThan(width);
      expect(y + h).toBeLessThan(height);
      for (const [other, [, a, b, c, d]] of frames) {
        if (name !== other) expect(x + w < a || a + c < x || y + h < b || b + d < y).toBe(true);
      }
    }
  });

  it('gives each ride a distinct sequence with space at the big jumps', () => {
    const routes = rides.map(track => routePlan(track));
    expect(new Set(routes.map(views => views.map(v => v.art).join(','))).size).toBe(rides.length);
    for (const track of rides) {
      const views = routePlan(track);
      for (const view of views) {
        expect(view.x).toBeGreaterThan(track.startX);
        expect(view.x).toBeLessThan(track.finishX);
        expect(view.x - view.radius).toBeGreaterThan(track.startX);
        for (const zone of track.jumpZones ?? []) {
          expect(view.x + view.radius <= zone.takeoffX - 4 ||
            view.x - view.radius >= zone.landingEndX + 5).toBe(true);
        }
      }
    }
  });

  it('scrolls each painting through both edges at constant speed, even while zooming', () => {
    for (const [viewportWidth, viewportHeight] of [[640, 320], [844, 390], [1280, 720], [1600, 540]]) {
      for (const { x, radius, width } of rides.flatMap(routePlan)) {
        const half = width * viewportHeight / 780;
        const positions = [-1, -.5, 0, .5, 1].map(t => {
          const cam = { viewportWidth, viewportHeight, worldX: x + t * radius, worldY: t * 25, scale: 1 - t * .4 };
          return sceneX(cam, x, radius, width);
        });
        expect(positions[0] - half).toBeCloseTo(viewportWidth);
        expect(positions[2]).toBeCloseTo(viewportWidth / 2);
        expect(positions[4] + half).toBeCloseTo(0);
        for (let i = 1; i < 5; i++) {
          expect(positions[i - 1] - positions[i]).toBeCloseTo((viewportWidth + 2 * half) / 4);
        }
      }
    }
  });

  it('keeps the bank in view until the last pixel leaves, and covers both sharp edges of the lake', () => {
    expect([-501, -499, 0, 1343, 1345].map(x => inFrame(x, 500, 844))).toEqual([false, true, true, true, false]);
    const lake = routePlan(TIME_TRIAL_TRACK).find(v => v.art === 'saltLake')!;
    for (const side of [-1, 1]) expect(bankHeight(side * lake.width / 2, lake)).toBeLessThan(-89);
    expect(bankHeight(0, lake)).toBeGreaterThan(-13);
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
