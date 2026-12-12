import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { TireWake } from './TireWake';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { ObstacleBreak } from '../physics/PhysicsWorld';
import { sampleTrackHeight, type RoadSurface, type TrackDefinition } from '../track/desertTrackData';
import { isLooseSurface, type RideWind, type TirePatch } from './RideFeedback';

type DustKind = 'dust' | 'grit' | 'exhaust' | 'wind';
type DebrisKind = ObstacleBreak['kind'];
type ParticleKind = DustKind | DebrisKind;

const PPM = PHYSICS_CONFIG.world.pixelsPerMeter;
const materials = {
  sand:   { cloud: 0xe8b587, grain: 0xa06e44, cloudAlpha: .58, spray: 1.12, life: .84, pace: .074 },
  dirt:   { cloud: 0xbe8d67, grain: 0x875734, cloudAlpha: .48, spray: .94, life: .72, pace: .085 },
  cobble: { cloud: 0xd3c0a3, grain: 0x9b816a, cloudAlpha: .35, spray: .52, life: .31, pace: .21 },
  wood:   { cloud: 0xcfa77a, grain: 0x8c5a35, cloudAlpha: .25, spray: .55, life: .27, pace: .19 },
} satisfies Record<RoadSurface, { cloud: number; grain: number; cloudAlpha: number; spray: number; life: number; pace: number }>;

function dustNoise(x: number, y: number, period: number): number {
  const sample = (column: number, row: number) => {
    const value = Math.sin(column * 27.21 + row * 41.13) * 43758.5453;
    return value - Math.floor(value);
  };
  const column = Math.floor(x / period), row = Math.floor(y / period);
  const dx = x / period - column, dy = y / period - row;
  const u = dx * dx * (3 - 2 * dx), v = dy * dy * (3 - 2 * dy);
  const top = sample(column, row) * (1 - u) + sample(column + 1, row) * u;
  const bottom = sample(column, row + 1) * (1 - u) + sample(column + 1, row + 1) * u;
  return top * (1 - v) + bottom * v;
}

/** Bake an irregular veil once and reuse it for dust, wind and exhaust. */
export function createDustPuffTexture(): Texture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Texture.WHITE;
  const pixels = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const column = (x - 48) / 46, row = (y - 47) / 42;
      const coarse = dustNoise(x, y, 17), fine = dustNoise(x, y, 7);
      const silhouette = Math.hypot(column + (coarse - .5) * .33, row + (fine - .5) * .21);
      const edge = Math.max(0, 1 - silhouette ** 1.45);
      const density = edge * edge * (.24 + coarse * .72 + fine * .25);
      const index = (y * size + x) * 4;
      pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 255;
      pixels.data[index + 3] = Math.round(255 * density);
    }
  }
  ctx.putImageData(pixels, 0, 0);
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
  risingOverTire: boolean;
  turbulence: number;
  bounced: boolean;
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
  poweredMotorcycle?: boolean;
}

export class DustSystem {
  public readonly container = new Container({ label: 'ride:particles' });
  public readonly wake: TireWake;
  private readonly pool: DustParticle[] = [];
  private readonly debrisPools: Record<DebrisKind, DustParticle[]> = { crate: [], barrel: [], cone: [] };
  private rearCooldown = 0;
  private frontCooldown = 0;
  private skidCooldown = 0;
  private exhaustCooldown = 0;
  private windCooldown = 0;
  private throttleHeld = false;

  constructor(maxParticles = 64, obstacleDebris = true) {
    this.wake = new TireWake(maxParticles < 64);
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
      age: 0, life: 1, baseScale: 1, baseAlpha: 1, gravityScale: 1, spinSpeed: 0, risingOverTire: false, turbulence: 0, bounced: false };
    this.pool.push(particle);
    return particle;
  }

  public setPuffTexture(texture: Texture, soil = texture): void {
    this.wake.setTexture(texture, soil);
    for (const { graphic } of this.pool) if (graphic instanceof Sprite) graphic.texture = texture;
  }

  private acquireSlot(kind: DustKind): DustParticle | undefined {
    return this.pool.find(particle => particle.kind === kind && !particle.graphic.visible);
  }

  private emitSpray(patch: TirePatch, movement: number, count: number, power: number, skid = false, rollingSpeed = 0): void {
    if (!patch.surface) return;
    const profile = materials[patch.surface];
    const wood = patch.surface === 'wood';
    const loose = isLooseSurface(patch.surface);
    const rollingSoil = loose && rollingSpeed > 0;
    const direction = -Math.sign(movement || 1);
    const tangentX = Math.cos(patch.slope), tangentY = Math.sin(patch.slope);
    for (let n = 0; n < count; n++) {
      const grit = wood || n % 3 === 1;
      const slot = this.acquireSlot(grit ? 'grit' : 'dust');
      if (!slot) continue;
      const spread = (Math.random() - .5) * (rollingSoil ? .31 : .17);
      const clearance = .015 + Math.random() * (rollingSoil ? .065 : .018);
      slot.worldX = patch.x + spread * tangentX - clearance * tangentY;
      slot.worldY = patch.y + clearance * tangentX + spread * tangentY;
      // A portion of each contact burst is lifted by the turning tire.
      // It carries some of the wheel's forward motion, then peels away into the wake.
      const rising = rollingSoil && n % 3 !== 2;
      slot.risingOverTire = rising;
      slot.bounced = false;
      const speedSpray = rollingSoil ? Math.min(1.9, rollingSpeed * .22) : 0;
      const along = direction * ((.7 + Math.random() * 1.65) * power * profile.spray + speedSpray) * (grit ? 1.32 : 1);
      const rise = .32 + Math.random() * .8;
      const up = rise * power * (grit ? 1.65 : .87) * (skid ? .72 : 1) + (rollingSoil && grit ? .58 : 0);
      const carried = rising ? movement * (grit ? .62 : .56) : movement * .11;
      const washUp = rising ? .51 + Math.random() * .48 + Math.min(.95, rollingSpeed * .086) : 0;
      const tangential = (rising ? along * .14 : along) + carried;
      slot.vx = tangential * tangentX - (up + washUp) * tangentY;
      const vertical = tangential * tangentY + (up + washUp) * tangentX;
      // Stones are heavier than the visible haze and settle below the rider.
      slot.vy = rising && grit ? Math.min(3.35, vertical) : vertical;
      slot.life = rollingSoil
        ? profile.life * (.71 + Math.random() * .52)
        : Math.min(.68, profile.life) * (.79 + Math.random() * .30);
      slot.baseScale = grit
        ? (rollingSoil ? .55 : .48) + Math.random() * .62
        : (loose ? .16 + power * .10 : .105 + power * .069) + Math.random() * .16;
      slot.baseAlpha = grit ? .68 + .24 * Math.random()
        : profile.cloudAlpha * Math.min(1, .51 + power * .29) * (.56 + Math.random() * .43);
      slot.gravityScale = grit ? 1.33 : rising ? .16 : .025;
      slot.spinSpeed = (Math.random() - .5) * (grit ? 7 : 1.2);
      slot.turbulence = Math.random() * Math.PI * 2;
      slot.graphic.tint = grit ? (loose && Math.random() < .39 ? 0xe9ac5b : profile.grain)
        : loose && rising ? (patch.surface === 'sand' ? 0xffda8b : 0xeaa565) : profile.cloud;
      this.show(slot, grit ? Math.random() * Math.PI : -patch.slope + (Math.random() - .5) * 1.7);
    }
  }

  public emitLandingSplash(rear: TirePatch, front: TirePatch, speed: number, power: number, rough: boolean): void {
    for (const [patch, direction] of [[rear, speed], [front, -speed]] as const) {
      if (!patch.surface) continue;
      const count = isLooseSurface(patch.surface) ? (rough ? 5 : 2) : (rough ? 2 : 1);
      this.emitSpray(patch, direction, count, power);
      this.wake.puff(patch, Math.sign(direction || 1), Math.min(1.35, power));
      if (rough) this.wake.puff(patch, -Math.sign(direction || 1), .91);
    }
  }

  public emitCrashDust(patch: TirePatch, speed: number): void {
    if (!patch.surface) return;
    this.emitSpray(patch, speed, 12, 1.95);
    this.emitSpray(patch, -speed, 6, 1.32);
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
    slot.risingOverTire = false;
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
    slot.risingOverTire = false;
    slot.graphic.tint = 0xe7be85;
    this.show(slot, -.07 - patch.slope);
  }

  public maybeEmitRollingDust({ dt, rear, front, rearSlipMps, speedX, throttle, brake, leanInput, poweredMotorcycle }: RollingDustParams): void {
    this.wake.roll(dt, rear, speedX, throttle || brake ? rearSlipMps : 0, brake);
    this.rearCooldown -= dt;
    this.frontCooldown -= dt;
    this.skidCooldown -= dt;
    const speed = Math.abs(speedX);
    const fast = speed > 7.5;
    if (this.skidCooldown <= 0 && speed > 1.8 && ((brake && Math.abs(rearSlipMps) > .35) || leanInput !== 0)) {
      if (isLooseSurface(rear.surface)) this.emitSpray(rear, speedX, 2, 1 + Math.min(.38, Math.abs(rearSlipMps) * .16), true, speed);
      if (brake && isLooseSurface(front.surface)) this.emitSpray(front, speedX, 2, .88, true, speed);
      this.skidCooldown = .065;
    }

    if (rear.surface && this.rearCooldown <= 0) {
      const loose = isLooseSurface(rear.surface);
      const spin = throttle && loose ? Math.min(4.5, Math.max(0, rearSlipMps)) : 0;
      const poweredSpray = poweredMotorcycle && loose && throttle && !brake;
      const forward = speed > (poweredSpray ? .4 : 1.15);
      if (spin > (poweredSpray ? .13 : .30) || forward) {
        const power = .60 + Math.min(.33, speed * .038) +
          (loose && throttle ? .24 + spin * .23 : 0) + (poweredSpray ? .50 : 0);
        const pace = materials[rear.surface].pace;
        const count = loose ? (spin > 1.7 ? 7 : throttle && !fast ? 5 : 3) : 1;
        this.emitSpray(rear, speedX, count + (poweredSpray ? 2 : 0), power, false, Math.max(speed, spin));
        this.rearCooldown = poweredSpray ? .050 : spin > 1.7 ? .048 : pace * (loose && fast ? .59 : 1);
      }
    }

    if (front.surface && this.frontCooldown <= 0 && speed > 1.15) {
      const loose = isLooseSurface(front.surface);
      // The unpowered front tire throws a low spray based on forward travel.
      const power = .58 + Math.min(.38, speed * .043);
      this.emitSpray(front, speedX, loose ? (speed > 5 && !fast ? 4 : 3) : 1, power, false, speed);
      this.frontCooldown = loose ? (fast ? .072 : .096) : materials[front.surface].pace * 1.5;
    }
  }

  private show(particle: DustParticle, rotation: number): void {
    particle.age = 0;
    particle.graphic.position.set(particle.worldX * PPM, -particle.worldY * PPM);
    particle.graphic.rotation = rotation;
    particle.graphic.alpha = .05;
    particle.graphic.visible = true;
  }

  public update(dt: number, wind?: RideWind, track?: TrackDefinition): void {
    this.wake.update(dt, wind, track);
    for (const p of this.pool) {
      if (!p.graphic.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.graphic.visible = false;
        continue;
      }
      const soft = p.graphic instanceof Sprite;
      if (soft && wind) {
        const drag = p.risingOverTire ? .63 + 3.7 * Math.min(1, p.age * 2.4) : 1.35;
        p.vx += (wind.x * (p.kind === 'exhaust' ? .64 : .93) - p.vx) * dt * drag;
        const eddy = p.kind === 'dust' ? .57 * Math.sin(p.turbulence + p.age * 7.1) : 0;
        p.vy += (wind.lift * .38 + eddy) * dt;
      }
      if (p.kind === 'dust') p.vy *= Math.exp(-2.15 * dt);
      p.worldX += p.vx * dt;
      p.worldY += p.vy * dt;
      p.vy -= 7.8 * p.gravityScale * dt;
      if (track && (p.kind === 'grit' || p.kind === 'dust')) {
        const floor = sampleTrackHeight(track, p.worldX);
        if (p.worldY < floor) {
          if (p.kind === 'grit' && !p.bounced && p.vy < -1 && floor - p.worldY < .18) {
            p.worldY = floor + .01;
            p.bounced = true;
            p.vy *= -.29;
            p.vx *= .61;
            p.spinSpeed *= -.55;
          } else {
            p.graphic.visible = false;
            continue;
          }
        }
      }

      const t = p.age / p.life;
      p.graphic.position.set(p.worldX * PPM, -p.worldY * PPM);
      p.graphic.rotation += p.spinSpeed * dt;
      const scale = p.baseScale * (soft ? .63 + Math.sqrt(t) * 1.42 : 1 - t * .28);
      const spread = p.kind === 'wind' ? .36 : soft ? .79 - .21 * t : 1;
      p.graphic.scale.set(scale, scale * spread);
      p.graphic.alpha = p.baseAlpha * (soft
        ? Math.min(1, p.age / .085) * (1 - t) ** 1.48
        : Math.min(1, (1 - t) * 2.4));
    }
  }

  public reset(): void {
    this.wake.reset();
    this.rearCooldown = this.frontCooldown = this.skidCooldown = this.exhaustCooldown = this.windCooldown = 0;
    this.throttleHeld = false;
    for (const p of this.pool) p.graphic.visible = false;
  }
}
