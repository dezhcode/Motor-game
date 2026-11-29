import { Container, Graphics, MeshPlane, Sprite, type Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';

const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
const FLAG_COLORS = [0xd45f49, 0x3da49b, 0xebac45, 0x815172];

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
  private readonly props: { view: Container; x: number; reach: number; animate?: (time: number) => void }[] = [];

  constructor(art: GameArtwork, roadsideY: (x: number) => number) {
    this.root.label = 'friday:village';
    const place = (view: Container, x: number, heightOffset: number, reach: number, animate?: (time: number) => void) => {
      view.position.set(x * ppm, roadsideY(x) - heightOffset);
      this.root.addChild(view);
      this.props.push({ view, x: x * ppm, reach, animate });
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
    for (const [x, color] of [[31, 0xba573d], [44.3, 0x47877f], [52.8, 0xa65874], [57.5, 0xc38648]]) {
      place(marketStall(color), x, 2, 49);
    }
    for (const [x, height, phase] of [[8.3, 72, 0], [12.2, 61, 2], [18.7, 66, 1], [35, 60, 3], [168.5, 73, 6], [176.1, 63, 5]]) {
      const crowd = new CheeringCrowd(art.fridayCrowd, height, phase % 2 > 0);
      place(crowd.view, x, 0, height * 1.1, time => crowd.animate(time + phase));
      place(ropeBarrier(height * 2.14), x, -2, height * 1.1);
    }
  }

  update(left: number, right: number, time: number): void {
    for (const { view, x, reach, animate } of this.props) {
      view.visible = x + reach >= left && x - reach <= right;
      if (view.visible) animate?.(time);
    }
  }
}

function ropeBarrier(width: number): Graphics {
  const view = new Graphics();
  const left = -width / 2, right = width / 2;
  for (const x of [left, 0, right]) {
    view.roundRect(x - 1.5, -26, 3, 26, 1).fill(0x7b4b2c);
  }
  for (const x of [left, 0]) {
    view.moveTo(x, -22).quadraticCurveTo(x + width / 4, -15, x + width / 2, -22)
      .stroke({ color: 0xb65340, width: 2.5 });
    view.moveTo(x, -23).quadraticCurveTo(x + width / 4, -16, x + width / 2, -23)
      .stroke({ color: 0xffdfaf, width: 1 });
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

function marketStall(color: number): Graphics {
  const view = new Graphics();
  view.rect(-35, -57, 4, 56).rect(31, -57, 4, 56).fill(0x7f4b30);
  view.roundRect(-34, -33, 68, 32, 2).fill({ color: 0x704932, alpha: .85 });
  view.rect(-39, -29, 78, 5).fill(0xd6a267);
  for (let i = 0; i < 6; i++) {
    const x = -44 + i * 15;
    view.poly([x + 4, -62, x + 18, -62, x + 16, -49, x, -49]).fill(i % 2 ? 0xffdc9b : color);
    view.roundRect(x, -51, 15, 5, 2).fill(i % 2 ? 0xeabf83 : color);
  }
  view.rect(-31, -23, 38, 20).fill(color);
  for (const x of [-22, -3]) view.poly([x, -20, x + 6, -14, x, -8, x - 6, -14]).fill(0xffd384);
  for (const [x, h] of [[19, 9], [32, 12], [-48, 16]]) {
    const y = x < 0 ? -1 : -29;
    view.ellipse(x, y - h * .52, h * .4, h * .53).fill(0xb4643c).stroke({ color: 0x6f412c, width: 1 });
    view.roundRect(x - h * .24, y - h * 1.12, h * .48, 3, 1).fill(0xd99c65);
  }
  return view;
}
