import { Container, Graphics, MeshPlane, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { ROAD_FAR_EDGE, ROAD_NEAR_EDGE } from '../track/roadDepth';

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

  constructor(texture: Texture, height: number, mirror: boolean) {
    this.view = new MeshPlane({ texture, verticesX: 49, verticesY: 17 });
    this.view.label = 'friday:cheering-crowd';
    const scale = height / texture.height;
    this.view.pivot.set(texture.width / 2, texture.height * .954);
    this.view.scale.set(mirror ? -scale : scale, scale);
    this.positions = this.view.geometry.getAttribute('aPosition').buffer.data as Float32Array;
    this.rest = this.positions.slice();
    this.clap = new Float32Array(this.positions.length / 2);
    this.wave = new Float32Array(this.clap.length);
    for (let i = 0; i < this.clap.length; i++) {
      const x = this.rest[i * 2] / texture.width;
      const y = this.rest[i * 2 + 1] / texture.height;
      const falloff = (cx: number, cy: number) => Math.max(0, 1 - Math.hypot((x - cx) / .036, (y - cy) / .105));
      for (const [left, right, cy] of CLAPS) {
        this.clap[i] += 21 * (falloff(right, cy) - falloff(left, cy));
      }
      for (const [cx, cy] of WAVES) this.wave[i] += 19 * falloff(cx, cy);
    }
  }

  animate(time: number): void {
    const clap = .5 + .5 * Math.sin(time * 12);
    const cheer = Math.sin(time * 6.2);
    for (let i = 0; i < this.clap.length; i++) {
      this.positions[i * 2] = this.rest[i * 2] + this.clap[i] * clap;
      this.positions[i * 2 + 1] = this.rest[i * 2 + 1] + this.wave[i] * cheer;
    }
    this.view.geometry.getAttribute('aPosition').buffer.update();
  }
}

/** All decorations sit beyond the far shoulder and have no physics fixtures. */
export class FridayVillage {
  readonly root = new Container();
  readonly roadsideForeground = new Container();
  private readonly props: { view: Container; x: number; reach: number; animate?: (time: number) => void }[] = [];

  constructor(art: GameArtwork, track: TrackDefinition, roadsideY: (x: number) => number) {
    this.root.label = 'friday:village';
    this.roadsideForeground.label = 'friday:road-surface-decor';
    const roadY = (x: number) => -sampleTrackHeight(track, x) * ppm;
    const add = (parent: Container, view: Container, x: number, y: number, reach: number, animate?: (time: number) => void) => {
      view.position.set(x * ppm, y);
      parent.addChild(view);
      this.props.push({ view, x: x * ppm, reach, animate });
    };
    const place = (view: Container, x: number, heightOffset: number, reach: number, animate?: (time: number) => void) => {
      add(this.root, view, x, roadsideY(x) - heightOffset, reach, animate);
    };
    const building = (key: 'villageCaravanserai' | 'villageWindcatchers' | 'villageOasis', x: number, width: number, base: number) => {
      const view = new Sprite(art[key]);
      view.label = `friday:${key}`;
      view.anchor.set(.5, base);
      view.width = width;
      view.height = view.texture.height * width / view.texture.width;
      place(view, x, 14, width / 2);
    };
    building('villageOasis', 3, 303, .96);
    building('villageCaravanserai', 13.6, 426, .94);
    building('villageWindcatchers', 25, 300, .93);
    building('villageCaravanserai', 38, 394, .94);
    building('villageOasis', 50.4, 362, .96);
    building('villageWindcatchers', 61.5, 362, .93);
    building('villageOasis', 84, 332, .96);
    building('villageWindcatchers', 158, 299, .93);
    building('villageCaravanserai', 175, 450, .94);

    for (const [x, width, seed] of [[6, 232, 0], [18, 256, 1], [34.5, 278, 2], [51, 222, 3], [166, 255, 4], [177, 208, 5]]) {
      place(pennants(width, seed), x, 0, width / 2);
    }
    const roadsideProps = [
      ['repair-bench', 1.3, 97],
      ['date-cart', 29.1, 98],
      ['water-jars', 40.5, 64],
      ['kilim-rack', 48.3, 102],
      ['tea-stand', 57.3, 96],
      ['date-palms', 75, 138],
      ['fountain', 92.8, 77],
      ['date-cart', 106.7, 91],
      ['repair-bench', 147, 82],
      ['water-jars', 164.5, 58],
      ['prize-podium', 186.2, 119],
    ] as const;
    for (const [name, x, width] of roadsideProps) {
      const sprite = new Sprite(propTexture(art.fridayRoadsideAtlas, name));
      sprite.label = `friday:prop-${name}`;
      sprite.anchor.set(.5, .978);
      sprite.width = width;
      sprite.height = width * sprite.texture.height / sprite.texture.width;
      place(sprite, x, 2, width / 2);
    }
    for (const [x, height, phase] of [[8.3, 72, 0], [12.2, 61, 2], [18.7, 66, 1], [35, 60, 3], [168.5, 73, 6], [176.1, 63, 5]]) {
      const crowd = new CheeringCrowd(art.fridayCrowd, height, phase % 2 > 0);
      place(crowd.view, x, 0, height * 1.1, time => crowd.animate(time + phase));
      const width = height * 2.17;
      place(spectatorFence(art.fridayFence, width, height * .56, 'far'), x, -4, width / 2);
    }
    for (const [x, width] of [[2.4, 135], [15.6, 120], [166, 132], [175.3, 124], [187, 135]]) {
      add(this.roadsideForeground, spectatorFence(art.fridayFence, width, 32, 'near'),
        x, roadY(x) + ROAD_NEAR_EDGE + 35, width / 2);
    }
    const finish = track.finishX;
    place(finishArch(art.fridayFinishArch), finish, 1, 126);
    add(this.roadsideForeground, finishStripe(), finish, roadY(finish), 36);
  }

  update(left: number, right: number, time: number): void {
    for (const { view, x, reach, animate } of this.props) {
      view.visible = x + reach >= left && x - reach <= right;
      if (view.visible) animate?.(time);
    }
  }
}

function spectatorFence(texture: Texture, width: number, height: number, side: 'far' | 'near'): Sprite {
  const view = new Sprite(texture);
  view.label = `friday:fence-${side}`;
  view.anchor.set(.5, .94);
  view.width = width;
  view.height = height;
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
    text: 'پایان',
    style: { fontFamily: 'Ray, sans-serif', fontSize: 23, fontWeight: '800', fill: 0xffeac5 },
  });
  label.anchor.set(.5);
  label.y = -arch.height * (.982 - .226);
  root.addChild(arch, label);
  return root;
}

function finishStripe(): Graphics {
  const view = new Graphics();
  view.label = 'friday:finish-stripe';
  const rows = 8;
  const point = (row: number, column: number) => {
    const y = -ROAD_FAR_EDGE + 5 + row * (ROAD_FAR_EDGE + ROAD_NEAR_EDGE - 9) / rows;
    return [(column - 1) * (5 + row * .5) - y * .56, y];
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < 2; column++) {
      view.poly([...point(row, column), ...point(row, column + 1),
        ...point(row + 1, column + 1), ...point(row + 1, column)])
        .fill({ color: (row + column) % 2 === 0 ? 0xffeccb : 0x38281d, alpha: .84 });
    }
  }
  return view;
}

function pennants(width: number, seed: number): Graphics {
  const view = new Graphics();
  const left = -width / 2, right = width / 2;
  for (const x of [left, right]) view.rect(x - 1.5, -91, 3, 91).fill(0x835535);
  view.moveTo(left, -90).quadraticCurveTo(0, -61, right, -90).stroke({ color: 0x684a37, width: 1.3 });
  const count = Math.max(5, Math.round(width / 27));
  for (let i = 0; i < count; i++) {
    const t = (i + .5) / count;
    const x = left + width * t;
    const y = -90 + 58 * t * (1 - t);
    view.poly([x - 8, y - 1, x + 9, y + 1, x + 3, y + 15])
      .fill(FLAG_COLORS[(i + seed) % FLAG_COLORS.length]);
  }
  return view;
}
