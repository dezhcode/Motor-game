import type { BodyPose, MotorcycleLanding } from '../physics/PhysicsWorld';
import { roadSurfaceAt, sampleTrackHeight, type RoadSurface, type TrackDefinition } from '../track/desertTrackData';

export interface TirePatch {
  x: number;
  y: number;
  slope: number;
  clearance: number;
  surface: RoadSurface | undefined;
}

export function sampleTrackSlopeRad(track: TrackDefinition, x: number, span = .52): number {
  return Math.atan2(sampleTrackHeight(track, x + span) - sampleTrackHeight(track, x - span), 2 * span);
}

/** Shared projection for tire shadows, spray and tire sound. World Y points up. */
export function projectTirePatch(track: TrackDefinition, wheel: BodyPose, radius: number, grounded: boolean): TirePatch {
  const slope = sampleTrackSlopeRad(track, wheel.x, radius);
  const x = wheel.x + Math.sin(slope) * radius;
  const y = sampleTrackHeight(track, x);
  const clearance = (wheel.y - y) * Math.cos(slope) - radius;
  const surface = grounded && Math.abs(clearance) < radius * .85 && Math.abs(slope) < 1.18
    ? roadSurfaceAt(track, x) : undefined;
  return { x, y, slope, clearance, surface };
}

export const isLooseSurface = (surface?: RoadSurface) => surface === 'sand' || surface === 'dirt';

export interface RideWind { x: number; lift: number; gust: number }

/** A continuous route field shared by ambient sound, dust and Raha's scarf. */
export function sampleRideWind(x: number, time: number, exposure: number, ridgeStart = 0, ridgeEnd = 0): RideWind {
  const ridge = ridgeEnd > ridgeStart && x > ridgeStart && x < ridgeEnd
    ? Math.sin(Math.PI * (x - ridgeStart) / (ridgeEnd - ridgeStart)) : 0;
  const pulse = .66 + .22 * Math.sin(time * 1.49 - x * .047) + .12 * Math.sin(time * 3.2 + x * .082);
  const gust = Math.max(0, Math.min(1, exposure * (.22 + .26 * pulse + .54 * ridge)));
  return { x: gust * (-3.15 + .72 * Math.sin(time * .65 + x * .024)), lift: gust * (.27 + .48 * pulse), gust };
}

export function landingFeedback(impact: number, quality?: MotorcycleLanding['quality']) {
  const strength = Math.min(11, Math.max(2.15, impact));
  const rough = quality === 'rough' || (quality === undefined && strength >= 4.5);
  return {
    rough, strength,
    dust: rough ? .8 + strength * .09 : .45 + strength * .04,
    shake: rough ? Math.min(8, strength * .73) : 0,
    haptics: rough ? strength : strength * .44,
  };
}
