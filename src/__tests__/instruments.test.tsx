import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameMode, HudSnapshot } from '../game/GameEngine';
import { PaintedDashboard } from '../ui/PaintedDashboard';
import { PAINTED_ART } from '../artwork/paintedManifest';

afterEach(() => { vi.unstubAllGlobals(); });

const modes: GameMode[] = ['story', 'bridge', 'windcatcher', 'tutorial', 'race', 'timed'];
it.each(modes)('keeps the full speed and fuel display during %s zoom', mode => {
  vi.stubGlobal('document', { baseURI: 'https://game.invalid/' });
  const hud: HudSnapshot = {
    mode, vehicleId: 'motorcycle', phase: 'playing', elapsedMs: 5000, bestTimeMs: null,
    isNewRecord: false, progressRatio: .3, crashReason: null, activeHint: null,
    tutorialVisible: false, tutorialDone: true, tutorialState: null, hasPausedRaceProgress: false,
    muted: true, hapticsEnabled: false, speedKmh: 41, distanceM: 106, distanceToFinishM: 76,
    coins: 91, fuelRatio: .4, coinPulse: 0, fuelPulse: 0,
  };
  const render = (jumpView: boolean) => renderToStaticMarkup(
    <PaintedDashboard hud={{ ...hud, jumpView }} engine={null} gaugeWidth={215} />
  );
  const normal = render(false);
  expect(normal).toContain(PAINTED_ART.motorcycleGauge);
  expect(normal).toContain('width:215px');
  expect(render(true)).toBe(normal);
});
