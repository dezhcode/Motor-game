import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StartOverlay } from '../ui/StartOverlay';
import { FRIDAY_COMPLETE, FRIDAY_PRIZE } from '../story/dustyFridays';
import { validateGarage, type GarageProgress } from '../storage/garageStorage';
import { menuNumber } from '../ui/MenuControls';
import { BRIDGE_TRACK } from '../story/bridgeTrack';

beforeEach(() => {
  vi.stubGlobal('document', { baseURI: 'https://game.invalid/Motor-game/' });
  vi.stubGlobal('window', { localStorage: { getItem: () => null } });
});
afterEach(() => vi.unstubAllGlobals());

const noop = () => {};
const complete = { scene: FRIDAY_COMPLETE, place: 1 } as const;

function screen(name: 'home' | 'stages' | 'garage', saved: Partial<GarageProgress> = {}) {
  const progress = validateGarage({ version: 1, ...saved });
  return renderToStaticMarkup(<StartOverlay screen={name} progress={progress} muted={false} tutorialDone
    onToggleMute={noop} onNavigate={noop} onBack={noop} onProgress={noop} onUpgradeSuccess={noop}
    onStart={noop} onTimeTrial={noop} onReplayStory={noop} onBridgeStory={noop}
    onWindcatcherStory={noop} onTestVehicle={noop} onTutorial={noop} onOpenSettings={noop}/>);
}

it('keeps new saves at the village with both later stops locked', () => {
  const map = screen('stages');
  expect(map).toContain('pin village activeStage chosen');
  expect(map).toContain('pin bridge locked');
  expect(map).toContain('pin wind locked');
  expect(map).toContain('شروع داستان');
});

it('does not skip the prize scene when a placing has already opened the bridge', () => {
  const saved = { friday: { scene: FRIDAY_PRIZE, place: 1 } } as const;
  expect(screen('home', saved)).toContain('Motor-game/assets/art/campaign-covers/stage-village.webp');
  expect(screen('stages', saved)).toContain('pin bridge activeStage chosen');
});

it('uses the real track distance and resumes the unlocked route from home', () => {
  const saved = { friday: complete };
  expect(screen('home', saved)).toContain('Motor-game/assets/art/campaign-covers/stage-bridge.webp');
  expect(screen('stages', saved)).toContain(menuNumber.format(BRIDGE_TRACK.finishX - BRIDGE_TRACK.startX) + ' متر');
  expect(screen('home', { ...saved, bridgeGoals: ['win'] })).toContain('stage-windcatcher.webp');
});

it('keeps the last race replayable after the campaign is complete', () => {
  const map = screen('stages', { friday: complete, bridgeFinished: true, windcatcherFinished: true });
  expect(map).toContain('pin wind chosen');
  expect(map).toContain('تکرار مسابقه');
  expect(map).not.toContain('activeStage');
});

it('uses saved upgrades, max levels and the wallet to gate purchases', () => {
  const garage = screen('garage', { coins: 55, upgrades: {
    motorcycle: { engine: 8, brakes: 1, tires: 1, suspension: 1, fuel: 1 },
  } });
  expect(garage).toContain('aria-valuenow="8"');
  expect(garage).toMatch(/aria-label="ارتقای قدرت موتور"[^>]*disabled/);
  expect(garage).toMatch(/aria-label="ارتقای لاستیک‌ها"[^>]*disabled/);
  expect(garage).not.toMatch(/aria-label="ارتقای ترمز"[^>]*disabled/);
  expect(garage).toContain('aria-label="موجودی ۵۵ سکه"');
});
