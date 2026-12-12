import { QANAT, WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import type { TrackDefinition } from '../track/desertTrackData';

export interface RoadCue {
  icon: 'sun' | 'coin' | 'jump';
  text: string;
  meters?: number;
  ready?: boolean;
}

const digits = new Intl.NumberFormat('fa-IR');

export function roadCue(course: TrackDefinition, x: number, speed: number, pending: boolean,
  lower: boolean, sunClaimed: boolean, reward: number): RoadCue | undefined {
  if (course === WINDCATCHER_TRACK && x >= QANAT.lipX - 28 && x < QANAT.lipX) {
    return { icon: 'coin', text: 'گاز برای پرش  ·  ترمز برای ۷ سکه', meters: Math.ceil(QANAT.lipX - x) };
  }
  const fork = course.bypass;
  if (!fork) return;
  const secret = !!course.bridgeRavine;
  if (pending && x >= fork.gateX - 27) {
    const limit = digits.format(fork.limitKmh);
    const text = secret ? `راه کاروان با سرعت ${limit} یا کمتر` : `بالای ${limit} پرش  ·  تا ${limit} سکهٔ دوبرابر`;
    return { icon: secret ? 'sun' : 'coin', text, ready: Math.round(speed) <= fork.limitKmh,
      meters: Math.max(0, Math.ceil(fork.gateX - x)) };
  }
  if (reward) return { icon: 'sun', text: `خورشید فیروزه‌ای  ·  ${digits.format(reward)} سکه`, ready: true };
  if (pending || x < fork.gateX - 1 || x > fork.joinX) return;
  if (secret) {
    if (lower && x < fork.splitX + 18) return { icon: 'sun', text: sunClaimed ? 'راه کاروان' : 'زیر پل دنبال خورشید بگرد', ready: true };
  } else if (lower) {
    return { icon: 'coin', text: 'مسیر پایین  ·  هر سکه دو برابر', ready: true };
  } else if (x < fork.splitX + 10) {
    return { icon: 'jump', text: 'مسیر بالا  ·  آمادهٔ پرش شو', ready: true };
  }
}

// Use the same response for the crowd poses and the sound mix.
export function cheerStrength(cleanDistance: number, leading: boolean, controlledEntry: boolean): number {
  const landing = Math.max(0, Math.min(1, (55 - Math.abs(cleanDistance)) / 18));
  return Math.min(1.55, .78 + (leading ? .26 : 0) + (controlledEntry ? .55 : 0) + .58 * landing);
}
