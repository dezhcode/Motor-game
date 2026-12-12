import type { GameEngine, HudSnapshot } from '../game/GameEngine';
import { PAINTS } from '../game/FridayChallenges';
import { SKILLS } from '../game/RidingSkills';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { MenuCoin, MenuIcon, menuNumber } from './MenuControls';
import './ride-progress.css';

type Props = { hud: HudSnapshot; engine: GameEngine | null };
const fa = menuNumber.format;
const meters = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format;

export function SkillRibbon({ hud }: { hud: HudSnapshot }) {
  const { notice, progress, unlock } = hud.skills ?? {};
  if (unlock !== undefined) return <div className="road-choice is-ready" dir="rtl">
    <MenuIcon name="check" /><strong>طرح «{PAINTS[unlock][0]}» باز شد</strong>
  </div>;
  if (notice) return <div className="road-choice skill-ribbon" dir="rtl">
    <strong>{notice.longJump ? 'پرش بلند و نرم' : SKILLS[notice.skill].title}
      {notice.chain > 1 && ' ×' + fa(notice.chain)}
      {notice.skill === 'long' && ' ' + meters(notice.distance) + ' متری'}</strong>
    <b>{fa(notice.points)} امتیاز</b>
    <span dir="ltr">+{fa(notice.coins)}</span><MenuCoin />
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
  return <section className="ride-summary" dir="rtl">
    {skills.awards > 0 && <div>
      <strong>{fa(skills.score)} امتیاز مهارت</strong>
      {skills.bestChain > 1 && <span>{fa(skills.bestChain)} فرود پیاپی</span>}
      <span>{fa(skills.coins)} سکهٔ مهارت</span>
    </div>}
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
  return <div className="overlay-backdrop race-pause-overlay" role="dialog" aria-modal="true" aria-label="تمرین پرش" dir="rtl">
    <div className="race-pause-card">
      <span className="race-dialog-tag">تمرین پرش • بدون تغییر زمان و سکه‌های مسابقه</span>
      <h2>{title}</h2>
      {loading && <progress max={1} value={p.rewindProgress} />}
      {p.distance > 0 && <p className="race-dialog-copy">طول پرش {meters(p.distance)} متر</p>}
      {p.result === 'rough' && <p className="race-dialog-copy">در هوا با گاز و ترمز، موتور رو هم‌شیب جاده کن</p>}
      <div className="race-pause-actions">
        {paused && <button className="race-button race-button-primary race-pause-wide" onClick={resume} autoFocus>ادامهٔ تمرین</button>}
        {!loading && <button className={'race-button race-pause-wide' + (paused ? '' : ' race-button-primary')}
          onClick={() => engine?.practiceJump()} autoFocus={!paused}>تمرین دوباره</button>}
        <button className="race-button race-pause-wide" onClick={() => engine?.leavePractice()}>برگشت به مسابقه</button>
      </div>
    </div>
  </div>;
}
