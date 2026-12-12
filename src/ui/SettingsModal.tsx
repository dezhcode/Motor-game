import { useEffect, useState, type CSSProperties } from 'react';
import { resolveDrivePlacement, type ResolvedControlLayout, type ViewportMetrics } from '../input/controlLayout';
import { CONTROL_LIMITS, type GameSettings } from '../storage/settingsStorage';
import type { VehicleId } from '../vehicles/vehicleCatalog';
import { DriveControlArt } from './GameControlsArtwork';
import { VehicleGauge } from './VehicleGauge';
import { menuArt } from './MenuControls';
import { Icon, RallyButton, Round } from './rally/Controls';
import { Board, Crest, fa, Layer } from './rally/Panels';

interface SettingsModalProps {
  settings: GameSettings;
  vehicleId: VehicleId;
  resolvedLayout: ResolvedControlLayout;
  viewport: ViewportMetrics;
  hasPausedRaceProgress: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onResetLayout: () => void;
  onReplayTutorial: () => void;
  onClose: () => void;
}

const sliders = [
  ['buttonScale', 'ctrl-scale-range', 'اندازهٔ دکمه‌ها'],
  ['edgeMarginPx', 'ctrl-edge-range', 'فاصله از لبه'],
  ['buttonOpacity', 'ctrl-opacity-range', 'شفافیت دکمه‌ها'],
] as const;
const qualities = [['low','سبک'], ['balanced','متعادل'], ['high','بالا']] as const;

function ControlPreview({ vehicleId, resolvedLayout, viewport }: Pick<SettingsModalProps, 'vehicleId' | 'resolvedLayout' | 'viewport'>) {
  const pos = resolveDrivePlacement(resolvedLayout, vehicleId);
  const x = (n: number) => 100*n/Math.max(1,viewport.width) + '%';
  const y = (n: number) => 100*n/Math.max(1,viewport.height) + '%';
  const inset = x((viewport.width - pos.width)/2);
  const style = { bottom: y(pos.bottomPadding + viewport.safeBottom), opacity: resolvedLayout.buttonOpacity };
  return <div className="miniTrack" aria-hidden="true">
    <img alt="" className="bg" src={menuArt('home/control-preview')}/>
    <div className="miniGauge" style={{ width:x(pos.dashboardWidth), bottom:y(Math.max(5, viewport.safeBottom)) }}>
      <VehicleGauge vehicle={vehicleId} speed={42} fuel={.7}/>
    </div>
    <div className="miniGrip" style={{ ...style, left:inset, width:x(pos.brakeWidth), height:y(pos.brakeHeight) }}>
      <DriveControlArt kind="brake" motorcycle={pos.motorcycle} pressed={false}/>
    </div>
    <div className="miniGrip" style={{ ...style, right:inset, width:x(pos.throttleWidth), height:y(pos.throttleHeight) }}>
      <DriveControlArt kind="gas" motorcycle={pos.motorcycle} pressed={false}/>
    </div>
    <b className="live"><i/>پیش‌نمایش زنده</b>
  </div>;
}

export function SettingsModal({ settings, vehicleId, resolvedLayout, viewport, hasPausedRaceProgress,
  onUpdateSettings, onResetLayout, onReplayTutorial, onClose }: SettingsModalProps) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      if (confirm) setConfirm(false);
      else onClose();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [onClose, confirm]);
  const { soundEnabled, hapticsEnabled, controls, graphicsQuality } = settings;
  const toggles = [
    ['soundEnabled', 'صدا', soundEnabled ? 'sound' : 'mute', soundEnabled],
    ['hapticsEnabled', 'لرزش', 'vibration', hapticsEnabled],
  ] as const;
  return <Layer label="تنظیمات بازی">
    <section className="screen options" inert={confirm}>
      <img className="bg" alt="" src={menuArt('home/desert')}/><div className="shade"/>
      <header><Crest title="تنظیمات بازی"/><div className="rightTools">
        <Round icon="close" autoFocus aria-label="بستن تنظیمات" onClick={onClose}/>
      </div></header>
      <Board className="prefs">
        <div className="controlSide">
          <div className="twoToggles">
            {toggles.map(([key, title, icon, enabled]) =>
              <button type="button" className={'toggle'+(enabled ? ' on' : '')} role="switch" key={key}
                aria-checked={enabled} onClick={() => onUpdateSettings({ ...settings, [key]: !enabled })}>
                <Icon name={icon}/><b>{title}</b><span className="switch"/>
              </button>)}
          </div>
          {sliders.map(([key, id, label]) => {
            const value = controls[key];
            const limits = CONTROL_LIMITS[key];
            const amount = (value - limits.min) / (limits.max - limits.min);
            const effective = key === 'buttonScale' ? resolvedLayout.effectiveScale
              : key === 'edgeMarginPx' ? resolvedLayout.effectiveEdgeX : value;
            const fmt = (n: number) => key === 'edgeMarginPx' ? fa(Math.round(n))+' پیکسل' : fa(Math.round(n*100))+'٪';
            const text = fmt(value) + (effective < value - .005 ? ' (مجاز '+fmt(effective)+')' : '');
            return <label className="sensitivity" htmlFor={id} key={key}>
              <span>{label}<output htmlFor={id}>{text}</output></span>
              <input id={id} type="range" dir="ltr" {...limits} value={value}
                style={{ '--amount': amount * 100 + '%' } as CSSProperties} aria-label={label} aria-valuetext={text}
                onChange={event => onUpdateSettings({ ...settings, controls: { ...controls, [key]: event.currentTarget.valueAsNumber } })}/>
            </label>;
          })}
        </div>
        <div className="demoSide">
          <ControlPreview vehicleId={vehicleId} resolvedLayout={resolvedLayout} viewport={viewport}/>
          <div className="quality"><b>کیفیت تصویر</b>
            <div role="group" aria-label="کیفیت تصویر">
              {qualities.map(([q, name], i) => <button key={q} type="button" aria-pressed={q === graphicsQuality}
                className={q === graphicsQuality ? 'chosen' : ''} onClick={() => onUpdateSettings({ ...settings, graphicsQuality: q })}>
                <i className="bars" aria-hidden="true">{Array.from({ length: i+1 }, (_, n) => <i key={n}/>)}</i>{name}
              </button>)}
            </div>
          </div>
        </div>
      </Board>
      <div className="actions prefActions">
        <RallyButton tone="sunny" className="wide" w={412} h={108} icon="check" onClick={onClose}>تأیید</RallyButton>
        <RallyButton className="secondary" w={338} icon="book" onClick={() => hasPausedRaceProgress ? setConfirm(true) : onReplayTutorial()}>تکرار آموزش</RallyButton>
        <RallyButton className="secondary" tone="ink" w={402} icon="retry" onClick={onResetLayout}>چیدمان پیش‌فرض</RallyButton>
      </div>
    </section>
    {confirm && <div className="screen popupShade" role="alertdialog" aria-modal="true" aria-label="شروع دوبارهٔ آموزش">
      <Board className="prompt">
        <img className="warn" alt="" src={menuArt('ui-bitmaps/icon-crash')}/>
        <h2>آموزش رو از اول شروع کنیم؟</h2>
        <p>با شروع آموزش، پیشرفت همین مسابقه از دست می‌ره.</p>
        <div className="actions">
          <RallyButton tone="sunny" className="wide" w={412} h={108} icon="play" onClick={onReplayTutorial}>شروع آموزش</RallyButton>
          <RallyButton tone="ink" autoFocus onClick={() => setConfirm(false)}>انصراف</RallyButton>
        </div>
      </Board>
    </div>}
  </Layer>;
}
