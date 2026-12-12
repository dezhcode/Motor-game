import { Icon, Plate, RallyButton } from './rally/Controls';
import { Cash, Notice, RouteMeter } from './rally/Panels';
import { menuArt } from './MenuControls';
import type { GameEngine, HudSnapshot } from '../game/GameEngine';
import { PAINTS } from '../game/FridayChallenges';
import { SKILLS } from '../game/RidingSkills';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { MenuIcon, menuNumber } from './MenuControls';
import './ride-progress.css';

type Props = { hud: HudSnapshot; engine: GameEngine | null };
const fa = menuNumber.format;
const meters = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format;

export function SkillRibbon({ hud }: { hud: HudSnapshot }) {
  const { notice, progress, unlock } = hud.skills ?? {};
  if (unlock !== undefined) return <div className="road-choice is-ready" dir="rtl">
    <MenuIcon name="check" /><strong>طرح «{PAINTS[unlock][0]}» باز شد</strong>
  </div>;
  if (notice) return <div className="rally-ui driverNote" dir="rtl">
    <Plate tone="ink" w={525} h={125}/>
    <img alt="" src={menuArt('ui-bitmaps/icon-star')}/><div>
    <strong>{notice.longJump ? 'پرش بلند و نرم' : SKILLS[notice.skill].title}
      {notice.chain > 1 && ' ×' + fa(notice.chain)}
      {notice.skill === 'long' && ' ' + meters(notice.distance) + ' متری'}</strong>
    <span>{fa(notice.points)} امتیاز مهارت</span></div>
    <Cash coins={notice.coins}/>
  </div>;
  if (!progress) return null;
  const value = Math.min(progress.current / progress.target, 1);
  return <div className="road-choice skill-progress" dir="rtl">
    <strong>{value >= 1 && progress.skill === 'wheelie' ? 'چرخ جلو رو آروم پایین بیار' : SKILLS[progress.skill].title}</strong>
    <span><i style={{ transform: 'scaleX(' + value + ')' }} /></span>
    <b>{fa(Math.max(0, Math.ceil(progress.target - progress.current)))} متر</b>
  </div>;
}

export function RideSummary({ hud, engine }: Props) {
  const { skills, ghost, canPractice } = hud;
  if (!skills || !(skills.awards || ghost || canPractice)) return null;
  const compact = hud.phase === 'crashed' || hud.phase === 'timeout' || hud.storyReplay && hud.phase === 'finished';
  return <section className="ride-summary" dir="rtl">
    {skills.awards > 0 && (compact ? <div className="skillStrip"><Icon name="helmet"/><span>{fa(skills.score)} امتیاز مهارت</span><i/><Cash coins={skills.coins}/></div> : <div>
      <strong>{fa(skills.score)} امتیاز مهارت</strong>
      {skills.bestChain > 1 && <span>{fa(skills.bestChain)} فرود پیاپی</span>}
      <span>{fa(skills.coins)} سکهٔ مهارت</span>
    </div>)}
    {skills.rewards && <div>طرح تازه • {skills.rewards.map(p => PAINTS[p][0]).join('، ')}</div>}
    {ghost && (ghost.saved ? <div>سایهٔ رکوردت ذخیره شد</div> :
      ghost.time ? <div>زمان سایه <bdi dir="ltr">{formatTimeEnglish(ghost.time)}</bdi></div>
      : <div>برای ثبت سایه، یک دور زمانی رو تموم کن</div>)}
    {(canPractice || (ghost && !ghost.saved)) && <div>
      {canPractice && <button type="button" onClick={() => engine?.practiceJump()}>تمرین همین پرش</button>}
      {ghost && !ghost.saved && <button type="button" aria-pressed={ghost.enabled}
        onClick={() => engine?.toggleRecordRider()}>سایه {ghost.enabled ? 'روشن' : 'خاموش'}</button>}
    </div>}
  </section>;
}

export function PracticeOverlay({ hud, engine, resume }: Props & { resume: () => void }) {
  const p = hud.practice;
  if (!p) return null;
  const paused = hud.phase === 'paused';
  const loading = p.stage === 'loading' && !paused;
  if (!paused && !loading && p.stage !== 'done') return null;
  const title = p.result ? {
    clean: 'فرود نرم!', rough: 'فرود سنگین', stopped: 'زمان تمرین تموم شد',
    crash: 'تعادل از دست رفت', passed: 'تمرین تموم شد',
  }[p.result] : loading ? 'در حال برگشت به قبل از پرش' : 'توقف تمرین';
  const good = p.result === 'clean' || p.result === 'passed';
  const leave = () => engine?.leavePractice();
  const again = () => engine?.practiceJump();
  const back = <RallyButton icon="back" onClick={leave}>{paused ? 'بازگشت' : 'ادامهٔ مسابقه'}</RallyButton>;
  return <Notice success={paused || loading || good} badge={paused || loading ? 'time' : good ? 'flag' : 'crash'}
    title={title} caption={p.result === 'rough' ? 'توی هوا با گاز و ترمز، موتور رو هم‌شیب جاده کن.' : 'تمرین پرش'}
    details={loading ? <RouteMeter ratio={p.rewindProgress}/> : paused ? <h3>مسابقه متوقفه</h3> :
      <><h3>طول پرش</h3><div className="distance">{meters(p.distance)} <small>متر</small></div></>}
    foot="زمان و سکه‌های مسابقه تغییری نمی‌کنن.">
    {loading ? back : paused ? <>
      <RallyButton tone="sunny" className="wide" w={412} h={108} icon="play" autoFocus onClick={resume}>ادامهٔ تمرین</RallyButton>
      <RallyButton icon="retry" onClick={again}>تمرین دوباره</RallyButton>{back}
    </> : good ? <>
      <RallyButton tone="sunny" className="wide" w={412} h={108} icon="play" autoFocus onClick={leave}>ادامهٔ مسابقه</RallyButton>
      <RallyButton icon="retry" onClick={again}>تمرین دوباره</RallyButton>
    </> : <>
      <RallyButton tone="sunny" className="wide" w={412} h={108} icon="retry" autoFocus onClick={again}>تمرین دوباره</RallyButton>
      {back}
    </>}
  </Notice>;
}
