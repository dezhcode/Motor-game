import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HudSnapshot } from '../game/GameEngine';
import { saveBestTimeIfFaster } from '../storage/bestTimeStorage';
import { BRIDGE_PANELS } from '../story/bridgeDialogue';
import { WINDCATCHER_PANELS, WINDCATCHER_RIDE_LINES } from '../story/windcatcherDialogue';
import { WINDCATCHER_CUES, WINDCATCHER_TARGET_MS, WINDCATCHER_VILLAGE_ENTRY } from '../story/windcatcherTrack';
import { FinishOverlay, earnedStars } from '../ui/FinishOverlay';
import { WindcatcherChapter } from '../ui/WindcatcherChapter';

const noop = () => {};
const chapter = { active: true, muted: false, onToggleMute: noop, onRace: noop, onExit: noop };
const finish: HudSnapshot = {
  mode: 'race', phase: 'finished', vehicleId: 'motorcycle', elapsedMs: 26000, bestTimeMs: 24000, isNewRecord: false,
  progressRatio: 1, crashReason: null, activeHint: null, tutorialVisible: false, tutorialDone: true, tutorialState: null,
  hasPausedRaceProgress: false, muted: false, hapticsEnabled: true, speedKmh: 0, distanceM: 320, distanceToFinishM: 0,
  coins: 5, fuelRatio: .1, coinPulse: 0, fuelPulse: 0,
};
const result = (hud: HudSnapshot) => renderToStaticMarkup(
  <FinishOverlay hud={hud} summary={null} onReplay={noop} onExitToMenu={noop}/>
);

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('document', { baseURI: 'https://game.invalid/Motor-game/' });
  vi.stubGlobal('window', { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } });
});
afterEach(() => vi.unstubAllGlobals());

it('ends the prologue on Arash’s countdown and keeps the remaining cues on the track', () => {
  expect(WINDCATCHER_PANELS.map(p => p.file)).toEqual(['01','02']);
  expect(WINDCATCHER_PANELS[1].dialogue.at(-1)).toMatchObject({ speaker: 'arash', line: 'قبوله. سه، دو، یک… بریم!' });
  expect(WINDCATCHER_CUES.map(([, key]) => WINDCATCHER_RIDE_LINES[key].file)).toEqual(['03','04','05','06']);
  expect(BRIDGE_PANELS.map(p => p.file)).toEqual(['01','02','03','04']);
  const html = renderToStaticMarkup(<WindcatcherChapter {...chapter}/>);
  expect(html).toContain('قاب ۱ از ۲');
  expect(html).not.toContain('03.webp');
});

it.each([[0, 0, 'qualified'], [1, 0, 'retry'], [0, 1, 'retry']] as const)(
  'retains the voiced ending with time offset %d and entry speed offset %d', (time, speed, ending) => {
    const html = renderToStaticMarkup(<WindcatcherChapter {...chapter} result={{
      elapsedMs: WINDCATCHER_TARGET_MS + time, entryKmh: WINDCATCHER_VILLAGE_ENTRY.limitKmh + speed,
      bestTimeMs: null, isNewRecord: false, cleanJump: false, prize: 90,
    }}/>);
    expect(html).toContain('/story/windcatcher/06.webp');
    expect(html).toContain('/audio/windcatcher/' + ending + '.mp3');
    expect(html).not.toContain('شروع مرحله');
  });

it('keeps the free and timed thresholds inclusive and independent', () => {
  expect([24000,24001,32000,32001].map(elapsedMs => earnedStars({ mode:'race', elapsedMs }))).toEqual([3,2,2,1]);
  expect([3000,2999,1000,999].map(remainingMs => earnedStars({
    mode:'timed', elapsedMs:12000, trial:{ remainingMs, gates:3, cleanJumps:0, expired:false, nextGateM:null, bonusMs:0 },
  }))).toEqual([3,2,2,1]);
});

it('counts achieved bridge goals, including previously awarded goals, without promising another payout', () => {
  const html = result({ ...finish, mode:'bridge', racePlace:2, bridgeGoals:[
    { id:'win', achieved:false, previouslyClaimed:false, earned:0 },
    { id:'landing', achieved:true, previouslyClaimed:true, earned:0 },
    { id:'time', achieved:true, previouslyClaimed:false, earned:30 },
  ] });
  expect(html).toContain('۲ از ۳ ستاره');
  expect(html).toContain('قبلاً گرفتی');
  expect(html).toContain('+۳۰');
  expect(html).not.toContain('+۲۵');
  expect(result({ ...finish, mode:'bridge', bridgeGoals:[] })).toContain('۰ از ۳ ستاره');
});

it('compares with the old time when a record changes and only shows the ribbon on a real record', () => {
  expect(saveBestTimeIfFaster(26000).previousBestTimeMs).toBeNull();
  const record = saveBestTimeIfFaster(23870);
  const html = result({ ...finish, ...record, elapsedMs:23870 });
  expect(html).toContain('رکورد جدید');
  expect(html).toContain('00:26.00');
  expect(html).toContain('00:23.87');
  const next = result({ ...finish, ...saveBestTimeIfFaster(24000), elapsedMs:24000 });
  expect(next).toContain('۳ از ۳ ستاره');
  expect(next).not.toContain('رکورد جدید');
});
