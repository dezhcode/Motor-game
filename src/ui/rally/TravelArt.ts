// Miniatures for the travel map. Their shadows, hills and the road share a single coordinate system.
const loop = (n: number, draw: (i: number) => string) => Array.from({length: n}, (_, i) => draw(i)).join('');
const group = (x: number, y: number, k: number, content: string, angle = 0) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})">${content}</g>`;

function palm(x: number, y: number,k=1,angle=0) {
  return group(x, y, k,`<ellipse rx="23" ry="5" cx="-7" cy="0" fill="#84411e" opacity=".27"/>
 <path d="M-5 0Q-7-25 9-63L13-60Q2-21 4 0Z" fill="#a55329" stroke="#653919" stroke-width="2.5"/><path d="M-4-10L2-7M-4-19L4-15M-1-26L4-23M1-36L7-32" stroke="#ffb356" stroke-width="3"/>
 <g transform="translate(11 -54)" stroke="#4b4822" stroke-width="2" stroke-linejoin="round">
 ${[-140,-101,-59,-20,19,64,111].map((deg,i)=>`<g transform="rotate(${deg}) scale(${i%2?.91:1})"><path d="M-1 0Q-8-19 9-31Q5-25 8-20L15-27 12-17 17-21Q16-5 0 2Z" fill="${i%2?'#7b963a':'#476a35'}"/><path d="M0 0L7-18" stroke="#b4bf4e" stroke-width="3"/></g>`).join('')}
 <circle cx="4" cy="0" r="4" fill="#b75926"/><circle cx="-4" cy="4" r="4" fill="#ec8335"/></g>`,angle)
}

function house(x: number, y: number,k=1,roof='flat') {
  const top=roof==='dome'?`<path d="M1-48Q1-69 27-85Q55-70 55-48" fill="#1c857d"/><path d="M4-49Q6-68 27-81Q15-66 16-47" fill="#6ed4b5" stroke="none"/><path d="M28-86V-94" stroke-width="3.5"/>`:roof==='tower'?`<path d="M5-47V-107L41-111 54-103V-48" fill="#edaa5b"/><path d="M41-110V-51H54V-104Z" fill="#ad5428"/>
 ${[12,23,34].map(a=>`<path d="M${a}-97V-68" stroke="#68341f" stroke-width="6" stroke-linecap="round"/>`).join('')}
 <path fill="#ffe0a2" d="M0-108L43-113 58-105V-98L44-103 0-98Z"/>`:'';
  return group(x, y, k,`<g stroke="#71391e" stroke-width="2.7" stroke-linejoin="round">
 ${top}<path d="M0 0V-48L43-52 57-46V-1Z" fill="#ffbd66"/>
 <path d="M42-50L58-46V-2L43 0Z" fill="#ba602d"/>
 <path d="M-3-54L43-58 61-50V-43L43-48-3-44Z" fill="#ffe6aa"/>
 <path d="M12-1V-20Q21-33 29-20V-1" fill="#106563"/>
 <path d="M6-35H11M17-36H22M27-37H32" stroke-width="5"/><path d="M5-7H10M33-20H39" stroke="#d18138" stroke-width="3"/>
 </g>`);
}

function town(x: number, y: number, k: number, wind: boolean) {
  return group(x, y, k,`<path d="M-137 9L-111-21-66-27-33-46 64-50 97-27 131-16 146 5 88 17-40 23-111 16Z" fill="#bd632f" opacity=".57"/>
 <path d="M-123-7Q-44-31 86-27L127 6 36 16-101 10Z" fill="#d47a35"/>
 ${palm(93,-9,1.19,7)+palm(-93,-16,1.29,-22)+house(-43,-30,.89,wind?'tower':'flat')+house(18,-25,.91,'tower')+house(-103,-13,.83)+house(-24,-4,1.16,'dome')+house(55,0,.81)+house(-74,5,.82)+palm(-104,0,.7,-9)+palm(46,8,.76,-8)}
 <path d="M-111 11L-96 2-84 6-76-3-54 9 M81 7L97-6 101 0 116-4 129 7" fill="#688037" stroke="#71411e" stroke-width="3" stroke-linejoin="round"/>
 <path d="M-44 15L-6 14 M6 13H28 M67 12L74 10" stroke="#ffd889" stroke-width="4" stroke-linecap="round"/>`)
}

function butte(x: number, y: number, k: number) {
  return group(x, y, k,`<path fill="#ab552a" opacity=".28" d="M-126-2L-90 15 75 13 130 6 101-9Z"/>
 <g stroke="#9e4b26" stroke-width="2.2" stroke-linejoin="round">
 <path fill="#d57235" d="M-113 1L-77-30-63-31-54-62-23-61-12-81 17-85 29-65 59-66 71-32 88-27 100-9 118 3 35 0 1 4Z"/>
 <path fill="#a84a29" d="M-110 0L-75-27-54-29-47-58-18-57-10-79 4-77-3-38-16-29-31 1Z"/>
 <path fill="#ec9845" d="M5-78L23-78 35-56 58-62 64-19 85 0 42 2 28-35 16-37Z"/>
 <path fill="#ffc465" d="M-55-62L-29-67-18-66-12-81 14-86 30-80 17-76-4-75-10-57-45-55Z M30-65L57-70 67-64 51-59 35-60Z"/>
 <path d="M-97-6L-74-12-58-29-38-30-33-48 M13-69L21-46 30-41M44-53L47-37 52-36 56-23" stroke="#faae52" fill="none" stroke-width="4"/>
 <path d="M-60-6L-48-21-32-18-21-27-6-6 M26-3L43-13 65 0" fill="#bc5b31"/></g>`)
}

function dunes(x: number, y: number, k: number,angle=0) {
  return group(x, y, k,`<path d="M-95 4Q-48-16-33-26Q-1-15 28-10Q72-2 90 5L-7-2Z" fill="#e69a46"/><path d="M-32-26L87 5Q17 0 6 1Z" fill="#ffdf95"/>
 <path d="M-104 11Q-54-1-24 2L8 7 M-77 16Q-24 11-2 13" fill="none" stroke="#ce7b38" stroke-width="3" opacity=".72" stroke-linecap="round"/>`,angle)
}

function viaduct() {
  return group(688,429,1,`<path d="M-162 9H165V31L115 35 106 75 77 69 60 51 24 76-24 74-82 56-119 52Z" fill="#54342a" opacity=".32"/>
 <g stroke="#723824" stroke-width="4" stroke-linejoin="round">
 ${[-131,-75,67,123].map(a=>`<g transform="translate(${a} 0)"><path d="M-8 7H6V65H-7Z" fill="#994820"/><path d="M-8 44H6" stroke="#ffb454"/></g>`).join('')}
 <path d="M-126 20L-73 56 -17 18 M16 18L68 55 124 17" stroke-width="9" fill="none"/>
 <path d="M-160 12Q0 24 160 12V24Q0 38-160 24Z" fill="#ae5124"/>
 <path d="M-138-21Q0-8 138-21L160 13Q0 26-160 13Z" fill="#fdaa4e"/>
 ${loop(19,i=>`<path d="M${(i-9)*14} ${-(11+(i-9)**2*.09)}L${(i-9)*16} ${19-(i-9)**2*.08}" stroke-width="2.8"/>`)}
 ${[0,1].map(n=>`<g transform="translate(0 ${n?20:-15})"><path d="M-150-24Q0-4 150-24" stroke-width="5" fill="none"/>${loop(7,i=>`<path d="M${(i-3)*49-4} 0V-30H${(i-3)*49+4}V2Z" fill="#ffb94b"/>`)}</g>`).join('')}</g>`)
}


function compass(x: number, y: number) {
  return group(x, y,1,`<g fill="none" stroke="#74361d"><circle r="82" stroke-width="3"/><circle r="75" stroke-width="7" stroke-dasharray="3 7"/><circle r="64" stroke-width="2"/>
 ${loop(8,i=>`<g transform="rotate(${i*45}) scale(${i%2?.6:1})"><path d="M0-99L-19 0H19Z" fill="${i===0?'#d04322':'#784029'}" stroke-width="3"/><path d="M0-94L18 0H0Z" fill="#ffebae"/></g>`)}
 <circle r="14" fill="#ffc352" stroke-width="5"/><circle r="6" fill="#286d60"/></g>`,-13)
}

function mapArt() {
  const river="M455-60C375 120 631 96 676 227S723 336 680 436C653 490 528 587 617 641S690 728 494 892";
  const roadLeft="M550 417C439 421 410 502 287 464S124 378 235 276";
  const roadRight="M828 416C1006 378 985 520 885 529S813 608 1020 628";
  const road=(p: string, col: string, stroke="#fff4b1")=>`<path d="${p}" stroke="#9e552d" stroke-width="23" opacity=".58"/><path d="${p}" stroke="${stroke}" stroke-width="18"/><path d="${p}" stroke="${col}" stroke-width="8" stroke-dasharray="13 17"/>`;
  const hills=[[119,420,.52],[85,203,.58],[348,824,1],[89,837,.92],[562,295,.84],[488,314,.65],[832,219,.54],[1126,291,.92],[1150,770,.71],[718,830,.52],[1478,165,1.3],[1626,742,.82],[1665,300,1.8]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 840" preserveAspectRatio="none"><defs>
 <linearGradient id="sandSheet" x1="0" x2=".15" y1="0" y2="1"><stop stop-color="#f4b35e"/><stop offset=".46" stop-color="#ffdc8d"/><stop offset=".78" stop-color="#f9bf67"/><stop offset="1" stop-color="#e59951"/></linearGradient>
 <radialGradient id="oldpaper"><stop offset=".65" stop-color="#9b451f" stop-opacity="0"/><stop offset="1" stop-color="#82290d" stop-opacity=".5"/></radialGradient>
 <pattern id="grid" width="136" height="136" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)"><path d="M0 136V0H136" stroke="#914322" stroke-width="2" fill="none" opacity=".23"/></pattern>
 </defs>
 <path fill="url(#sandSheet)" d="M0 0H1800V840H0Z"/>
 ${loop(76,i=>dunes(i*157%1840,(i*433)%850,.34+(i*79%64)/100,-8+(i*13)%16))}
 <path fill="url(#grid)" d="M0 0H1800V840H0Z"/>
 <g fill="#9d4c23" opacity=".29">${loop(240,i=>`<ellipse cx="${i*179%1830}" cy="${i*i*31%840}" rx="${i%5+1}" ry="${i%3+1}"/>`)}</g>
 <g fill="none" stroke-linecap="round">
 ${['#d38042','#ffe096','#bc5d2c','#965031','#f2ca73','#1a7c7c','#2baca0','#73ceb3'].map((c,i)=>`<path d="${river}" stroke="${c}" stroke-width="${[164,159,135,125,101,83,70,42][i]}"/>`).join('')}
 <path d="${river}" stroke="#fff1ba" stroke-width="4" stroke-dasharray="41 18 7 11 22 101"/>
 <path d="${river}" transform="translate(-18 0)" stroke="#c0f1bd" stroke-width="3" stroke-dasharray="7 40 56 50"/>
 ${road(roadLeft,'#954b2b','#ffe3a3')+road(roadRight,'#156c63')}
 <path d="M-20 312Q80 365 233 253M1030 644Q1118 770 1366 759" stroke="#7f4129" stroke-width="9" stroke-dasharray="8 16" opacity=".6"/></g>
 ${hills.map(args=>butte(args[0],args[1],args[2])).join('')}
 ${[[470,135,.67,-26],[485,148,.59,12],[773,672,.76,12],[752,678,.58,-15],[522,664,.96,-21],[479,634,.65,-42],[1104,386,.74,12],[1125,388,.52,28],[272,573,.57,-12],[293,574,.77,4],[840,730,.83,26],[823,735,.53,-4]].map(a=>palm(a[0],a[1],a[2],a[3])).join('')}
 ${town(235,272,1.04,true)+town(1060,617,1.13,false)+viaduct()+compass(147,676)}
 <path fill="url(#oldpaper)" d="M0 0H1800V840H0Z" opacity=".62"/>
 <path d="M421-10L365 850M1252-10L1208 856" stroke="#bd7733" stroke-width="6" opacity=".21"/>
 <path d="M429-10L373 850M1260-10L1216 856" stroke="#fff3be" stroke-width="6" opacity=".41"/>
 <rect x="16" y="15" rx="8" width="1768" height="810" fill="none" stroke="#703519" stroke-width="3" opacity=".52"/>
 <rect x="25" y="24" rx="7" width="1750" height="792" fill="none" stroke="#703519" stroke-width="1.8" stroke-dasharray="9 7" opacity=".5"/></svg>`;
}

// Only the map needs this illustration. Reuse its decoded image when changing pins.
let url: string;
export function travelMap() {
  return url ??= 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(mapArt());
}
