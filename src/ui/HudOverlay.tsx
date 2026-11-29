import { PaintedDashboard } from "./PaintedDashboard";
import React, { useEffect, useState } from "react";
import type { GameEngine, HudSnapshot } from "../game/GameEngine";
import type { HapticButtonKind } from "../effects/Haptics";
import { resolveDrivePlacement } from "../input/controlLayout";
import type { ResolvedControlLayout } from "../input/controlLayout";
import type {
  ControlAction,
  ControlState,
  InputManager,
} from "../input/InputManager";
import { formatTimeEnglish } from "../storage/bestTimeStorage";
import { DriveControlArt } from "./GameControlsArtwork";
import {
  FinishFlagMiniArt,
  ProgressRiderMarkerArt,
  RaceActionIcon,
  TimerStopwatchArt,
} from "./GameUiArtwork";

interface HudOverlayProps {
  hud: HudSnapshot;
  inputManager: InputManager;
  engine: GameEngine | null;
  resolvedLayout: ResolvedControlLayout;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onToggleHaptics: () => void;
  onSkipTutorial: () => void;
}

function actionToHaptic(action: ControlAction): HapticButtonKind {
  if (action === "throttle") return "throttle";
  if (action === "brake") return "brake";
  return "lean";
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  inputManager,
  engine,
  resolvedLayout,
  onPause,
  onRestart,
  onToggleMute,
  onToggleHaptics,
  onSkipTutorial,
}) => {
  const [controlState, setControlState] = useState<ControlState>(() =>
    inputManager.getState(),
  );

  useEffect(() => {
    const unsubscribe = inputManager.subscribe(setControlState);
    return () => {
      unsubscribe();
      inputManager.clearAll();
    };
  }, [inputManager]);

  const bindTouch = (action: ControlAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Global window pointerup/pointercancel fallbacks handle release if unsupported
      }
      engine?.tapControlHaptic(actionToHaptic(action));
      inputManager.onPointerDown(e.pointerId, action);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      inputManager.onPointerRelease(e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      inputManager.onPointerRelease(e.pointerId);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      inputManager.onPointerRelease(e.pointerId);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const placement = resolveDrivePlacement(resolvedLayout, hud.vehicleId);
  const isTutorial = hud.mode === "tutorial";
  const tutorialState = hud.tutorialState;
  const highlights = tutorialState?.highlightControls ?? [];
  const isHighlighted = (action: ControlAction) =>
    isTutorial && highlights.includes(action);

  const progressPct = Math.round(hud.progressRatio * 100);
  const bannerText =
    isTutorial && tutorialState
      ? (tutorialState.feedbackFa ?? tutorialState.instructionFa)
      : hud.tutorialVisible && hud.activeHint ? "برای شروع گاز بده" : hud.activeHint;
  const bannerIsFeedback = Boolean(isTutorial && tutorialState?.feedbackFa);
  const paused = hud.phase === "paused";

  return (
    <div className={`hud-layer painted-hud${isTutorial ? " painted-hud--tutorial" : ""}`}
      inert={paused} aria-hidden={paused || undefined}>
      <PaintedDashboard hud={hud} engine={engine} gaugeWidth={placement.dashboardWidth} />
      <div>
        <div className="hud-top">
          {isTutorial && tutorialState ? (
            <div className="hud-metrics game-plaque tutorial-plaque">
              <div className="tutorial-badge-title">آموزش عملی</div>
              <div className="tutorial-steps-pills" aria-label="پیشرفت آموزش">
                {Array.from({ length: tutorialState.totalSteps }).map(
                  (_, idx) => {
                    const done = idx < tutorialState.stepIndex;
                    const active = idx === tutorialState.stepIndex;
                    return (
                      <span
                        key={idx}
                        className={`tutorial-step-dot ${done ? "is-done" : active ? "is-active" : ""}`}
                      />
                    );
                  },
                )}
                <span className="tutorial-step-counter">
                  بخش {tutorialState.stepIndex + 1} از{" "}
                  {tutorialState.totalSteps}
                </span>
              </div>
            </div>
          ) : (
            <div className="hud-metrics game-plaque">
              <div className="timer-box">
                <TimerStopwatchArt />
                <div className="timer-digits">
                  <span className="metric-label">زمان</span>
                  <span className="metric-value">
                    {formatTimeEnglish(hud.elapsedMs)}
                  </span>
                </div>
              </div>

              <div className="progress-wrap" aria-label="پیشرفت مسیر">
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                  <div
                    className="progress-rider-pin"
                    style={{
                      left: `calc(${Math.max(4, Math.min(96, progressPct))}% - 15px)`,
                    }}
                  >
                    <ProgressRiderMarkerArt />
                  </div>
                </div>
                <FinishFlagMiniArt />
                <span className="progress-pct">{progressPct}%</span>
              </div>
            </div>
          )}

          <div className="hud-actions">
            {isTutorial && (
              <button
                type="button"
                className="race-button race-skip-button"
                onClick={onSkipTutorial}
              >
                رد کردن آموزش
              </button>
            )}
            <button
              type="button"
              className={`race-button race-toolbar-button${hud.muted ? " is-off" : ""}`}
              data-sound="off"
              onClick={onToggleMute}
              aria-label={hud.muted ? "فعال کردن صدا" : "قطع صدا"}
              title={hud.muted ? "فعال کردن صدا" : "قطع صدا"}
            >
              <RaceActionIcon kind="sound" active={!hud.muted} />
            </button>
            <button
              type="button"
              className={`race-button race-toolbar-button${!hud.hapticsEnabled ? " is-off" : ""}`}
              onClick={onToggleHaptics}
              aria-label={hud.hapticsEnabled ? "قطع ویبره" : "فعال کردن ویبره"}
              title={hud.hapticsEnabled ? "قطع ویبره" : "فعال کردن ویبره"}
            >
              <RaceActionIcon kind="haptics" active={hud.hapticsEnabled} />
            </button>
            <button
              type="button"
              className="race-button race-toolbar-button"
              data-sound="off"
              onClick={onRestart}
              aria-label={isTutorial ? "تکرار این بخش" : "شروع دوباره"}
              title={isTutorial ? "تکرار این بخش" : "شروع دوباره"}
            >
              <RaceActionIcon kind="restart" />
            </button>
            <button
              type="button"
              className="race-button race-toolbar-button race-button-primary"
              onClick={onPause}
              aria-label="توقف"
              title="توقف"
            >
              <RaceActionIcon kind="pause" />
            </button>
          </div>
        </div>

        {bannerText && (
          <div style={{ display: "flex", justifyContent: "center" }}>
            <div
              className={`hint-banner ${bannerIsFeedback ? "is-feedback" : ""}`}
            >
              {bannerText}
            </div>
          </div>
        )}
      </div>

      <div
        className="controls-row drive-controls"
        style={{
          width: `${placement.width}px`,
          paddingLeft: 0,
          paddingRight: 0,
          paddingBottom: `${placement.bottomPadding}px`,
        }}
      >
        {/* Left pedal: brake also lowers the front. */}
        <div
          className="control-cluster"
          style={{ gap: `${resolvedLayout.clusterGap}px` }}
        >
          <button
            type="button"
            className={`art-ctrl-btn brake ${controlState.brake ? "pressed" : ""} ${
              isHighlighted("brake") ? "is-tutorial-target" : ""
            }`}
            style={{
              width: `${Math.max(resolvedLayout.touchMinSize, placement.brakeWidth)}px`,
              height: `${Math.max(resolvedLayout.touchMinSize, placement.brakeHeight)}px`,
            }}
            aria-pressed={controlState.brake}
            aria-label="ترمز"
            {...bindTouch("brake")}
          >
            <div
              className="art-ctrl-visual"
              style={{
                width: `${placement.brakeWidth}px`,
                height: `${placement.brakeHeight}px`,
                opacity: resolvedLayout.buttonOpacity,
              }}
            >
              <DriveControlArt kind="brake" pressed={controlState.brake} motorcycle={placement.motorcycle} />
              <span className="art-ctrl-label">ترمز</span>
            </div>
          </button>
        </div>

        {/* Right pedal: gas also raises the front. */}
        <div
          className="control-cluster"
          style={{ gap: `${resolvedLayout.clusterGap}px` }}
        >
          <button
            type="button"
            className={`art-ctrl-btn throttle ${controlState.throttle ? "pressed" : ""} ${
              isHighlighted("throttle") ? "is-tutorial-target" : ""
            }`}
            style={{
              width: `${Math.max(resolvedLayout.touchMinSize, placement.throttleWidth)}px`,
              height: `${Math.max(resolvedLayout.touchMinSize, placement.throttleHeight)}px`,
            }}
            aria-pressed={controlState.throttle}
            aria-label="گاز"
            {...bindTouch("throttle")}
          >
            <div
              className="art-ctrl-visual"
              style={{
                width: `${placement.throttleWidth}px`,
                height: `${placement.throttleHeight}px`,
                opacity: resolvedLayout.buttonOpacity,
              }}
            >
              <DriveControlArt kind="gas" pressed={controlState.throttle} motorcycle={placement.motorcycle} />
              <span className="art-ctrl-label">گاز</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
