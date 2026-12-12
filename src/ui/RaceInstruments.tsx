import type { HudSnapshot } from '../game/GameEngine';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { BRIDGE_TIME_TARGET_MS } from '../story/bridgeGoals';
import { WINDCATCHER_TARGET_MS, WINDCATCHER_VILLAGE_ENTRY } from '../story/windcatcherTrack';
import { Icon, Plate } from './rally/Controls';
import { menuArt, menuNumber } from './MenuControls';

const seconds = new Intl.NumberFormat('fa-IR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function lapDifference(delta: number): string {
  if (Math.abs(delta) < 5) return 'هم‌زمان با دور قبل';
  return seconds.format(Math.abs(delta) / 1000) + ' ثانیه ' + (delta < 0 ? 'سریع‌تر' : 'کندتر') + ' از دور قبل';
}

function targetFor(hud: HudSnapshot) {
  return hud.mode === 'bridge' ? BRIDGE_TIME_TARGET_MS
    : hud.mode === 'windcatcher' ? WINDCATCHER_TARGET_MS : null;
}

export function RacePace({ hud }: { hud: HudSnapshot }) {
  const { trial, split } = hud;
  const goal = targetFor(hud);
  const delta = split?.deltaMs;
  // Keep the landing cue closest to the counters when the bike leaves the road.
  if (!trial && !split && (hud.airGuide || hud.villageGate)) return null;
  const secondary = trial ? (trial.nextGateM === null ? 'تا خط پایان' :
    menuNumber.format(trial.nextGateM) + ' متر تا ایستگاه')
    : split ? (delta === undefined ? <bdi dir="ltr">{formatTimeEnglish(split.timeMs)}</bdi>
      : <span className={delta > 0 ? 'pace-behind' : 'pace-ahead'} title={lapDifference(delta)}>
        {Math.abs(delta) < 5 ? 'برابر با قبل' : seconds.format(Math.abs(delta) / 1000) +
          (delta > 0 ? ' ثانیه کندتر' : ' ثانیه سریع‌تر')}</span>)
    : goal ? <bdi dir="ltr">{formatTimeEnglish(goal)}</bdi>
    : hud.mode === 'race' && hud.bestTimeMs !== null ? <bdi dir="ltr">{formatTimeEnglish(hud.bestTimeMs)}</bdi>
    : null;
  if (!secondary) return null;
  const label = trial ? 'زمانی' : split ? menuNumber.format(split.quarter * 25) + '٪' : goal ? 'هدف' : 'رکورد';
  return <div className="painted-counter friday-position race-clock-target" dir="rtl">
    <b>{label}</b><span>{secondary}</span>
  </div>;
}

export function RaceClock({ hud }: { hud: HudSnapshot }) {
  const { trial, progressRatio } = hud;
  const goal = targetFor(hud);
  const percent = Math.min(100, Math.max(0, progressRatio * 100));
  const remaining = menuNumber.format(Math.max(0, Math.ceil(hud.distanceToFinishM)));
  return <section className="race-clock rally-clock" dir="ltr" aria-label="زمان و پیشرفت مسیر">
    <Plate tone="ink" w={642} h={124}/>
    <div className="race-clock-time">
      <Icon name="time"/>
      <strong className={(trial ? trial.remainingMs < 3000 : goal && hud.elapsedMs > goal) ? 'pace-behind' : ''}>
        {formatTimeEnglish(trial?.remainingMs ?? hud.elapsedMs)}
      </strong>
      <span className="finish-distance-value" dir="rtl" aria-label={`${remaining} متر تا خط پایان`}>
        <img alt="" src={menuArt('ui-bitmaps/icon-flag')}/>{remaining} متر
      </span>
    </div>
    <div className="race-course" role="progressbar" aria-label="پیشرفت مسیر" aria-valuenow={Math.floor(percent)}>
      <div className="race-course-fill" style={{ transform: 'scaleX(' + progressRatio + ')' }} />
      {[25, 50, 75].map(point => <i key={point} style={{left: point + '%'}} className={percent >= point ? 'passed' : ''} />)}
      <i className="race-course-position" style={{ left: percent + '%' }}/>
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
