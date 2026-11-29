export const BRIDGE_TITLE = 'پل چوبی';
export const BRIDGE_SHOTS = [
  { start: 0, file: '01', title: 'کنار گاراژ' },
  { start: 6.917, file: '02', title: 'شمارهٔ هفده' },
  { start: 24.292, file: '03', title: 'برچسب موتور' },
  { start: 37.341, file: '04', title: 'قرار کنار پل' },
] as const;

export const BRIDGE_DIALOGUE = [
  { start: 0.790, end: 2.210, speaker: 'raha', line: "تازه‌واردی؟" },
  { start: 2.370, end: 6.390, speaker: 'arash', line: "آره، اولین بارمه اینجا مسابقه می‌دم. خیلی معلوم بود؟" },
  { start: 7.297, end: 14.167, speaker: 'raha', line: "شماره‌تو تا حالا ندیده بودم. از اول مسابقه هم هی می‌گفتم «هفده». اسم داری دیگه؟" },
  { start: 14.327, end: 18.585, speaker: 'arash', line: "آرش. ولی اگه وسط مسابقه صدام کنی، جواب نمی‌دم." },
  { start: 18.877, end: 23.757, speaker: 'raha', line: "خیالت راحت، من وسط مسابقه حرف نمی‌زنم. رها هستم." },
  { start: 24.672, end: 27.442, speaker: 'raha', line: "بده ببینم... زیرش خاک رفته." },
  { start: 27.602, end: 32.710, speaker: 'arash', line: "خاله‌م چسبونده. گفته اگه کج شد، دست نزن. خودم درستش می‌کنم." },
  { start: 32.870, end: 36.810, speaker: 'raha', line: "پس دست نمی‌زنم. من با خالهٔ کسی درنمی‌افتم." },
  { start: 38.131, end: 39.751, speaker: 'arash', line: "این همون پُله؟!" },
  { start: 40.531, end: 48.191, speaker: 'raha', line: "آره. از اینجا صاف به نظر میاد، ولی ورودی‌ش یه افت کوچیک داره. فردا زودتر بیا، نشونت می‌دم." },
  { start: 48.351, end: 51.501, speaker: 'arash', line: "مسیر رو بهم نشون می‌دی که راحت‌تر ازت بزنم جلو؟" },
  { start: 51.661, end: 55.371, speaker: 'raha', line: "مسیر رو نشونت می‌دم. جلو زدنش با خودت." },
  { start: 55.531, end: 58.261, speaker: 'arash', line: "هر کی عقب افتاد، چای با اون." },
  { start: 58.421, end: 60.931, speaker: 'raha', line: "قبوله، شماره هفده." },
] as const;

export const BRIDGE_PANELS = BRIDGE_SHOTS.map((shot, index) => ({
  ...shot,
  dialogue: BRIDGE_DIALOGUE.filter(cue => cue.start >= shot.start &&
    cue.start < (BRIDGE_SHOTS[index + 1]?.start ?? Infinity)),
}));

const STORYBOARD_ASSET_VERSION = '2';

export function bridgeArt(file: string): string {
  return new URL(`./assets/art/story/bridge/${file}.webp?v=${STORYBOARD_ASSET_VERSION}`, document.baseURI).href;
}
export function bridgeVoice(file: string): string {
  return new URL(`./assets/audio/bridge/${file}.mp3?v=${STORYBOARD_ASSET_VERSION}`, document.baseURI).href;
}
