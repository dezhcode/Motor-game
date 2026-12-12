// The texture extends beyond the wheel contact line in both directions.
export const ROAD_FAR_EDGE = 34;
export const ROAD_NEAR_EDGE = 32;
export const ROAD_TILE_WIDTH = 726;

export function farShoulderOffset(worldX: number): number {
  // Match the phase of the mirrored road tile so roadside props sit in its lip.
  const period = 2 * ROAD_TILE_WIDTH;
  const wrappedX = ((worldX % period) + period) % period;
  const x = Math.min(wrappedX, period - wrappedX);
  return -20 + 3.3 * Math.sin(x / 21) + 2.7 * Math.sin(x / 9.5 + 2.6) + Math.sin(x / 3.8 + 0.8);
}

/** Keep stems upright while embedding the whole root span in the downhill lip. */
export function uprightBaseY(centerX: number, rootWidth: number, shoulderY: (worldX: number) => number) {
  const steps = Math.max(2, Math.ceil(rootWidth / 4));
  let y = shoulderY(centerX);
  for (let i = 0; i <= steps; i++) {
    y = Math.max(y, shoulderY(centerX + rootWidth * (i / steps - .5)));
  }
  return y;
}

/** Orient a rock along the road chord and sink its footprint into the shoulder. */
export function groundedRockPlacement(
  centerX: number,
  width: number,
  roadY: (worldX: number) => number,
  shoulderY: (worldX: number) => number,
): { rotation: number; y: number } {
  const half = width * .5;
  const slope = (roadY(centerX + half) - roadY(centerX - half)) / width;
  const rotation = Math.atan(slope);
  const footprint = half * Math.cos(rotation);
  const floor = Math.max(...[-1, -.5, 0, .5, 1].map(fraction => {
    const dx = fraction * footprint;
    return shoulderY(centerX + dx) - dx * slope;
  }));
  return { rotation, y: floor + 3 };
}
