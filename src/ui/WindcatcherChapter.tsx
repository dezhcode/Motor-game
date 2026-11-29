import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { WINDCATCHER_ENDINGS, WINDCATCHER_PANELS, WINDCATCHER_TITLE, windcatcherArt, windcatcherVoice } from '../story/windcatcherDialogue';
import { WINDCATCHER_TARGET_MS, qualifiedForCityRace } from '../story/windcatcherTrack';
import { StoryboardChapter } from './BridgeChapter';

interface Props {
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRace: () => void;
  onExit: () => void;
  result?: { elapsedMs: number; bestTimeMs: number | null; isNewRecord: boolean };
}

export function WindcatcherChapter({ result, ...props }: Props) {
  const ending = result && (qualifiedForCityRace(result.elapsedMs) ? WINDCATCHER_ENDINGS.qualified : WINDCATCHER_ENDINGS.retry);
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
        <span>زمان ورودی <bdi>{formatTimeEnglish(WINDCATCHER_TARGET_MS)}</bdi></span>
        {result.bestTimeMs !== null && <span>بهترین <bdi>{formatTimeEnglish(result.bestTimeMs)}</bdi></span>}
        {result.isNewRecord && <strong>رکورد جدید</strong>}
      </p>
    )}
  />;
}
