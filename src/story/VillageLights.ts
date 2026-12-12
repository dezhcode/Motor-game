import { CanvasSource, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { GraphicsQuality } from '../config/renderBudget';
import { sampleTrackHeight } from '../track/desertTrackData';
import { farShoulderOffset } from '../track/roadDepth';
import { lanternLight } from '../track/routePlan';
import { WINDCATCHER_TRACK } from './windcatcherTrack';

const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
const spans = [[859, 867], [869, 877.5], [880, 888], [891, 899.5]] as const;
const ground = (x: number) => -sampleTrackHeight(WINDCATCHER_TRACK, x) * ppm + farShoulderOffset(x * ppm);

function lightTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, '#fffad8');
  light.addColorStop(.19, '#ffec9dbb');
  light.addColorStop(.53, '#ff9b2880');
  light.addColorStop(1, '#ff791000');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  return new Texture({ source: new CanvasSource({ resource: canvas, transparent: true }) });
}

function garland(lantern: Texture, halo: Texture, from: number, to: number) {
  const group = new Container({ label: 'windcatcher:lanterns' });
  const wire = new Graphics();
  const a = ground(from), b = ground(to);
  const height = 125;
  const left = from * ppm, right = to * ppm;
  for (const [x, base] of [[left, a], [right, b]]) {
    wire.rect(x - 2, base - height - 5, 4, height + 9).fill(0x6b4334)
      .rect(x, base - height, 1.2, height).fill(0xd58a54)
      .circle(x, base - height - 5, 3.5).fill(0xe8ad56);
  }
  wire.moveTo(left, a - height).quadraticCurveTo((left + right) / 2, (a + b) / 2 - height + 33, right, b - height)
    .stroke({ color: 0x5e3331, width: 1.65 });
  group.addChild(wire);
  const lights = Array.from({ length: 7 }, (_, i) => {
    const t = (i + .5) / 7;
    const lamp = new Sprite(lantern);
    lamp.anchor.set(.5, 0);
    lamp.position.set(left + t * (right - left), a + (b - a) * t - height + 66 * t * (1 - t));
    lamp.scale.set(i % 2 ? .21 : .24);
    const glow = new Sprite(halo);
    glow.anchor.set(.5);
    glow.scale.set(.44);
    glow.blendMode = 'add';
    group.addChild(lamp);
    return { lamp, glow, x: lamp.x / ppm };
  });
  // Draw all of the brasswork before switching to the additive light pass.
  for (const { glow } of lights) group.addChild(glow);
  return { group, lights, left, right };
}

export class VillageLights {
  readonly root = new Container({ label: 'windcatcher:evening' });
  private readonly texture = lightTexture();
  private readonly lantern: Texture;
  private readonly rows: ReturnType<typeof garland>[];

  constructor(gate: Texture) {
    // Carry the hand-painted centre lantern from the gate through the street.
    this.lantern = new Texture({ source: gate.source, frame: new Rectangle(331, 159, 62, 118) });
    this.rows = spans.map(([a, b]) => garland(this.lantern, this.texture, a, b));
    for (const row of this.rows) this.root.addChild(row.group);
  }

  update(cam: CameraTransform, left: number, right: number, time: number, quality: GraphicsQuality, reduced: boolean) {
    this.root.visible = right >= this.rows[0].left && left <= this.rows[this.rows.length - 1].right;
    if (!this.root.visible) return;
    const sway = !reduced && quality !== 'low';
    for (const row of this.rows) {
      row.group.visible = row.right >= left && row.left <= right;
      if (!row.group.visible) continue;
      for (const { x, lamp, glow } of row.lights) {
        const intensity = reduced ? 1 : lanternLight(x - cam.worldX);
        lamp.rotation = sway ? .128 * Math.sin(time * 2.65 - x * .42) : 0;
        glow.visible = quality !== 'low' && intensity > 0;
        const light = 78 + Math.round(177 * intensity);
        lamp.tint = light * 0x010101;
        if (glow.visible) {
          const drop = 69 * lamp.scale.y;
          glow.position.set(lamp.x - drop * Math.sin(lamp.rotation), lamp.y + drop * Math.cos(lamp.rotation));
          glow.alpha = .47 * intensity;
        }
      }
    }
  }

  dispose() {
    this.lantern.destroy(false);
    this.texture.destroy(true);
  }
}
