import { lapDifference } from './RaceInstruments';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { WINDCATCHER_ENDINGS, WINDCATCHER_PANELS, WINDCATCHER_TITLE, windcatcherArt, windcatcherVoice } from '../story/windcatcherDialogue';
import { WINDCATCHER_TARGET_MS, WINDCATCHER_VILLAGE_ENTRY, qualifiedForCityRace } from '../story/windcatcherTrack';
import { StoryboardChapter } from './BridgeChapter';
import { MenuButton, menuNumber } from './MenuControls';

interface Props {
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRace: () => void;
  onExit: () => void;
  onPractice?: () => void;
  result?: {
    skillScore?: number;
    elapsedMs: number; bestTimeMs: number | null; isNewRecord: boolean;
    lastLapDeltaMs?: number;
    entryKmh: number | null; cleanJump: boolean; prize: number;
  };
}

export function WindcatcherChapter({ result, onPractice, ...props }: Props) {
  const ending = result && (qualifiedForCityRace(result.elapsedMs, result.entryKmh) ? WINDCATCHER_ENDINGS.qualified : WINDCATCHER_ENDINGS.retry);
  return <StoryboardChapter
    {...props}
    chapter="مرحلهٔ سوم"
    title={WINDCATCHER_TITLE}
    ariaLabel={ending ? 'نتیجهٔ پیچ بادگیرها' : 'آماده‌سازی برای جام شهر'}
    panels={ending ? [ending] : WINDCATCHER_PANELS}
    art={windcatcherArt}
    voice={windcatcherVoice}
    finalAction={ending ? 'دوباره بازی کن' : 'شروع مرحله'}
    resultDetails={result && (
      <p className="windcatcher-result" role="status">
        <span>زمان این دور <bdi>{formatTimeEnglish(result.elapsedMs)}</bdi></span>
        <span>زمان هدف <bdi>{formatTimeEnglish(WINDCATCHER_TARGET_MS)}</bdi></span>
        {result.entryKmh !== null && <span>سرعت ورود <bdi>{menuNumber.format(Math.ceil(result.entryKmh))}</bdi>
          {' از '}{menuNumber.format(WINDCATCHER_VILLAGE_ENTRY.limitKmh)} مجاز</span>}
        <span>جایزهٔ دور {menuNumber.format(result.prize)} سکه</span>
        {result.lastLapDeltaMs !== undefined && <span>{lapDifference(result.lastLapDeltaMs)}</span>}
        {result.cleanJump && <strong>فرود تمیز قنات</strong>}
        {result.bestTimeMs !== null && !result.isNewRecord && <span>بهترین <bdi>{formatTimeEnglish(result.bestTimeMs)}</bdi></span>}
        {!!result.skillScore && <span>{menuNumber.format(result.skillScore)} امتیاز مهارت</span>}
        {onPractice && <MenuButton className="friday-action" onClick={onPractice}>تمرین همین پرش</MenuButton>}
        {result.isNewRecord && <strong>رکورد جدید</strong>}
      </p>
    )}
  />;
}
