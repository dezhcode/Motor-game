import { memo } from 'react';
import { menuArt } from '../MenuControls';

export const Wind = memo(function Wind() {
  return <svg aria-hidden="true" className="fill" viewBox="0 0 1800 840" preserveAspectRatio="none">
    <defs><radialGradient id="ks-sandlight"><stop stopColor="#ffebba" stopOpacity=".85"/>
    <stop offset="1" stopColor="#ffbf70" stopOpacity="0"/>
    </radialGradient></defs>
    <ellipse cx="198" cy="650" rx="482" ry="169" fill="url(#ks-sandlight)"/>
    <g fill="#fff1b7" opacity=".8">
      {Array.from({ length: 32 }, (_, i) =>
        <path key={i} d={`M${(i*91)%464-156} ${314+i*13}l${38+i%6*24} -${8+i%6*5} -${54+i%6*24} ${12+i%6*5}Z`}
          opacity={.22+i%5*.083} />)}
    </g>
    {Array.from({ length: 84 }, (_, i) =>
      <circle key={i} cx={(i*127)%446} cy={458+(i*87)%327} r={i%4+1}
        fill={i%3 ? '#ffe9ac' : '#8c4122'} opacity={.29+i%4*.11} />)}
  </svg>;
});

export function Pennant() {
  return <svg aria-hidden="true" className="fill" viewBox="0 0 160 194" preserveAspectRatio="none">
    <path d="M10 -12H150V157L81 189 10 157Z" fill="#651f18" stroke="#351c16" strokeWidth="7"/>
    <path d="M15 -12H145V151L81 182 15 151Z" fill="url(#ks-ember)" stroke="#ffb24c" strokeWidth="4"/>
    <path d="M24 -5V144L81 172 136 144V-5" fill="none" stroke="#ffe0a2" strokeWidth="2.4" strokeDasharray="6 6"/>
    <path d="M33 1H127V21H33Z" fill="url(#ks-cheq)" opacity=".37"/>
  </svg>;
}

export function FlagPin() {
  return <>
    <svg aria-hidden="true" viewBox="0 0 130 152">
      <path d="M66 144Q8 91 8 63A57 57 0 1 1 122 63Q122 94 66 144Z" fill="url(#ks-ember)" stroke="#542215" strokeWidth="8"/>
    <circle cx="65" cy="63" r="44" stroke="#ffd799" strokeWidth="5" fill="#16383c"/>
    </svg>
    <img alt="" src={menuArt('ui-bitmaps/icon-flag')}/>
  </>;
}

export const Plinth = memo(function Plinth() {
  return <svg className="plinth" aria-hidden="true" viewBox="0 0 1020 150" preserveAspectRatio="none">
    <defs><linearGradient id="ks-plinth" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#292420"/>
    <stop offset="1" stopColor="#a5956d"/>
    </linearGradient></defs>
    <ellipse cx="517" cy="96" rx="480" ry="43" fill="#221918" opacity=".54"/>
    <path d="M37 78L179 6H840L987 79V108L928 129H94L37 109Z" fill="#3b3630" stroke="#181c20" strokeWidth="8" strokeLinejoin="round"/>
    <path d="M37 78L175 6H844L987 78 923 98H101L37 78Z" fill="url(#ks-plinth)" stroke="#d8ac6a" strokeWidth="4" strokeLinejoin="round"/>
    <path d="M120 102H907V125H120Z" fill="#1e2524"/>
    <path d="M120 102H907V125H120Z" fill="url(#ks-hazardLine)"/>
    <path d="M39 80L99 100V126L39 107Z M925 99L986 79V107L925 127Z" fill="#675843"/>
    <g stroke="#27211c" strokeWidth="4" opacity=".38">{Array.from({ length: 28 }, (_, i) =>
      <path d={`M${134+28*i} 12L${83+32*i} 86`} key={i}/>)}</g>
    <path d="M50 81L98 96H925L982 79" fill="none" stroke="#fdd896" strokeWidth="4"/>
    <ellipse cx="515" cy="56" rx="383" ry="23" fill="#221917" opacity=".64"/>
    <ellipse cx="272" cy="60" rx="105" ry="13" fill="#1c1716"/>
    <ellipse cx="771" cy="60" rx="105" ry="13" fill="#1c1716"/>
  </svg>;
});
