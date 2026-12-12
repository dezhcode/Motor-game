import type { RideTick } from '../physics/PhysicsWorld';
import { roadSurfaceAt, sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';

export const SKILLS = {
  wheelie: { title: 'تک‌چرخ کنترل‌شده', tip: '۵ متر روی چرخ عقب برو و چرخ جلو رو آروم زمین بذار', points: 80, coins: 3 },
  clean: { title: 'فرود نرم', tip: 'بعد از هر پرش، هم‌شیب جاده فرود بیا', points: 50, coins: 2 },
  long: { title: 'پرش بلند', tip: '۸ متر در هوا برو و روی چرخ‌ها فرود بیا', points: 100, coins: 4 },
  coast: { title: 'بدون ترمز', tip: 'بین دو نشان فیروزه‌ای ترمز نگیر', points: 65, coins: 3 },
  sand: { title: 'مهار شن', tip: '۱۰ متر روی شن با تعادل و بدون سر خوردن برو', points: 60, coins: 2 },
} as const;

export type Skill = keyof typeof SKILLS;
export type SkillAward = { skill: Skill; points: number; coins: number; distance: number; chain: number };
export interface SkillHud {
  score: number;
  coins: number;
  bestChain: number;
  awards: number;
  notice?: SkillAward & { longJump?: boolean };
  progress?: { skill: Skill; current: number; target: number };
  unlock?: number;
  rewards?: number[];
}

export function brakeFreeZone(track: TrackDefinition): readonly [number, number] {
  if (track.bridgeRavine) return [151, 183];
  if (track.cobbleRanges) return [75, 105];
  if (track.bypass) return [39, 69];
  return [35, 65];
}

export class RidingSkills {
  readonly zone: readonly [number, number];
  private highWater: number;
  private last = { wheelie: -Infinity, clean: -Infinity, long: -Infinity, coast: -Infinity, sand: -Infinity };
  private wheel?: { x: number; start: number; last: number };
  private sand?: { x: number; last: number };
  private air?: { x: number; start: number };
  private landing?: { dist: number; clean: boolean; until: number };
  private chain = 0;
  private coast: 'waiting' | 'open' | 'closed' = 'waiting';
  private hud: SkillHud = { score: 0, coins: 0, bestChain: 0, awards: 0 };
  private noticeUntil = 0;
  private unlockUntil = 0;
  private now = 0;

  constructor(track: TrackDefinition, private readonly motorcycle: boolean, private readonly earn: (award: SkillAward) => void) {
    this.zone = brakeFreeZone(track);
    this.highWater = track.startX;
  }

  unlocked(plate: number) {
    this.hud.unlock = plate;
    this.hud.rewards = [...(this.hud.rewards ?? []), plate];
    this.unlockUntil = this.now + 2500;
  }

  snapshot(): SkillHud {
    return { ...this.hud,
      notice: this.now < this.noticeUntil ? this.hud.notice : undefined,
      unlock: this.now < this.unlockUntil ? this.hud.unlock : undefined,
    };
  }

  private grant(skill: Skill, x: number, distance = 0) {
    if (x < this.highWater - .5 || x < this.last[skill] + (skill === 'sand' ? 27 : 8)) return;
    this.last[skill] = x;
    const chain = skill === 'clean' ? Math.min(4, ++this.chain) : 1;
    const points = SKILLS[skill].points * chain;
    const coins = SKILLS[skill].coins * chain;
    const event = { skill, points, coins, distance, chain };
    this.hud.score += points;
    this.hud.coins += coins;
    this.hud.bestChain = Math.max(this.hud.bestChain, this.chain);
    this.hud.awards++;
    const previous = this.hud.notice;
    // One landing may pay both awards. Display the sum but log each skill once.
    this.hud.notice = skill === 'clean' && previous?.skill === 'long' && this.last.long === x
      ? { ...event, longJump: true, points: points + previous.points, coins: coins + previous.coins }
      : event;
    this.noticeUntil = this.now + 1650;
    this.earn(event);
  }

  step(t: RideTick) {
    const x = t.chassis.x, now = this.now = t.timeMs;
    this.highWater = Math.max(this.highWater, x);
    const forward = t.chassisVelX > 2.5 && x >= this.highWater - .15;
    const ground = t.frontGrounded || t.rearGrounded;
    const slope = Math.atan2(sampleTrackHeight(t.road, x + .6) - sampleTrackHeight(t.road, x - .6), 1.2);
    const pitch = Math.atan2(Math.sin(t.chassis.angle - slope), Math.cos(t.chassis.angle - slope));
    const [from, to] = this.zone;
    this.hud.progress = undefined;
    if (this.coast === 'waiting' && x >= from) this.coast = x < from + 1 ? 'open' : 'closed';
    if (this.coast === 'open') {
      if (t.controls.brake || t.chassisVelX < 0 || x < from) this.coast = 'closed';
      else if (x >= to) {
        this.coast = 'closed';
        this.grant('coast', x, to - from);
      } else this.hud.progress = { skill: 'coast', current: x - from, target: to - from };
    }

    if (this.motorcycle && forward && t.rearGrounded && !t.frontGrounded &&
        pitch > .09 && pitch < .65 && !t.controls.brake) {
      this.wheel ??= { x, start: now, last: now };
      this.wheel.last = now;
      if (x - this.wheel.x > 1) this.hud.progress = { skill: 'wheelie', current: x - this.wheel.x, target: 5 };
    } else if (this.wheel) {
      const w = this.wheel;
      if (t.frontGrounded && forward && Math.abs(pitch) < .24 && now - w.last <= 260 &&
          w.last - w.start >= 420 && x - w.x >= 5) this.grant('wheelie', x, x - w.x);
      if (!forward || t.frontGrounded || pitch > .68 || now - w.last > 260 || (!ground && now - w.last > 55)) this.wheel = undefined;
    }

    if (forward && x >= this.last.sand + 17 && t.rearGrounded && !t.controls.brake && Math.abs(pitch) < .22 &&
        Math.abs(t.rearSlipMps) < 1.5 && roadSurfaceAt(t.road, t.rearWheel.x) === 'sand') {
      this.sand ??= { x, last: now };
      this.sand.last = now;
      const distance = x - this.sand.x;
      if (distance >= 10) {
        this.grant('sand', x, distance);
        this.sand = undefined;
      } else if (distance > 2 && !this.hud.progress) {
        this.hud.progress = { skill: 'sand', current: distance, target: 10 };
      }
    } else if (this.sand && (!forward || t.controls.brake || now - this.sand.last > 65)) this.sand = undefined;

    if (!ground) {
      this.air ??= { x, start: now };
    } else if (this.air) {
      const distance = x - this.air.x;
      // Short hops over ripples should neither pay nor break a landing streak.
      if (now - this.air.start >= 360 && distance >= 4) {
        const clean = t.motorcycleLanding?.quality === 'clean';
        if (!clean) this.chain = 0;
        if (forward && (distance >= 8 || clean)) {
          this.landing = { dist: distance, clean, until: now + 155 };
        }
      }
      this.air = undefined;
    }
    // The impact alone is insufficient. Survive it without tumbling.
    if (this.landing && now >= this.landing.until) {
      const l = this.landing;
      if (forward && Math.abs(pitch) < 1.1) {
        if (l.dist >= 8) this.grant('long', x, l.dist);
        if (l.clean) this.grant('clean', x, l.dist);
      } else this.chain = 0;
      this.landing = undefined;
    }
  }
}
