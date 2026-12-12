import { LOW_FUEL_THRESHOLD } from '../track/RideCollectibles';
import { BitmapIcon } from './BitmapArtwork';
import React, { useEffect, useRef } from 'react';
import type { GameEngine, HudSnapshot } from '../game/GameEngine';
import { paintedUrl } from '../artwork/paintedManifest';
import { RaceClock, RideCue } from './RaceInstruments';
import { menuNumber } from './MenuControls';
import { VehicleGauge } from './VehicleGauge';

export const PaintedDashboard: React.FC<{ hud: HudSnapshot; engine: GameEngine | null; gaugeWidth: number }> = ({ hud, engine, gaugeWidth }) => {
  const countersRef = useRef<HTMLDivElement>(null);
  const remainingMeters = Math.ceil(hud.distanceToFinishM);
  const gap = Math.round(Math.abs(hud.gapM ?? 0));
  const shadow = hud.ghost?.gap;
  const lowFuel = hud.fuelRatio < LOW_FUEL_THRESHOLD;
  useEffect(() => {
    const counters = countersRef.current;
    const shell = counters?.closest('.game-shell');
    if (!counters || !shell || !engine) return;
    const measure = () => {
      const host = shell.getBoundingClientRect();
      const center = (kind: 'coin' | 'fuel') => {
        const rect = counters.querySelector(`[data-pickup-target="${kind}"]`)!.getBoundingClientRect();
        return {x:rect.left + rect.width / 2 - host.left,y:rect.top + rect.height / 2 - host.top,size:rect.height};
      };
      engine.setPickupTargets({coin:center('coin'),fuel:center('fuel')});
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(counters); observer.observe(shell);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [engine]);
  return <>
  <div ref={countersRef} className="painted-counters" dir="ltr">
    <div className="painted-counter-panel" style={hud.practice ? { visibility: 'hidden' } : undefined}>
      <div className="painted-counter painted-coin-counter" aria-label={`سکه ${hud.coins}`}>
        <span className="pickup-hud-icon" data-pickup-target="coin"><img key={hud.coinPulse} className={hud.coinPulse ? 'pickup-arrival coin' : ''} src={paintedUrl('coin')} alt=""/></span>
        <strong>{hud.coins}</strong>
      </div>
      <div className={`painted-counter painted-fuel-counter${lowFuel ? ' is-low' : ''}`} aria-label={`بنزین ${Math.round(hud.fuelRatio*100)} درصد`}>
        <span className="pickup-hud-icon" data-pickup-target="fuel"><img key={hud.fuelPulse} className={hud.fuelPulse ? 'pickup-arrival fuel' : ''} src={paintedUrl('fuel')} alt=""/></span>
        <strong>{Math.round(hud.fuelRatio*100)}%</strong>
        <span className="tank-level" aria-hidden="true"><i style={{transform: 'scaleX(' + hud.fuelRatio + ')'}} /></span>
      </div>
      {hud.mode !== 'tutorial' ? (
        <div className="painted-counter painted-distance-counter" aria-label={`${remainingMeters} متر تا خط پایان`}>
          <BitmapIcon kind="flag" />
          <strong className="finish-distance-value">{remainingMeters} m</strong>
        </div>
      ) : (
        <div className="painted-counter painted-distance-counter" aria-label={`مسافت ${Math.floor(hud.distanceM)} متر`}>
          <BitmapIcon kind="distance" />
          <strong>{Math.floor(hud.distanceM)} m</strong>
        </div>
      )}
    </div>
    {hud.racePlace !== undefined && (
      <div className="painted-counter friday-position" dir="rtl">
        <b>{hud.racePlace === 1 ? 'اول' : 'دوم'}</b>
        <span>{gap < 1 ? 'شانه‌به‌شانه' : menuNumber.format(gap) + (hud.racePlace === 1 ? ' متر جلوتر' : ' متر عقب‌تر')}</span>
      </div>
    )}
    {shadow !== undefined && !hud.airGuide && <div className="painted-counter friday-position ghost-gap" dir="rtl">
      <b>رکورد</b>
      <span>{Math.abs(shadow) < .5 ? 'شانه‌به‌شانه' : menuNumber.format(Math.round(Math.abs(shadow))) + (shadow > 0 ? ' متر جلوتری' : ' متر عقب‌تری')}</span>
    </div>}
    {hud.mode !== 'tutorial' && <RideCue hud={hud} />}
  </div>
  {hud.mode !== 'tutorial' && !hud.practice && <RaceClock hud={hud} />}
  <div className="painted-dashboard" style={{ width: gaugeWidth }}>
    <VehicleGauge vehicle={hud.vehicleId} speed={hud.speedKmh} fuel={hud.fuelRatio} />
  </div>
  </>;
};
