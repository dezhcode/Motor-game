import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { CameraTransform } from '../camera/FollowCamera';
import type { GameArtwork } from '../artwork/GameArtwork';
import type { GraphicsQuality } from '../config/renderBudget';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';

const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
const wrap = (n: number, d: number) => n - d * Math.floor(n / d);

// A strip of wing poses and a soft glint share one small texture source.
function detailSheet() {
  const sheet = document.createElement('canvas');
  sheet.width = 64 * 17;
  sheet.height = 56;
  const ctx = sheet.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    const lift = Math.sin(i * Math.PI / 8) * 7;
    ctx.setTransform(2, 0, 0, 2, i * 64, 0);
    ctx.fillStyle = '#512f3b';
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.quadraticCurveTo(9, 10 + lift * .5, 2, 13 + lift);
    ctx.quadraticCurveTo(11, 7 + lift * .6, 16, 13);
    ctx.quadraticCurveTo(22, 7 + lift * .6, 30, 12 + lift);
    ctx.quadraticCurveTo(22, 10 + lift * .5, 16, 16);
    ctx.fill();
  }
  ctx.setTransform(2, 0, 0, 2, 1024, 0);
  const glow = ctx.createRadialGradient(16, 14, 0, 16, 14, 13);
  glow.addColorStop(0, '#fffeda');
  glow.addColorStop(.36, '#fff5a68c');
  glow.addColorStop(1, '#ffdc8200');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 28);
  const source = new CanvasSource({ resource: sheet, transparent: true });
  return Array.from({ length: 17 }, (_, i) =>
    new Texture({ source, frame: new Rectangle(64 * i, 0, 64, 56) }));
}

export class RoadsideMotion {
  readonly birds = new Container({ label: 'valley:swifts' });
  readonly near = new Container({ label: 'foreground:brush' });
  private readonly sheet = detailSheet();
  private readonly flock: Sprite[] = [];
  private readonly motes: Sprite[] = [];
  private readonly shrubs: Container[] = [];
  private liftTime?: number;

  constructor(private readonly track: TrackDefinition, art: GameArtwork) {
    for (let i = 0; i < 7; i++) {
      const bird = new Sprite(this.sheet[0]);
      bird.anchor.set(.5);
      this.birds.addChild(bird);
      this.flock.push(bird);
    }
    // Recycle clusters at the bottom edge; never allocate one sprite per meter.
    const keys = ['sageBush', 'granite', 'dryGrass', 'leafBush', 'layeredRock'] as const;
    const shades = [0x76435b, 0x704a60, 0xb67150, 0x6c424e, 0x865258];
    for (let i = 0; i < 5; i++) {
      const cluster = new Container();
      for (let j = 0; j < 5; j++) {
        const k = (j * 3 + i) % 5;
        const item = new Sprite({ texture: art[keys[k]], tint: shades[k] });
        item.anchor.set(.5, 1);
        item.x = j * 32 - 64 + (j * i * 11 % 23);
        item.height = 31 + (i * 19 + j * 11) % 42;
        item.width = item.height * item.texture.width / item.texture.height;
        cluster.addChild(item);
      }
      this.shrubs.push(cluster);
      this.near.addChild(cluster);
    }
    for (let i = 0; i < 54; i++) {
      const mote = new Sprite(this.sheet[16]);
      mote.anchor.set(.5);
      this.motes.push(mote);
      this.near.addChild(mote);
    }
  }

  update(cam: CameraTransform, time: number, quality: GraphicsQuality, reduced: boolean, riderX = cam.worldX, lower = false) {
    const details = quality !== 'low' && !reduced;
    this.near.visible = details;
    this.birds.visible = false;
    if (!details) return;
    const { viewportWidth: w, viewportHeight: h, worldX, worldY, scale } = cam;
    const unit = h / 390;
    const spacing = Math.max(13, w / (65 * unit));
    const first = Math.floor(worldX / spacing) - 2;
    for (let i = 0; i < this.shrubs.length; i++) {
      const n = first + i;
      const group = this.shrubs[wrap(n, this.shrubs.length)];
      const x = n * spacing + (wrap(n * 7, 11) - 5) * .43;
      const screenX = w * .5 + (x - worldX) * ppm * scale * 1.19;
      group.visible = screenX > -155 * unit && screenX < w + 155 * unit;
      if (!group.visible) continue;
      const ground = h * .5 + (worldY - sampleTrackHeight(this.track, x)) * ppm * scale;
      const size = unit * (.91 + wrap(n * 23, 35) * .01);
      group.scale.set(size);
      group.position.set(screenX, Math.max(h + size * 26, ground + size * 116));
    }
    const count = quality === 'high' ? 54 : 26;
    for (let i = 0; i < this.motes.length; i++) {
      const mote = this.motes[i];
      mote.visible = i < count;
      if (!mote.visible) continue;
      const depth = .14 + .75 * wrap(i * .618, 1);
      const x = wrap(i * .379 * w - unit * (worldX * 24 * depth + time * 13), w + 16) - 8;
      const y = h * (.19 + .62 * wrap(i * .729, 1)) + unit * 8 * Math.sin(i + time * 1.4);
      mote.position.set(x, y);
      mote.scale.set(unit * (2 + 4.2 * depth) / 56);
      mote.alpha = .33 + .23 * Math.sin(i * 2.7 + time * 2.5);
    }

    // A single flock lifts as the rider approaches the story jump. Use local
    // simulation time, not a fixed race second, so slow riders see it too.
    const zone = this.track.jumpZones?.[0];
    if (!zone || (!this.track.bypass && !this.track.cobbleRanges) || (lower && !this.track.bridgeRavine)) return;
    const dx = worldX - zone.takeoffX;
    if (dx < -11 || dx > 40) { this.liftTime = undefined; return; }
    if (riderX < zone.takeoffX - 11) return;
    this.liftTime ??= time;
    if (time - this.liftTime > 4) return;
    this.birds.visible = true;
    for (let i = 0; i < this.flock.length; i++) {
      const bird = this.flock[i];
      const t = time - this.liftTime - i * .085;
      bird.visible = t >= 0 && t < 3.35;
      if (!bird.visible) continue;
      bird.texture = this.sheet[Math.floor((time * 5.4 + i * .17) * 16) % 16];
      bird.alpha = .86 * Math.min(1, t * 4, (3.35 - t) * 1.55);
      bird.scale.set(unit * (.22 + .066 * Math.sin(i * 5)));
      bird.rotation = -.15 + .08 * Math.sin(time * 3 + i);
      bird.position.set(w * .51 + unit * (-dx * 9.7 + Math.sin(i * 14) * 47 + t * (78 - 3 * i)),
        unit * (237 - 99 * t * (1 + i * .035) + Math.sin(t * 8 + i) * 4 + i * 3));
    }
  }

  dispose() {
    const source = this.sheet[0].source;
    for (const frame of this.sheet) frame.destroy();
    source.destroy();
  }
}
