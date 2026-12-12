import type { RouteArt } from '../artwork/routeArt';
import { finitePanoramaX } from '../artwork/SceneryPlan';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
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
  const edge = Math.max(0, Math.abs(x) - view.width / 2);
  const pool = view.art === 'oasis' ? Math.max(0, 1 - ((x - 80) / 183) ** 2) : 0;
  const ripple = 1.5 * Math.sin(x / 22) + .65 * Math.sin(x / 7);
  return -9 + 4 * pool + (1 - pool) * 2.5 * Math.sin(x / 66) + ripple +
    edge * .42 + Math.sin(x / 25) * Math.min(6, edge * .12);
}

export interface Viewpoint {
  art: Exclude<RouteArt, 'garage' | 'cistern'>;
  x: number;      // camera position in metres at the centre of the composition
  radius: number; // distance to the end of the transition
  depth: number;
  width: number;  // design pixels on a 390 px high display
  base: number;
}

const garden = (x: number, radius = 42): Viewpoint =>
  ({ art: 'oasis', x, radius, depth: .34, width: 1230, base: 222 });
const fort = (x: number, radius = 50): Viewpoint =>
  ({ art: 'citadel', x, radius, depth: .40, width: 955, base: 251 });
const rocks = (x: number, radius = 63): Viewpoint =>
  ({ art: 'kaluts', x, radius, depth: .225, width: 1590, base: 255 });
const lake = (x: number, radius: number): Viewpoint =>
  ({ art: 'saltLake', x, radius, depth: .10, width: 1700, base: 231 });

// Give each ride its own sequence. Keep the approach, takeoff and landing of
// long jumps in an open stretch. No random resets or repetition at a seam.
export function routePlan(track: TrackDefinition): readonly Viewpoint[] {
  if (track === FRIDAY_TRACK) return [garden(93, 33)];
  if (track.bridgeRavine) return [fort(199), rocks(566, 72), garden(692, 46)];
  if (track === WINDCATCHER_TRACK) return [rocks(114, 52), fort(364), garden(553, 50), lake(707, 93)];
  if (track === TUTORIAL_TRACK) return [garden(28), rocks(96, 33)];
  if (track === TIME_TRIAL_TRACK) return [lake(26, 59), fort(121, 36), garden(220, 28)];
  return [rocks(6), garden(113, 39), fort(224, 30)];
}

export function fadeAtEdge(distance: number, radius: number, blend = 13): number {
  const t = Math.min(1, Math.max(0, (radius - Math.abs(distance)) / blend));
  return t * t * (3 - 2 * t);
}

// The lake has a continuous horizon. Keep both painted ends outside even
// very wide displays during the fade. Other paintings have tapered ends.
export function panoramaWidth(view: Viewpoint, cam: CameraTransform): number {
  const designWidth = cam.viewportWidth * 390 / cam.viewportHeight;
  return view.art === 'saltLake'
    ? Math.max(view.width, designWidth + 2 * view.radius * PHYSICS_CONFIG.world.pixelsPerMeter * view.depth + 4)
    : view.width;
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
