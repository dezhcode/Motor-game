import type { StoryboardPanel } from './storyboard';

export const WINDCATCHER_TITLE = 'پیچ بادگیرها';

export function windcatcherArt(file: string): string {
  return new URL(`./assets/art/story/windcatcher/${file}.webp`, document.baseURI).href;
}

export function windcatcherVoice(file: string): string {
  return new URL(`./assets/audio/windcatcher/${file}.mp3`, document.baseURI).href;
}

const scenes = {
  '01': { file: '01', title: 'جلوی اعلان جام شهر', start: 0,
    dialogue: [
      { start: 0.160, end: 6.165, speaker: 'arash', line: "جمعه، ساعت نه صبح… فکر می‌کردم تا مسابقهٔ شهر بیشتر وقت داریم." },
      { start: 6.400, end: 12.125, speaker: 'raha', line: "پایینش رو بخون. نوشته شرط ورود، ثبت رکورد توی پیچ بادگیرهاست." },
      { start: 12.360, end: 17.175, speaker: 'arash', line: "خب، تا جمعه وقت داریم یه دور درست‌وحسابی بزنیم." },
      { start: 17.410, end: 21.865, speaker: 'raha', line: "یه دور؟ اول بریم ببینیم دور اولمون چند می‌شه." },
    ], duration: 22.185,
  },
  '02': { file: '02', title: 'کنار خط شروع', start: 0,
    dialogue: [
      { start: 0.160, end: 3.835, speaker: 'arash', line: "کرنومترم آوردی؟ جدی گرفتی‌ها." },
      { start: 4.070, end: 7.835, speaker: 'raha', line: "از روی این خط که رد شدی، زمانت رو می‌گیرم." },
      { start: 8.070, end: 10.475, speaker: 'arash', line: "اگه ازت زدم جلو چی؟" },
      { start: 10.710, end: 17.005, speaker: 'raha', line: "جلو زدن باشه واسه شهر. امروز قرارمون اینه که جفتمون به زمان ورودی برسیم." },
      { start: 17.240, end: 20.965, speaker: 'arash', line: "قبوله. سه، دو، یک… بریم!" },
    ], duration: 21.285,
  },
  '03': { file: '03', title: 'خروج از آبادی', start: 0,
    dialogue: [
      { start: 0.160, end: 5.025, speaker: 'raha', line: "از سنگ‌فرش که رد شدی، کم‌کم گاز بده. خاک اینجا شُلّه." },
      { start: 5.260, end: 8.585, speaker: 'arash', line: "گرفتم. باد هم تازه از اینجا شروع شد." },
    ], duration: 8.905,
  },
  '04': { file: '04', title: 'سربالایی دوپله‌ای', start: 0,
    dialogue: [
      { start: 0.160, end: 1.805, speaker: 'arash', line: "همین بود سربالایی؟" },
      { start: 2.040, end: 8.195, speaker: 'raha', line: "اون اولیش بود! رو این تیکهٔ صاف شتاب بگیر، شیب بعدی شنیه." },
    ], duration: 8.515,
  },
  '05': { file: '05', title: 'گذرگاه قَنات', start: 0,
    dialogue: [
      { start: 0.160, end: 9.355, speaker: 'raha', line: "اگه شتاب داری، از لبه بپر. اگه سرعتت کمه، از کف گودی برو. هر دو راه می‌رسن به قوطی بنزین." },
    ], duration: 9.675,
  },
  '06': { file: '06', title: 'روستای مقصد و خط پایان', start: 0,
    dialogue: [
      { start: 0.160, end: 3.135, speaker: 'raha', line: "دو تا موج مونده، بعدش خطه!" },
    ], duration: 3.455,
  },
  'qualified': { file: 'qualified', title: 'زمان ورودی ثبت شد', start: 0,
    dialogue: [
      { start: 0.160, end: 4.475, speaker: 'raha', line: "شد، هفده! زمان ورودی رو زدی." },
      { start: 4.710, end: 7.685, speaker: 'arash', line: "بالاخره «هفده» به یه دردی خورد." },
      { start: 7.920, end: 12.585, speaker: 'raha', line: "جمعه هم همین شماره رو بزن. توی شلوغی پیدات کنم." },
    ], duration: 12.905,
  },
  'retry': { file: 'retry', title: 'یک دور دیگر', start: 0,
    dialogue: [
      { start: 0.160, end: 2.016, speaker: 'arash', line: "چقدر کم آوردم؟" },
      { start: 2.251, end: 7.406, speaker: 'raha', line: "زمانت رو داریم. یه دور دیگه بزن، بعد با همین دور مقایسه‌اش می‌کنیم." },
      { start: 7.641, end: 11.247, speaker: 'arash', line: "بریم. این دفعه قبل از شیب دوم شتاب می‌گیرم." },
    ], duration: 11.567,
  },
  'clean': { file: 'clean', title: 'فرود تمیز', start: 0,
    dialogue: [
      { start: 0.160, end: 2.835, speaker: 'arash', line: "آخ که این فرود چسبید!" },
    ], duration: 3.155,
  },
  'low': { file: 'low', title: 'از کف قنات', start: 0,
    dialogue: [
      { start: 0.160, end: 2.435, speaker: 'arash', line: "از پایین می‌رم. اون‌طرف می‌بینمت!" },
    ], duration: 2.755,
  },
} as const satisfies Record<string, StoryboardPanel & { duration: number }>;

// The countdown ends the prologue. Cues 03–06 belong to the live ride only.
export const WINDCATCHER_PANELS = [scenes['01'], scenes['02']] as const;
export const WINDCATCHER_ENDINGS = { qualified: { ...scenes.qualified, file: '06', audioFile: 'qualified' },
  retry: { ...scenes.retry, file: '06', audioFile: 'retry' }, };

export const WINDCATCHER_RIDE_LINES = { windExit: scenes['03'], windClimb: scenes['04'],
  windQanat: { ...scenes['05'], dialogue: [
    { start: .16, end: 3.37, speaker: 'raha', line: 'اگه شتاب داری، از لبه بپر.' },
    { start: 3.37, end: 6.84, speaker: 'raha', line: 'اگه سرعتت کمه، از کف گودی برو.' },
    { start: 6.84, end: 9.355, speaker: 'raha', line: 'هر دو راه می‌رسن به قوطی بنزین.' },
  ] }, windFinish: scenes['06'], windClean: scenes.clean, windLow: scenes.low } as const;
export type WindcatcherRideLine = keyof typeof WINDCATCHER_RIDE_LINES;
