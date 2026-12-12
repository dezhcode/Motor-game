import { rideJump } from './testRider';
import { describe, expect, it, vi } from 'vitest';
import { cheerStrength, roadCue } from '../game/RoadChoice';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { claimCaravanSun, GARAGE_KEY, loadGarage, validateGarage } from '../storage/garageStorage';
import { BRIDGE_TRACK, CARAVAN } from '../story/bridgeTrack';
import { FRIDAY_COMPLETE } from '../story/dustyFridays';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { QANAT, WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import { roadSurfaceAt, sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { RideCollectibles } from '../track/RideCollectibles';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

const gas = { throttle: true, brake: false, anyActive: true, leanLeft: false, leanRight: false };

// Ride from the start with the normal inputs. Never place the bike on a
// branch or collect a pickup without a swept intersection.
function run(track: TrackDefinition, slow: boolean, hz = 60, until = track.finishX) {
  const gate = track.bypass?.gateX ?? QANAT.lipX;
  const player = new PhysicsWorld(track, vehiclePhysics('motorcycle'));
  const items = new RideCollectibles(track);
  let snap = player.step(0, gas, false);
  let floor = false, underBridge = false, seconds = 0, total = 0;
  const choiceEnd = gate + (track.bypass ? .4 : 4);
  const routes = new Set<TrackDefinition>();
  while (seconds < 110 && !snap.finished && !snap.crashedReason && snap.chassis.x < until) {
    const ease = slow && snap.chassis.x >= gate - 10 && snap.chassis.x < choiceEnd;
    const brake = ease && snap.chassisVelX > 4.9;
    const throttle = items.fuel > 0 && (!ease || snap.chassisVelX < 4.3);
    const pedals = rideJump(snap, { ...gas, brake, throttle, anyActive: throttle || brake });
    snap = player.step(1 / hz, pedals, true);
    const { x, y } = snap.chassis;
    if (!player.atFork) routes.add(player.ridingTrack);
    items.setRoad(player.ridingTrack);
    for (const p of items.update(1 / hz, x, y, pedals.throttle, true)) if (p.kind === 'coin') total += p.amount;
    if (x >= QANAT.floorStartX && x < QANAT.floorEndX && (snap.frontGrounded || snap.rearGrounded)) floor = true;
    if (Math.abs(x - CARAVAN.sunX) < .5 && y < 1.25 && snap.rearGrounded) underBridge = true;
    seconds += 1 / hz;
  }
  expect(total).toBe(items.coins);
  expect(routes.size).toBe(1);
  expect(snap.crashedReason).toBeNull();
  if (until === track.finishX) expect(snap.finished).toBe(true);
  else expect(snap.chassis.x).toBeGreaterThanOrEqual(until);
  return { player, items, seconds, floor, underBridge };
}

describe('story route choices', () => {
  it('keeps a time advantage on top and pays twice per ground coin in the arcade', () => {
    const fast = run(FRIDAY_TRACK, false), safe = run(FRIDAY_TRACK, true);
    expect(fast.player.onBypass).toBe(false);
    expect(safe.player.onBypass).toBe(true);
    expect(fast.seconds + .4).toBeLessThan(safe.seconds);
    expect(safe.items.coins - fast.items.coins).toBeGreaterThan(20);
    const arc = safe.items.pickups.filter(p => p.id.startsWith('airborne-coin:'));
    expect(arc.every(p => !p.collected && !p.available)).toBe(true);
    expect(safe.items.pickups.filter(p => p.collected && p.value === 2).length).toBeGreaterThan(20);
    safe.player.reset();
    safe.items.reset();
    expect(safe.player.atFork).toBe(true);
    expect(safe.player.onBypass).toBe(false);
    expect(arc.every(p => p.available)).toBe(true);
    expect(safe.items.pickups.some(p => p.value === 2 || p.collected)).toBe(false);
  });

  it.each([30, 60])('keeps the wash rideable and fuel reachable at %i fps', hz => {
    const { player, items, underBridge } = run(BRIDGE_TRACK, true, hz);
    expect(player.onBypass && underBridge).toBe(true);
    expect(roadSurfaceAt(player.ridingTrack, 99)).toBe('dirt');
    const fuel = items.pickups.find(p => p.id === 'fuel-stop:99')!;
    expect(fuel.y).toBeCloseTo(.68);
    expect(items.pickups.filter(p => p.kind === 'fuel').every(p => p.collected)).toBe(true);
    items.reset();
    expect(fuel.y).toBeCloseTo(sampleTrackHeight(BRIDGE_TRACK, 99) + .62);
    expect(fuel.collected).toBe(false);
  });

  it('keeps the deck and its can on a fast crossing', () => {
    const { player, items, underBridge } = run(BRIDGE_TRACK, false, 90, 136);
    expect(underBridge || player.onBypass).toBe(false);
    expect(roadSurfaceAt(player.ridingTrack, 99)).toBe('wood');
    expect(items.pickups.find(p => p.x === 99)?.collected).toBe(true);
  });

  it('offers two distinct swept coin lines across the qanat without an automatic lane switch', () => {
    const high = run(WINDCATCHER_TRACK, false, 60, 480);
    const low = run(WINDCATCHER_TRACK, true, 60, 480);
    const collected = (run: typeof high) => run.items.pickups.filter(p => p.collected && p.x > 459 && p.kind === 'coin');
    expect(low.floor).toBe(true);
    expect(high.floor).toBe(false);
    expect(collected(low)).toHaveLength(7);
    expect(collected(high)).toHaveLength(3);
    expect(high.seconds).toBeLessThan(low.seconds);
  });

  it('uses the displayed speed at the sign, including equality, and clears the prompt', () => {
    for (const t of [BRIDGE_TRACK, FRIDAY_TRACK]) {
      const { gateX, limitKmh, joinX } = t.bypass!;
      const cue = (x: number, kmh: number) => roadCue(t, x, kmh, x < gateX, false, false, 0);
      expect(cue(gateX - 1, limitKmh + .49)?.ready).toBe(true);
      expect(cue(gateX - 1, limitKmh + .51)?.ready).toBe(false);
      expect(cue(joinX + 1, limitKmh)).toBeUndefined();
    }
  });

  it('pays the sun once, survives reload and does not unlock it for a new garage', () => {
    const db = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: {
      getItem: (key: string) => db.get(key) ?? null,
      setItem: (key: string, value: string) => db.set(key, value),
    } });
    try {
      expect(claimCaravanSun().earned).toBe(0);
      db.set(GARAGE_KEY, JSON.stringify({ ...loadGarage(), coins: 13, friday: { scene: FRIDAY_COMPLETE, place: 2 } }));
      expect(claimCaravanSun().earned).toBe(CARAVAN.prize);
      expect(claimCaravanSun().earned).toBe(0);
      const saved = validateGarage(JSON.parse(db.get(GARAGE_KEY)!));
      expect(saved).toMatchObject({ coins: 13 + CARAVAN.prize, caravanSun: true, friday: { place: 2 } });
      expect(validateGarage({ ...saved, caravanSun: 'yes' }).caravanSun).toBeUndefined();
    } finally { vi.unstubAllGlobals(); }
  });

  it('fades the clean landing cheer and distinguishes a lead and a clean village entry', () => {
    const normal = cheerStrength(Infinity, false, false);
    expect(cheerStrength(25, false, false)).toBeGreaterThan(normal);
    expect(cheerStrength(60, false, false)).toBe(normal);
    expect(cheerStrength(60, true, false)).toBeGreaterThan(normal);
    expect(cheerStrength(60, false, true)).toBeGreaterThan(normal);
    expect(cheerStrength(3, true, true) * .52).toBeLessThan(1);
  });
});
