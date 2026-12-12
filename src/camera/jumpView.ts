import type { JumpZone, TrackDefinition } from '../track/desertTrackData';
import { sampleTrackHeight } from '../track/desertTrackData';

function ease(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

/** Distance drives the transition, so pausing or choosing the slow lower route
 * never resets the shot. Keep the far bank visible before either wheel lifts. */
export function jumpView(track: TrackDefinition, x: number) {
  for (const jump of track.jumpZones ?? []) {
    const { takeoffX, landingEndX } = jump;
    if (x <= takeoffX - 27 || x >= landingEndX + 20) continue;
    const blend = ease((x - takeoffX + 27) / 21) * ease((landingEndX + 20 - x) / 21);
    const crest = sampleTrackHeight(track, takeoffX);
    const fall = crest - sampleTrackHeight(track, landingEndX);
    // Keep a stable horizon across the gap, then ease down the landing slope.
    const obstacle = track.hazardSaws?.find(saw => saw.x > takeoffX && saw.x < landingEndX);
    const landingY = crest + (obstacle ? -.37 : .24) - Math.max(0, fall - .6) * .66 *
      ease((x - takeoffX - 1) / (landingEndX - takeoffX));
    // Leave room above the full dashboard for the pit on approach. Return
    // focus to the landing as the obstacle passes to the left of the dials.
    const approach = obstacle ? 1 - ease((x - takeoffX + 1.5) / 8) : 0;
    const centerY = obstacle ? landingY + (obstacle.y + .65 - landingY) * approach : landingY;
    return { blend, centerY, approach, height: obstacle ? 14.5 : 10.85,
      span: Math.min(25, 10 + landingEndX - takeoffX) };
  }
}

/** Paired flags mark a stretch of usable ground, not a mandatory point target. */
export function landingFlags({ takeoffX, landingStartX, landingEndX }: JumpZone) {
  const far = landingEndX - 1.7;
  const near = Math.max(landingStartX + .4, Math.min(far - 3.3, takeoffX + 10.6));
  return [near, far] as const;
}
