import { Container, Sprite, Texture } from 'pixi.js';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { isLooseSurface, type RideWind, type TirePatch } from './RideFeedback';

const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;

/** Cache a few overlapping eddies as a single sprite, with the brightest
 * grains on the upper edge and a denser, ochre layer near the ground. */
export function createSoilTexture(puff: Texture) {
  if (puff === Texture.WHITE) return puff;
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return puff;
  const source = puff.source.resource as HTMLCanvasElement;
  for (const [x, y, w, h] of [
    [0, 17, 152, 74], [25, 0, 61, 77], [37, 19, 89, 68], [77, 11, 57, 55],
    [95, 29, 65, 53], [7, 28, 62, 46], [46, 42, 94, 54],
  ]) ctx.drawImage(source, x, y, w, h);
  const light = ctx.createLinearGradient(0, 0, 0, canvas.height);
  light.addColorStop(.31, '#ffffff');
  light.addColorStop(.66, '#ffcb99');
  light.addColorStop(1, '#cb8155');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return Texture.from(canvas);
}

/** A separate layer behind the bike. Fresh tire impressions stay fixed in
 * the road while a much lighter fraction of the displaced soil drifts away. */
export class TireWake {
  readonly container = new Container({ label: 'ride:wake' });
  private readonly marks;
  private readonly plumes;
  private previous?: TirePatch;
  private cooldown = 0;
  private nextMark = 0;
  private nextPuff = 0;

  constructor(small: boolean) {
    const sprite = (label: string) => {
      const s = new Sprite({ texture: Texture.WHITE, anchor: .5, label });
      s.visible = false;
      return this.container.addChild(s);
    };
    this.marks = Array.from({ length: small ? 14 : 32 }, () => ({
      s: sprite('wake:tread'), age: 0, dark: 0,
    }));
    this.plumes = Array.from({ length: small ? 12 : 24 }, () => ({
      s: sprite('wake:soil'), age: 0, life: 0, size: 0, opacity: 0, x: 0, y: 0, vx: 0, vy: 0,
    }));
  }

  setTexture(texture: Texture, soil: Texture) {
    for (const { s } of this.marks) s.texture = texture;
    for (const { s } of this.plumes) s.texture = soil;
  }

  reset() {
    this.previous = undefined;
    this.cooldown = 0;
    for (const { s } of this.plumes) s.visible = false;
    for (const { s } of this.marks) s.visible = false;
  }

  roll(dt: number, patch: TirePatch, velocity: number, slip: number, brake: boolean) {
    this.cooldown -= dt;
    if (!isLooseSurface(patch.surface)) {
      this.previous = undefined;
      return;
    }
    const speed = Math.abs(velocity);
    const sand = patch.surface === 'sand';
    const scrub = Math.min(1, Math.abs(slip) * .27 + (brake && speed > 1 ? .35 : 0));
    const prev = this.previous;
    if (!prev || prev.surface !== patch.surface || speed < .35) {
      this.previous = patch;
    } else {
      const dx = patch.x - prev.x, dy = patch.y - prev.y;
      const length = Math.hypot(dx, dy);
      if (length >= .22) {
        this.previous = patch;
        if (length < 1.15) {
          const mark = this.marks[this.nextMark++ % this.marks.length];
          mark.age = 0;
          mark.dark = (sand ? .41 : .3) + scrub * .35;
          const s = mark.s;
          s.alpha = mark.dark;
          s.visible = true;
          s.position.set((patch.x + prev.x) * .5 * ppm, -(patch.y + prev.y) * .5 * ppm + 1);
          s.rotation = Math.atan2(-dy, dx);
          s.tint = sand ? 0x8e4828 : 0x662e26;
          s.width = length * ppm * 2.45;
          s.height = 6 + scrub * 5;
        }
      }
    }
    const energy = Math.min(1, speed / 14 + scrub * .68);
    if (energy < .085 || this.cooldown > 0) return;
    this.puff(patch, Math.sign(velocity || 1), energy);
    this.cooldown = .032 + (1 - energy) * .046;
  }

  puff(patch: TirePatch, direction: number, energy: number) {
    if (!isLooseSurface(patch.surface)) return;
    const p = this.plumes[this.nextPuff++ % this.plumes.length];
    const sand = patch.surface === 'sand';
    const bright = this.nextPuff % 4 !== 0;
    p.age = 0;
    p.life = (sand ? .91 : .74) * (.8 + Math.random() * .28);
    p.x = patch.x;
    p.y = patch.y + .04;
    const kick = -direction * (.55 + energy * (1.45 + Math.random()));
    p.vx = kick * Math.cos(patch.slope);
    p.vy = kick * Math.sin(patch.slope) + (bright ? 1.75 : .46) + Math.random() * energy * 2.4;
    p.size = (.51 + .58 * energy) * (.84 + .35 * Math.random());
    p.opacity = Math.min(1, (sand ? .89 : .86) * (.45 + energy * .55));
    p.s.tint = sand ? (bright ? 0xfff0bc : 0xde8c41) : (bright ? 0xffdfad : 0xcc743f);
    p.s.rotation = -patch.slope + (Math.random() - .5) * .28;
    p.s.scale.x = direction < 0 ? -1 : 1;
    p.s.alpha = 0;
    p.s.visible = true;
  }

  update(dt: number, wind?: RideWind, track?: TrackDefinition) {
    for (const m of this.marks) {
      if (!m.s.visible) continue;
      m.age += dt;
      m.s.alpha = m.dark * Math.max(0, 1 - m.age / .88);
      m.s.visible = m.s.alpha > .01;
    }
    for (const p of this.plumes) {
      const s = p.s;
      if (!s.visible) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) { s.visible = false; continue; }
      p.vx += ((wind?.x ?? 0) - p.vx) * dt * 2.6;
      p.vy += ((wind?.lift ?? 0) * .42 - p.vy) * dt * 4.1;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (track) {
        const floor = sampleTrackHeight(track, p.x);
        if (floor - p.y > .18) { s.visible = false; continue; }
        p.y = Math.max(p.y, floor + .035);
      }
      s.position.set(p.x * ppm, -p.y * ppm);
      s.setSize((29 + 116 * Math.sqrt(t)) * p.size, (16 + 93 * Math.sqrt(t)) * p.size);
      s.alpha = p.opacity * Math.min(1, p.age / .075) * (1 - t) ** 1.19;
    }
  }
}
