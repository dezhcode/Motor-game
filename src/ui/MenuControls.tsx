import type { ButtonHTMLAttributes } from 'react';
import { paintedUrl } from '../artwork/paintedManifest';
import type { MenuCue } from '../effects/GameSamples';

const paths = {
  play: 'M8 5v14l11-7z',
  left: 'm14 5-7 7 7 7',
  right: 'm10 5 7 7-7 7',
  book: 'M12 5.2c-2.4-2-6.5-1.9-9-1v14.6c2.7-1.4 6.1-1.2 9 .9 2.9-2.1 6.3-2.3 9-.9V4.2c-2.5-.9-6.6-1-9 1zm0 0v14.5',
  garage: 'm3 9 9-6 9 6v11H3zM6.5 20v-8.5h11V20m-11-4.5h11',
  lock: 'M5 10h14v10H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v2.5',
  gear: 'm9.6 3-.9 2.3-2 .9-2.2-1-1.6 2.7 1.7 1.6v2.2l-1.7 1.5 1.6 2.8 2.2-.9 2 1 .9 2.3h3.1l.8-2.3 2-1 2.2 1 1.6-2.8-1.7-1.6V9.5l1.7-1.6-1.6-2.7-2.2 1-2-.9-.8-2.3z M14.3 11.4a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7v5l3 2',
  infinity: 'M12 12c2-2.6 3.4-5.5 6-5.5a5.5 5.5 0 0 1 0 11c-2.6 0-4-2.9-6-5.5s-3.4-5.5-6-5.5a5.5 5.5 0 0 0 0 11c2.6 0 4-2.9 6-5.5z',
  wrench: 'M20 4a5.5 5.5 0 0 1-6.6 7.2l-7.5 7.5a2 2 0 0 1-2.8-2.8l7.5-7.5A5.5 5.5 0 0 1 17.8 2l-3.1 3.2 2.2 2.1z',
  check: 'm5 12 5 5L20 7',
  close: 'm6 6 12 12m0-12L6 18',
};

type MenuIconName = keyof typeof paths;
export const menuNumber = new Intl.NumberFormat('fa-IR');

export function MenuIcon({ name }: { name: MenuIconName }) {
  return (
    <svg className="front-icon" viewBox="0 0 24 24" aria-hidden="true"
      fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function MenuButton({ icon, tone = 'steel', className = '', children, sound, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { icon?: MenuIconName; tone?: 'steel' | 'amber' | 'teal'; sound?: MenuCue }) {
  const cue = sound ?? (icon === 'close' ? 'back' : tone === 'amber' ? 'confirm' : 'click');
  return (
    <button type="button" data-sound={cue} className={`front-button front-${tone} ${className}`} {...props}>
      {icon && <MenuIcon name={icon} />}
      {children}
    </button>
  );
}

export function MenuCoin() {
  return <img className="front-coin" src={paintedUrl('coin')} alt="" draggable={false} />;
}

export function menuArt(path: string): string {
  return new URL(`./assets/art/${path}.webp`, document.baseURI).href;
}
