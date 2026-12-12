import React, { useEffect, useState } from "react";
import { resolveDrivePlacement } from "../input/controlLayout";
import type {
  ResolvedControlLayout,
  ViewportMetrics,
} from "../input/controlLayout";
import {
  CONTROL_LIMITS,
  DEFAULT_CONTROL_LAYOUT,
  type GameSettings,
} from "../storage/settingsStorage";
import { DriveControlArt } from "./GameControlsArtwork";
import type { VehicleId } from "../vehicles/vehicleCatalog";
import { RaceActionIcon } from "./GameUiArtwork";
import { MenuButton, MenuIcon } from "./MenuControls";
import "./settings-ui.css";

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

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  vehicleId,
  resolvedLayout,
  viewport,
  hasPausedRaceProgress,
  onUpdateSettings,
  onResetLayout,
  onReplayTutorial,
  onClose,
}) => {
  const [confirmTutorialReset, setConfirmTutorialReset] = useState(false);
  const placement = resolveDrivePlacement(resolvedLayout, vehicleId);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, [onClose]);

  const scalePct = Math.round(resolvedLayout.effectiveScale * 100);
  const requestedScalePct = Math.round(settings.controls.buttonScale * 100);
  const opacityPct = Math.round(settings.controls.buttonOpacity * 100);
  const effectiveEdge = Math.round(
    Math.min(resolvedLayout.effectiveEdgeX, placement.bottomPadding),
  );

  // Compute proportional preview coordinates inside a crisp landscape preview canvas
  const previewRatio = Math.max(
    1.35,
    Math.min(2.35, viewport.width / Math.max(1, viewport.height)),
  );
  const previewScaleFactor = Math.min(
    0.32,
    260 / Math.max(320, viewport.width),
  );

  const previewBrakeW = Math.max(
    19,
    Math.round(placement.brakeWidth * previewScaleFactor),
  );
  const previewBrakeH = Math.max(
    20,
    Math.round(placement.brakeHeight * previewScaleFactor),
  );
  const previewGasW = Math.max(
    21,
    Math.round(placement.throttleWidth * previewScaleFactor),
  );
  const previewGasH = Math.max(
    23,
    Math.round(placement.throttleHeight * previewScaleFactor),
  );
  const previewPadX = Math.max(
    4,
    Math.round(
      (Math.max(viewport.safeLeft, viewport.safeRight) * 0.35 +
        resolvedLayout.effectiveEdgeX) *
        previewScaleFactor,
    ),
  );
  const previewPadY = Math.max(placement.motorcycle ? 0 : 4,
    Math.round((viewport.safeBottom * .35 + placement.bottomPadding - 5) * previewScaleFactor));

  const isDefaultLayout =
    Math.abs(
      settings.controls.buttonScale - DEFAULT_CONTROL_LAYOUT.buttonScale,
    ) < 0.01 &&
    settings.controls.edgeMarginPx === DEFAULT_CONTROL_LAYOUT.edgeMarginPx &&
    Math.abs(
      settings.controls.buttonOpacity - DEFAULT_CONTROL_LAYOUT.buttonOpacity,
    ) < 0.01;

  const handleTutorialClick = () => {
    if (hasPausedRaceProgress && !confirmTutorialReset) {
      setConfirmTutorialReset(true);
      return;
    }
    setConfirmTutorialReset(false);
    onReplayTutorial();
  };

  return (
    <div
      className="overlay-backdrop settings-backdrop"
      role="dialog"
      dir="rtl"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="settings-dialog">
        <header className="settings-header">
          <div className="settings-title-wrap">
            <MenuIcon name="gear" />
            <div>
              <h2 id="settings-title">تنظیمات بازی</h2>
              <p>تغییرات به‌صورت خودکار ذخیره می‌شوند.</p>
            </div>
          </div>
          <MenuButton
            className="settings-close-icon"
            icon="close"
            autoFocus
            onClick={onClose}
            aria-label="بستن تنظیمات"
            title="بستن"
          />
        </header>

        <div className="settings-body">
          {/* Right column in RTL: Audio/Haptic toggles & layout sliders */}
          <div className="settings-controls-col">
            <div className="settings-toggles-row">
              <MenuButton
                className="setting-toggle-card"
                tone={settings.soundEnabled ? "teal" : "steel"}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    soundEnabled: !settings.soundEnabled,
                  })
                }
                aria-pressed={settings.soundEnabled}
              >
                <RaceActionIcon kind="sound" active={settings.soundEnabled} />
                <span className="setting-toggle-text">
                  <strong>صدای بازی</strong>
                  <span>{settings.soundEnabled ? "روشن" : "خاموش"}</span>
                </span>
              </MenuButton>

              <MenuButton
                className="setting-toggle-card"
                tone={settings.hapticsEnabled ? "teal" : "steel"}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    hapticsEnabled: !settings.hapticsEnabled,
                  })
                }
                aria-pressed={settings.hapticsEnabled}
              >
                <RaceActionIcon
                  kind="haptics"
                  active={settings.hapticsEnabled}
                />
                <span className="setting-toggle-text">
                  <strong>لرزش (ویبره)</strong>
                  <span>{settings.hapticsEnabled ? "روشن" : "خاموش"}</span>
                </span>
              </MenuButton>
            </div>

            <div role="group" aria-label="کیفیت تصویر" className="setting-quality">
              <strong>کیفیت تصویر</strong>
              {([["low", "سبک"], ["balanced", "متعادل"], ["high", "بالا"]] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={settings.graphicsQuality === value}
                  onClick={() => onUpdateSettings({ ...settings, graphicsQuality: value })}>
                  {label}
                </button>
              ))}
            </div>

            <div className="setting-slider-card">
              <div className="setting-slider-head">
                <label htmlFor="ctrl-scale-range">
                  اندازهٔ دکمه‌های رانندگی
                </label>
                <span className="setting-val-pill">
                  {scalePct}%
                  {scalePct !== requestedScalePct
                    ? ` (محدود از ${requestedScalePct}%)`
                    : ""}
                </span>
              </div>
              <input
                id="ctrl-scale-range"
                type="range"
                className="game-range"
                min={CONTROL_LIMITS.buttonScale.min}
                max={CONTROL_LIMITS.buttonScale.max}
                step={CONTROL_LIMITS.buttonScale.step}
                value={settings.controls.buttonScale}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    controls: {
                      ...settings.controls,
                      buttonScale: Number(e.target.value),
                    },
                  })
                }
              />
            </div>

            <div className="setting-slider-card">
              <div className="setting-slider-head">
                <label htmlFor="ctrl-edge-range">
                  فاصلهٔ پدال‌ها از نشانگرها
                </label>
                <span className="setting-val-pill">
                  <bdi dir="ltr">{effectiveEdge} px</bdi>
                  {effectiveEdge < settings.controls.edgeMarginPx
                    ? ` (محدود از ${settings.controls.edgeMarginPx})`
                    : ""}
                </span>
              </div>
              <input
                id="ctrl-edge-range"
                type="range"
                className="game-range"
                min={CONTROL_LIMITS.edgeMarginPx.min}
                max={CONTROL_LIMITS.edgeMarginPx.max}
                step={CONTROL_LIMITS.edgeMarginPx.step}
                value={settings.controls.edgeMarginPx}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    controls: {
                      ...settings.controls,
                      edgeMarginPx: Number(e.target.value),
                    },
                  })
                }
              />
            </div>

            <div className="setting-slider-card">
              <div className="setting-slider-head">
                <label htmlFor="ctrl-opacity-range">شفافیت ظاهر دکمه‌ها</label>
                <span className="setting-val-pill">{opacityPct}%</span>
              </div>
              <input
                id="ctrl-opacity-range"
                type="range"
                className="game-range"
                min={CONTROL_LIMITS.buttonOpacity.min}
                max={CONTROL_LIMITS.buttonOpacity.max}
                step={CONTROL_LIMITS.buttonOpacity.step}
                value={settings.controls.buttonOpacity}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    controls: {
                      ...settings.controls,
                      buttonOpacity: Number(e.target.value),
                    },
                  })
                }
              />
              <span className="setting-hint-note">
                شفافیت روی ناحیهٔ لمس اثر ندارد.
              </span>
            </div>
          </div>

          {/* Left column in RTL: Instant landscape layout preview + quick actions */}
          <div className="settings-preview-col">
            <div className="preview-box-label">پیش‌نمایش زندهٔ چیدمان افقی</div>
            <div
              className="layout-preview-stage"
              style={{ aspectRatio: `${previewRatio.toFixed(2)} / 1` }}
              role="img"
              aria-label="پیش‌نمایش چیدمان دکمه‌های لمسی"
            >
              <div className="preview-top-hud" aria-hidden="true">
                <span /><span /><span />
              </div>
              <div className="preview-bike-dot" aria-hidden="true" />

              <div
                className="preview-controls-row"
                style={{
                  paddingLeft: `${previewPadX}px`,
                  paddingRight: `${previewPadX}px`,
                  paddingBottom: `${previewPadY}px`,
                  opacity: resolvedLayout.buttonOpacity,
                }}
              >
                <div
                  style={{
                    width: previewBrakeW,
                    height: previewBrakeH,
                  }}
                >
                  <DriveControlArt kind="brake" pressed={false} motorcycle={placement.motorcycle} />
                </div>

                <div
                  style={{
                    width: previewGasW,
                    height: previewGasH,
                  }}
                >
                  <DriveControlArt kind="gas" pressed={false} motorcycle={placement.motorcycle} />
                </div>
              </div>
            </div>

            {(resolvedLayout.wasClampedForScreen || placement.bottomPadding < resolvedLayout.effectiveEdgeY) && (
              <div className="preview-clamp-note">
                اندازه یا فاصله برای این صفحه محدود شده است.
              </div>
            )}

            {confirmTutorialReset && (
              <div className="tutorial-confirm-box" role="alert">
                <p>
                  شروع آموزش، پیشرفت مسابقهٔ متوقف‌شدهٔ فعلی را پاک می‌کند. ادامه
                  می‌دهی؟
                </p>
                <div className="tutorial-confirm-actions">
                  <MenuButton tone="amber" onClick={onReplayTutorial}>بله، شروع آموزش</MenuButton>
                  <MenuButton onClick={() => setConfirmTutorialReset(false)}>انصراف</MenuButton>
                </div>
              </div>
            )}

            <div className="settings-actions-stack">
              <MenuButton onClick={onResetLayout} disabled={isDefaultLayout} aria-label="بازگرداندن چیدمان پیش‌فرض">
                چیدمان پیش‌فرض
              </MenuButton>
              <MenuButton onClick={handleTutorialClick} aria-label="اجرای دوبارهٔ آموزش">تکرار آموزش</MenuButton>
              <MenuButton tone="amber" onClick={onClose}>بستن</MenuButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
