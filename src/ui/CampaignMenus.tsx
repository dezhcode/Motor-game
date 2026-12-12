import { paintedUrl } from '../artwork/paintedManifest';
import { BRIDGE_GOALS } from '../story/bridgeGoals';
import { useState } from 'react';
import { FRIDAY_COMPLETE, FRIDAY_TITLE } from '../story/dustyFridays';
import { BRIDGE_TITLE } from '../story/bridgeDialogue';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TITLE } from '../story/windcatcherDialogue';
import { WINDCATCHER_RECOMMENDED, WINDCATCHER_TARGET_MS, WINDCATCHER_TRACK, WINDCATCHER_VILLAGE_ENTRY } from '../story/windcatcherTrack';
import { formatTimeEnglish, loadBestTimeMs } from '../storage/bestTimeStorage';
import { campaignStageStatus, type CampaignStage, type GarageProgress } from '../storage/garageStorage';
import { VEHICLES } from '../vehicles/vehicleCatalog';
import { MenuButton, MenuIcon, menuNumber } from './MenuControls';
import { CampaignCover, type CampaignCoverId } from './CampaignCover';

interface CampaignActions {
  onBack: () => void;
  onGarage: () => void;
}

const stages = [
  { id: 'friday', title: 'مسابقهٔ آبادی', art: 'stage-village', track: FRIDAY_TRACK, unlockHint: '',
    description: 'از بالای تپه بپر یا قبل از دوراهی ترمز بگیر و پایین تپه سکهٔ دوبرابر بگیر.' },
  { id: 'bridge', title: BRIDGE_TITLE, art: 'stage-bridge', track: BRIDGE_TRACK, unlockHint: 'مسابقهٔ آبادی را تمام کن',
    description: 'تا آبادی بعدی با رها مسابقه بده. پیش از پل، کنار نشان فیروزه‌ای سرعتت رو کم کن.' },
  { id: 'windcatcher', title: WINDCATCHER_TITLE, art: 'stage-windcatcher', track: WINDCATCHER_TRACK, unlockHint: 'مسابقهٔ پل چوبی را تمام کن',
    description: `از قنات بگذر و با حداکثر ${menuNumber.format(WINDCATCHER_VILLAGE_ENTRY.limitKmh)} کیلومتر بر ساعت وارد آبادی شو.` },
] satisfies ReadonlyArray<{
  id: CampaignStage;
  title: string;
  description: string;
  art: CampaignCoverId;
  track: typeof FRIDAY_TRACK;
  unlockHint: string;
}>;

export function ModeMenu({ onBack, onGarage, onStory, onStart, onTimeTrial }: CampaignActions & {
  onStory: () => void;
  onStart: () => void;
  onTimeTrial: () => void;
}) {
  return (
    <>
      <div className="front-gallery">
        <button type="button" className="front-picture front-featured" onClick={onStory}>
          <CampaignCover id="mode-story" />
          <h2><MenuIcon name="book" />داستانی</h2><p>فصل‌ها و مسابقه‌های آرش</p>
        </button>
        <article className="front-picture front-locked">
          <CampaignCover id="mode-endless" /><span className="front-ribbon">به‌زودی</span>
          <h2><MenuIcon name="infinity" />بی‌نهایت</h2><p>تا جایی که سوخت داری بران</p>
        </article>
        <button type="button" className="front-picture front-trial" onClick={onTimeTrial}>
          <CampaignCover id="mode-timed" /><span className="front-ribbon">۳ ایستگاه</span>
          <h2><MenuIcon name="clock" />زمانی</h2><p>هر ایستگاه ۷ ثانیه بهت وقت می‌ده</p>
        </button>
      </div>
      <footer className="front-footer">
        <div><MenuButton tone="amber" icon="play" onClick={onStart}>شروع مسیر</MenuButton><MenuButton onClick={onBack}>خانه</MenuButton></div>
        <MenuButton tone="teal" icon="garage" onClick={onGarage}>گاراژ</MenuButton>
      </footer>
    </>
  );
}

export function ChapterMenu({ progress, onBack, onGarage, onStages }: CampaignActions & {
  progress: GarageProgress;
  onStages: () => void;
}) {
  const finished = campaignStageStatus(progress).friday === 'complete';
  return (
    <>
      <div className="front-gallery">
        <button type="button" className="front-picture front-featured" onClick={onStages}>
          <CampaignCover id="chapter-friday" />
          <span className="front-ribbon">فصل ۱</span>
          <h2>{FRIDAY_TITLE}</h2><p>{finished ? 'مرحلهٔ اول کامل شد' : 'مسابقهٔ آبادی'}</p>
        </button>
        {([
          ['گذرگاه کاروان', 'chapter-caravan'],
          ['راه بادگیرها', 'chapter-windcatcher'],
        ] as const).map(([title, artwork], i) => (
          <article className="front-picture front-locked" key={title}>
            <CampaignCover id={artwork} />
            <span className="front-ribbon">فصل {menuNumber.format(i + 2)}</span>
            <span className="front-lock"><MenuIcon name="lock" /></span>
            <h2>{title}</h2><p>به‌زودی</p>
          </article>
        ))}
      </div>
      <footer className="front-footer">
        <div><MenuButton tone="amber" icon="play" onClick={onStages}>ورود به فصل</MenuButton><MenuButton onClick={onBack}>برگشت</MenuButton></div>
        <MenuButton tone="teal" icon="garage" onClick={onGarage}>گاراژ</MenuButton>
      </footer>
    </>
  );
}

export function StageMenu({ progress, onBack, onGarage, onStory, onReplay, onBridgeStory, onWindcatcherStory }: CampaignActions & {
  progress: GarageProgress;
  onStory: () => void;
  onReplay: () => void;
  onBridgeStory: () => void;
  onWindcatcherStory: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const stage = stages[selected];
  const scene = progress.friday?.scene ?? 0;
  const statusByStage = campaignStageStatus(progress);
  const locked = statusByStage[stage.id] === 'locked';
  const bridgeBest = stage.id === 'bridge' && !locked ? loadBestTimeMs('motorcycle', 'wooden-bridge') : null;
  const windcatcherBest = stage.id === 'windcatcher' && !locked ? loadBestTimeMs('motorcycle', 'windcatcher-bend') : null;
  const canReplay = stage.id === 'friday' && scene === FRIDAY_COMPLETE;
  const action = selected > 0 ? 'شروع مرحله' : canReplay ? 'تکرار مسابقه' : scene ? 'ادامهٔ داستان' : 'شروع مرحله';
  return (
    <>
      <div className="front-stage-layout">
        <div className="front-stage-list" aria-label="مرحله‌ها">
          {stages.map(({ id, title, unlockHint }, index) => {
            const rowLocked = statusByStage[id] === 'locked';
            const rowComplete = statusByStage[id] === 'complete';
            const status = rowLocked ? `قفل است · ${unlockHint}` : rowComplete ? 'مسابقه تمام شده' : 'آمادهٔ شروع';
            return (
              <button type="button" className={`front-stage-row${index === selected ? ' is-current' : ''}${rowLocked ? ' is-locked' : ''}`}
                aria-pressed={index === selected} key={title} onClick={() => setSelected(index)}>
                <span className="front-stage-index">{menuNumber.format(index + 1)}</span>
                <span><strong>{title}</strong><small>{status}</small></span>
                <MenuIcon name={rowLocked ? 'lock' : rowComplete ? 'check' : 'play'} />
              </button>
            );
          })}
        </div>
        <article className="front-stage-sheet">
          <CampaignCover id={stage.art} />
          <h2>{stage.title}</h2><p>{stage.description}</p>
          <div className="front-stage-data">
            {locked ? <span>{stage.unlockHint}</span> : <><span>{menuNumber.format(stage.track.finishX - stage.track.startX)} متر</span>{
              stage.id === 'bridge' && progress.caravanSun
                ? <span className="caravan-medal"><img src={paintedUrl('caravanSun')} alt="" />خورشید فیروزه‌ای</span>
                : <span>موتور کویری</span>}{selected === 1 && bridgeBest !== null && <span dir="ltr">{formatTimeEnglish(bridgeBest)}</span>}
              {selected === 2 && <span>هدف <bdi>{formatTimeEnglish(WINDCATCHER_TARGET_MS)}</bdi></span>}
              {selected === 2 && windcatcherBest !== null && <span>بهترین <bdi>{formatTimeEnglish(windcatcherBest)}</bdi></span>}</>}
          </div>
          {selected === 2 && !locked && <p>پیشنهاد گاراژ · موتور سطح {menuNumber.format(WINDCATCHER_RECOMMENDED.engine)}،
            تایر سطح {menuNumber.format(WINDCATCHER_RECOMMENDED.tires)} و ترمز سطح {menuNumber.format(WINDCATCHER_RECOMMENDED.brakes)}</p>}
          {selected === 1 && !locked && (
            <ul className="front-bridge-goals" aria-label="هدف‌های مرحله">
              {BRIDGE_GOALS.map(goal => {
                const claimed = progress.bridgeGoals?.includes(goal.id);
                return <li key={goal.id}>
                  <span>{goal.label}</span>
                  <strong>{claimed ? 'گرفته شد' : `${menuNumber.format(goal.coins)} سکه`}</strong>
                </li>;
              })}
            </ul>
          )}
        </article>
      </div>
      <footer className="front-footer">
        <div>
          <MenuButton tone="amber" icon={locked ? 'lock' : 'play'} disabled={locked} onClick={selected === 2 ? onWindcatcherStory : selected === 1 ? onBridgeStory : canReplay ? onReplay : onStory}>{locked ? 'مرحله قفل است' : action}</MenuButton>
          {canReplay && !locked && <MenuButton onClick={onStory}>پایان داستان</MenuButton>}
          <MenuButton onClick={onBack}>فصل‌ها</MenuButton>
        </div>
        <div><MenuButton tone="teal" icon="garage" onClick={onGarage}>گاراژ</MenuButton><span className="front-footer-note">{VEHICLES[progress.selected].name}</span></div>
      </footer>
    </>
  );
}
