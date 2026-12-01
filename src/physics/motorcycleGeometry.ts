import { RIDER_SPRITE } from '../bike/riderSpriteGeometry';
import type { PhysicsConfig } from '../config/physicsConfig';

export type RigPoint = { x: number; y: number };

/** Registration on the shared 1536 × 1024 motorcycle art. */
export const MOTO_POINTS = {
  hip: { x: 598, y: 529 },
  shoulder: { x: 658, y: 339 },
  elbow: { x: 773, y: 417 },
  grip: { x: 942, y: 421 },
  knee: { x: 779, y: 568 },
  peg: { x: 726, y: 821 },
  neck: RIDER_SPRITE.neckPivot,
  helmet: { x: 726, y: 156 },
  swingarm: { x: 554, y: 807 },
  shockTop: { x: 491, y: 653 },
  shockBottom: { x: 402, y: 830 },
} satisfies Record<string, RigPoint>;

/** Same axle-to-axle registration used by BikeRig. Coordinates are in metres, Y up. */
export function motorcycleGeometry(wheels: PhysicsConfig['wheels'], rideHeight = 0) {
  const rear = RIDER_SPRITE.rearAxle, front = RIDER_SPRITE.frontAxle;
  const dx = wheels.frontOffsetX - wheels.rearOffsetX;
  const dy = wheels.frontOffsetY - wheels.rearOffsetY;
  const scale = Math.hypot(dx, dy) / Math.hypot(front.x - rear.x, front.y - rear.y);
  const angle = Math.atan2(dy, dx) - Math.atan2(rear.y - front.y, front.x - rear.x);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const toChassis = ({ x, y }: RigPoint) => {
    const sx = (x - rear.x) * scale, sy = (rear.y - y) * scale;
    return {
      x: wheels.rearOffsetX + sx * cos - sy * sin,
      y: wheels.rearOffsetY + rideHeight + sx * sin + sy * cos,
    };
  };
  return {
    ...Object.fromEntries(Object.entries(MOTO_POINTS).map(([key, p]) => [key, toChassis(p)])) as
      Record<keyof typeof MOTO_POINTS, RigPoint>,
  };
}
