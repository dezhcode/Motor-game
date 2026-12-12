import { paintedUrl } from '../artwork/paintedManifest';
import { BRIDGE_GOALS } from '../story/bridgeGoals';
import { useState, type CSSProperties } from 'react';
import { FRIDAY_COMPLETE, FRIDAY_TITLE } from '../story/dustyFridays';
import { BRIDGE_TITLE } from '../story/bridgeDialogue';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TITLE } from '../story/windcatcherDialogue';
import { WINDCATCHER_RECOMMENDED, WINDCATCHER_TARGET_MS, WINDCATCHER_TRACK, WINDCATCHER_VILLAGE_ENTRY } from '../story/windcatcherTrack';
import { formatTimeEnglish, loadBestTimeMs } from '../storage/bestTimeStorage';
import { campaignStageStatus, type CampaignStage, type GarageProgress } from '../storage/garageStorage';
import { menuArt, menuNumber } from './MenuControls';
import { CampaignCover, type CampaignCoverId } from './CampaignCover';
import { Icon, Plate, RallyButton, Stamp } from './rally/Controls';
import { FlagPin } from './rally/Decor';
import { travelMap } from './rally/TravelArt';

interface CampaignActions {
  onGarage: () => void;
}

export const stages = [
  { id: 'friday', title: 'مسابقهٔ آبادی', art: 'stage-village', track: FRIDAY_TRACK, unlockHint: '',
    description: 'از تپه بپر یا از راه پایین، سکهٔ دوبرابر بگیر.' },
  { id: 'bridge', title: BRIDGE_TITLE, art: 'stage-bridge', track: BRIDGE_TRACK, unlockHint: 'مسابقهٔ آبادی را تمام کن',
    description: 'پیش از پل سرعت کم کن و زودتر از رها به آبادی بعدی برس.' },
  { id: 'windcatcher', title: WINDCATCHER_TITLE, art: 'stage-windcatcher', track: WINDCATCHER_TRACK, unlockHint: 'مسابقهٔ پل چوبی را تمام کن',
    description: `با حداکثر ${menuNumber.format(WINDCATCHER_VILLAGE_ENTRY.limitKmh)} کیلومتر بر ساعت وارد آبادی شو.` },
] satisfies ReadonlyArray<{
  id: CampaignStage;
  title: string;
  description: string;
  art: CampaignCoverId;
  track: typeof FRIDAY_TRACK;
  unlockHint: string;
}>;

export function nextStop(progress: GarageProgress) {
  const status = campaignStageStatus(progress);
  const next = stages.findIndex(stage => status[stage.id] === 'ready');
  return next === -1 ? stages.length - 1 : next;
}

function ModesFooter({ onGarage }: CampaignActions) {
  return <div className="modeBottom">
    <RallyButton icon="tools" w={241} h={92} onClick={onGarage}>گاراژ</RallyButton>
    <div className="upcoming"><Icon name="infinity"/>بی‌نهایت <small>به‌زودی</small></div>
  </div>;
}

export function ModeMenu({ onGarage, onStory, onStart, onTimeTrial }: CampaignActions & {
  onStory: () => void;
  onStart: () => void;
  onTimeTrial: () => void;
}) {
  const modes = [
    { title: 'داستانی', caption: 'با آرش و رها در جام هفت‌آبادی', art: 'story/bridge/02', tone: 'teal', launch: onStory },
    { title: 'زمانی', caption: 'از سه ایستگاه زمان بگیر', art: 'campaign-covers/mode-timed', tone: 'ember', launch: onTimeTrial },
    { title: 'مسیر آزاد', caption: 'با موتور دلخواهت رکورد بزن', art: 'campaign-covers/mode-endless', tone: 'ink', launch: onStart },
  ] as const;
  return <div className="screen modes">
    <img alt="" className="bg" src={menuArt('home/desert')}/><div className="shade"/>
    <div className="posters">
      {modes.map(({ title, caption, art, tone, launch }, index) =>
        <button type="button" className={`poster p${index}`} key={title} aria-label={title} onClick={launch}>
          <div className="postLayer" style={{ '--post': `url("${menuArt(art)}")` } as CSSProperties}>
            <div className="vignette"/>
            {index === 1 && <img alt="" className="clockArt" src={menuArt('ui-bitmaps/icon-time')}/>}
            {index === 2 && <img alt="" className="jumpArt" src={menuArt('loading/hero-airborne-v2')}/>}
            <div className="posterTitle">
              <Plate tone={tone} w={466} h={106}/>
              <span className="seal">{index === 0 ? <Stamp name="map"/> : <Icon name={index === 1 ? 'time' : 'road'}/>}</span>
              {title}<Icon name="left"/>
            </div>
            <p>{caption}</p>
          </div>
        </button>)}
    </div>
    <ModesFooter onGarage={onGarage}/>
  </div>;
}

export function ChapterMenu({ progress, onGarage, onStages }: CampaignActions & {
  progress: GarageProgress;
  onStages: () => void;
}) {
  const chapters = [
    [FRIDAY_TITLE, 'chapter-friday'], ['گذرگاه کاروان', 'chapter-caravan'], ['راه بادگیرها', 'chapter-windcatcher'],
  ] as const;
  return <div className="screen modes chapters">
    <img alt="" className="bg" src={menuArt('home/desert')}/><div className="shade"/>
    <div className="posters">
      {chapters.map(([title, art], index) =>
        <button className="poster" type="button" key={title} disabled={index > 0} onClick={onStages}>
          <div className="postLayer">
            <CampaignCover id={art}/><div className="vignette"/>
            <div className="posterTitle">
              <Plate tone={index ? 'ink' : 'teal'} w={466} h={106}/>
              {title}<Icon name={index ? 'lock' : 'left'}/>
            </div>
            <p>فصل {menuNumber.format(index + 1)} · {index ? 'به‌زودی' : stages[nextStop(progress)].title}</p>
          </div>
        </button>)}
    </div>
    <RallyButton className="mapTools" icon="tools" w={227} h={92} onClick={onGarage}>گاراژ</RallyButton>
  </div>;
}

const pinLocations = [
  { x: 1060, y: 617, name: 'village', ordinal: 'اول' },
  { x: 688, y: 429, name: 'bridge', ordinal: 'دوم' },
  { x: 235, y: 272, name: 'wind', ordinal: 'سوم' },
];

function StageDetails({ id, progress, onStory }: { id: CampaignStage; progress: GarageProgress; onStory: () => void }) {
  const time = id === 'friday' ? null : loadBestTimeMs('motorcycle', id === 'bridge' ? 'wooden-bridge' : 'windcatcher-bend');
  return <div className="stageDetails">
    {time !== null && <div>بهترین زمان <bdi dir="ltr">{formatTimeEnglish(time)}</bdi></div>}
    {id === 'bridge' && <>
      <ul aria-label="هدف‌های مرحله">
        {BRIDGE_GOALS.map(goal => <li key={goal.id}>
          <span>{goal.label}</span>
          <strong>{progress.bridgeGoals?.includes(goal.id) ? 'گرفته شد' : `${menuNumber.format(goal.coins)} سکه`}</strong>
        </li>)}
      </ul>
      {progress.caravanSun && <span className="caravan-medal"><img src={paintedUrl('caravanSun')} alt=""/>خورشید فیروزه‌ای</span>}
    </>}
    {id === 'windcatcher' && <>
      <div>هدف <bdi dir="ltr">{formatTimeEnglish(WINDCATCHER_TARGET_MS)}</bdi></div>
      <p>پیشنهاد گاراژ · موتور سطح {menuNumber.format(WINDCATCHER_RECOMMENDED.engine)}،
        تایر سطح {menuNumber.format(WINDCATCHER_RECOMMENDED.tires)} و ترمز سطح {menuNumber.format(WINDCATCHER_RECOMMENDED.brakes)}</p>
    </>}
    {id === 'friday' && <RallyButton tone="ink" icon="book" onClick={onStory}>پایان داستان</RallyButton>}
  </div>;
}

export function StageMenu({ progress, selected, setSelected, onGarage, onChapters, onStory, onReplay, onBridgeStory, onWindcatcherStory }: CampaignActions & {
  progress: GarageProgress;
  selected: number;
  setSelected: (index: number) => void;
  onChapters: () => void;
  onStory: () => void;
  onReplay: () => void;
  onBridgeStory: () => void;
  onWindcatcherStory: () => void;
}) {
  const [details, setDetails] = useState(false);
  const stage = stages[selected];
  const scene = progress.friday?.scene ?? 0;
  const status = campaignStageStatus(progress);
  const locked = status[stage.id] === 'locked';
  const replay = stage.id === 'friday' && scene === FRIDAY_COMPLETE;
  const action = stage.id === 'friday' && !replay
    ? scene ? 'ادامهٔ داستان' : 'شروع داستان'
    : status[stage.id] === 'complete' ? 'تکرار مسابقه' : 'شروع مسابقه';
  const launch = { friday: replay ? onReplay : onStory, bridge: onBridgeStory, windcatcher: onWindcatcherStory }[stage.id];
  const unlocked = locked ? nextStop(progress) : selected;
  const pick = (index: number) => { setSelected(index); setDetails(false); };
  return <div className="screen atlas">
    <img className="fill" alt="" src={travelMap()}/><div className="paperGrain"/>
    <button className="chTitle" type="button" onClick={onChapters}>
      <Plate tone="ink" w={465} h={77}/><span>فصل ۱</span>{FRIDAY_TITLE}<Icon name="left"/>
    </button>
    {stages.map(({ title, id, unlockHint }, i) => {
      const current = status[id] === 'ready';
      const closed = status[id] === 'locked';
      const { x, y, name } = pinLocations[i];
      return <button type="button" key={id} onClick={() => pick(i)} aria-pressed={i === selected}
        aria-label={`${title}، ${closed ? 'قفل است، ' + unlockHint : current ? 'آمادهٔ شروع' : 'تمام شده'}`}
        style={{left: `${x / 18}%`, top: y}}
        className={`pin ${name}${current ? ' activeStage' : ''}${closed ? ' locked' : ''}${i === selected ? ' chosen' : ''}`}>
        <span className="pinMark">{current ? <FlagPin/> : <Icon name={closed ? 'lock' : 'check'}/>}</span>
        <b>{title}</b>
      </button>;
    })}
    <aside className="paper" aria-live="polite">
      {!details && <div className="paperPic">
        <img className="bg" src={menuArt(`campaign-covers/${stage.art}`)} alt=""/><div className="tape"/>
        <span className="bookLabel"><Icon name="flag"/>مرحلهٔ {pinLocations[selected].ordinal}</span>
      </div>}
      <div className="detailHd"><h2>{stage.title}</h2><b><Icon name="road"/>{menuNumber.format(stage.track.finishX - stage.track.startX)} متر</b></div>
      {details ? <StageDetails id={stage.id} progress={progress} onStory={onStory}/>
        : <p>{locked ? `برای باز شدن این مرحله، ${stage.unlockHint}.` : stage.description}</p>}
      {!locked && (stage.id !== 'friday' || replay) &&
        <button type="button" className="details-toggle" aria-expanded={details} onClick={() => setDetails(!details)}
          aria-label={details ? 'بستن جزئیات' : 'جزئیات مرحله'}>
          <Icon name={details ? 'close' : 'book'}/>
        </button>}
      {locked ? <RallyButton icon="back" className="ticketCta" w={460} h={110} onClick={() => pick(unlocked)}>
        {unlocked === 0 ? 'بازگشت به آبادی' : 'بازگشت به پل'}
      </RallyButton> : <RallyButton icon="play" tone="sunny" className="ticketCta" w={460} h={110} onClick={launch}>{action}</RallyButton>}
    </aside>
    <RallyButton icon="tools" className="mapTools" w={227} h={92} onClick={onGarage}>گاراژ</RallyButton>
  </div>;
}
