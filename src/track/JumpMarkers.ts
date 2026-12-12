import { CanvasSource, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { landingFlags } from '../camera/jumpView';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { TrackDefinition } from './desertTrackData';

const PPM = PHYSICS_CONFIG.world.pixelsPerMeter;
const FRAMES = 16, WIDTH = 112, HEIGHT = 66;
const cloth = ['#bc442c', '#026769'];
const edge = ['#ffdd79', '#69f9d3'];

/** One small sheet for the travelling wave of both colours. */
function makeFlags() {
  const sheet = document.createElement('canvas');
  sheet.width = FRAMES * WIDTH;
  sheet.height = HEIGHT * 2;
  const g = sheet.getContext('2d')!;
  for (let row = 0; row < 2; row++) for (let f = 0; f < FRAMES; f++) {
    g.setTransform(2, 0, 0, 2, WIDTH * f, HEIGHT * row);
    const height = (x: number) => 4 + .14 * x + x * .078 * Math.sin(f * 2 * Math.PI / FRAMES - x / 6);
    g.beginPath();
    for (let x = 0; x <= 46; x++) g.lineTo(52 - x, height(x));
    g.strokeStyle = edge[row];
    g.lineWidth = 2.4;
    g.stroke();
    g.lineTo(16, height(36) + 8);
    for (let x = 46; x >= 0; x--) g.lineTo(52 - x, height(x) + 15);
    g.closePath();
    g.fillStyle = cloth[row];
    g.fill();
    g.save();
    g.translate(38, height(14) + 7.5);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#fff2b5';
    g.fillRect(-4, -4, 8, 8);
    g.fillStyle = cloth[row];
    g.fillRect(-1.55, -1.55, 3.1, 3.1);
    g.restore();
  }
  const source = new CanvasSource({ resource: sheet, transparent: true });
  return [0, 1].map(row => Array.from({ length: FRAMES }, (_, col) => new Texture({
    source, frame: new Rectangle(col * WIDTH, row * HEIGHT, WIDTH, HEIGHT),
  })));
}

export class JumpMarkers {
  private frames?: Texture[][];
  private readonly flags: { view: Container; fabric: Sprite; color: number }[] = [];
  readonly root = new Container({ label: 'road:jump-markers' });

  constructor(track: TrackDefinition, baseY: (x: number) => number) {
    if (!track.jumpZones?.length) return;
    this.frames = makeFlags();
    for (const zone of track.jumpZones) {
      const positions = [zone.takeoffX - 1.25, ...landingFlags(zone)];
      positions.forEach((x, index) => {
        const color = index === 0 ? 0 : 1;
        const view = new Container({ label: color ? 'road:landing' : 'road:takeoff' });
        view.position.set(x * PPM, baseY(x));
        const pole = new Graphics()
          .rect(-3, -77, 6, 83).fill(0x5b2f34)
          .rect(1, -77, 1.4, 78).fill(0xfcc667)
          .circle(0, -77, 4.3).fill(0x70383a)
          .circle(.7, -77.3, 2.5).fill(0xffca66);
        for (let i = 0; i < 4; i++) {
          pole.rect(-3.4, -55 + 6 * i, 6.8, 5).fill(i % 2 ? 0x245a63 : 0xf7cc7d);
        }
        const fabric = new Sprite(this.frames![color][0]);
        fabric.scale.set(.5);
        fabric.position.set(-53, -77);
        view.addChild(pole, fabric);
        this.flags.push({ view, color, fabric });
        this.root.addChild(view);
      });
    }
  }

  update(left: number, right: number, time: number) {
    if (!this.frames) return;
    for (const { view, color, fabric } of this.flags) {
      view.visible = view.x >= left && view.x <= right;
      if (view.visible) fabric.texture = this.frames[color][Math.floor(time * 32 + view.x * .07) % FRAMES];
    }
  }

  dispose() {
    if (!this.frames) return;
    const source = this.frames[0][0].source;
    for (const row of this.frames) for (const frame of row) frame.destroy();
    source.destroy();
  }
}
