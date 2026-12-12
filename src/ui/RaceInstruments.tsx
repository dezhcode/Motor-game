import type { HudSnapshot } from '../game/GameEngine';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { BRIDGE_TIME_TARGET_MS } from '../story/bridgeGoals';
import { WINDCATCHER_TARGET_MS, WINDCATCHER_VILLAGE_ENTRY } from '../story/windcatcherTrack';
import { menuNumber } from './MenuControls';

const seconds = new Intl.NumberFormat('fa-IR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function lapDifference(delta: number): string {
  if (Math.abs(delta) < 5) return 'هم‌زمان با دور قبل';
  return seconds.format(Math.abs(delta) / 1000) + ' ثانیه ' + (delta < 0 ? 'سریع‌تر' : 'کندتر') + ' از دور قبل';
}

export function RaceClock({ hud }: { hud: HudSnapshot }) {
  const goal = hud.mode === 'bridge' ? BRIDGE_TIME_TARGET_MS
    : hud.mode === 'windcatcher' ? WINDCATCHER_TARGET_MS : null;
  const { split, progressRatio } = hud;
  const delta = split?.deltaMs;
  const percent = Math.min(100, Math.max(0, progressRatio * 100));
  const trial = hud.trial;
  const secondary = trial ? (trial.nextGateM === null ? 'تا خط پایان' :
    menuNumber.format(trial.nextGateM) + ' متر تا ایستگاه')
    : split ? (delta === undefined
    ? <>{menuNumber.format(split.quarter * 25)}٪ <bdi dir="ltr">{formatTimeEnglish(split.timeMs)}</bdi></>
    : <span className={delta > 0 ? 'pace-behind' : 'pace-ahead'} title={lapDifference(delta)}>{Math.abs(delta) < 5 ? 'برابر با قبل' :
      seconds.format(Math.abs(delta) / 1000) + (delta > 0 ? ' ثانیه کندتر' : ' ثانیه سریع‌تر')}</span>)
    : goal ? <>هدف <bdi dir="ltr">{formatTimeEnglish(goal)}</bdi></>
    : hud.mode === 'race' && hud.bestTimeMs !== null ? <>رکورد <bdi dir="ltr">{formatTimeEnglish(hud.bestTimeMs)}</bdi></>
    : null;
  return <section className="race-clock" dir="ltr" aria-label="زمان و پیشرفت مسیر">
    <div className="race-clock-time">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="10" cy="11.5" r="7"/><path d="M8 1.5h4M10 2v2m6 2 1.5-1.5M10 11.5l3-3"/>
      </svg>
      <strong className={(trial ? trial.remainingMs < 3000 : goal && hud.elapsedMs > goal) ? 'pace-behind' : ''}>{formatTimeEnglish(trial?.remainingMs ?? hud.elapsedMs)}</strong>
      {secondary && <span className="race-clock-target" dir="rtl">{secondary}</span>}
    </div>
    <div className="race-course" role="progressbar" aria-label="پیشرفت مسیر" aria-valuenow={Math.floor(percent)}>
      <div className="race-course-fill" style={{ transform: 'scaleX(' + progressRatio + ')' }} />
      {[25, 50, 75].map(point => <i key={point} style={{left: point + '%'}} className={percent >= point ? 'passed' : ''} />)}
      <i className="race-course-position" style={{ left: percent + '%' }}/>
      <span className="race-course-finish" />
    </div>
  </section>;
}

export function RideCue({ hud }: { hud: HudSnapshot }) {
  const gate = hud.villageGate;
  if (gate) {
    const limit = WINDCATCHER_VILLAGE_ENTRY.limitKmh;
    const fast = gate.speedKmh > limit;
    const status = gate.crossed ? (fast ? 'ورود سریع' : 'ورود مجاز')
      : menuNumber.format(Math.ceil(gate.distanceM)) + ' متر تا ورودی';
    return <div className={'ride-cue gate-cue ' + (fast ? 'caution' : 'ready')} dir="rtl">
      <span className="speed-limit">{limit}</span>
      <div>{status}<strong>{menuNumber.format(Math.ceil(gate.speedKmh))} کیلومتر بر ساعت</strong></div>
    </div>;
  }
  const guide = hud.airGuide;
  if (!guide) return null;
  const steep = Math.abs(guide.pitch - guide.road) > .8;
  return <div className={'ride-cue ' + (guide.correction === 'steady' ? 'ready' : 'caution')} dir="rtl">
    <svg viewBox="0 0 46 34" width="44" height="34" aria-hidden="true">
      <path d="M1 17h44" stroke="#ffebc5" strokeDasharray="3 2" strokeWidth="2"
        transform={'rotate(' + (-guide.road * 180 / Math.PI) + ' 23 17)'} />
      <g transform={'rotate(' + (-guide.pitch * 180 / Math.PI) + ' 23 17)'} stroke="currentColor" fill="#132d33" strokeWidth="2.6">
        <path d="M10 17h26l-4-8h-4" fill="none" strokeLinejoin="round"/><circle cx="10" cy="17" r="4"/><circle cx="36" cy="17" r="4"/>
      </g>
    </svg>
    <strong>{{brake: steep ? 'ترمز بگیر' : 'ترمز کوتاه', throttle: steep ? 'گاز بده' : 'کمی گاز بده', steady: 'زاویه خوبه'}[guide.correction]}</strong>
  </div>;
}
