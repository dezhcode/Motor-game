import { describe, expect, it } from 'vitest';
import { DustSystem } from '../effects/DustSystem';
import { type TirePatch } from '../effects/RideFeedback';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { ContactShadowSprite } from '../track/contactShadow';
import { type TrackDefinition } from '../track/desertTrackData';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

const gas = { throttle: true, brake: false, leanLeft: false, leanRight: false, anyActive: true };
const coast = { ...gas, throttle: false, anyActive: false };
const brake = { ...gas, throttle: false, brake: true };
const flat: TrackDefinition = {
  points: [{ x: -25, y: 0 }, { x: 140, y: 0 }],
  minX: -25, maxX: 140, startX: 4, startY: .72, finishX: 124, hints: [],
};
const dt = 1 / 120;

describe('Motorcycle upgrades', () => {
  it.each(['motorcycle', 'sport'] as const)('lifts the front under power without flipping the %s on level ground', id => {
    function launch(engine: number) {
      const w = new PhysicsWorld(flat, vehiclePhysics(id, { engine }));
      for (let i = 0; i < 120; i++) w.step(dt, coast, true);
      let peak = 0;
      for (let i = 0; i < 360; i++) {
        const s = w.step(dt, gas, true);
        if (s.crashedReason) throw Error(s.crashedReason);
        if (s.rearGrounded && !s.frontGrounded) peak = Math.max(peak, s.frontWheel.y - s.rearWheel.y);
      }
      return peak;
    }
    const stock = launch(1), upgraded = launch(8);
    expect(stock).toBeGreaterThan(.46);
    expect(upgraded).toBeGreaterThan(stock + .07);
    expect(upgraded).toBeLessThan(.88);
  });

  it('improves recovery with the engine alone and with the brake and shocks, without auto-levelling', () => {
    function jump(engine: number, brakes: number, suspension: number, correction: typeof gas) {
      const w = new PhysicsWorld({ ...flat, startY: 20 }, vehiclePhysics('motorcycle', { engine, brakes, suspension }));
      let s = w.step(0, coast, false);
      for (let i = 0; i < 55; i++) s = w.step(dt, gas, true);
      const angle = s.chassis.angle;
      let extra = 0, delay = 0;
      for (let i = 0; i < 24; i++) {
        s = w.step(dt, correction, true);
        if (s.chassisAngularVelocity > 0) delay++;
        extra = Math.max(extra, s.chassis.angle - angle);
      }
      return { extra, delay, rate: s.chassisAngularVelocity, final: s.chassis.angle };
    }
    const stock = jump(1, 1, 1, brake), engine = jump(8, 1, 1, brake), full = jump(8, 8, 8, brake);
    expect(engine.delay).toBeLessThan(stock.delay);
    expect(engine.extra).toBeLessThan(stock.extra);
    expect(full.extra).toBeLessThan(engine.extra);
    expect(full.rate).toBeLessThan(0);
    const released = jump(8, 8, 8, coast);
    expect(released.rate).toBeLessThan(jump(1, 1, 1, coast).rate * .7);
    expect(released.rate).toBeGreaterThan(0);
    expect(released.final).toBeGreaterThan(1);
  });
});

describe('Contact shadows', () => {
  it('detaches only the raised tire during a wheelie and clears at restart', () => {
    const shadow = new ContactShadowSprite();
    const w = new PhysicsWorld(flat, vehiclePhysics('motorcycle'));
    let s = w.step(0, coast, false);
    for (let i = 0; i < 120; i++) s = w.step(dt, coast, true);
    const rear = shadow.graphic.children.find(c => c.label === 'shadow:rear-tire')!;
    const front = shadow.graphic.children.find(c => c.label === 'shadow:front-tire')!;
    shadow.update(flat, s, .37, 0);
    expect(front.alpha).toBeGreaterThan(.6);
    for (let i = 0; i < 120; i++) {
      s = w.step(dt, gas, true);
      shadow.update(flat, s, .37, dt);
    }
    expect(rear.alpha).toBeGreaterThan(.6);
    expect(front.visible).toBe(false);
    expect(shadow.graphic.children.some(c => c.label === 'shadow:body' && c.alpha > .1)).toBe(true);
    shadow.reset();
    expect(rear.alpha).toBe(0);
    shadow.destroy();
  });
});

describe('Loose soil behind the rear tire', () => {
  const patch: TirePatch = { x: 4, y: 0, slope: 0, surface: 'dirt', clearance: 0 };
  const time = 1 / 30;
  it('emits from the contact only, keeps marks on the road and lets wind move the plume', () => {
    const dust = new DustSystem(96, false);
    const visible = () => dust.wake.container.children.filter(child => child.visible);
    function ride(rear: TirePatch) {
      dust.maybeEmitRollingDust({ rear, front: patch, dt: time, speedX: 10, rearSlipMps: 1.1,
        throttle: true, brake: false, leanInput: 0 });
      dust.update(time, { x: -2, lift: .1, gust: 1 }, flat);
    }
    for (const surface of [undefined, 'wood', 'cobble'] as const) ride({ ...patch, surface });
    expect(visible()).toHaveLength(0);
    ride(patch);
    const plume = visible()[0];
    const start = plume.x;
    ride({ ...patch, x: 4.33 });
    const mark = visible().find(s => s.label === 'wake:tread')!;
    const stamp = mark.x;
    ride({ ...patch, surface: undefined });
    expect(plume.x).toBeLessThan(start);
    expect(plume.y).toBeLessThan(0);
    expect(mark.x).toBe(stamp);
    ride({ ...patch, x: 4.82 });
    expect(visible().filter(s => s.label === 'wake:tread')).toHaveLength(1);
    for (let i = 0; i < 36; i++) dust.update(time, undefined, flat);
    expect(visible()).toHaveLength(0);
  });

  it('bounds allocations even during a long skid and clears on restart', () => {
    const dust = new DustSystem(48, false);
    const pool = dust.wake.container.children;
    const capacity = pool.length;
    for (let i = 0; i < 300; i++) {
      dust.wake.roll(time, { ...patch, x: i * .3, surface: 'sand' }, 9, -4, true);
      dust.update(time, undefined, flat);
    }
    expect(pool.length).toBe(capacity);
    expect(pool.some(s => s.visible)).toBe(true);
    dust.reset();
    expect(pool.some(s => s.visible)).toBe(false);
  });
});
