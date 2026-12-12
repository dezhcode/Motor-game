import { litWindows } from './WindowLight';
import { Container, Graphics, MeshPlane, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { routeTexture } from '../artwork/routeArt';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { ROAD_NEAR_EDGE } from '../track/roadDepth';

const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
const FLAG_COLORS = [0xd45f49, 0x3da49b, 0xebac45, 0x815172];

const ROADSIDE_FRAMES = {
  'date-cart': [16, 96, 368, 368],
  'water-jars': [407, 104, 346, 339],
  'kilim-rack': [773, 99, 376, 352],
  fountain: [1180, 75, 328, 389],
  'repair-bench': [5, 671, 377, 266],
  'tea-stand': [402, 568, 354, 384],
  'date-palms': [771, 542, 369, 414],
  'prize-podium': [1162, 658, 364, 259],
} as const;
type RoadsideProp = keyof typeof ROADSIDE_FRAMES;
const roadsideTextures = new WeakMap<Texture, Partial<Record<RoadsideProp, Texture>>>();

const BUILDING_FOOTINGS = {
  garage: [.021, .968, .975],
  cistern: [.012, .981, .991],
  villageCaravanserai: [.014, .986, .936],
  villageWindcatchers: [.024, .986, .927],
  villageOasis: [.038, .958, .952],
} as const;

const PROP_FOOTINGS: Record<RoadsideProp, readonly [left: number, right: number, base: number]> = {
  'date-cart': [.24, .78, .978],
  'water-jars': [.18, .92, .971],
  'kilim-rack': [.05, .91, .971],
  fountain: [.06, .94, .974],
  'repair-bench': [.12, .94, .963],
  'tea-stand': [.08, .91, .974],
  'date-palms': [.11, .90, .978],
  'prize-podium': [.04, .96, .962],
};

function groundSpan(groundY: (localX: number) => number, left: number, right: number) {
  const segments = Math.max(1, Math.ceil((right - left) / 8));
  return Array.from({ length: segments + 1 }, (_, i) => {
    const x = left + (right - left) * i / segments;
    return { x, y: groundY(x) };
  });
}

/** Keep the facade and its doors level. The masonry underneath meets the
 * hillside along its full width, including on the downhill side. */
function masonryFooting(span: ReturnType<typeof groundSpan>, wallBase: number): Graphics {
  const view = new Graphics({ label: 'friday:masonry-footing' });
  const left = span[0].x;
  const right = span[span.length - 1].x;
  const top = -3;
  const bottom = Math.max(...span.map(point => point.y - wallBase));
  const contour = span.slice().reverse().flatMap(({ x, y }) => [x, Math.max(top, y - wallBase)]);
  view.poly([left, top, right, top, ...contour])
    .fill(0xb77b4a);
  // The foreground terrain masks the lower courses against the exact road edge.
  const brickWidth = 19;
  const courseHeight = 8;
  const colors = [0xc28b56, 0xb98350, 0xc38e5e, 0xb77d4c];
  for (let row = 0; top + row * courseHeight < bottom; row++) {
    const y = top + row * courseHeight;
    for (let x = left - (row % 2) * (brickWidth / 2), i = 0; x < right; x += brickWidth, i++) {
      const start = Math.max(x, left);
      const end = Math.min(x + brickWidth - .7, right);
      if (end > start) view.rect(start, y, end - start, courseHeight - .65).fill(colors[(row + i * 3) % colors.length]);
    }
  }
  view.rect(left, -1, right - left, 2).fill({ color: 0x71452b, alpha: .55 });
  return view;
}

// Move each column to the terrain under it while keeping posts and people upright.
function followGround(view: MeshPlane, groundDelta: (localX: number) => number): Float32Array {
  const buffer = view.geometry.getAttribute('aPosition').buffer;
  const positions = buffer.data as Float32Array;
  for (let i = 0; i < positions.length; i += 2) {
    positions[i + 1] += groundDelta((positions[i] - view.pivot.x) * view.scale.x) / view.scale.y;
  }
  buffer.update();
  return positions;
}

function propTexture(atlas: Texture, name: RoadsideProp): Texture {
  let textures = roadsideTextures.get(atlas);
  if (!textures) {
    textures = {};
    roadsideTextures.set(atlas, textures);
  }
  return textures[name] ??= new Texture({ source: atlas.source, frame: new Rectangle(...ROADSIDE_FRAMES[name]) });
}

// Mark the hands in normalized coordinates on the painted audience strip.
const CLAPS = [[.100, .118, .315], [.219, .243, .292], [.711, .735, .301]];
const WAVES = [[.295, .22], [.498, .073], [.657, .098], [.792, .241]];

class CheeringCrowd {
  readonly view: MeshPlane;
  private readonly positions: Float32Array;
  private readonly rest: Float32Array;
  private readonly clap: Float32Array;
  private readonly wave: Float32Array;

  constructor(texture: Texture, height: number, mirror: boolean, groundDelta: (localX: number) => number) {
    this.view = new MeshPlane({ texture, verticesX: 49, verticesY: 17 });
    this.view.label = 'friday:cheering-crowd';
    const scale = height / texture.height;
    this.view.pivot.set(texture.width / 2, texture.height * .954);
    this.view.scale.set(mirror ? -scale : scale, scale);
    const unwarped = (this.view.geometry.getAttribute('aPosition').buffer.data as Float32Array).slice();
    this.positions = followGround(this.view, groundDelta);
    this.rest = this.positions.slice();
    this.clap = new Float32Array(this.positions.length / 2);
    this.wave = new Float32Array(this.clap.length);
    for (let i = 0; i < this.clap.length; i++) {
      const x = unwarped[i * 2] / texture.width;
      const y = unwarped[i * 2 + 1] / texture.height;
      const falloff = (cx: number, cy: number) => Math.max(0, 1 - Math.hypot((x - cx) / .036, (y - cy) / .105));
      for (const [left, right, cy] of CLAPS) {
        this.clap[i] += 21 * (falloff(right, cy) - falloff(left, cy));
      }
      for (const [cx, cy] of WAVES) this.wave[i] += 19 * falloff(cx, cy);
    }
  }

  animate(time: number, intensity: number): void {
    const clap = (.5 + .5 * Math.sin(time * 12)) * intensity;
    const cheer = Math.sin(time * 6.2) * intensity;
    for (let i = 0; i < this.clap.length; i++) {
      this.positions[i * 2] = this.rest[i * 2] + this.clap[i] * clap;
      this.positions[i * 2 + 1] = this.rest[i * 2 + 1] + this.wave[i] * cheer;
    }
    this.view.geometry.getAttribute('aPosition').buffer.update();
  }
}

export interface VillageLayout {
  buildings: readonly (readonly [key: keyof typeof BUILDING_FOOTINGS, x: number, width: number])[];
  pennants: readonly (readonly [x: number, width: number, seed: number])[];
  roadsideProps: readonly (readonly [name: RoadsideProp, x: number, width: number])[];
  crowds: readonly (readonly [x: number, height: number, phase: number])[];
  nearFences: readonly (readonly [x: number, width: number])[];
  openRoad: readonly [exitX: number, entryX: number];
  defaultFinishArch?: boolean;
}

function fridayLayout(track: TrackDefinition): VillageLayout {
  const finish = track.finishX;
  const lastDeparture = track.bridgeRavine ? 61.5 + 362 / (2 * ppm) : 84 + 332 / (2 * ppm);
  const start: VillageLayout['buildings'] = track.bridgeRavine
    ? [['villageOasis', 3, 303], ['villageCaravanserai', 13.6, 426]]
    : [['garage', 7.5, 748]];
  return {
    buildings: [
      ...start,
      ['villageWindcatchers', 25, 300], ['villageCaravanserai', 38, 394],
      ['villageOasis', 50.4, 362], ['villageWindcatchers', 61.5, 362],
      ...(track.bridgeRavine ? [] : [['villageOasis', 84, 332]] as const),
      ['villageWindcatchers', finish - 24, 299], ['villageCaravanserai', finish - 7, 450],
    ],
    pennants: [...(track.bridgeRavine ? [[6, 232, 0]] as const : []), [18, 256, 1], [34.5, 278, 2], [51, 222, 3], [finish - 16, 255, 4], [finish - 5, 208, 5]],
    roadsideProps: [
      ['repair-bench', track.bridgeRavine ? 1.3 : -.2, 97], ['date-cart', 29.1, 98], ['water-jars', 40.5, 64],
      ['kilim-rack', 48.3, 102], ['tea-stand', 57.3, 96], ['date-palms', 75, 138],
      ['fountain', 92.8, 77], ['date-cart', 106.7, 91], ['repair-bench', finish - 35, 82],
      ['water-jars', finish - 17.5, 58], ['prize-podium', finish + 4.2, 119],
    ],
    crowds: [...(track.bridgeRavine ? [[8.3, 72, 0], [12.2, 61, 2]] as const : [[13.2, 66, 2]] as const), [18.7, 66, 1], [35, 60, 3], [finish - 13.5, 73, 6], [finish - 5.9, 63, 5]],
    nearFences: [[2.4, 135], [15.6, 120], [finish - 16, 132], [finish - 6.7, 124], [finish + 5, 135]],
    openRoad: [lastDeparture, finish - 24 - 299 / (2 * ppm)],
    defaultFinishArch: true,
  };
}

/** All decorations sit beyond the far shoulder and have no physics fixtures. */
export class FridayVillage {
  readonly root = new Container();
  readonly roadsideForeground = new Container();
  private readonly crowdLocations: number[] = [];
  private readonly openRoad: readonly [exitX: number, entryX: number];
  private readonly props: { view: Container; x: number; reach: number; animate?: (time: number, cheers: number, riderX: number) => void }[] = [];

  constructor(art: GameArtwork, track: TrackDefinition, roadsideY: (x: number) => number, layout = fridayLayout(track)) {
    this.root.label = 'friday:village';
    this.roadsideForeground.label = 'friday:road-surface-decor';
    const roadY = (x: number) => -sampleTrackHeight(track, x) * ppm;
    const add = (parent: Container, view: Container, x: number, y: number, reach: number, animate?: (time: number, cheers: number, riderX: number) => void) => {
      view.position.set(x * ppm, y);
      parent.addChild(view);
      this.props.push({ view, x: x * ppm, reach, animate });
    };
    const terrainUnder = (yAt: (x: number) => number, x: number) => (localX: number) => yAt(x + localX / ppm);
    const groundDelta = (yAt: (x: number) => number, x: number) => {
      const center = yAt(x);
      const nearby = terrainUnder(yAt, x);
      return (localX: number) => nearby(localX) - center;
    };
    const building = (key: keyof typeof BUILDING_FOOTINGS, x: number, width: number) => {
      const [left, right, base] = BUILDING_FOOTINGS[key];
      const view = new Sprite(key === 'garage' || key === 'cistern' ? routeTexture(art, key) : art[key]);
      view.anchor.set(.5, base);
      view.width = width;
      view.height = view.texture.height * width / view.texture.width;
      const span = groundSpan(terrainUnder(roadsideY, x), (left - .5) * width, (right - .5) * width);
      const wallBase = Math.min(...span.map(point => point.y)) + 2;
      const group = new Container({ label: `friday:${key}` });
      group.addChild(masonryFooting(span, wallBase), view);
      if (key === 'garage') group.addChild(workshopSign(width, view.height));
      const lamps = track.cobbleRanges && x > 830 && (key === 'villageWindcatchers' || key === 'villageCaravanserai')
        ? litWindows(key, view, x) : undefined;
      if (lamps) group.addChild(lamps.root);
      add(this.root, group, x, wallBase, width / 2, lamps && ((_, __, riderX) => lamps.update(riderX)));
    };
    for (const [key, x, width] of layout.buildings) building(key, x, width);
    this.openRoad = layout.openRoad;

    for (const [x, width, seed] of layout.pennants) {
      add(this.root, pennants(width, seed, groundDelta(roadsideY, x)), x, roadsideY(x), width / 2);
    }
    for (const [name, x, width] of layout.roadsideProps) {
      const ravine = track.bridgeRavine;
      if (ravine && x >= ravine.startX && x <= ravine.endX) continue;
      const [left, right, base] = PROP_FOOTINGS[name];
      const sprite = new Sprite(propTexture(art.fridayRoadsideAtlas, name));
      sprite.label = `friday:prop-${name}`;
      sprite.anchor.set(.5, base);
      sprite.width = width;
      sprite.height = width * sprite.texture.height / sprite.texture.width;
      const span = groundSpan(terrainUnder(roadsideY, x), (left - .5) * width, (right - .5) * width);
      const baseY = Math.max(...span.map(point => point.y));
      add(this.root, sprite, x, baseY, width / 2);
    }
    for (const [x, height, phase] of layout.crowds) {
      this.crowdLocations.push(x);
      const ground = groundDelta(roadsideY, x);
      const crowd = new CheeringCrowd(art.fridayCrowd, height, phase % 2 > 0, ground);
      add(this.root, crowd.view, x, roadsideY(x), height * 1.1, (time, cheers) => crowd.animate(time + phase, cheers));
      const width = height * 2.17;
      add(this.root, spectatorFence(art.fridayFence, width, height * .56, 'far', ground), x, roadsideY(x) + 4, width / 2);
    }
    for (const [x, width] of layout.nearFences) {
      add(this.roadsideForeground, spectatorFence(art.fridayFence, width, 32, 'near', groundDelta(roadY, x)),
        x, roadY(x) + ROAD_NEAR_EDGE + 35, width / 2);
    }
    if (layout.defaultFinishArch) {
      const finish = track.finishX;
      const archGround = terrainUnder(roadsideY, finish);
      add(this.root, finishArch(art.fridayFinishArch), finish, Math.max(archGround(-87), archGround(87)), 126);
    }
  }

  windExposureAt(x: number): number {
    const [exitX, entryX] = this.openRoad;
    const distance = Math.min(x - exitX, entryX - x);
    const fade = Math.max(0, Math.min(1, distance / 28));
    return fade * fade * (3 - 2 * fade);
  }

  crowdIntensityAt(x: number): number {
    let nearest = Infinity;
    for (const spectatorX of this.crowdLocations) nearest = Math.min(nearest, Math.abs(x - spectatorX));
    const envelope = Math.max(0, Math.min(1, (13 - nearest) / 10));
    return envelope * envelope * (3 - 2 * envelope);
  }

  update(left: number, right: number, time: number, riderX: number, cheers: number): void {
    for (const { view, x, reach, animate } of this.props) {
      view.visible = x + reach >= left && x - reach <= right;
      if (view.visible) animate?.(time, cheers, riderX);
    }
  }
}

/** Painted enamel bolted to the roof above the open bay. Typeset at runtime
 * so the sign stays legible at the same resolution as the finish arch. */
function workshopSign(width: number, height: number): Container {
  const sign = new Container({ label: 'friday:nahid-sign' });
  sign.position.set(-width * .135, -height * .70);
  const board = new Graphics();
  board.roundRect(-74, -12, 148, 32, 6).fill({ color: 0x401e19, alpha: .55 });
  board.roundRect(-74, -16, 148, 32, 6).fill(0x493027);
  board.roundRect(-72, -14, 144, 28, 5).fill(0x146061).stroke({ color: 0xffdb92, width: 1.8 });
  for (const side of [-1, 1]) {
    const x = side * 62;
    board.poly([x, -5, x + 5, 0, x, 5, x - 5, 0]).fill(0xecad51);
    board.circle(x, 0, 1.7).fill(0x774832);
  }
  const text = new Text({ text: 'تعمیرگاه ناهید', resolution: 3,
    style: { fontFamily: 'Ray, sans-serif', fontWeight: '900', fontSize: 20, fill: 0xfff7d7 } });
  text.anchor.set(.5);
  text.scale.set(Math.min(1, 108 / text.width));
  sign.addChild(board, text);
  return sign;
}

function spectatorFence(texture: Texture, width: number, height: number, side: 'far' | 'near', groundDelta: (localX: number) => number): MeshPlane {
  const view = new MeshPlane({ texture, verticesX: Math.ceil(width / 8) + 1, verticesY: 2 });
  view.label = `friday:fence-${side}`;
  view.pivot.set(texture.width * .5, texture.height * .94);
  view.scale.set(width / texture.width, height / texture.height);
  followGround(view, groundDelta);
  return view;
}

function finishArch(texture: Texture): Container {
  const root = new Container();
  root.label = 'friday:finish-arch';
  const arch = new Sprite(texture);
  arch.anchor.set(.5, .982);
  arch.width = 246;
  arch.height = arch.width * texture.height / texture.width;
  const label = new Text({
    text: 'پایان', resolution: 3,
    style: { fontFamily: 'Ray, sans-serif', fontSize: 25, fontWeight: '900', fill: 0xfff1d3,
      stroke: { color: 0x3d2417, width: 3, join: 'round' } },
  });
  label.anchor.set(.5);
  label.y = -arch.height * (.982 - .226);
  root.addChild(arch, label);
  return root;
}

function pennants(width: number, seed: number, groundDelta: (localX: number) => number): Graphics {
  const view = new Graphics();
  const left = -width / 2, right = width / 2;
  const leftY = groundDelta(left), rightY = groundDelta(right);
  view.rect(left - 1.5, leftY - 91, 3, 91).rect(right - 1.5, rightY - 91, 3, 91).fill(0x835535);
  view.moveTo(left, leftY - 90).quadraticCurveTo(0, (leftY + rightY) / 2 - 61, right, rightY - 90)
    .stroke({ color: 0x684a37, width: 1.3 });
  const count = Math.max(5, Math.round(width / 27));
  for (let i = 0; i < count; i++) {
    const t = (i + .5) / count;
    const x = left + width * t;
    const y = leftY + (rightY - leftY) * t - 90 + 58 * t * (1 - t);
    view.poly([x - 8, y - 1, x + 9, y + 1, x + 3, y + 15])
      .fill(FLAG_COLORS[(i + seed) % FLAG_COLORS.length]);
  }
  return view;
}
