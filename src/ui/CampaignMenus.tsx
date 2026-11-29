import { BRIDGE_GOALS } from '../story/bridgeGoals';
import { useState } from 'react';
import { FRIDAY_COMPLETE, FRIDAY_RECAP, FRIDAY_TITLE, fridayArt } from '../story/dustyFridays';
import { BRIDGE_TITLE, bridgeArt } from '../story/bridgeDialogue';
import { BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { formatTimeEnglish, loadBestTimeMs } from '../storage/bestTimeStorage';
import type { GarageProgress } from '../storage/garageStorage';
import { VEHICLES } from '../vehicles/vehicleCatalog';
import { MenuButton, MenuIcon, menuArt, menuNumber } from './MenuControls';

interface CampaignActions {
  onBack: () => void;
  onGarage: () => void;
}

const stages = [
  { title: 'مسابقهٔ آبادی', art: fridayArt('06-start-line'), description: 'اولین مسابقهٔ آرش با رها در مسیر خاکی آبادی.' },
  { title: BRIDGE_TITLE, art: bridgeArt('04'), description: 'از پل چوبی رد شو، از دامنهٔ کوه بالا برو و با رها تا آبادی بعدی مسابقه بده.' },
  { title: 'پیچ بادگیرها', art: fridayArt('02-spectator'), description: 'مسیر خاکی میان بادگیرهای آبادی.' },
];

export function ModeMenu({ onBack, onGarage, onStory, onStart }: CampaignActions & {
  onStory: () => void;
  onStart: () => void;
}) {
  return (
    <>
      <div className="front-gallery">
        <button type="button" className="front-picture front-featured" onClick={onStory}>
          <img src={fridayArt('07-crest-and-landing')} alt="" />
          <h2><MenuIcon name="book" />داستانی</h2><p>فصل‌ها و مسابقه‌های آرش</p>
        </button>
        {([
          ['بی‌نهایت', 'تا جایی که سوخت داری بران', menuArt('home/desert'), 'infinity'],
          ['زمانی', 'قبل از پایان زمان به خط پایان برس', fridayArt('06-start-line'), 'clock'],
        ] as const).map(([title, description, src, icon]) => (
          <article key={title} className="front-picture front-locked">
            <img src={src} alt="" /><span className="front-ribbon">به‌زودی</span>
            <h2><MenuIcon name={icon} />{title}</h2><p>{description}</p>
          </article>
        ))}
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
  const finished = progress.friday?.scene === FRIDAY_COMPLETE;
  return (
    <>
      <div className="front-gallery">
        <button type="button" className="front-picture front-featured" onClick={onStages}>
          <img src={fridayArt('06-start-line')} alt="" />
          <span className="front-ribbon">فصل ۱</span>
          <h2>{FRIDAY_TITLE}</h2><p>{finished ? 'مرحلهٔ اول کامل شد' : 'مسابقهٔ آبادی'}</p>
        </button>
        {([
          ['گذرگاه کاروان', 'v3/caravanserai-flat'],
          ['راه بادگیرها', 'v3/windcatchers-flat'],
        ] as const).map(([title, artwork], i) => (
          <article className="front-picture front-locked" key={title}>
            <img src={menuArt('home/desert')} alt="" />
            <img className="front-building" src={menuArt(artwork)} alt="" />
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

export function StageMenu({ progress, onBack, onGarage, onStory, onReplay, onBridgeStory }: CampaignActions & {
  progress: GarageProgress;
  onStory: () => void;
  onReplay: () => void;
  onBridgeStory: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const stage = stages[selected];
  const scene = progress.friday?.scene ?? 0;
  const bridgeReady = scene === FRIDAY_COMPLETE;
  const bridgeBest = bridgeReady ? loadBestTimeMs('motorcycle', 'wooden-bridge') : null;
  const isLocked = (index: number) => index > 1 || (index === 1 && !bridgeReady);
  const locked = isLocked(selected);
  const selectedTrack = selected === 1 ? BRIDGE_TRACK : FRIDAY_TRACK;
  const lockLabel = selected === 1 ? 'پس از پایان مرحلهٔ اول' : 'به‌زودی';
  const completed = scene >= FRIDAY_RECAP;
  const canReplay = selected === 0 && bridgeReady;
  const action = selected === 1 ? 'شروع مرحله' : canReplay ? 'تکرار مسابقه' : scene ? 'ادامهٔ داستان' : 'شروع مرحله';
  return (
    <>
      <div className="front-stage-layout">
        <div className="front-stage-list" aria-label="مرحله‌ها">
          {stages.map(({ title }, index) => {
            const rowLocked = isLocked(index);
            const rowComplete = index === 0 ? completed : bridgeBest !== null;
            const status = rowLocked
              ? (index === 1 ? 'پایان مرحلهٔ اول' : 'به‌زودی')
              : (rowComplete ? 'مسابقه تمام شده' : 'آمادهٔ شروع');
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
          <img src={stage.art} alt="" />
          <h2>{stage.title}</h2><p>{stage.description}</p>
          <div className="front-stage-data">
            {locked ? <span>{lockLabel}</span> : <><span>{menuNumber.format(selectedTrack.finishX - selectedTrack.startX)} متر</span><span>موتور کویری</span>{selected === 1 && bridgeBest !== null && <span dir="ltr">{formatTimeEnglish(bridgeBest)}</span>}</>}
          </div>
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
          <MenuButton tone="amber" icon={locked ? 'lock' : 'play'} disabled={locked} onClick={selected === 1 ? onBridgeStory : canReplay ? onReplay : onStory}>{locked ? 'مرحله قفل است' : action}</MenuButton>
          {canReplay && !locked && <MenuButton onClick={onStory}>پایان داستان</MenuButton>}
          <MenuButton onClick={onBack}>فصل‌ها</MenuButton>
        </div>
        <div><MenuButton tone="teal" icon="garage" onClick={onGarage}>گاراژ</MenuButton><span className="front-footer-note">{VEHICLES[progress.selected].name}</span></div>
      </footer>
    </>
  );
}
