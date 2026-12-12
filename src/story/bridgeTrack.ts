import { kickerSegment, smoothSegment, type TrackDefinition, type TrackPoint } from '../track/desertTrackData';

const bridge = { startX: 92, endX: 120, bedY: -2.4 };
const finishX = 784;
export const BRIDGE_JUMP = { takeoffX: 464, landingStartX: 466, landingEndX: 478 } as const;
const nodes: TrackPoint[] = [
  // Village exit and the dip Raha pointed out.
  { x: -12, y: 5 }, { x: -4, y: 0 }, { x: 18, y: 0 },
  { x: 29, y: .85 }, { x: 37, y: .35 }, { x: 49, y: 1.55 },
  { x: 61, y: 1.4 }, { x: 76, y: 4.2 }, { x: 84, y: 4.2 },
  { x: bridge.startX, y: 3.45 }, { x: bridge.endX, y: 3.45 },
  { x: 133, y: 4.15 }, { x: 149, y: 2.4 }, { x: 165, y: 1.2 },
  // Shallow dry washes and rolling foothills.
  { x: 173, y: .42 }, { x: 181, y: 1.2 }, { x: 194, y: 2.75 }, { x: 203, y: 1.4 },
  { x: 214, y: 3.2 }, { x: 226, y: 2 }, { x: 239, y: 2.7 },
  { x: 256, y: .35 }, { x: 273, y: 2.8 }, { x: 286, y: 4.9 }, { x: 294, y: 4.9 },
  // A long climb below the sandstone face, with two benches before the crest.
  { x: 315, y: 10.1 }, { x: 327, y: 10.9 }, { x: 341, y: 10.4 },
  { x: 365, y: 17.3 }, { x: 377, y: 18.2 }, { x: 383, y: 18.77 }, { x: 389, y: 18.2 },
  // Descend from the ridge into the gravel basin.
  { x: 411, y: 12.1 }, { x: 423, y: 12.7 }, { x: 446, y: 5.4 },
  { x: 453, y: 4.7 }, { x: BRIDGE_JUMP.takeoffX, y: 6.5 },
  { x: 469, y: 5.05 }, { x: 478, y: 3.7 }, { x: 485, y: 3.7 },
  { x: 504, y: 1.05 }, { x: 517, y: 2.1 }, { x: 531, y: .4 },
  { x: 546, y: 2.7 }, { x: 560, y: 1.3 },
  { x: 566, y: 2.03 }, { x: 573, y: .74 }, { x: 580, y: 1.3 },
  // A chain of wind-shaped hills, then a straight approach to the finish village.
  { x: 599, y: 5.5 }, { x: 614, y: 4.2 }, { x: 634, y: 8.25 },
  { x: 650, y: 5.65 }, { x: 665, y: 4.05 }, { x: 674, y: 4.05 },
  { x: 688, y: 5.5 }, { x: 707, y: 2.9 }, { x: 726, y: .85 },
  { x: 742, y: 1.45 }, { x: 756, y: .85 }, { x: 816, y: .85 }, { x: 829, y: 6 },
];

const upper: TrackDefinition = {
  points: [
    ...nodes.slice(0, -1).flatMap((node, index) => {
      const next = nodes[index + 1];
      return next.x === BRIDGE_JUMP.takeoffX
        ? kickerSegment(node.x, node.y, next.x, next.y, .65)
        : smoothSegment(node, next, node.x === bridge.startX ? 3.5 : 1.15);
    }),
    nodes[nodes.length - 1],
  ],
  startX: 4, startY: .72, finishX, minX: -12, maxX: 829,
  jumpZones: [BRIDGE_JUMP],
  bridgeRavine: bridge,
  paintedFinish: true,
  checkpointPoleXs: [-1.8, 74, 300, 489, 650, 760],
  fuelRangeM: 100,
  softSandRanges: [[153, 223], [501, 559], [646, 684]],
  // Last coin to first coin of the next group is at least 150 m.
  coinGroupStarts: [29, 195, 353, 522, 688],
  roadFeatures: [
    { kind: 'sign', startX: 21.3, endX: 21.3, signKind: 'bumps' },
    { kind: 'bridge', startX: bridge.startX, endX: bridge.endX },
    { kind: 'sign', startX: 183, endX: 183, signKind: 'bumps' },
    { kind: 'sign', startX: 298, endX: 298, signKind: 'slope' },
    { kind: 'sign', startX: 390, endX: 390, signKind: 'slope' },
    { kind: 'sign', startX: 445, endX: 445, signKind: 'jump' },
    { kind: 'sign', startX: 501, endX: 501, signKind: 'bumps' },
    { kind: 'sign', startX: 586, endX: 586, signKind: 'bumps' },
    { kind: 'sign', startX: 749, endX: 749, signKind: 'finish' },
  ],
  hints: [
    { id: 'throttle', startX: 3, endX: 16, labelFa: 'رها کنارته، از جادهٔ آبادی بزن بیرون' },
    { id: 'jump1', startX: 92, endX: 120, labelFa: 'روی پل قوطی بنزین رو بردار' },
    { id: 'balance', startX: 151, endX: 180, labelFa: 'شن نرمه، گاز رو آروم نگه دار' },
    { id: 'balance', startX: 284, endX: 312, labelFa: 'برای سربالایی شتابت رو حفظ کن' },
    { id: 'jump2', startX: 389, endX: 411, labelFa: 'قبل از سرازیری گاز رو کم کن' },
    { id: 'jump1', startX: 441, endX: 461, labelFa: 'با ترمز کوتاه سرعت رو برای پرش تنظیم کن' },
    { id: 'jump2', startX: 461, endX: 475, labelFa: 'ترمز نوک موتور رو پایین میاره، گاز بالا' },
    { id: 'balance', startX: 499, endX: 525, labelFa: 'چرخ عقب روی شن نرم می‌لغزه' },
    { id: 'balance', startX: 595, endX: 619, labelFa: 'روی تپه‌ها سرعت رو کنترل کن' },
    { id: 'throttle', startX: 710, endX: 736, labelFa: 'خاک سفت شد؛ برای سبقت شتاب بگیر' },
  ],
};

// The old caravan road follows the wash beneath the timber deck. The two
// routes share their approaches, finish, progress clock and fuel stations.
export const CARAVAN = {
  gateX: 81, limitKmh: 24, splitX: 84, joinX: 133, sunX: 107.5, prize: 40,
} as const;

const wash = [
  { x: CARAVAN.splitX, y: 4.2 }, { x: 96, y: .06 },
  { x: 112, y: .06 }, { x: CARAVAN.joinX, y: 4.15 },
];

const lower: TrackDefinition = {
  ...upper, bridgeRavine: undefined,
  points: [
    ...upper.points.filter(p => p.x < CARAVAN.splitX),
    ...wash.slice(0, -1).flatMap((p, i) => smoothSegment(p, wash[i + 1], .65)),
    ...upper.points.filter(p => p.x >= CARAVAN.joinX),
  ],
  hints: upper.hints.filter(h => h.startX !== 92),
  roadFeatures: upper.roadFeatures?.filter(f => f.kind !== 'bridge'),
};

export const BRIDGE_TRACK: TrackDefinition = {
  ...upper, bypass: { ...CARAVAN, track: lower },
};
