import { memo, useId, type ButtonHTMLAttributes } from 'react';
import { MenuCoin, menuNumber } from '../MenuControls';

const paths = {
  cup:'M16 8H48V21Q48 42 32 42T16 21Z M16 13H6V19Q6 29 18 31 M48 13H58V19Q58 29 46 31 M32 42V55M19 56H45',
  wheel:'M59 32A27 27 0 1 1 5 32 27 27 0 1 1 59 32 M39 32A7 7 0 1 1 25 32 7 7 0 1 1 39 32 M6 26L26 30 M58 26L38 30 M32 39V58',
  skip:'M50 12V52 M37 14L12 32L37 50',
  grid:'M6 6h21v21H6ZM37 6h21v21H37ZM6 37h21v21H6ZM37 37h21v21H37Z',
  minus:'M10 32H54',
  soundwave:'M7 25V39M17 15V49M27 5V59M37 19V45M47 13V51M57 25V39',
  left:'M39 10 16 32 39 54',right:'M24 10 47 32 24 54',
  back:'M34 14 54 32 34 50 M52 32H10',close:'M13 13L51 51M13 51 51 13',
  sound:'M8 24H19L32 12V52L19 40H8Z M41 23Q50 32 41 41 M48 14Q65 32 48 50',
  mute:'M6 24H17L30 12V52L17 40H6Z M42 24 57 40 M42 40 57 24',
  settings:'M27 5H37L39 12 45 15 52 13 57 22 51 27V36L57 42 52 51 44 49 38 52 37 59H27L25 52 19 49 12 51 7 42 13 36V27L7 22 12 13 20 15 25 12Z M42 32A10 10 0 1 1 22 32 10 10 0 1 1 42 32',
  pause:'M21 13V51 M43 13V51',play:'M15 8 55 32 15 56Z',
  check:'M9 33 23 48 54 16',flag:'M13 59V9 M13 13Q23 3 32 10T55 10V36Q43 43 32 36T13 40Z',
  home:'M6 32L32 9 58 32M13 27V55H25V39H39V55H51V27',
  time:'M53 36A21 21 0 1 1 11 36 21 21 0 1 1 53 36M32 35 42 26M26 5H38 M32 5V13M48 19 53 14',
  retry:'M8 26A24 24 0 1 1 10 45M7 10V28H24',
  book:'M32 17Q21 9 6 13V51Q21 47 32 55Q43 47 58 51V13Q43 9 32 17V55',
  lock:'M13 27H51V55H13Z M20 26V18A12 12 0 1 1 44 18V26 M32 39V44',
  road:'M21 6 5 57 M43 6 59 57 M32 7V13 M32 24V31M32 43V56',
  helmet:'M6 36A26 26 0 0 1 58 29L36 31 39 43 55 44 53 53H20Q6 51 6 36Z M28 33A3 3 0 1 1 22 33 3 3 0 1 1 28 33',
  rank:'M22 51H4V29H22 M22 52V15H42V52H22 M42 35H60V52H42 M32 24V34',
  infinity:'M32 32 Q12 4 5 27C0 49 20 51 32 32Q52 4 59 27C64 49 44 51 32 32',
  vibration:'M23 9H41V55H23Z M14 16 8 23 14 31 8 39 14 48 M50 16 56 23 50 31 56 39 50 48',
};

type RallyIconName = keyof typeof paths;
export function Icon({ name }: { name: RallyIconName }) {
  return <svg aria-hidden="true" className="ico" viewBox="0 0 64 64">
    <path d={paths[name]} fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth={name === 'pause' ? 12 : 5} />
  </svg>;
}

export function Stamp({ name }: { name: 'map' | 'tools' }) {
  return <svg aria-hidden="true" className="stamp" viewBox="0 0 96 96">
    <g stroke="#0f2729" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      {name === 'map' ? <>
        <path d="M7 24 33 12 64 21 92 11V77L65 89 35 78 7 91Z" fill="#fcda89"/>
        <path d="M8 52 33 44 62 63 89 46V75L65 84 34 74 9 85Z" fill="#6ca494" stroke="none"/>
        <path d="M33 15V75 M65 55V86" fill="none" stroke="#ad7748" strokeWidth="2"/>
        <path d="M14 71C18 40 46 73 58 47" fill="none" strokeDasharray="4 7" strokeWidth="4"/>
        <path d="M60 54Q40 35 40 22A20 20 0 1 1 80 22Q80 35 60 54Z" fill="#ff673b"/>
        <circle cx="60" cy="21" r="7" stroke="none" fill="#fff4c4"/>
      </> : <>
        <path d="M17 7 35 11 40 23 83 63Q99 81 82 91L69 89 23 39 12 34 5 15 17 22 26 16Z" fill="#efb547"/>
        <path d="M29 36 76 81" stroke="#ffedac" strokeWidth="5"/>
        <path d="M13 68 54 31C48 11 61 1 78 5L64 20 71 30 91 15C97 36 86 47 68 46L31 89C17 101 0 82 13 68Z" fill="#ffe2aa"/>
        <path d="M32 67 61 39" stroke="#a88663" strokeWidth="6"/>
        <path d="M12 72 56 33" stroke="#fff9cd" strokeWidth="3"/>
        <circle cx="22" cy="79" r="5" fill="#273538"/>
      </>}
    </g>
  </svg>;
}

const palette = {sunny:['#461f18','#be4e10','#fff2ab','#fff8be'],teal:['#122630','#0a3639','#f4be71','#97dbbe'],ink:['#08181f','#112730','#c59b67','#76a19b'],ember:['#381715','#892117','#ffd47d','#ffcb88']};
type Tone = keyof typeof palette;
const stops: Record<Tone, [number, string][]> = {
  teal: [[0,'3ea99c'],[.12,'218a82'],[.48,'11726f'],[.51,'126665'],[.95,'0b4a4b'],[1,'12383c']],
  ink: [[0,'345460'],[.18,'243f48'],[.51,'1b343b'],[.52,'182f36'],[1,'0e222a']],
  sunny: [[0,'fff5ab'],[.13,'ffe26c'],[.51,'ffbe30'],[.52,'ffb426'],[.9,'ff9320'],[1,'fd7018']],
  ember: [[0,'ffbc66'],[.18,'fa6c3a'],[.48,'e64c27'],[.55,'da4122'],[1,'a9261a']],
};

export const RallyPaint = memo(function RallyPaint() {
  return <svg width="0" height="0" style={{position: 'absolute'}} aria-hidden="true"><defs>
    {Object.entries(stops).map(([id, shades]) =>
      <linearGradient id={`ks-${id}`} x1="0" x2="0" y1="0" y2="1" key={id}>
        {shades.map(([offset, color]) => <stop key={offset} offset={offset} stopColor={'#' + color} />)}
      </linearGradient>)}
    <pattern id="ks-finish" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="skewX(-11) rotate(-6)"><path d="M0 0H18V18H0ZM18 18H36V36H18Z" fill="#753011"/></pattern>
    <pattern id="ks-cheq" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="skewX(-15)"><path d="M0 0H12V12H0ZM12 12H24V24H12Z" fill="#fff5c3"/></pattern>
    <pattern id="ks-hazardLine" width="56" height="20" patternUnits="userSpaceOnUse" patternTransform="skewX(-32)"><path d="M0 0H27V20H0Z" fill="#efa94d"/></pattern>
  </defs></svg>;
});

interface PlateProps {
  tone?: Tone;
  w?: number;
  h?: number;
}

export const Plate = memo(function Plate({ tone = 'teal', w = 292, h = 100 }: PlateProps) {
  const [outline, base, edge, light] = palette[tone];
  const s = h * .135, d = h - 10;
  const path = `M${s+22} 4 H${w-22} Q${w-3} 4 ${w-6} 23 L${w-s-4} ${d-15} Q${w-s-7} ${d} ${w-s-24} ${d} H23 Q3 ${d} 6 ${d-20} L${s+3} 21 Q${s+6} 4 ${s+22} 4Z`;
  const inset = (x: number, y: number) => `translate(${x} ${y}) scale(${1-2*x/w} ${1-2*y/d})`;
  const id = useId();
  return <svg className="plate" aria-hidden="true" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
    <defs><clipPath id={id}><path d={path} transform={inset(5,5)}/></clipPath></defs>
    <g strokeLinejoin="round">
      <path transform="translate(0 6)" d={path} stroke={outline} strokeWidth="8" fill={base}/>
      <path d={path} fill={`url(#ks-${tone})`} stroke={outline} strokeWidth="7"/>
      <path d={path} transform={inset(4,4)} fill="none" stroke={edge} strokeWidth="3"/>
      <path d={`M${s+18} 14 H${w-28}`} fill="none" stroke={light} strokeWidth="3" strokeLinecap="round" opacity=".8"/>
      <g clipPath={`url(#${id})`}>
        <path fill="#ffffdf" opacity=".072" d={`M${w*.46} 0h${w*.24}l${-h*1.1} ${h}H${w*.46-h*1.1}ZM${w*.725} 0h${w*.031}l${-h*1.1} ${h}h${-w*.031}Z`}/>
        {tone === 'sunny' && w > 350 && <path d={`M0 0H${w*.26}L${w*.15} ${h}H0ZM${w*.84} 0H${w}V${h}H${w*.75}Z`} opacity=".2" fill="url(#ks-finish)"/>}
        <path d={`M14 ${d-9} H${w-20}`} stroke="#411910" opacity=".2" strokeWidth="6"/>
      </g>
    </g>
  </svg>;
});

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;
export function RallyButton({ tone = 'teal', icon, className = '', children, w, h, ...props }:
  ButtonProps & PlateProps & { icon?: RallyIconName | 'map' | 'tools' }) {
  return <button type="button" className={`btn ${tone} ${className}`} {...props}>
    <Plate tone={tone} w={w} h={h}/>
    <span className="btnIn">
      {icon && (icon === 'map' || icon === 'tools' ? <Stamp name={icon} /> : <Icon name={icon} />)}
      <b>{children}</b>
    </span>
  </button>;
}

export function Round({ icon, className = '', ...props }: ButtonProps & { icon: RallyIconName; 'aria-label': string }) {
  return <button type="button" className={`round ${className}`} {...props}><Icon name={icon}/></button>;
}

export function Wallet({ coins }: { coins: number }) {
  return <div className={coins >= 1e6 ? "wallet large" : "wallet"} aria-label={`موجودی ${menuNumber.format(coins)} سکه`}>
    <MenuCoin/><b>{menuNumber.format(coins)}</b>
  </div>;
}

export function Wing() {
  return <span aria-hidden="true" className="wing"><i/><i/><i/></span>;
}
