import { paintedUrl } from "../artwork/paintedManifest";
import { SkillRibbon } from "./RideProgress";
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
import type { TutorialStepId } from "../tutorial/TutorialController";
import { DriveControlArt } from "./GameControlsArtwork";
import { RaceActionIcon } from "./GameUiArtwork";
import { FRIDAY_NAMES, fridayArt } from "../story/dustyFridays";
import { menuNumber } from "./MenuControls";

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

const tutorialStepTitles: Record<TutorialStepId, string> = {
  throttle: "گاز دادن",
  brake: "ترمز گرفتن",
  balance: "حفظ تعادل",
  jump: "پرش و فرود",
};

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

  const bannerText = hud.tutorialVisible && hud.trial
    ? hud.vehicleId === "jeep" || hud.vehicleId === "buggy"
      ? "گاز بده • هر ایستگاه ۷ ثانیه جایزه"
      : "گاز بده • هر ایستگاه ۷ ثانیه، پرش بلند و تمیز ۱ ثانیه جایزه"
    : hud.tutorialVisible && hud.activeHint ? "برای شروع گاز بده" : hud.activeHint;
  const cue = hud.roadCue;
  const routeDialogue = cue ? undefined : hud.routeDialogue;
  const paused = hud.phase === "paused" || hud.practice?.stage === "loading" || hud.practice?.stage === "done";
  const skill = !cue && !routeDialogue && !hud.trial?.bonusMs &&
    (hud.skills?.notice || hud.skills?.progress || hud.skills?.unlock !== undefined);

  return (
    <div className={`hud-layer painted-hud${isTutorial ? " painted-hud--tutorial" : ""}`}
      inert={paused} aria-hidden={paused || undefined}>
      <PaintedDashboard hud={hud} engine={engine} gaugeWidth={placement.dashboardWidth} />
      <div>
        <div className="hud-top">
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

        {isTutorial && tutorialState && (
          <section className={`tutorial-guide${tutorialState.feedbackFa ? " is-feedback" : ""}`}
            aria-label="آموزش رانندگی" dir="rtl">
            <header className="tutorial-guide-header">
              <strong>{tutorialStepTitles[tutorialState.stepId]}</strong>
              <span>بخش {menuNumber.format(tutorialState.stepIndex + 1)} از {menuNumber.format(tutorialState.totalSteps)}</span>
            </header>
            <div className="tutorial-guide-progress" aria-hidden="true">
              {Array.from({ length: tutorialState.totalSteps }, (_, index) => (
                <span key={index} className={index < tutorialState.stepIndex ? "is-done" : index === tutorialState.stepIndex ? "is-current" : ""} />
              ))}
            </div>
            <p role="status">{tutorialState.feedbackFa ?? tutorialState.instructionFa}</p>
          </section>
        )}
        {cue && (
          <div className={`road-choice${cue.ready ? " is-ready" : ""}`} dir="rtl">
            {cue.icon === "jump"
              ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 19 5M7 5h12v12" fill="none" stroke="#a5ffdd" strokeWidth="4" /></svg>
              : <img alt="" src={paintedUrl(cue.icon === "sun" ? "caravanSun" : "coin")} />}
            <strong>{cue.text}</strong>
            {cue.meters !== undefined && <b>{menuNumber.format(cue.meters)} متر</b>}
          </div>
        )}
        {routeDialogue && (
          <div className={hud.jumpView ? "windcatcher-radio short-radio" : "windcatcher-radio"} dir="rtl">
            <img src={fridayArt(routeDialogue.speaker)} alt="" />
            <p><b>{FRIDAY_NAMES[routeDialogue.speaker]}</b> {routeDialogue.line}</p>
          </div>
        )}
        {skill && <SkillRibbon hud={hud} />}
        {hud.practice && <>
          <button type="button" className="practice-exit" onClick={() => engine?.leavePractice()}>پایان تمرین</button>
          <div className="race-clock practice-clock" dir="rtl">
            <strong>تمرین پرش{hud.practice.toLip > 0 && ' • ' + menuNumber.format(Math.ceil(hud.practice.toLip)) + ' متر تا پرش'}</strong>
          </div>
          {hud.practice.stage === 'ready' && <div className="road-choice is-ready" dir="rtl">برای شروع تمرین گاز بده</div>}
        </>}
        {!isTutorial && !hud.practice && !skill && bannerText && !cue && !routeDialogue && (
          <div style={{ display: "flex", justifyContent: "center" }}>
            <div className="hint-banner">{bannerText}</div>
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
