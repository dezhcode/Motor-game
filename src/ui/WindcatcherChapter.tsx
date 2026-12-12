import { FRIDAY_NAMES, fridayArt } from '../story/dustyFridays';
import { WINDCATCHER_ENDINGS, WINDCATCHER_PANELS, WINDCATCHER_TITLE, windcatcherArt, windcatcherVoice } from '../story/windcatcherDialogue';
import { WINDCATCHER_TARGET_MS, WINDCATCHER_VILLAGE_ENTRY, qualifiedForCityRace } from '../story/windcatcherTrack';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { StoryboardChapter, usePanelVoice, type ChapterProps } from './BridgeChapter';
import { Laps, secondsGap } from './FinishOverlay';
import { lapDifference } from './RaceInstruments';
import { Plate, RallyButton, Round } from './rally/Controls';
import { BadgeIcon, Board, Cash, Confetti, fa, Layer, Sign, Stat } from './rally/Panels';

interface Result {
  skillScore?: number;
  elapsedMs: number;
  bestTimeMs: number | null;
  isNewRecord: boolean;
  lastLapDeltaMs?: number;
  entryKmh: number | null;
  cleanJump: boolean;
  prize: number;
}
interface Props extends ChapterProps {
  onPractice?: () => void;
  result?: Result;
}

export function WindcatcherChapter({ result, onPractice, ...props }: Props) {
  if (result) return <WindResult {...props} result={result} onPractice={onPractice}/>;
  return <StoryboardChapter {...props} story="windcatcher" chapter="مرحلهٔ سوم" title={WINDCATCHER_TITLE}
    ariaLabel="آماده‌سازی برای جام شهر" panels={WINDCATCHER_PANELS} art={windcatcherArt} voice={windcatcherVoice}/>;
}

function WindResult({ result, onPractice, active, muted, onToggleMute, onExit, onRace }: Props & { result: Result }) {
  const { elapsedMs, entryKmh, cleanJump, lastLapDeltaMs, bestTimeMs, isNewRecord } = result;
  const qualified = qualifiedForCityRace(elapsedMs, entryKmh);
  const ending = qualified ? WINDCATCHER_ENDINGS.qualified : WINDCATCHER_ENDINGS.retry;
  const sound = usePanelVoice(ending, windcatcherVoice(ending.audioFile), active, muted);
  const { speaker, line } = sound.line;
  const limit = WINDCATCHER_VILLAGE_ENTRY.limitKmh;
  const speedOk = entryKmh !== null && entryKmh <= limit;
  const gap = elapsedMs - WINDCATCHER_TARGET_MS;
  const delta = gap > 0 ? secondsGap(gap) + ' تا زمان هدف' : !speedOk ? 'سرعت ورود به روستا رو کم کن'
    : gap === 0 ? 'دقیقاً زمان هدف' : secondsGap(gap) + ' سریع‌تر از هدف';
  return <Layer label="نتیجهٔ پیچ بادگیرها">
    <section className="screen windEnd">
      <img className="bg" alt="" src={windcatcherArt(ending.file)}/><div className="shade"/>
      {qualified && <Confetti/>}
      <div className="windPic">
        <Sign title={WINDCATCHER_TITLE}/>
        <Round className="wind-sound" icon={muted ? 'mute' : 'sound'} aria-label={muted ? 'وصل صدا' : 'قطع صدا'} onClick={onToggleMute}/>
        {sound.audio}
        <div className="wind-stats">
          {isNewRecord ? <strong>رکورد جدید</strong> : bestTimeMs != null && <span>بهترین زمان <bdi dir="ltr">{formatTimeEnglish(bestTimeMs)}</bdi></span>}
          {lastLapDeltaMs != null && <span>{lapDifference(lastLapDeltaMs)}</span>}
        </div>
        <div className="board quote">
          <div className={'portray '+speaker}><img src={fridayArt(speaker)} alt=""/></div>
          <span className="nameTag"><Plate tone="sunny" w={248} h={71}/>{FRIDAY_NAMES[speaker]}</span>
          <p aria-live="polite">{line}</p>{sound.control}
          {sound.failed && <small role="status">صدای این قاب بارگذاری نشد.</small>}
        </div>
      </div>
      <div className="windPanel">
        <Board className="summary">
          <BadgeIcon badge={qualified ? 'trophy' : 'time'}/>
          <h2>{qualified ? 'به جام شهر رسیدی!' : 'یه دور دیگه'}</h2>
          <Laps elapsedMs={elapsedMs} comparisonMs={WINDCATCHER_TARGET_MS} label="زمان هدف"/>
          <div className={'pace' + (qualified ? '' : ' slower')}>{delta}</div>
          <Stat icon={speedOk ? 'check' : 'minus'} label="سرعت ورودی">{entryKmh === null ? 'ثبت نشد' : fa(Math.ceil(entryKmh))+' از '+fa(limit)+' مجاز'}</Stat>
          <Stat icon={cleanJump ? 'check' : 'minus'} label="فرود تمیز قنات">{cleanJump ? 'انجام شد' : 'انجام نشد'}</Stat>
          <Stat icon="helmet" label="امتیاز مهارت">{fa(result.skillScore ?? 0)}</Stat>
          <Stat icon="cup" label="جایزهٔ این دور"><Cash coins={result.prize}/></Stat>
        </Board>
        <div className="actions">
          <RallyButton tone="sunny" className="wide" w={412} h={108} icon="retry" autoFocus onClick={onRace}>تکرار</RallyButton>
          {onPractice && <RallyButton className="tiny" icon="helmet" onClick={onPractice}>تمرین پرش</RallyButton>}
          <RallyButton tone="ink" className="tiny" icon="map" onClick={onExit}>نقشه</RallyButton>
        </div>
      </div>
    </section>
  </Layer>;
}
