import { MenuCanvas } from './MenuCanvas';
import { RallyButton } from './rally/Controls';
import { Board, fa, RouteMeter } from './rally/Panels';
import { useEffect, useState, type CSSProperties } from 'react';
import { useLoadingMotion } from './useLoadingMotion';
import '../styles/loading.css';

const asset = (file: string) => new URL(`./assets/art/${file}`, document.baseURI).href;
const SPLASH = {
  race: 'loading/arash-raha-race.webp',
  logo: 'loading/kavirsavar-wordmark.webp',
};
const SPLASH_FILES = Object.values(SPLASH);
const PARTICLES = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 37 + 9) % 100}%`, top: `${(i * 19 + 23) % 100}%`,
  '--size': `${2 + i % 4}px`, '--delay': `${-i * 0.61}s`, '--duration': `${5 + i % 7}s`,
} as CSSProperties));

export function LoadingScreen({ progress, state, preview, onContinue }: {
  progress: number; state: 'loading' | 'ready' | 'failed'; preview: boolean; onContinue: () => void;
}) {
  const surfaceRef = useLoadingMotion();
  const [splashProgress, setSplashProgress] = useState(0);
  const [splashFailed, setSplashFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let completed = 0;
    const images = SPLASH_FILES.map(file => {
      const image = new Image();
      image.onload = () => { if (active) setSplashProgress(++completed / SPLASH_FILES.length); };
      image.onerror = () => { if (active) setSplashFailed(true); };
      image.src = asset(file);
      return image;
    });
    return () => { active = false; images.forEach(image => { image.onload = null; image.onerror = null; }); };
  }, []);
  const failed = state === 'failed' || splashFailed;
  const ready = state === 'ready' && splashProgress === 1;
  const percentage = Math.round((progress * 0.9 + splashProgress * 0.1) * 100);
  // Keep the loading preview open for visual review.
  useEffect(() => { if (ready && !preview) onContinue(); }, [ready, preview, onContinue]);

  return (
    <section ref={surfaceRef} className="loading-screen" dir="rtl" aria-label="بارگذاری کویرسوار">
      <div className="loading-world" aria-hidden="true">
        <img className="loading-backdrop" src={asset(SPLASH.race)} alt="" draggable={false} fetchPriority="high" />
        <div className="loading-particles">{PARTICLES.map((style, i) => <i key={i} style={style} />)}</div>
        <div className="loading-vignette" />
      </div>
      <MenuCanvas full>
        <div className="screen ks-view splash">
          <img className="splash-logo" src={asset(SPLASH.logo)} alt="کویرسوار" draggable={false} fetchPriority="high"/>
          {failed ? <Board className="failedLoad">
            <img src={asset('ui-bitmaps/icon-crash.webp')} alt=""/>
            <div role="alert"><h2>بارگذاری انجام نشد</h2><p>اتصال اینترنت رو بررسی کن و دوباره تلاش کن.</p></div>
            <RallyButton tone="sunny" icon="retry" onClick={() => window.location.reload()}>تلاش دوباره</RallyButton>
          </Board> : <div className="loader" role="progressbar" aria-label="پیشرفت بارگذاری"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
            <div className="loadHead"><b>در حال آماده‌سازی مسیر</b><span>{fa(percentage)}٪</span></div>
            <RouteMeter ratio={percentage / 100}/>
          </div>}
        </div>
      </MenuCanvas>
    </section>
  );
}
