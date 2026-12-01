import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { ObstacleBreak } from '../physics/PhysicsWorld';
import type { RoadSurface } from '../track/desertTrackData';
import { isLooseSurface, type RideWind, type TirePatch } from './RideFeedback';

type DustKind = 'dust' | 'grit' | 'exhaust' | 'wind';
type DebrisKind = ObstacleBreak['kind'];
type ParticleKind = DustKind | DebrisKind;

const PPM = PHYSICS_CONFIG.world.pixelsPerMeter;
const materials = {
  sand:   { cloud: 0xebbf84, grain: 0xb77942, cloudAlpha: .67, spray: 1.16, life: .54, pace: .085 },
  dirt:   { cloud: 0xc89262, grain: 0x855338, cloudAlpha: .53, spray: .9, life: .46, pace: .105 },
  cobble: { cloud: 0xd3c0a3, grain: 0x9b816a, cloudAlpha: .35, spray: .52, life: .31, pace: .21 },
  wood:   { cloud: 0xcfa77a, grain: 0x8c5a35, cloudAlpha: .25, spray: .55, life: .27, pace: .19 },
} satisfies Record<RoadSurface, { cloud: number; grain: number; cloudAlpha: number; spray: number; life: number; pace: number }>;

/** Bake a soft dust stamp once. Every puff in a race shares this texture. */
export function createDustPuffTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Texture.WHITE;
  for (const [x, y, radius, opacity] of [
    [30, 34, 24, .73], [20, 40, 16, .49], [44, 35, 18, .51], [34, 22, 16, .38], [15, 29, 11, .38],
  ]) {
    const fade = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fade.addColorStop(0, `rgba(255,255,255,${opacity})`);
    fade.addColorStop(.54, `rgba(255,255,255,${opacity * .67})`);
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  return Texture.from(canvas);
}

const debrisMaterials = {
  crate: { capacity: 20, colors: [0xb56b32, 0xdd9752, 0x885026], edge: 0xffcb84, shade: 0x61371f },
  barrel: { capacity: 14, colors: [0xdd6b39, 0x829ca3, 0xf5c43d], edge: 0xe5ebe1, shade: 0x472b26 },
  cone: { capacity: 12, colors: [0xf06f32, 0xf9be74, 0xfff4d6], edge: 0xffe6b1, shade: 0x8d3522 },
} satisfies Record<DebrisKind, { capacity: number; colors: number[]; edge: number; shade: number }>;

function createDebrisGraphic(kind: DebrisKind, index: number): Graphics {
  const { colors, edge, shade } = debrisMaterials[kind];
  const length = 3 + (index % 4) * 1.25;
  const height = 1.1 + (index % 3) * .7;
  const graphic = new Graphics();
  graphic.label = `debris:${kind}`;
  graphic.poly([-length, height, -length * .6, -height, length * .69, -height * .8, length, height * .25, 0, height * 1.1])
    .fill(colors[index % colors.length]).stroke({ color: shade, width: .8, join: 'round' });
  graphic.moveTo(-length * .45, -height * .63).lineTo(length * .64, -height * .44)
    .stroke({ color: edge, alpha: .8, width: .7 });
  return graphic;
}

interface DustParticle {
  graphic: Graphics | Sprite;
  kind: ParticleKind;
  worldX: number;
  worldY: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  baseScale: number;
  baseAlpha: number;
  gravityScale: number;
  spinSpeed: number;
}

export interface RollingDustParams {
  dt: number;
  rear: TirePatch;
  front: TirePatch;
  rearSlipMps: number;
  speedX: number;
  throttle: boolean;
  brake: boolean;
  leanInput: -1 | 0 | 1;
}

export class DustSystem {
  public readonly container = new Container({ label: 'ride:particles' });
  private readonly pool: DustParticle[] = [];
  private readonly debrisPools: Record<DebrisKind, DustParticle[]> = { crate: [], barrel: [], cone: [] };
  private spawnCooldown = 0;
  private skidCooldown = 0;
  private exhaustCooldown = 0;
  private windCooldown = 0;
  private throttleHeld = false;

  constructor(maxParticles = 64, obstacleDebris = true) {
    for (let i = 0; i < maxParticles; i++) {
      const kind = i % 8 === 1 ? 'exhaust' : i % 8 === 2 ? 'wind' : i % 3 === 0 ? 'grit' : 'dust';
      if (kind === 'grit') {
        const grit = new Graphics().poly([-2.2, 0, -.5, -1.6, 2.4, -.4, 1, 1.35], true).fill(0xffffff);
        this.addParticle(kind, grit);
      } else {
        const puff = new Sprite({ texture: Texture.WHITE, anchor: .5 });
        this.addParticle(kind, puff);
      }
    }
    if (obstacleDebris) {
      for (const kind of ['crate', 'barrel', 'cone'] as const) {
        for (let i = 0; i < debrisMaterials[kind].capacity; i++) {
          const particle = this.addParticle(kind, createDebrisGraphic(kind, i));
          particle.gravityScale = 1.35;
          this.debrisPools[kind].push(particle);
        }
      }
    }
  }

  private addParticle(kind: ParticleKind, graphic: Graphics | Sprite): DustParticle {
    graphic.label = kind === 'crate' || kind === 'barrel' || kind === 'cone' ? `debris:${kind}` : `particle:${kind}`;
    graphic.visible = false;
    this.container.addChild(graphic);
    const particle = { graphic, kind, worldX: 0, worldY: 0, vx: 0, vy: 0,
      age: 0, life: 1, baseScale: 1, baseAlpha: 1, gravityScale: 1, spinSpeed: 0 };
    this.pool.push(particle);
    return particle;
  }

  public setPuffTexture(texture: Texture): void {
    for (const { graphic } of this.pool) if (graphic instanceof Sprite) graphic.texture = texture;
  }

  private acquireSlot(kind: DustKind): DustParticle | undefined {
    return this.pool.find(particle => particle.kind === kind && !particle.graphic.visible);
  }

  private emitSpray(patch: TirePatch, movement: number, count: number, power: number, skid = false): void {
    if (!patch.surface) return;
    const profile = materials[patch.surface];
    const wood = patch.surface === 'wood';
    const direction = -Math.sign(movement || 1);
    const tangentX = Math.cos(patch.slope), tangentY = Math.sin(patch.slope);
    for (let n = 0; n < count; n++) {
      const grit = wood || n % 3 === 1;
      const slot = this.acquireSlot(grit ? 'grit' : 'dust');
      if (!slot) continue;
      const spread = (Math.random() - .5) * .17;
      slot.worldX = patch.x + spread * tangentX;
      slot.worldY = patch.y + .025 + spread * tangentY;
      const along = direction * (.55 + Math.random() * 1.55) * power * profile.spray * (grit ? 1.6 : 1);
      const up = (.32 + Math.random() * .85) * power * (grit ? 1.25 : 1) * (skid ? .62 : 1);
      slot.vx = along * tangentX - up * tangentY;
      slot.vy = along * tangentY + up * tangentX;
      slot.life = profile.life * (.79 + Math.random() * .34);
      slot.baseScale = grit ? .53 + Math.random() * .52 : .17 + power * .105 + Math.random() * .09;
      slot.baseAlpha = grit ? .72 : profile.cloudAlpha * Math.min(1.05, .6 + power * .32);
      slot.gravityScale = grit ? .64 : -.08;
      slot.spinSpeed = (Math.random() - .5) * (grit ? 10 : 1.4);
      slot.graphic.tint = grit ? profile.grain : profile.cloud;
      this.show(slot, grit ? Math.random() * Math.PI : -patch.slope);
    }
  }

  public emitLandingSplash(rear: TirePatch, front: TirePatch, speed: number, power: number, rough: boolean): void {
    for (const [patch, direction] of [[rear, speed], [front, -speed]] as const) {
      if (!patch.surface) continue;
      const count = isLooseSurface(patch.surface) ? (rough ? 5 : 2) : (rough ? 2 : 1);
      this.emitSpray(patch, direction, count, power);
    }
  }

  public emitObstacleBreak(hit: ObstacleBreak): void {
    this.emitSpray({ x: hit.x, y: hit.y - hit.height * .28, slope: 0, clearance: 0, surface: 'dirt' }, -hit.direction, 5, .9);
    const pool = this.debrisPools[hit.kind];
    const count = (hit.kind === 'crate' ? 8 : 5) + Math.round(hit.strength * 2);
    for (let i = 0; i < count; i++) {
      const particle = pool.find(candidate => !candidate.graphic.visible);
      if (!particle) break;
      particle.worldX = hit.x + (Math.random() - .5) * hit.width * .65;
      particle.worldY = hit.y + (Math.random() - .5) * hit.height * .65;
      particle.vx = hit.direction * (1.2 + 2.6 * hit.strength) + (Math.random() - .5) * 5;
      particle.vy = 1.65 + Math.random() * 3 + hit.strength * 1.3;
      particle.age = 0;
      particle.life = .39 + Math.random() * .23;
      particle.baseScale = .8 + Math.random() * .5;
      particle.spinSpeed = (i % 2 === 0 ? -1 : 1) * (8 + Math.random() * 13);
      particle.graphic.rotation = -hit.angle + Math.random() * Math.PI;
      particle.graphic.visible = true;
    }
  }

  public updateExhaust(dt: number, x: number, y: number, angle: number, speed: number,
    throttle: boolean, uphillLoad: number, shifted = false): void {
    this.exhaustCooldown -= dt;
    const opened = throttle && !this.throttleHeld;
    this.throttleHeld = throttle;
    if (!throttle || this.exhaustCooldown > 0 || (!opened && !shifted && uphillLoad < .18)) return;
    this.exhaustCooldown = opened ? .29 : .51;
    const slot = this.acquireSlot('exhaust');
    if (!slot) return;
    slot.worldX = x;
    slot.worldY = y;
    const push = 1.9 + uphillLoad * 1.4;
    slot.vx = speed * .42 - Math.cos(angle) * push;
    slot.vy = .45 - Math.sin(angle) * push;
    slot.life = .39 + uphillLoad * .12;
    slot.baseScale = .13 + uphillLoad * .04;
    slot.baseAlpha = .52;
    slot.gravityScale = -.13;
    slot.spinSpeed = .3;
    slot.graphic.tint = 0xb9a999;
    this.show(slot, -angle);
  }

  public emitWindDrift(dt: number, patch: TirePatch, wind: RideWind): void {
    this.windCooldown -= dt;
    if (!isLooseSurface(patch.surface) || wind.gust < .53 || this.windCooldown > 0) return;
    this.windCooldown = .24 / wind.gust;
    const slot = this.acquireSlot('wind');
    if (!slot) return;
    slot.worldX = patch.x + (Math.random() - .22) * 1.15;
    slot.worldY = patch.y + .045 + Math.random() * .06;
    slot.vx = wind.x * .58;
    slot.vy = wind.lift * .26;
    slot.life = .66 + Math.random() * .12;
    slot.baseScale = .31;
    slot.baseAlpha = .37 * wind.gust;
    slot.gravityScale = 0;
    slot.spinSpeed = 0;
    slot.graphic.tint = 0xe7be85;
    this.show(slot, -.07 - patch.slope);
  }

  public maybeEmitRollingDust({ dt, rear, front, rearSlipMps, speedX, throttle, brake, leanInput }: RollingDustParams): void {
    this.spawnCooldown -= dt;
    this.skidCooldown -= dt;
    const speed = Math.abs(speedX);
    if (this.skidCooldown <= 0 && speed > 1.8 && ((brake && Math.abs(rearSlipMps) > .35) || leanInput !== 0)) {
      if (isLooseSurface(rear.surface)) this.emitSpray(rear, speedX, 2, 1 + Math.min(.38, Math.abs(rearSlipMps) * .16), true);
      if (brake && isLooseSurface(front.surface)) this.emitSpray(front, speedX, 1, .84, true);
      this.skidCooldown = .055;
    }
    if (this.spawnCooldown > 0) return;
    const patch = rear.surface ? rear : front;
    if (!patch.surface) return;
    if (patch === rear && isLooseSurface(rear.surface) && throttle && rearSlipMps > .22) {
      const slip = Math.min(3, rearSlipMps);
      this.emitSpray(rear, speedX, slip > .9 ? 4 : 2, .95 + slip * .27);
      this.spawnCooldown = .061;
    } else if (speed > 1.35) {
      this.emitSpray(patch, speedX, 1, .68 + Math.min(.31, speed * .023));
      this.spawnCooldown = materials[patch.surface].pace;
    }
  }

  private show(particle: DustParticle, rotation: number): void {
    particle.age = 0;
    particle.graphic.position.set(particle.worldX * PPM, -particle.worldY * PPM);
    particle.graphic.rotation = rotation;
    particle.graphic.alpha = .05;
    particle.graphic.visible = true;
  }

  public update(dt: number, wind?: RideWind): void {
    for (const p of this.pool) {
      if (!p.graphic.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.graphic.visible = false;
        continue;
      }
      const soft = p.graphic instanceof Sprite;
      if (soft && wind) {
        p.vx += (wind.x * (p.kind === 'exhaust' ? .64 : .93) - p.vx) * dt * 1.35;
        p.vy += wind.lift * dt * .38;
      }
      p.worldX += p.vx * dt;
      p.worldY += p.vy * dt;
      p.vy -= 7.8 * p.gravityScale * dt;

      const t = p.age / p.life;
      p.graphic.position.set(p.worldX * PPM, -p.worldY * PPM);
      p.graphic.rotation += p.spinSpeed * dt;
      const scale = p.baseScale * (soft ? .81 + t * 1.22 : 1 - t * .34);
      p.graphic.scale.set(scale, scale * (p.kind === 'wind' ? .36 : soft ? .79 : 1));
      p.graphic.alpha = p.baseAlpha * (soft ? Math.min(1, p.age / .073) * (1 - t) ** 1.35 : Math.min(1, (1 - t) * 2.4));
    }
  }

  public reset(): void {
    this.spawnCooldown = this.skidCooldown = this.exhaustCooldown = this.windCooldown = 0;
    this.throttleHeld = false;
    for (const p of this.pool) p.graphic.visible = false;
  }
}
