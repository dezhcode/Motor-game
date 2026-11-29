import { Container, Graphics } from 'pixi.js';
import { DESERT_PALETTE } from '../config/palette';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { ObstacleBreak } from '../physics/PhysicsWorld';

type DustKind = 'dust' | 'billow' | 'clod' | 'exhaust';
type DebrisKind = ObstacleBreak['kind'];
type ParticleKind = DustKind | DebrisKind;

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
  graphic: Graphics;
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
  rearOnSand: boolean;
  frontOnSand: boolean;
  rearSlipMps: number;
  looseSand?: boolean;
  rearX: number;
  rearY: number;
  frontX: number;
  frontY: number;
  speedX: number;
  throttle: boolean;
  brake: boolean;
  leanInput: -1 | 0 | 1;
}

export class DustSystem {
  public readonly container = new Container();
  private readonly pool: DustParticle[] = [];
  private readonly dustCapacity: number;
  private readonly debrisPools: Record<DebrisKind, DustParticle[]> = { crate: [], barrel: [], cone: [] };
  private spawnCooldown = 0;
  private skidCooldown = 0;
  private turnCooldown = 0;

  constructor(maxParticles = 64) {
    this.dustCapacity = maxParticles;
    for (let i = 0; i < maxParticles; i++) {
      const kind: ParticleKind =
        i % 5 === 0
          ? 'clod'
          : i % 8 === 0
            ? 'exhaust'
            : i % 3 === 0
              ? 'billow'
              : 'dust';
      const g = new Graphics();

      if (kind === 'clod') {
        g.poly([-3.2, -1.8, 2.4, -2.8, 3.6, 1.5, -1.5, 3.0], true);
        g.fill({ color: DESERT_PALETTE.sandCrust, alpha: 0.9 });
      } else if (kind === 'exhaust') {
        g.circle(0, 0, 5.5);
        g.fill({ color: 0xeee5d3, alpha: 0.45 });
      } else if (kind === 'billow') {
        g.circle(0, 0, 11.5);
        g.fill({ color: 0xe3bd85, alpha: 0.5 });
      } else {
        g.circle(0, 0, 7.2);
        g.fill({ color: DESERT_PALETTE.dustParticle, alpha: 0.65 });
      }

      g.visible = false;
      this.container.addChild(g);
      this.pool.push({
        graphic: g,
        kind,
        worldX: 0,
        worldY: 0,
        vx: 0,
        vy: 0,
        age: 1,
        life: 1,
        baseScale: 1,
        baseAlpha: 0.45,
        gravityScale: kind === 'clod' ? 1.0 : -0.15,
        spinSpeed: kind === 'clod' ? (i % 2 === 0 ? 7.5 : -7.5) : 0,
      });
    }
    for (const kind of ['crate', 'barrel', 'cone'] as const) {
      for (let i = 0; i < debrisMaterials[kind].capacity; i++) {
        const graphic = createDebrisGraphic(kind, i);
        graphic.visible = false;
        this.container.addChild(graphic);
        const particle: DustParticle = {
          graphic, kind, worldX: 0, worldY: 0, vx: 0, vy: 0,
          age: 0, life: 1, baseScale: 1, baseAlpha: 1, gravityScale: 1.35, spinSpeed: 0,
        };
        this.pool.push(particle);
        this.debrisPools[kind].push(particle);
      }
    }
  }

  private acquireSlot(preferredKind: DustKind): DustParticle | undefined {
    let fallback: DustParticle | undefined;
    for (let i = 0; i < this.dustCapacity; i++) {
      const particle = this.pool[i];
      if (particle.graphic.visible) continue;
      if (particle.kind === preferredKind) return particle;
      fallback ??= particle;
    }
    return fallback;
  }

  public emitWheelDust(worldX: number, worldY: number, bikeVx: number, burstCount = 1, includeBillow = true, spray = 1): void {
    for (let n = 0; n < burstCount; n++) {
      const wantKind: DustKind =
        n % 3 === 1 && burstCount >= 2 ? 'clod' : includeBillow && n % 3 === 0 ? 'billow' : 'dust';
      const slot = this.acquireSlot(wantKind);
      if (!slot) return;

      slot.worldX = worldX + (Math.random() - 0.5) * 0.24;
      slot.worldY = worldY + Math.random() * 0.12;
      const backwardSign = -Math.sign(bikeVx || 1);
      if (slot.kind === 'clod') {
        slot.vx = backwardSign * (2.0 + Math.random() * 2.8) * spray;
        slot.vy = 1.8 + Math.random() * 2.4;
        slot.life = 0.28 + Math.random() * 0.18;
        slot.baseScale = 0.7 + Math.random() * 0.55;
        slot.baseAlpha = 0.78;
        slot.gravityScale = 1.0;
      } else if (slot.kind === 'billow') {
        slot.vx = backwardSign * (0.65 + Math.random() * 1.15) * spray;
        slot.vy = 0.55 + Math.random() * 0.95;
        slot.life = 0.48 + Math.random() * 0.28;
        slot.baseScale = 0.65 + Math.random() * 0.55;
        slot.baseAlpha = 0.44;
        slot.gravityScale = -0.18;
      } else {
        slot.vx = backwardSign * (0.9 + Math.random() * 1.6) * spray;
        slot.vy = 0.65 + Math.random() * 1.25;
        slot.life = 0.36 + Math.random() * 0.24;
        slot.baseScale = 0.6 + Math.random() * 0.55;
        slot.baseAlpha = 0.42;
        slot.gravityScale = -0.14;
      }
      slot.age = 0;
      slot.graphic.rotation = Math.random() * Math.PI * 2;
      slot.graphic.visible = true;
    }
  }

  public emitLandingSplash(
    rearX: number,
    rearY: number,
    frontX: number,
    frontY: number,
    bikeVx: number,
    strength: number,
    rearGrounded = true,
    frontGrounded = true
  ): void {
    const clamped = Math.min(4, Math.max(1, Math.round(strength * 0.55)));
    if (rearGrounded) {
      this.emitWheelDust(rearX, rearY, bikeVx, clamped + 2, true);
    }
    if (frontGrounded) {
      this.emitWheelDust(frontX, frontY, -bikeVx * 0.4, clamped + 2, true);
    }
  }

  public emitObstacleBreak(hit: ObstacleBreak): void {
    this.emitWheelDust(hit.x, hit.y - hit.height * .28, -hit.direction, 6, true, .9);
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

  public emitExhaustPuff(worldX: number, worldY: number, bikeVx: number): void {
    for (let n = 0; n < 2; n++) {
      const slot = this.acquireSlot('exhaust');
      if (!slot) return;
      slot.worldX = worldX + (Math.random() - 0.5) * 0.08;
      slot.worldY = worldY + (Math.random() - 0.5) * 0.06;
      slot.vx = bikeVx * 0.25 - 1.6 - Math.random() * 1.1;
      slot.vy = 0.45 + Math.random() * 0.55;
      slot.age = 0;
      slot.life = 0.24 + Math.random() * 0.12;
      slot.baseScale = 0.45 + Math.random() * 0.35;
      slot.baseAlpha = 0.34;
      slot.gravityScale = -0.2;
      slot.graphic.visible = true;
    }
  }

  public maybeEmitRollingDust(params: RollingDustParams): void {
    const {
      dt,
      rearOnSand,
      frontOnSand,
      rearSlipMps,
      looseSand,
      rearX,
      rearY,
      frontX,
      frontY,
      speedX,
      throttle,
      brake,
      leanInput,
    } = params;

    this.spawnCooldown -= dt;
    this.skidCooldown -= dt;
    this.turnCooldown -= dt;

    if (!rearOnSand && !frontOnSand) return;

    // 1. Brake / skid spray from grounded tires
    if (brake && Math.abs(speedX) > 1.8 && this.skidCooldown <= 0) {
      if (rearOnSand) this.emitWheelDust(rearX, rearY, speedX, 2, true);
      if (frontOnSand) this.emitWheelDust(frontX, frontY, speedX, 2, true);
      this.skidCooldown = 0.045;
      return;
    }

    // 2. Sharp weight-shift / turn carving dust clouds on grounded tires
    if (leanInput !== 0 && Math.abs(speedX) > 1.6 && this.turnCooldown <= 0) {
      if (rearOnSand) this.emitWheelDust(rearX, rearY, speedX, 2, true);
      if (frontOnSand) this.emitWheelDust(frontX, frontY, speedX, 2, true);
      this.turnCooldown = 0.055;
    }

    if (!rearOnSand || this.spawnCooldown > 0) return;
    const wheelspin = throttle && rearSlipMps > .22;
    if (wheelspin) {
      const slip = Math.min(rearSlipMps, 2);
      this.emitWheelDust(rearX, rearY, 1, slip > .85 ? 4 : 2, true, (looseSand ? 1.40 : 1.04) + slip * .34);
      this.spawnCooldown = .047;
    } else if (Math.abs(speedX) > 1.25) {
      this.emitWheelDust(rearX, rearY, speedX, 1, false, looseSand ? 1.28 : .65);
      this.spawnCooldown = .09;
    }
  }

  public update(dt: number): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    for (const p of this.pool) {
      if (!p.graphic.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.graphic.visible = false;
        continue;
      }
      p.worldX += p.vx * dt;
      p.worldY += p.vy * dt;
      p.vy -= 7.8 * p.gravityScale * dt;

      const t = p.age / p.life;
      const debris = p.kind === 'crate' || p.kind === 'barrel' || p.kind === 'cone';
      p.graphic.position.set(p.worldX * ppm, -p.worldY * ppm);
      if (p.spinSpeed !== 0) {
        p.graphic.rotation += p.spinSpeed * dt;
      }
      const scale =
        debris || p.kind === 'clod'
          ? p.baseScale * (1 - t * 0.4)
          : p.kind === 'billow'
            ? p.baseScale * (0.75 + t * 1.85)
            : p.baseScale * (0.7 + t * 1.45);
      p.graphic.scale.set(scale);
      p.graphic.alpha = (debris ? Math.min(1, (1 - t) * 2.4) : 1 - t) * p.baseAlpha;
    }
  }

  public reset(): void {
    this.spawnCooldown = 0;
    this.skidCooldown = 0;
    this.turnCooldown = 0;
    for (const p of this.pool) {
      p.graphic.visible = false;
    }
  }
}
