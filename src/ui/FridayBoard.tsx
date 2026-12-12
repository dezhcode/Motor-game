import { useEffect, useRef, useState } from 'react';
import { numberPlate, tankDecal } from '../artwork/FridayPaint';
import { paintedUrl } from '../artwork/paintedManifest';
import { ARASH_HEAD, RIDER_SPRITE, RIDER_SPRITE_FILES } from '../bike/riderSpriteGeometry';
import { PAINTS, challenges, loadBook, nextFriday, selectPaint, toggleGhost, weekIndex } from '../game/FridayChallenges';
import { SKILLS } from '../game/RidingSkills';
import { fridayArt } from '../story/dustyFridays';
import { Pennant } from './rally/Decor';
import { RallyButton } from './rally/Controls';
import { menuArt, MenuCoin, MenuIcon, menuNumber } from './MenuControls';
import './friday-board.css';

const fa = menuNumber.format;
const day = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', timeZone: 'Asia/Tehran' });

function useBook() {
  const [book, setBook] = useState(() => loadBook());
  useEffect(() => {
    const update = () => setBook(loadBook());
    const timer = setInterval(() => { if (weekIndex(Date.now()) !== book.week) update(); }, 15000);
    window.addEventListener('storage', update);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', update);
      window.removeEventListener('focus', update);
    };
  }, [book.week]);
  return [book, setBook] as const;
}

function NahidPortrait() {
  return <span className="friday-portrait"><img alt="" src={fridayArt('khale-nahid')} /></span>;
}

export function WeeklyEntry({ open }: { open: () => void }) {
  const [book] = useBook();
  const count = challenges(book.week).filter((m,i) => book.counts[i] === m.target).length;
  return <button type="button" className="challenge" onClick={open} aria-label={`چالش جمعه، ${fa(count)} از ۳`}>
    <Pennant/><img src={menuArt('ui-bitmaps/icon-trophy')} alt="" />
    <b>چالش جمعه</b>
    <span className="challenge-dots" aria-hidden="true">
      {[0, 1, 2].map(i => <i key={i} className={i < count ? 'earned' : ''}/>)}
    </span>
  </button>;
}

export function SkillRecord() {
  const [book, setBook] = useBook();
  return <>
    <p className="skill-record">بهترین امتیاز مهارت در یک دور <b>{fa(book.best)}</b></p>
    <RallyButton w={495} aria-pressed={book.ghost} onClick={() => setBook(toggleGhost())}>
      سایهٔ رکورد زمانی {book.ghost ? 'روشن' : 'خاموش'}
    </RallyButton>
  </>;
}

function Swatch({ id }: { id: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    g.clearRect(0, 0, 160, 112);
    numberPlate(g, id);
  }, [id]);
  return <canvas width={160} height={112} ref={ref} aria-hidden="true" />;
}

function MotorPreview({ id }: { id: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let active = true;
    const assets = (['race-wheel', 'rider-body', 'arash-head'] as const).map(key => {
      const img = new Image();
      img.src = new URL('./assets/art/' + RIDER_SPRITE_FILES[key], document.baseURI).href;
      return img;
    });
    Promise.all(assets.map(img => img.decode())).then(() => {
      if (!active) return;
      const g = canvas.getContext('2d')!;
      const [wheel, body, head] = assets;
      g.setTransform(.5, 0, 0, .5, 0, 0);
      g.clearRect(0, 0, 1570, 1096);
      g.imageSmoothingQuality = 'high';
      for (const { x, y } of [RIDER_SPRITE.frontAxle, RIDER_SPRITE.rearAxle]) {
        g.drawImage(wheel, x - 220, y - 220, 440, 440);
      }
      g.drawImage(body, 0, 0);
      const { offset, scale } = ARASH_HEAD;
      g.drawImage(head, offset.x, offset.y, head.width * scale.x, head.height * scale.y);
      if (id !== null) {
        g.save(); g.translate(524,653); numberPlate(g,id); g.restore();
        g.save(); g.translate(828,543); tankDecal(g,id); g.restore();
      }
    }).catch(() => {
      if (!active) return;
      const g = canvas.getContext('2d')!;
      g.resetTransform();
      g.clearRect(0, 0, canvas.width, canvas.height);
      if (id !== null) {
        g.setTransform(3, 0, 0, 3, 156, 108);
        numberPlate(g, id);
      }
    });
    return () => { active = false; };
  }, [id]);
  return <canvas ref={ref} width={785} height={548} aria-label="پیش‌نمایش موتور آرش" />;
}

export function FridayBoard({ race }: { race: () => void }) {
  const [book, setBook] = useBook();
  const [guide, setGuide] = useState(false);
  const goals = challenges(book.week);
  const [choice, choose] = useState<number | null>(book.equipped ?? goals[0].paint);
  const paints = [null, ...new Set([...book.unlocked, ...goals.map(g => g.paint)])];
  const id = paints.includes(choice) ? choice : goals[0].paint;
  const cycle = (dir: number) => choose(paints[(paints.indexOf(id) + dir + paints.length) % paints.length]);
  const locked = id !== null && !book.unlocked.includes(id);
  const installed = book.equipped === id;
  return <>
    <section className="friday-board">
      <div className="friday-goals">
        <header>
          <NahidPortrait />
          <div><h2>{guide ? 'پنج مهارت رانندگی' : 'جمعه‌های خاله ناهید'}</h2>
            <p>{guide ? 'هر فرود نرم پیاپی، تا ۴ برابر جایزه داره' : 'چالش‌های بعدی • جمعه ' + day.format(nextFriday(book.week)) + ' به وقت تهران'}</p>
          </div>
        </header>
        {guide ? Object.values(SKILLS).map(s => <div className="friday-tip" key={s.title}>
          <div><b>{s.title}</b><span>{s.tip}</span></div>
          <strong>{fa(s.points)} امتیاز</strong><span>{fa(s.coins)} <MenuCoin /></span>
        </div>) : goals.map(({ label, paint, target }, i) => {
          const done = book.counts[i] === target;
          return <button type="button" className="friday-task" key={paint} aria-pressed={id === paint} onClick={() => choose(paint)}>
            <Swatch id={paint} />
            <div><b>{label}</b><div className="friday-progress"><i style={{ width: (100 * book.counts[i] / target) + '%' }} /></div>
              <span>طرح {PAINTS[paint][0]}</span>
            </div>
            {done ? <span className="friday-check" aria-label="انجام شد"><MenuIcon name="check" /></span> :
              <strong dir="ltr">{fa(book.counts[i])} / {fa(target)}</strong>}
          </button>;
        })}
      </div>
      <div className="friday-bike">
        <div className="friday-view">
          <img alt="" src={paintedUrl('mesas')} />
          <MotorPreview id={id} />
          <b>{id === null ? 'طرح اصلی' : PAINTS[id][0]}</b>
          <button type="button" aria-label="طرح قبلی" onClick={() => cycle(-1)}><MenuIcon name="right" /></button>
          <button type="button" aria-label="طرح بعدی" onClick={() => cycle(1)}><MenuIcon name="left" /></button>
        </div>
        <div className="friday-equip">
          <span>گنجینهٔ طرح‌ها <b dir="ltr">{fa(book.unlocked.length)} / {fa(PAINTS.length)}</b></span>
          <RallyButton w={410} tone={installed || locked ? 'ink' : 'sunny'} disabled={installed || locked}
            icon={installed ? 'check' : locked ? 'lock' : 'tools'} onClick={() => setBook(selectPaint(id))}>
            {locked ? 'چالش رو کامل کن' : installed ? 'روی موتور آرش' : 'نصب روی موتور آرش'}
          </RallyButton>
        </div>
      </div>
    </section>
    <footer className="front-footer">
      <RallyButton w={370} tone="sunny" icon="time" onClick={race}>مسابقهٔ زمانی</RallyButton>
      <RallyButton w={430} icon="book" onClick={() => setGuide(!guide)}>{guide ? 'چالش‌های این هفته' : 'راهنمای مهارت‌ها'}</RallyButton>
    </footer>
  </>;
}
