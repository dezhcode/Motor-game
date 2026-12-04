import type { CSSProperties } from 'react';
import { menuArt } from './MenuControls';

interface RiderPlacement {
  rider: 'arash' | 'raha';
  x: number;
  ground: number;
  width: number;
  pitch?: number;
  lift?: number;
}

// The two rider images are transparent renders of the game's assembled sprites.
const riderAspect = 502 / 408;

const scenes = {
  'mode-story': { aspect: 1, riders: [
    { rider: 'raha', x: 68, ground: 68, width: 41 },
    { rider: 'arash', x: 39, ground: 76, width: 60, pitch: -4 },
  ] },
  'mode-endless': { aspect: 1, riders: [
    { rider: 'arash', x: 46, ground: 74, width: 53, pitch: -7 },
  ] },
  'mode-timed': { aspect: 1, riders: [
    { rider: 'arash', x: 42, ground: 73, width: 60, pitch: -3 },
  ] },
  'chapter-friday': { aspect: 1, riders: [
    { rider: 'raha', x: 65, ground: 68, width: 40 },
    { rider: 'arash', x: 37, ground: 76, width: 55 },
  ] },
  'chapter-caravan': { aspect: 1, riders: [
    { rider: 'arash', x: 58, ground: 76, width: 47 },
  ] },
  'chapter-windcatcher': { aspect: 1, riders: [
    { rider: 'raha', x: 48, ground: 76, width: 56, pitch: -3 },
  ] },
  'stage-village': { aspect: 2, riders: [
    { rider: 'raha', x: 69, ground: 67, width: 30 },
    { rider: 'arash', x: 37, ground: 74, width: 34 },
  ] },
  'stage-bridge': { aspect: 2, riders: [
    { rider: 'raha', x: 34, ground: 54, width: 24 },
    { rider: 'arash', x: 64, ground: 55, width: 27 },
  ] },
  'stage-windcatcher': { aspect: 2, riders: [
    { rider: 'raha', x: 69, ground: 70, width: 26 },
    { rider: 'arash', x: 40, ground: 72, width: 31, lift: 12, pitch: -12 },
  ] },
} satisfies Record<string, { aspect: number; riders: RiderPlacement[] }>;

export type CampaignCoverId = keyof typeof scenes;

export function CampaignCover({ id }: { id: CampaignCoverId }) {
  const { aspect, riders }: { aspect: number; riders: RiderPlacement[] } = scenes[id];
  const src = menuArt(`campaign-covers/${id}`);
  return (
    <div className="front-cover" aria-hidden="true">
      <img className="front-cover-fill" src={src} alt="" draggable={false} />
      <div className="front-cover-scene" style={{ '--cover-aspect': aspect } as CSSProperties}>
        <img className="front-cover-subject" src={src} alt="" draggable={false} />
        {riders.map(({ rider, x, ground, width, pitch = 0, lift = 0 }) => (
          <div className="front-cover-rider" key={rider}
            style={{ left: `${x}%`, top: `${ground}%`, width: `${width}%`,
              '--rider-lift': `${lift * riderAspect / (aspect * (width / 100))}%`,
              '--rider-pitch': `${pitch}deg` } as CSSProperties}>
            <span className={`front-cover-contact${lift ? ' is-airborne' : ''}`} />
            <img src={menuArt(`campaign-covers/${rider}-ride`)} alt="" draggable={false} />
          </div>
        ))}
      </div>
    </div>
  );
}
