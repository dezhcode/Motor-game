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

/** Conservative screen baseline for flat-bottomed distant artwork, even when
 * a descent or gully exposes the horizon under one side of the sprite. */
export function skylineBase(cameraX: number, cameraY: number, halfWidth: number, pixelsPerMeter: number,
  screenHeight: number, heightAt: (x: number) => number): number {
  let lowest = cameraY;
  for (let i = -6; i <= 6; i++) lowest = Math.min(lowest, heightAt(cameraX + halfWidth * i / 6));
  return Math.min(screenHeight * 1.07, screenHeight * .5 + (cameraY - lowest) * pixelsPerMeter + screenHeight * .046);
}
