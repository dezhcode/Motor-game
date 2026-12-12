import { kickerSegment, smoothSegment, type TrackDefinition, type TrackPoint } from '../track/desertTrackData';

export const WINDCATCHER_TARGET_MS = 79_500;
export const WINDCATCHER_VILLAGE_ENTRY = { x: 854, limitKmh: 32 } as const;
export const WINDCATCHER_RECOMMENDED = { engine: 2, tires: 3, brakes: 3 } as const;

export function qualifiedForCityRace(elapsedMs: number, entryKmh: number | null): boolean {
  return elapsedMs > 0 && elapsedMs <= WINDCATCHER_TARGET_MS &&
    entryKmh !== null && entryKmh <= WINDCATCHER_VILLAGE_ENTRY.limitKmh;
}

export function windcatcherPrize(qualified: boolean, cleanJump: boolean): number {
  return 90 + (qualified ? 65 : 0) + (cleanJump ? 30 : 0);
}

export const WINDCATCHER_CUES = [
  [63, 'windExit'], [226, 'windClimb'], [391, 'windQanat'], [841, 'windFinish'],
] as const;

export const QANAT = {
  lipX: 458,
  floorStartX: 462,
  floorEndX: 465,
  landingStartX: 465,
  landingEndX: 475,
  fuelX: 482,
} as const;

const finishX = 904;
const hills: TrackPoint[] = [
  { x: -18, y: 0 }, { x: 53, y: 0 }, { x: 70, y: .15 },
  { x: 98, y: .3 }, { x: 112, y: .85 }, { x: 133, y: .35 }, { x: 151, y: 1.45 },
  { x: 178, y: 2 }, { x: 187, y: 1.29 }, { x: 196, y: 2 }, { x: 225, y: 8.4 }, { x: 248, y: 8.4 },
  { x: 286, y: 17.6 }, { x: 302, y: 18.3 }, { x: 309, y: 19.01 }, { x: 317, y: 18.3 },
  { x: 340, y: 13.8 }, { x: 358, y: 14.5 }, { x: 388, y: 8.6 },
  { x: 410, y: 7.7 }, { x: 435, y: 7.5 }, { x: 449, y: 7.2 }, { x: QANAT.lipX, y: 8.58 },
  { x: 461, y: 7.14 }, { x: QANAT.floorStartX, y: 6.75 },
  { x: 464, y: 6.55 }, { x: QANAT.floorEndX, y: 6.62 },
  { x: 470, y: 7.44 }, { x: 477, y: 7.86 }, { x: 488, y: 7.86 },
  { x: 509, y: 5.35 }, { x: 531, y: 4.5 }, { x: 538, y: 3.87 }, { x: 545, y: 4.5 },
  { x: 575, y: 7.55 }, { x: 594, y: 6.7 }, { x: 614, y: 3.2 },
  { x: 648, y: .9 }, { x: 654, y: 1.46 }, { x: 660, y: .9 }, { x: 684, y: 3.6 },
  { x: 713, y: 2.3 }, { x: 738, y: 5.4 }, { x: 758, y: 5.7 },
  { x: 779, y: 6.05 }, { x: 814, y: 2.1 }, { x: 830, y: 1.5 },
  { x: 847, y: 1.27 }, { x: 859, y: 1.27 },
  { x: 865, y: 2.05 }, { x: 872, y: 1.27 }, { x: 879, y: 2.14 },
  { x: 887, y: 1.27 }, { x: 945, y: 1.27 },
];

export const WINDCATCHER_TRACK: TrackDefinition = {
  points: [
    ...hills.slice(0, -1).flatMap((point, i) => {
      const next = hills[i + 1];
      return next.x === QANAT.lipX
        ? kickerSegment(point.x, point.y, next.x, next.y, .42)
        : smoothSegment(point, next, .92);
    }),
    hills[hills.length - 1],
  ],
  startX: 4, startY: .72, finishX, minX: -18, maxX: 945,
  jumpZones: [{ takeoffX: QANAT.lipX, landingStartX: QANAT.landingStartX, landingEndX: QANAT.landingEndX }],
  paintedFinish: true,
  cleanLandingImpactLimit: 10.5,
  checkpointPoleXs: [-1.8, 186, 447, 659],
  fuelRangeM: 112,
  fuelStops: [100, 193, 290, 390, QANAT.fuelX, 584, 684, 786, 881],
  coinGroupStarts: [31, 144, 249, 355, 460.25, 486, 625, 746, 878],
  airborneCoins: [
    { x: 461, height: 2.9 }, { x: 463, height: 3.26 }, { x: 465, height: 2.92 },
  ],
  softSandRanges: [[73, 155], [249, 299], [351, 412], [532, 580], [642, 696]],
  cobbleRanges: [[-18, 71], [830, 945]],
  roadFeatures: [
    { kind: 'sign', startX: 183, endX: 183, signKind: 'slope' },
    { kind: 'sign', startX: 242, endX: 242, signKind: 'slope' },
    { kind: 'sign', startX: 432, endX: 432, signKind: 'jump' },
    { kind: 'sign', startX: 834, endX: 834, signKind: 'bumps' },
    { kind: 'sign', startX: WINDCATCHER_VILLAGE_ENTRY.x, endX: WINDCATCHER_VILLAGE_ENTRY.x,
      signKind: 'speed', speedLimitKmh: WINDCATCHER_VILLAGE_ENTRY.limitKmh },
    { kind: 'sign', startX: 890, endX: 890, signKind: 'finish' },
  ],
  hints: [
    { id: 'throttle', startX: 2, endX: 24, labelFa: 'از کنار بادگیرها به سمت قنات برو' },
    { id: 'balance', startX: 188, endX: 210, labelFa: 'برای سربالایی شتاب بگیر' },
    { id: 'balance', startX: 226, endX: 250, labelFa: 'روی قسمت صاف سرعت بگیر، شیب بعدی شنیه' },
    { id: 'jump1', startX: 432, endX: 453, labelFa: 'قنات در پیشه · پرش از لبه یا عبور از کف' },
    { id: 'jump2', startX: 454, endX: 477, labelFa: 'برای پرش، شتاب رو تا لبه نگه دار' },
    { id: 'throttle', startX: 478, endX: 494, labelFa: 'قوطی بنزین بعد از گذرگاهه' },
    { id: 'balance', startX: 824, endX: 854, labelFa: 'قبل از ورودی آبادی سرعت را به ۳۲ برسان' },
    { id: 'balance', startX: 854, endX: 885, labelFa: 'دو موج کوتاه تا خط پایان' },
  ],
};
