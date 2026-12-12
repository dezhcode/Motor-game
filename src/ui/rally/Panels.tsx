import type { TutorialStepId } from '../../tutorial/TutorialController';
import { memo, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { MenuCanvas } from '../MenuCanvas';
import { MenuCoin, menuArt, menuNumber } from '../MenuControls';
import { Icon, Plate, Wing } from './Controls';

export const fa = menuNumber.format;

export function Layer({ children, label, className = '' }: { children: ReactNode; label: string; className?: string }) {
  return <section className={`ks-host ${className}`} dir="rtl" aria-label={label} role="dialog" aria-modal="true">
    <MenuCanvas maxWidth={2240}><div className="screen ks-view">{children}</div></MenuCanvas>
  </section>;
}

export function Crest({ title }: { title: string }) {
  return <div className="titleSign"><Wing/><h1 data-title={title}>{title}</h1><Wing/></div>;
}

export function Board({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`board ${className}`}>
    <div className="bolts" aria-hidden="true">{[1,2,3,4].map(n => <i className="bolt" key={n}/>)}</div>
    <div className="checks" aria-hidden="true"/>{children}
  </div>;
}

export function Cash({ coins, plus = true }: { coins: number; plus?: boolean }) {
  return <span className="cashTag"><MenuCoin/><b dir="ltr">{plus && coins > 0 ? '+' : ''}{fa(coins)}</b></span>;
}

type IconName = ComponentProps<typeof Icon>['name'];
export function Stat({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  const marker = <Icon name={icon}/>;
  return <div className={`statrow${icon === 'minus' ? ' missed' : ''}`}>
    {icon === 'check' || icon === 'minus' ? <i>{marker}</i> : marker}
    <span>{label}</span><b>{children}</b>
  </div>;
}

export function Sign({ title, icon = 'flag' }: { title: string; icon?: IconName }) {
  return <div className="sign"><Plate tone="ink" w={344} h={82}/>
    <span>{icon === 'flag' ? <img src={menuArt('ui-bitmaps/icon-flag')} alt=""/> : <Icon name={icon}/>}{title}</span>
  </div>;
}

export function RouteMeter({ ratio }: { ratio: number }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return <div className="routeMeter" aria-hidden="true" style={{ '--pct': pct + '%' } as CSSProperties}>
    <div className="routeLine"><div/>
      {[25,50,75].map(p => <i key={p} className={p <= pct ? 'past' : ''} style={{ left: p + '%' }}/>)}
      <em/>
    </div>
    <img alt="" src={menuArt('ui-bitmaps/icon-flag')}/>
  </div>;
}

export function Steps({ index, total }: { index: number; total: number }) {
  return <span className="steps" aria-hidden="true">{Array.from({ length: total }, (_, n) =>
    <i key={n} className={n < index ? 'done' : n === index ? 'here' : ''}/>)}</span>;
}

export const Confetti = memo(function Confetti() {
  const colors = ['#ffc644','#ff6235','#28e5ca','#fff4c9'];
  return <div className="confetti" aria-hidden="true">{Array.from({length: 49}, (_, i) =>
    <i key={i} style={{ left: i*73.37%100+'%', top: i*47.15%100+'%',
      transform: `rotate(${i*37%360}deg) skewX(${i*17%34}deg)`,
      width: 6+i%6, height: 11+i%11, background: colors[i%4], animationDelay: -i*.24+'s' }}/>)}</div>;
});

type Badge = 'crash' | 'flag' | 'trophy' | 'time';
export function BadgeIcon({ badge }: { badge: Badge }) {
  return <div className="statusIcon" aria-hidden="true">
    <div className="stripes"/><img src={menuArt('ui-bitmaps/icon-'+badge)} alt=""/>
  </div>;
}

interface NoticeProps {
  title: string;
  caption: string;
  badge: Badge;
  success?: boolean;
  details: ReactNode;
  foot: ReactNode;
  children: ReactNode;
}
export function Notice({ title, caption, badge, success = false, details, foot, children }: NoticeProps) {
  return <Layer label={title} className="notice-layer">
    <div className={`screen noticeScreen ${success ? 'ok' : 'fail'}`}>
      {success && badge === 'trophy' && <Confetti/>}
      <Board className="statusBoard">
        <BadgeIcon badge={badge}/>
        <h1>{title}</h1><p>{caption}</p>
        <div className="statusInset">{details}</div>
        <div className="statusFoot">{foot}</div>
        <div className="actions">{children}</div>
      </Board>
    </div>
  </Layer>;
}

export const tutorialStepTitles: Record<TutorialStepId, string> = {
  throttle: "گاز دادن",
  brake: "ترمز گرفتن",
  balance: "حفظ تعادل",
  jump: "پرش و فرود",
};
