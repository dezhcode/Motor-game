export const BRIDGE_TITLE = 'پل چوبی';
export const BRIDGE_SHOTS = [
  { start: 0, file: '01', title: 'کنار گاراژ' },
  { start: 6.917, file: '02', title: 'شمارهٔ هفده' },
  { start: 24.292, file: '03', title: 'برچسب موتور' },
  { start: 36.833, file: '04', title: 'قرار کنار پل' },
] as const;

export const BRIDGE_DIALOGUE = [
  { start: 0.790, end: 2.210, speaker: "رها", line: "تازه‌واردی؟" },
  { start: 2.370, end: 6.390, speaker: "آرش", line: "آره، اولین بارمه اینجا مسابقه می‌دم. خیلی معلوم بود؟" },
  { start: 7.297, end: 14.167, speaker: "رها", line: "شماره‌تو تا حالا ندیده بودم. از اول مسابقه هم هی می‌گفتم «هفده». اسم داری دیگه؟" },
  { start: 14.327, end: 18.717, speaker: "آرش", line: "آرش. ولی اگه وسط مسابقه صدام کنی، جواب نمی‌دم." },
  { start: 18.877, end: 23.757, speaker: "رها", line: "خیالت راحت، من وسط مسابقه حرف نمی‌زنم. رها هستم." },
  { start: 24.672, end: 27.442, speaker: "رها", line: "بده ببینم... زیرش خاک رفته." },
  { start: 27.602, end: 32.202, speaker: "آرش", line: "خاله‌م چسبونده. گفته اگه کج شد دست نزن، خودم درستش می‌کنم." },
  { start: 32.362, end: 36.302, speaker: "رها", line: "پس دست نمی‌زنم. من با خالهٔ کسی درنمی‌افتم." },
  { start: 37.623, end: 39.863, speaker: "آرش", line: "مرحلهٔ بعد از همون پله؟" },
  { start: 40.023, end: 47.683, speaker: "رها", line: "آره. از اینجا صاف به نظر میاد، ولی ورودی‌ش یه افت کوچیک داره. فردا زودتر بیا، نشونت می‌دم." },
  { start: 47.843, end: 50.993, speaker: "آرش", line: "مسیر رو بهم نشون می‌دی که راحت‌تر ازت بزنم جلو؟" },
  { start: 51.153, end: 54.863, speaker: "رها", line: "مسیر رو نشونت می‌دم. جلو زدنش با خودت." },
  { start: 55.023, end: 57.753, speaker: "آرش", line: "هر کی عقب افتاد، چای با اون." },
  { start: 57.913, end: 59.823, speaker: "رها", line: "قبوله، هفده." },
] as const;

export function bridgeArt(file: string): string {
  return new URL(`./assets/art/story/bridge/${file}.webp`, document.baseURI).href;
}
export function bridgeVoice(): string {
  return new URL('./assets/audio/bridge/first-conversation.mp3', document.baseURI).href;
}
