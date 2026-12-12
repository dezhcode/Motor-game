import { rideJump } from './testRider';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { challenges, loadBook, logActivity, nextFriday, readBook, selectPaint, toggleGhost, weekIndex } from '../game/FridayChallenges';
import { JumpMemory } from '../game/JumpPractice';
import { RidingSkills, type SkillAward } from '../game/RidingSkills';
import { GhostRecorder, ghostPose, loadTrace } from '../game/TrialGhost';
import { TIME_TRIAL_TRACK as course } from '../game/TimeTrial';
import { PhysicsWorld, type RideTick } from '../physics/PhysicsWorld';
import { loadBestTimeMs, saveBestTimeIfFaster } from '../storage/bestTimeStorage';
import { sampleTrackHeight } from '../track/desertTrackData';
import { vehiclePhysics } from '../vehicles/vehicleCatalog';

const gas = { throttle: true, brake: false, leanLeft: false, leanRight: false, anyActive: true };
const brake = { ...gas, throttle: false, brake: true };
const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('window', { localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k,v),
  } });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('solver-based riding skills', () => {
  function ride(fps: number) {
    const list: SkillAward[] = [];
    const skills = new RidingSkills(course, true, a => list.push(a));
    const w = new PhysicsWorld(course, vehiclePhysics('motorcycle'));
    w.onRideStep = t => skills.step(t);
    for (let i = 0; i < 40 * fps; i++) {
      const s = w.step(1 / fps, gas, true, false, s => s.chassis.x > 150 ? rideJump(s,gas) : gas);
      if (s.finished || s.crashedReason) break;
    }
    return { list, score: skills.snapshot().score, coins: skills.snapshot().coins };
  }

  it('pays each qualifying event once and independently of frame rate', () => {
    const slow = ride(25);
    expect(ride(60)).toEqual(slow);
    expect(slow.list.filter(a => a.skill === 'coast')).toHaveLength(1);
    expect(slow.list.filter(a => a.skill === 'long')).toHaveLength(2);
    expect(slow.list.some(a => a.skill === 'sand' && a.distance >= 10)).toBe(true);
    expect(slow.list.some(a => a.skill === 'wheelie' && a.distance >= 5)).toBe(true);
    expect(slow.score).toBe(slow.list.reduce((sum,a) => sum + a.points, 0));
    expect(slow.coins).toBe(slow.list.reduce((sum,a) => sum + a.coins, 0));
  });

  function setup() {
    const events: SkillAward[] = [];
    const skills = new RidingSkills(course, true, a => events.push(a));
    function at(x: number, custom: Partial<RideTick> = {}) {
      const angle = Math.atan2(sampleTrackHeight(course, x+.6) - sampleTrackHeight(course, x-.6), 1.2);
      const pose = { x, y: 0, angle };
      skills.step({ chassis: pose, rearWheel: pose, frontWheel: pose, road: course, controls: gas,
        rearGrounded: true, frontGrounded: true, rearSlipMps: 0, chassisVelX: 10, timeMs: x*100, ...custom });
    }
    return { at, events, skills };
  }

  it('rejects a brake tap, spinning on sand, and riding a completed section backwards', () => {
    const { at, events } = setup();
    for (let x = 35; x <= 66; ++x) at(x, { controls: x === 47 ? brake : gas, rearSlipMps: 2.5 });
    for (let x = 35; x <= 66; ++x) at(x);
    expect(events).toEqual([]);
  });

  it('pays both long and soft, caps the multiplier and resets it on a hard impact', () => {
    const { at, events, skills } = setup();
    for (let i = 0; i < 7; i++) {
      const x = 80 + 16*i;
      at(x - 9, { rearGrounded:false, frontGrounded:false });
      at(x, { motorcycleLanding: { x, timeMs:x*100, quality:i === 5 ? 'rough' : 'clean', pitchError:0, airSeconds:.9 } });
      at(x+2);
    }
    expect(events.filter(a => a.skill === 'long')).toHaveLength(7);
    expect(events.filter(a => a.skill === 'clean').map(a => a.points)).toEqual([50,100,150,200,200,50]);
    expect(skills.snapshot().notice).toMatchObject({ longJump: true, points:150, coins:6 });
  });
});

describe('jump practice and personal shadow', () => {
  it.each(['motorcycle','sport','buggy','jeep'] as const)('reconstructs four seconds before takeoff without stepping the active %s', id => {
    const cfg = vehiclePhysics(id);
    const w = new PhysicsWorld(course, cfg);
    const memory = new JumpMemory(course, cfg);
    const trace = new GhostRecorder();
    const xs: number[] = [];
    expect(memory.start()).toBeUndefined();
    w.onRideStep = t => {
      memory.record(t);
      trace.record(t);
      xs.push(t.chassis.x);
    };
    for (let i = 0; i < 1200; i++) {
      const s = w.step(1/30, gas, true, false, s => cfg.motorcycle ? rideJump(s,gas) : gas);
      if (s.finished || s.crashedReason) break;
    }
    const finish = w.timing.finishMs!;
    expect(finish).toBeGreaterThan(0);
    expect((memory.launch!.tick - memory.targetTick) * cfg.world.fixedDt).toBeCloseTo(4);
    const before = w.step(0, gas, false);
    const practice = memory.start()!;
    practice.reconstruct(0);
    expect(practice.loading).toBe(true);
    practice.reconstruct(Infinity);
    // A zero accumulator displays the previous pair's first pose.
    expect(practice.pose.chassis.x).toBeCloseTo(xs[memory.targetTick-2], 7);
    expect(practice.snapshot().stage).toBe('ready');
    for (let i = 0; i < 1200 && !practice.done; i++) practice.ride(1/60,gas);
    expect(practice.done).toBe(true);
    expect(w.step(0,gas,false).chassis).toEqual(before.chassis);
    expect(w.timing.finishMs).toEqual(finish);
    expect(trace.save(id,finish)).toBe(true);
    const replay = loadTrace(id)!;
    const saved = data.get('kavirsavar_trial_trace_v2_' + id)!;
    data.delete('kavirsavar_trial_trace_v2_' + id);
    data.set('kavirsavar_trial_trace_v1_' + id, saved);
    expect(loadTrace(id)).toBeUndefined();
    data.set('kavirsavar_trial_trace_v2_' + id, saved);
    expect(replay.time).toBe(Math.round(finish));
    expect(ghostPose(replay,10000).chassis.x).toBeCloseTo(xs[Math.round(10/cfg.world.fixedDt)-1],2);
    expect(trace.save(id,finish+10)).toBe(false);
    expect(loadTrace(id)?.time).toBe(replay.time);
    expect(loadTrace(id === 'jeep' ? 'sport' : 'jeep')).toBeUndefined();
  });

  it('ignores missing, broken and oversized traces and leaves legacy times alone', () => {
    saveBestTimeIfFaster(21970, 'sport', 'time-trial');
    for (const raw of ['', 'x', JSON.stringify({ time: 35, frames:[[1],[2]] }), '1'.repeat(257000)]) {
      data.set('kavirsavar_trial_trace_v2_sport', raw);
      expect(loadTrace('sport')).toBeUndefined();
      expect(loadBestTimeMs('sport','time-trial')).toBe(21970);
    }
  });
});

describe('Friday challenges', () => {
  const friday = Date.parse('2026-12-11T00:00:00+03:30');
  it('rotates at Tehran midnight with three missions, preserving paint, ghost settings and records', () => {
    vi.spyOn(Date, 'now').mockReturnValue(friday);
    expect(weekIndex(friday-1)).toBe(-1);
    expect(weekIndex(friday)).toBe(0);
    expect(new Set([0,1,2,3].flatMap(w => challenges(w).map(g => g.paint))).size).toBe(12);
    expect(selectPaint(0).equipped).toBeNull();
    const award: SkillAward = { skill:'sand', points:60, coins:2, chain:1, distance:10 };
    const claims = [1,2,3,4].map(n => logActivity({ award, score:n*60 }));
    expect(claims).toEqual([undefined,undefined,0,undefined]);
    expect(selectPaint(0).equipped).toBe(0);
    toggleGhost();
    logActivity({finish:true,timed:false});
    expect(loadBook().counts).toEqual([3,0,0]);
    logActivity({finish:true,timed:true});
    expect(loadBook(nextFriday(0)-1).counts).toEqual([3,0,1]);
    expect(loadBook(nextFriday(0))).toEqual({
      week:1, counts:[0,0,0], equipped:0, unlocked:[0], best:240, total:240, ghost:false,
    });
    expect(selectPaint(null).equipped).toBeNull();
  });
  it('sanitizes bad data without equipping a locked design', () => {
    expect(readBook({ week:0, counts:[-2,Infinity,1e6], unlocked:[3,3,99], equipped:1 },friday))
      .toMatchObject({ counts:[0,0,2], unlocked:[3], equipped:null });
  });
});
