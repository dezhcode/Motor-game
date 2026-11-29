/** Registration in original PNG pixels. Keep source canvases intact. */
export const RIDER_SPRITE = {
  rearAxle: { x: 347.702, y: 867.377 },
  frontAxle: { x: 1236.512, y: 866.775 },
  wheelCenter: { x: 623.1717681536959, y: 634.4324324324324 },
  wheelRadius: 605,
  neckPivot: { x: 721, y: 282 },
  headScale: { x: 0.3630731102850062, y: 0.355 },
  headOffset: { x: 493.0198265179678, y: 5.73 },
} as const;

export const RIDER_FORK = {
  upperGuide: { x: 1152, y: 677 },
  lowerGuide: { x: 1210, y: 811 },
} as const;

/** Align the bottom of Arash's separate neck to the seated rider's jacket. */
export const ARASH_HEAD = {
  scale: { x: 0.273, y: 0.273 },
  offset: { x: 566, y: 1 },
} as const;

export const RAHA_HEAD = {
  scale: { x: 0.42, y: 0.42 },
  offset: { x: 474, y: -5 },
} as const;

// Axle registration for the two independent illustrations on 800px canvases.
export const RAHA_WHEELS = [
  { x: 397, y: 405, radius: 385 },
  { x: 398, y: 408, radius: 387 },
] as const;

export const RIDER_SPRITE_FILES = {
  'rider-body': 'rider-v6/arash-bike-17-body.webp',
  'arash-head': 'rider-v6/arash-head.webp',
  'rider-head': 'rider-v6/head.png',
  'rider-wheel': 'rider-v6/wheel.png',
  'raha-body': 'raha/bike-body.webp',
  'raha-head': 'raha/head.webp',
  'raha-scarf': 'raha/scarf.webp',
  'raha-front-wheel': 'raha/front-wheel.webp',
  'raha-rear-wheel': 'raha/rear-wheel.webp',
} as const;
export type RiderSpriteKey = keyof typeof RIDER_SPRITE_FILES;
