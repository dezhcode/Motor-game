import type { Skill, SkillAward } from './RidingSkills';

// First rotation at local midnight on Friday. The timeline is Tehran time
// even when a phone or browser has a different default timezone.
const WEEK_MS = 7 * 86400000;
const FIRST = Date.parse('2026-12-11T00:00:00+03:30');
const KEY = 'kavirsavar_friday_challenges_v1';
export const weekIndex = (ms: number) => Math.floor((ms - FIRST) / WEEK_MS);
export const nextFriday = (week: number) => FIRST + (week + 1) * WEEK_MS;

export const PAINTS = [
  ['انار', '#a42923', '#ffcd6a'], ['آسمان شب', '#194067', '#8cf6dc'], ['یوز کویر', '#f4a122', '#322038'],
  ['یشم', '#066446', '#ffe09a'], ['شفق', '#733974', '#ffb887'], ['رعد', '#202f44', '#fff687'],
  ['خورشید', '#cb5221', '#fff2b6'], ['کاروان', '#463977', '#f7c18f'], ['دریاچهٔ نمک', '#dde8e6', '#176474'],
  ['لاله', '#b92b57', '#ffeca2'], ['کوهستان', '#22646f', '#e1fbff'], ['نخلستان', '#214034', '#f8cb55'],
] as const;

type GoalKind = Skill | 'timed' | 'finish' | 'score';
type GoalSpec = [GoalKind, number, string];
const rotations: GoalSpec[][] = [
  [['sand', 3, 'سه بار ۱۰ متر روی شن تعادل بگیر'], ['long', 4, 'چهار پرش ۸ متری انجام بده'], ['timed', 2, 'دو مسابقهٔ زمانی رو تموم کن']],
  [['wheelie', 2, 'دو تک‌چرخ ۵ متری بزن'], ['coast', 2, 'دو بار بخش بدون ترمز رو رد کن'], ['score', 900, '۹۰۰ امتیاز مهارت جمع کن']],
  [['long', 3, 'سه پرش ۸ متری انجام بده'], ['clean', 2, 'دو بار فرود نرم داشته باش'], ['finish', 2, 'دو مسابقه رو به پایان برسون']],
  [['coast', 3, 'سه بار از بخش بدون ترمز بگذر'], ['wheelie', 3, 'سه تک‌چرخ ۵ متری بزن'], ['timed', 2, 'دو مسابقهٔ زمانی رو تموم کن']],
];

export function challenges(week: number) {
  const set = ((week % rotations.length) + rotations.length) % rotations.length;
  return rotations[set].map(([kind, target, label], i) => ({ kind, target, label, paint: set * 3 + i }));
}

export interface RiderBook {
  week: number;
  counts: number[];
  unlocked: number[];
  equipped: number | null;
  best: number;
  total: number;
  ghost: boolean;
}

const count = (n: unknown): number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0;
export function readBook(raw: unknown, now: number): RiderBook {
  const data = raw && typeof raw === 'object' ? raw as Partial<RiderBook> : {};
  const week = weekIndex(now);
  const unlocked = PAINTS.map((_, i) => i).filter(i => Array.isArray(data.unlocked) && data.unlocked.includes(i));
  const counts = challenges(week).map(({ target }, i) =>
    week === data.week && Array.isArray(data.counts) ? Math.min(target, count(data.counts[i])) : 0);
  return { week, counts, unlocked, best: count(data.best), total: count(data.total), ghost: data.ghost !== false,
    equipped: typeof data.equipped === 'number' && unlocked.includes(data.equipped) ? data.equipped : null };
}

let memory: RiderBook | undefined;
let unsaved = false;
export function loadBook(now = Date.now()): RiderBook {
  if (!unsaved) {
    try { return readBook(JSON.parse(window.localStorage.getItem(KEY) ?? 'null'), now); }
    catch { /* Continue in memory if the browser disallows storage. */ }
  }
  return readBook(memory, now);
}

function save(book: RiderBook) {
  memory = book;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(book));
    unsaved = false;
  } catch { unsaved = true; }
  return book;
}

export function selectPaint(paint: number | null) {
  const book = loadBook();
  if (paint !== null && !book.unlocked.includes(paint)) return book;
  return save({ ...book, equipped: paint });
}

export function toggleGhost() {
  const book = loadBook();
  return save({ ...book, ghost: !book.ghost });
}

type Activity = { award: SkillAward; score: number } | { finish: true; timed: boolean };
export function logActivity(event: Activity, now = Date.now()): number | undefined {
  const book = loadBook(now);
  if ('award' in event) {
    book.best = Math.max(book.best, event.score);
    book.total += event.award.points;
  }
  let reward: number | undefined;
  for (const [i, goal] of challenges(book.week).entries()) {
    if (book.counts[i] >= goal.target) continue;
    const increment = 'award' in event
      ? goal.kind === 'score' ? event.award.points : Number(goal.kind === event.award.skill)
      : Number(goal.kind === 'finish' || (goal.kind === 'timed' && event.timed));
    if (!increment) continue;
    book.counts[i] = Math.min(goal.target, book.counts[i] + increment);
    if (book.counts[i] === goal.target && !book.unlocked.includes(goal.paint)) {
      book.unlocked.push(goal.paint);
      reward = goal.paint;
    }
  }
  save(book);
  return reward;
}
