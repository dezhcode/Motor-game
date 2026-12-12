import { kickerSegment, smoothSegment, type TrackDefinition } from '../track/desertTrackData';

const beforeCrest = [
  { x: -12, y: 5 }, { x: -4, y: 0 }, { x: 22, y: 0 },
  { x: 32, y: .85 }, { x: 43, y: .2 }, { x: 50, y: .59 }, { x: 56, y: .2 },
  { x: 78, y: 3.2 }, { x: 86, y: 2.56 }, { x: 95, y: 3.2 }, { x: 119, y: 1 },
];
const afterCrest = [
  { x: 134, y: 3.5 }, { x: 139, y: 2.9 }, { x: 159, y: .8 },
  { x: 225, y: .8 },
];
function smoothRoute(nodes: typeof beforeCrest) {
  return nodes.slice(0, -1).flatMap((node, index) => smoothSegment(node, nodes[index + 1]));
}

const upper: TrackDefinition = {
  points: [
    ...smoothRoute(beforeCrest),
    ...kickerSegment(119, 1, 134, 3.5),
    ...smoothRoute(afterCrest),
    afterCrest[afterCrest.length - 1],
  ],
  startX: 4, startY: .72, finishX: 182, minX: -12, maxX: afterCrest[afterCrest.length - 1].x,
  jumpZones: [{ takeoffX: 134, landingStartX: 139, landingEndX: 146 }],
  paintedFinish: true,
  checkpointPoleXs: [-1.8, 65],
  fuelRangeM: 100,
  softSandRanges: [[39, 71], [96, 117], [146, 158]],
  airborneCoins: [
    { x: 135.6, height: 2.1 }, { x: 136.8, height: 2.35 },
    { x: 138, height: 2.32 }, { x: 139.2, height: 2.12 },
  ],
  hints: [
    { id: 'throttle', startX: 0, endX: 13, labelFa: 'گاز بده و مسابقه رو شروع کن' },
    { id: 'jump1', startX: 116, endX: 134, labelFa: 'نزدیک نوک تپه گاز رو رها کن' },
  ],
  roadFeatures: [
    { kind: 'sign', startX: 25, endX: 25, signKind: 'bumps' },
    { kind: 'sign', startX: 157, endX: 157, signKind: 'finish' },
  ],
};

const fork = { gateX: 115, limitKmh: 27, splitX: 119, joinX: 159 };
const lower: TrackDefinition = {
  ...upper, jumpZones: undefined, airborneCoins: undefined,
  softSandRanges: [[39, 71], [96, 117], [122, 158]],
  deepSand: [122, 154],
  points: [
    ...upper.points.filter(p => p.x < fork.splitX),
    ...smoothRoute([
      { x: fork.splitX, y: 1 }, { x: 134, y: -.6 },
      { x: 141, y: -.6 }, { x: fork.joinX, y: .8 },
    ]),
    ...upper.points.filter(p => p.x >= fork.joinX),
  ],
  hints: upper.hints.filter(h => h.id !== 'jump1'),
};

export const FRIDAY_TRACK: TrackDefinition = {
  ...upper, bypass: { ...fork, track: lower },
};
