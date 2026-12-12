import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';
import { lowerBoundX } from './trackProfile';

export interface Pickup { id: string; kind: 'coin' | 'fuel'; x: number; y: number; collected: boolean; value?: number; available?: boolean }
export interface CollectedPickup extends Omit<Pickup, 'collected'> { amount: number }

export const LOW_FUEL_THRESHOLD = .18;
const FUEL_RESERVE_M = 5;
const PICKUP_RADIUS = 1.05;

export function trackFuelStops(track: TrackDefinition): readonly number[] {
  if (track.fuelStops) return track.fuelStops;
  if (!track.fuelRangeM) return [];
  const interval = track.fuelRangeM - FUEL_RESERVE_M;
  if (interval <= 0) return [];
  return Array.from({ length: Math.max(0, Math.ceil((track.finishX - track.startX) / interval) - 1) },
    (_, index) => track.startX + (index + 1) * interval);
}

export class RideCollectibles {
  readonly pickups: Pickup[] = [];
  coins = 0;
  fuel = 1;
  private onBypass = false;
  private capacity = 1;
  private previous: { x: number; y: number } | null = null;

  constructor(private readonly track: TrackDefinition) {
    const starts = track.coinGroupStarts ?? Array.from(
      { length: Math.max(0, Math.ceil((track.finishX - track.startX - 8) / 9.2)) },
      (_, index) => track.startX + 5 + index * 9.2,
    );
    for (const [group, startX] of starts.entries()) {
      for (let slot = 0; slot < 7; slot++) {
        const x = startX + slot * .95;
        if (x >= track.finishX - 2) break;
        const y = sampleTrackHeight(track, x);
        const slopeRise = sampleTrackHeight(track, x + .5) - sampleTrackHeight(track, x - .5);
        if (y < -2 || Math.abs(slopeRise) > .8) continue;
        const kind = !track.fuelStops && !track.fuelRangeM && group % 4 === 2 && slot === 6 ? 'fuel' : 'coin';
        this.pickups.push({ id: `pickup:${group * 7 + slot}`, kind, x, y: y + (kind === 'fuel' ? .62 : .55), collected: false });
      }
    }
    for (const { x, height } of track.airborneCoins ?? []) {
      this.pickups.push({ id: `airborne-coin:${x}`, kind: 'coin', x, y: sampleTrackHeight(track, x) + height, collected: false });
    }
    for (const x of trackFuelStops(track)) {
      this.pickups.push({ id: `fuel-stop:${x}`, kind: 'fuel', x, y: sampleTrackHeight(track, x) + .62, collected: false });
    }
    if (track.airborneCoins?.length || track.fuelStops || track.fuelRangeM) this.pickups.sort((a, b) => a.x - b.x);
  }

  // Keep the pickup IDs and the order used by both the renderer and the
  // swept contact test. Only the section between the two junctions changes.
  setRoad(road: TrackDefinition): void {
    const fork = this.track.bypass;
    if (!fork || this.onBypass === (road === fork.track)) return;
    this.onBypass = road === fork.track;
    for (const p of this.pickups) {
      if (p.x < fork.splitX || p.x > fork.joinX) continue;
      if (p.id.startsWith('airborne-coin:')) {
        p.available = !this.onBypass;
        continue;
      }
      p.y = sampleTrackHeight(road, p.x) + (p.kind === 'fuel' ? .62 : .55);
      if (p.kind === 'coin') p.value = this.onBypass ? 2 : 1;
    }
  }

  setFuelCapacity(multiplier: number): void {
    this.capacity = Math.max(1, Math.min(2, Number.isFinite(multiplier) ? multiplier : 1));
  }

  reset(): void {
    this.setRoad(this.track);
    this.coins = 0;
    this.fuel = 1;
    this.previous = null;
    for (const pickup of this.pickups) pickup.collected = false;
  }

  update(dt: number, x: number, y: number, throttle: boolean, consume: boolean): CollectedPickup[] {
    const a = this.previous ?? { x: this.track.fuelRangeM && consume ? this.track.startX : x, y };
    const dx = x - a.x, dy = y - a.y, lengthSq = dx * dx + dy * dy;
    const range = this.track.fuelRangeM;
    const distanceBurn = consume && range ? Math.abs(dx) / (range * this.capacity) : 0;
    if (consume && !range) this.spendFuel(dt * (throttle ? .013 : .002) / this.capacity);

    const touches: { pickup: Pickup; fraction: number }[] = [];
    const begin = lowerBoundX(this.pickups, Math.min(a.x, x) - PICKUP_RADIUS);
    const end = lowerBoundX(this.pickups, Math.max(a.x, x) + PICKUP_RADIUS + .000001);
    for (let i = begin; i < end; i++) {
      const pickup = this.pickups[i];
      if (pickup.collected || pickup.available === false) continue;
      const fraction = lengthSq ? Math.max(0, Math.min(1, ((pickup.x - a.x) * dx + (pickup.y - a.y) * dy) / lengthSq)) : 0;
      if (Math.hypot(pickup.x - a.x - fraction * dx, pickup.y - a.y - fraction * dy) > PICKUP_RADIUS) continue;
      touches.push({ pickup, fraction });
    }
    if (range) touches.sort((a, b) => a.fraction - b.fraction);

    let spentThrough = 0;
    const collected = touches.map(({ pickup, fraction }) => {
      if (range) this.spendFuel(distanceBurn * (fraction - spentThrough));
      spentThrough = fraction;
      const amount = pickup.kind === 'coin' ? (pickup.value ?? 1) : Math.min(range ? 1 : .42, 1 - this.fuel);
      pickup.collected = true;
      if (pickup.kind === 'coin') this.coins += amount;
      else this.fuel = Math.min(1, this.fuel + amount);
      return { id: pickup.id, kind: pickup.kind, x: pickup.x, y: pickup.y, amount };
    });
    if (range) this.spendFuel(distanceBurn * (1 - spentThrough));
    this.previous = { x, y };
    return collected;
  }

  private spendFuel(amount: number): void {
    this.fuel = Math.max(0, this.fuel - amount);
  }
}
