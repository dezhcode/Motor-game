import { ROUTE_FRAMES, type RouteArt } from '../artwork/routeArt';
import { finitePanoramaX } from '../artwork/SceneryPlan';
import type { CameraTransform } from '../camera/FollowCamera';
import { TIME_TRIAL_TRACK } from '../game/TimeTrial';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import type { TrackDefinition } from './desertTrackData';
import { TUTORIAL_TRACK } from './tutorialTrackData';

// Far ridges have their own ground plane. Only progress and viewport size
// enter this projection. Suspension, slopes and jump zoom belong to the road.
export function valleyFrame(cam: Pick<CameraTransform, 'worldX' | 'viewportWidth' | 'viewportHeight'>,
  track: TrackDefinition) {
  const unit = cam.viewportHeight / 390;
  const width = Math.max(1440 * unit, cam.viewportWidth * 1.6);
  // The dune texture is solid below row 520 of 724. Even its lowest saddle
  // overlaps the village (0.80h) and the bottom extends beyond the viewport.
  return {
    x: finitePanoramaX(cam.worldX, track.startX, track.finishX, cam.viewportWidth, width),
    y: 48 * unit, width, height: 344 * unit, unit,
  };
}

// A gently curved waterline overlaps the atlas edge and meets the sand at
// both ends of the pool. The flanks slope into the valley outside the art.
export function bankHeight(x: number, view: Viewpoint) {
  const distance = Math.abs(x) - view.width / 2;
  if (ROUTE_FRAMES[view.art][0] === 'routeWaypoints') {
    // Set the feet just inside a gently eroded terrace, slope the sides
    // all the way below the screen before culling the mesh.
    const side = Math.max(0, distance);
    const lip = view.art === 'camels' ? 5 : 6.5;
    return -lip + 1.15 * Math.sin(x / 17) + .57 * Math.sin(x / 6) +
      side * (.5 + .032 * Math.sin(x / 43)) + Math.min(7, side * .14) * Math.sin(x / 27);
  }
  const edge = Math.max(0, distance);
  // Hide the vertical ends of the lake and rock paintings behind a low
  // dune. The shoreline is fixed to the painting, including on a restart.
  const lake = view.art === 'saltLake';
  const rim = Math.max(0, 1 - Math.abs(distance) / (lake ? 175 : 87));
  const rise = (lake ? 90 : view.art === 'kaluts' ? 29 : 0) * rim * rim * (3 - 2 * rim);
  const pool = view.art === 'oasis' ? Math.max(0, 1 - ((x - 80) / 183) ** 2) : 0;
  const ripple = 1.5 * Math.sin(x / 22) + .65 * Math.sin(x / 7);
  return -9 - rise + 4 * pool + (1 - pool) * 2.5 * Math.sin(x / 66) + ripple +
    edge * .42 + Math.sin(x / 25) * Math.min(6, edge * .12);
}

export interface Viewpoint {
  art: Exclude<RouteArt, 'garage' | 'cistern'>;
  x: number;      // camera position in metres at the centre of the composition
  radius: number; // metres to scroll from the outer screen edge to centre
  width: number;  // design pixels on a 390 px high display
  base: number;
}

const garden = (x: number, radius = 42): Viewpoint =>
  ({ art: 'oasis', x, radius, width: 1230, base: 222 });
const fort = (x: number, radius = 50): Viewpoint =>
  ({ art: 'citadel', x, radius, width: 955, base: 251 });
const rocks = (x: number, radius = 63): Viewpoint =>
  ({ art: 'kaluts', x, radius, width: 1590, base: 255 });
const lake = (x: number, radius: number): Viewpoint =>
  ({ art: 'saltLake', x, radius, width: 1700, base: 231 });

const mills = (x: number, radius = 27): Viewpoint =>
  ({ art: 'mills', x, radius, width: 321, base: 228 });
const orchard = (x: number, radius = 26): Viewpoint =>
  ({ art: 'orchard', x, radius, width: 342, base: 225 });
const camels = (x: number, radius = 21): Viewpoint =>
  ({ art: 'camels', x, radius, width: 262, base: 220 });
const camp = (x: number, radius = 24): Viewpoint =>
  ({ art: 'camp', x, radius, width: 280, base: 228 });
const hoodoo = (x: number, radius = 26): Viewpoint =>
  ({ art: 'hoodoo', x, radius, width: 306, base: 233 });
const observatory = (x: number, radius = 29): Viewpoint =>
  ({ art: 'observatory', x, radius, width: 293, base: 225 });

// Give each ride its own sequence. Keep the approach, takeoff and landing of
// long jumps in an open stretch. No random resets or repetition at a seam.
export function routePlan(track: TrackDefinition): readonly Viewpoint[] {
  if (track === FRIDAY_TRACK) return [garden(93, 33), camels(114, 15), orchard(167, 15)];
  if (track.bridgeRavine) return [fort(199), rocks(566, 72), garden(692, 46),
    camp(147, 23), mills(261), hoodoo(411, 32), camels(511), observatory(631)];
  if (track === WINDCATCHER_TRACK) return [rocks(114, 52), fort(364), garden(553, 50), lake(707, 93),
    orchard(150, 21), camp(192), mills(267), hoodoo(405), camels(607), observatory(805)];
  if (track === TUTORIAL_TRACK) return [garden(39, 29), rocks(102, 33), camels(72, 17), camp(172, 14)];
  if (track === TIME_TRIAL_TRACK) return [lake(54, 44), fort(130, 34), garden(222, 32), mills(24, 18), hoodoo(91, 20), camels(241, 17), orchard(308, 25)];
  return [rocks(53, 43), garden(127, 37), fort(222, 32), camp(21, 16), camels(88, 19), observatory(308, 25)];
}

type Horizon = Pick<CameraTransform, 'worldX' | 'viewportWidth' | 'viewportHeight'>;

// Constant lateral travel, independent of suspension and zoom. Continue
// past the edges so a wider base can clear the frame after the main art.
export function sceneX(cam: Horizon, x: number, radius: number, width: number): number {
  const travel = cam.viewportWidth + width * cam.viewportHeight / 390;
  return cam.viewportWidth / 2 + (x - cam.worldX) * travel / (2 * radius);
}

export function inFrame(centre: number, halfWidth: number, viewportWidth: number): boolean {
  return centre + halfWidth >= 0 && centre - halfWidth <= viewportWidth;
}

// Trigger on arrival, independent of how long riders spend at the grid. The
// simulation clock freezes on pause. Returning to the start arms a fresh pass.
export class TrainCrossing {
  private arrival?: number;

  position(cameraX: number, seconds: number, reduced: boolean): number {
    if (cameraX < 70) this.arrival = undefined;
    if (cameraX >= 82) this.arrival ??= seconds;
    if (reduced) return -191;
    return this.arrival === undefined ? 592 : 592 - (seconds - this.arrival) * 331;
  }
}

/** A row turns on a few metres ahead of the rider, after the speed gate. */
export function lanternLight(ahead: number): number {
  const p = Math.max(0, Math.min(1, (5 - ahead) / 3.5));
  return p * p * (3 - 2 * p);
}
