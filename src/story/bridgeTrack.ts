import { smoothSegment, type TrackDefinition } from '../track/desertTrackData';

const bridge = { startX: 92, endX: 120, bedY: -2.4 };
const nodes = [
  // Village exit and a pair of low rollers to settle into the bike.
  { x: -12, y: 5 }, { x: -4, y: 0 }, { x: 18, y: 0 },
  { x: 29, y: .85 }, { x: 37, y: .35 }, { x: 49, y: 1.55 },
  { x: 61, y: 1.4 }, { x: 76, y: 4.2 }, { x: 84, y: 4.2 },
  // Raha's dip: a gentle lip before the wheels reach the flat deck.
  { x: bridge.startX, y: 3.45 }, { x: bridge.endX, y: 3.45 },
  { x: 133, y: 4.15 }, { x: 149, y: 2.4 }, { x: 165, y: 1.2 },
  // Compact sand, then alternating crests and compressions in the foothills.
  { x: 181, y: 1.2 }, { x: 192, y: 2.75 }, { x: 203, y: 1.4 },
  { x: 214, y: 3.2 }, { x: 226, y: 2 }, { x: 239, y: 2.7 },
  { x: 254, y: 1.1 }, { x: 268, y: .85 }, { x: 297, y: .85 },
  { x: 310, y: .85 }, { x: 322, y: 6 },
];

export const BRIDGE_TRACK: TrackDefinition = {
  points: [
    ...nodes.slice(0, -1).flatMap((node, index) =>
      smoothSegment(node, nodes[index + 1], node.x === bridge.startX ? 3.5 : 1.05)),
    nodes[nodes.length - 1],
  ],
  startX: 4, startY: .72, finishX: 292, minX: -12, maxX: 322,
  bridgeRavine: bridge,
  paintedFinish: true,
  checkpointPoleXs: [-1.8, 74, 268],
  fuelStops: [71, 167, 246],
  roadFeatures: [
    { kind: 'sign', startX: 21.3, endX: 21.3, signKind: 'bumps' },
    { kind: 'sign', startX: 78, endX: 78, signKind: 'slope' },
    { kind: 'bridge', startX: bridge.startX, endX: bridge.endX },
    { kind: 'sign', startX: 184, endX: 184, signKind: 'bumps' },
    { kind: 'sign', startX: 271, endX: 271, signKind: 'finish' },
  ],
  hints: [
    { id: 'throttle', startX: 3, endX: 16, labelFa: 'رها کنارته، از جادهٔ آبادی بزن بیرون' },
    { id: 'balance', startX: 76, endX: 92, labelFa: 'ورودی پل افت داره، گاز رو کمی رها کن' },
    { id: 'jump1', startX: 92, endX: 120, labelFa: 'روی تخته‌ها گاز رو یکنواخت نگه دار' },
    { id: 'jump2', startX: 187, endX: 233, labelFa: 'پیش از فرود گاز رو رها کن و موتور رو صاف نگه دار' },
  ],
};
