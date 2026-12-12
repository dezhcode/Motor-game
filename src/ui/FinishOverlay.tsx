import { useState, type ReactNode } from 'react';
import type { HudSnapshot } from '../game/GameEngine';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { BRIDGE_GOALS } from '../story/bridgeGoals';
import { menuArt } from './MenuControls';
import { lapDifference } from './RaceInstruments';
import { Icon, Plate, RallyButton } from './rally/Controls';
import { Board, Cash, Confetti, Crest, fa, Layer, Sign, Stat } from './rally/Panels';

type Run = Pick<HudSnapshot, 'trial' | 'mode' | 'bridgeGoals' | 'elapsedMs'>;
const freeLimits = [24000, 32000, Infinity];
const trialLimits = [3000, 1000, 0];

export function earnedStars({ trial, mode, bridgeGoals, elapsedMs }: Run) {
  if (trial) return trialLimits.filter(limit => trial.remainingMs >= limit).length;
  if (mode === 'bridge') return bridgeGoals?.filter(goal => goal.achieved).length ?? 0;
  return freeLimits.filter(limit => elapsedMs <= limit).length;
}

function Pennant() {
  const point = (i: number, j: number) => [21+i*18+j*4,22-9*Math.sin(i*.72)+j*19+3*Math.sin(j*.55+i/2)];
  return <svg viewBox="0 0 196 204" className="banner" aria-hidden="true">
    <g strokeLinejoin="round">
      <path stroke="#102027" strokeWidth="12" d="M21 21l38 175"/>
      <path stroke="#dec697" strokeWidth="6" d="M21 21l38 175"/>
      <path d="M21 22Q55 3 102 25T165 25L181 101Q156 115 108 100T37 98Z" stroke="#162427" strokeWidth="9" fill="#ffefcb"/>
      {Array.from({ length: 32 }, (_, k) => {
        const i = Math.floor(k / 4), j = k % 4;
        return (i+j)%2 ? null : <path key={k} fill="#17292e"
          d={`M${point(i,j)}L${point(i+1,j)}L${point(i+1,j+1)}L${point(i,j+1)}Z`}/>;
      })}
      <circle cx="18" cy="13" r="10" stroke="#11252a" strokeWidth="5" fill="url(#ks-sunny)"/>
    </g>
  </svg>;
}

function Awards({ stars, label }: { stars: number; label: string }) {
  return <div className="awards">
    <Pennant/><Pennant/>
    <div className="stars" role="img" aria-label={fa(stars) + ' از ۳ ستاره'}>
      {[1,2,3].map(n => <span className={'starPiece' + (stars >= n ? ' won' : '')} key={n}>
        <img alt="" src={menuArt('ui-bitmaps/icon-star' + (stars >= n ? '' : '-empty'))}/>
        {stars >= n && <svg className="glint" viewBox="0 0 44 44" aria-hidden="true">
          <path d="M22 0C24 18 26 20 44 22C26 24 24 26 22 44C20 26 18 24 0 22C18 20 20 18 22 0" fill="#fffef0"/>
        </svg>}
      </span>)}
    </div>
    <div className={stars === 3 ? 'ribbon' : 'ribbon dark'}>
      <svg className="fill" viewBox="0 0 430 96" aria-hidden="true">
        <path fill="#99261e" stroke="#351a1a" strokeWidth="5" d="M66 21L5 30 28 54 13 87 85 77 94 32ZM364 21L425 30 402 54 417 87 345 77 336 32Z"/>
        <path fill="#651f18" d="M49 73L83 79 74 40ZM381 73L347 79 356 40Z"/>
        <path fill={stars === 3 ? 'url(#ks-ember)' : 'url(#ks-teal)'} stroke="#321d1c" strokeWidth="6" strokeLinejoin="round" d="M51 15Q215-5 379 15L372 78Q215 61 58 78Z"/>
        <path fill="none" stroke="#ffdb86" strokeWidth="2.5" d="M55 19Q215 0 375 19L368 73Q216 56 62 73Z"/>
        <path d="M77 36l4 7 8 2-8 3-4 7-3-7-8-3 8-2z M353 36l4 7 8 2-8 3-4 7-3-7-8-3 8-2z" fill="#ffefb0"/>
      </svg><b>{label}</b>
    </div>
  </div>;
}

export function Laps({ elapsedMs, comparisonMs, label }: { elapsedMs: number; comparisonMs: number | null; label: string }) {
  return <div className="laps">
    <div><span><Icon name="time"/>زمان این دور</span><strong dir="ltr">{formatTimeEnglish(elapsedMs)}</strong></div>
    <i/>
    <div><span><Icon name="cup"/>{label}</span><strong dir="ltr">{comparisonMs == null ? '—' : formatTimeEnglish(comparisonMs)}</strong></div>
  </div>;
}

function RaceStats({ hud, stars }: { hud: HudSnapshot; stars: number }) {
  const { trial, bridgeGoals } = hud;
  if (hud.mode === 'bridge') return BRIDGE_GOALS.map(({ id, label }) => {
    const goal = bridgeGoals?.find(g => g.id === id);
    return <Stat icon={goal?.achieved ? 'check' : 'minus'} key={id} label={label}>
      {!goal?.achieved ? 'انجام نشد' : goal.earned ? <Cash coins={goal.earned}/> : goal.previouslyClaimed ? 'قبلاً گرفتی' : 'انجام شد'}
    </Stat>;
  });
  if (trial) return <>
    <Stat icon="time" label="زمان باقی‌مانده">{fa(Math.floor(trial.remainingMs / 10)/100)} ثانیه</Stat>
    <Stat icon="flag" label="ایستگاه‌ها">{fa(trial.gates)} از ۳</Stat>
    <Stat icon="helmet" label="فرود تمیز">{fa(trial.cleanJumps)} پرش</Stat>
  </>;
  return freeLimits.map((ms, i) => <Stat key={ms} icon={stars >= 3-i ? 'check' : 'minus'}
      label={isFinite(ms) ? fa(ms/1000) + ' ثانیه یا کمتر' : 'رسیدن به خط پایان'}>
    <span className="miniStars" role="img" aria-label={fa(3-i)+' ستاره'}>
      {[1,2,3].slice(i).map(n => <img alt="" key={n} src={menuArt('ui-bitmaps/icon-star')}/>)}
    </span>
  </Stat>);
}

export function secondsGap(ms: number) {
  return fa(Math.ceil(Math.abs(ms) / 10) / 100) + ' ثانیه';
}

function paceNote(hud: HudSnapshot, stars: number) {
  if (hud.mode !== 'bridge' && stars < 3) {
    const gap = hud.trial ? trialLimits[2-stars] - hud.trial.remainingMs : hud.elapsedMs - freeLimits[2-stars];
    return secondsGap(gap) + (stars === 1 ? ' تا دو ستاره' : ' تا سه ستاره');
  }
  if (hud.lastLapDeltaMs !== undefined) return lapDifference(hud.lastLapDeltaMs);
  if (hud.ghost?.saved) return 'سایهٔ رکوردت ذخیره شد';
  const best = hud.previousBestTimeMs;
  if (best != null && best !== Math.round(hud.elapsedMs)) {
    return secondsGap(hud.elapsedMs - best) + (hud.isNewRecord ? ' سریع‌تر' : ' تا رکورد');
  }
  return stars === 3 ? 'هر سه ستاره رو گرفتی' : 'مسیر پل چوبی رو تموم کردی';
}

interface FinishProps {
  hud: HudSnapshot;
  summary: ReactNode;
  onNextStage?: () => void;
  onReplay: () => void;
  onExitToMenu: () => void;
}

export function FinishOverlay({ hud, summary, onNextStage, onReplay, onExitToMenu }: FinishProps) {
  const [expanded, setExpanded] = useState(false);
  const { trial, skills, isNewRecord, elapsedMs, bestTimeMs, previousBestTimeMs } = hud;
  const bridge = hud.mode === 'bridge';
  const stars = earnedStars(hud);
  const title = bridge ? (hud.racePlace === 1 ? 'اول شدی!' : 'دوم شدی!') : trial ? 'به‌موقع رسیدی!' : 'پایان مسیر';
  const name = bridge ? 'پل چوبی' : trial ? 'مسابقهٔ زمانی' : 'مسیر آزاد';
  const cover = bridge ? 'stage-bridge' : trial ? 'mode-timed' : 'mode-endless';
  const details = !!(hud.ghost || hud.canPractice || (skills?.bestChain ?? 0) > 1 || skills?.rewards?.length);
  return <Layer label="پایان مسیر">
    <section className={'screen result ' + (bridge ? 'bridge' : trial ? 'trial' : 'free')}>
      <img className="bg" alt="" src={menuArt('campaign-covers/' + cover)}/><div className="shade"/>
      {stars === 3 && <Confetti/>}
      <section className="celebrate">
        <Crest title={title}/><div className="heroShadow"/>
        <img className="winner" alt="" src={menuArt(bridge ? 'home/arash-17-jump' : 'loading/hero-airborne-v2')}/>
        {details && <button className="more-ride" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'بستن' : hud.canPractice ? 'تمرین و آمار' : hud.ghost ? 'سایه و مهارت' : 'جزئیات مهارت'}
          <Icon name={expanded ? 'close' : 'left'}/>
        </button>}
        {expanded && <div className="extra-ride">{summary}
          {hud.lastLapDeltaMs != null && <span>{lapDifference(hud.lastLapDeltaMs)}</span>}
        </div>}
        <div className="skillBand"><Plate tone="ink" w={660} h={104}/>
          <Sign title={name} icon={bridge ? 'flag' : trial ? 'time' : 'infinity'}/>
          <div><Icon name="helmet"/><span><b>{fa(skills?.score ?? 0)}</b> امتیاز مهارت</span></div>
          <i/><Cash coins={skills?.coins ?? 0}/>
        </div>
      </section>
      <div className="resultsRight">
        <Board className="prize">
          <Awards stars={stars} label={isNewRecord ? 'رکورد جدید' : fa(stars) + (bridge ? ' از ۳ هدف' : ' از ۳ ستاره')}/>
          <Laps elapsedMs={elapsedMs} comparisonMs={isNewRecord ? previousBestTimeMs ?? null : bestTimeMs}
            label={isNewRecord ? 'رکورد قبلی' : 'بهترین زمان'}/>
          <div className={'pace' + (hud.lastLapDeltaMs && hud.lastLapDeltaMs > 0 ? ' slower' : '')}>{paceNote(hud, stars)}</div>
          <div className="allStats"><RaceStats hud={hud} stars={stars}/></div>
        </Board>
        <div className="actions">
          {onNextStage && <RallyButton tone="sunny" className="wide" w={412} h={108} icon="play" onClick={onNextStage} autoFocus>مرحلهٔ بعد</RallyButton>}
          <RallyButton tone={onNextStage ? 'teal' : 'sunny'} className={onNextStage ? 'tiny' : 'wide'}
            w={onNextStage ? 234 : 412} h={108} icon="retry" onClick={onReplay} autoFocus={!onNextStage}>
            {onNextStage ? 'تکرار' : 'دوباره بازی کن'}
          </RallyButton>
          <RallyButton tone="ink" className="tiny" icon={bridge ? 'map' : trial ? 'grid' : 'tools'} onClick={onExitToMenu}>
            {bridge ? 'نقشه' : trial ? 'حالت‌ها' : 'گاراژ'}
          </RallyButton>
        </div>
      </div>
    </section>
  </Layer>;
}
