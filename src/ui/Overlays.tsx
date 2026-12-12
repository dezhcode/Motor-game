import type { TrialState } from '../game/TimeTrial';
import { Icon, RallyButton, Round, Wing } from './rally/Controls';
import { lapDifference } from './RaceInstruments';
import { BRIDGE_GOALS, type BridgeGoalResult } from '../story/bridgeGoals';
import { SkinButton } from "./BitmapSurface";
import { ControlCopy } from "./ControlContents";
import React from "react";
import type { GameMode } from "../game/GameEngine";
import type { CrashReason } from "../physics/PhysicsWorld";
import { formatTimeEnglish } from "../storage/bestTimeStorage";
import type { TutorialSnapshot } from "../tutorial/TutorialController";
import {
  ActionBtnIconArt,
  OverlayBadgeArt,
  RaceActionIcon,
  TimerStopwatchArt,
} from "./GameUiArtwork";
import { BitmapIcon } from "./BitmapArtwork";
import { MenuIcon, menuNumber } from "./MenuControls";

export const PauseOverlay: React.FC<{
  summary?: React.ReactNode;
  mode: GameMode;
  clockMs: number;
  tutorialState: TutorialSnapshot | null;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  hapticsEnabled: boolean;
  onToggleHaptics: () => void;
  onSkipTutorial?: () => void;
  onExitToMenu?: () => void;
}> = ({
  summary,
  mode,
  clockMs,
  tutorialState,
  onResume,
  onRestart,
  onOpenSettings,
  hapticsEnabled,
  onToggleHaptics,
  onSkipTutorial,
  onExitToMenu,
}) => {
  const isTutorial = mode === "tutorial";
  return (
    <div
      className="overlay-backdrop race-pause-overlay"
      role="dialog"
      aria-label={isTutorial ? "توقف آموزش" : "توقف بازی"}
      aria-modal="true"
    >
      <div className="race-pause-card rally-pause" dir="rtl">
        <div className="rally-ui pause-heading">
          <Round icon="close" aria-label="بستن" onClick={onResume}/>
          <h2><Wing/>{isTutorial ? 'توقف آموزش' : 'توقف'}<Wing/></h2>
          <Round icon="settings" aria-label="تنظیمات" onClick={onOpenSettings}/>
        </div>
        {isTutorial ? tutorialState && (
          <p className="race-pause-step">
            بخش {menuNumber.format(tutorialState.stepIndex + 1)} از {menuNumber.format(tutorialState.totalSteps)}
          </p>
        ) : (
          <div className="race-pause-time" dir="ltr" aria-label={mode === 'timed' ? 'زمان باقی‌مانده' : 'زمان فعلی'}>
            <Icon name="time"/><strong>{formatTimeEnglish(clockMs)}</strong>
          </div>
        )}
        {summary}
        <div className="rally-ui race-pause-actions">
          <RallyButton tone="sunny" className="race-pause-wide" w={448} h={103} icon="play" onClick={onResume} autoFocus>
            {isTutorial ? "ادامه آموزش" : "ادامه"}
          </RallyButton>
          <RallyButton icon="retry" onClick={onRestart}>{isTutorial ? 'تکرار بخش' : 'شروع دوباره'}</RallyButton>
          {isTutorial && onSkipTutorial &&
            <RallyButton tone="ink" onClick={onSkipTutorial}>رد کردن آموزش</RallyButton>}
          {!isTutorial && onExitToMenu &&
            <RallyButton tone="ink" icon={mode === 'race' ? 'home' : 'back'} onClick={onExitToMenu}>
              {mode === 'timed' ? 'انتخاب حالت' : mode === 'story' ? 'داستان' :
                (mode === 'bridge' || mode === 'windcatcher') ? 'نقشهٔ سفر' : 'خانه'}
            </RallyButton>}
          <Round className="pause-vibrate" icon="vibration" aria-pressed={hapticsEnabled}
            aria-label={hapticsEnabled ? 'قطع ویبره' : 'فعال کردن ویبره'} onClick={onToggleHaptics}/>
        </div>
      </div>
    </div>
  );
};

function getCrashLabel(reason: CrashReason | null): string {
  switch (reason) {
    case "head_impact":
      return "برخورد سر راننده با زمین";
    case "sustained_flip":
      return "واژگونی ادامه‌دار موتور";
    case "out_of_bounds":
      return "سقوط خارج از محدودهٔ مسیر";
    case "hazard_impact":
      return "برخورد با چرخ‌ارهٔ دره!";
    default:
      return "تعادل موتور از دست رفت";
  }
}

export const CrashOverlay: React.FC<{
  summary?: React.ReactNode;
  reason: CrashReason | null;
  progressRatio: number;
  onRetry: () => void;
  onExitToMenu?: () => void;
  exitLabel?: string;
}> = ({ summary, reason, progressRatio, onRetry, onExitToMenu, exitLabel = 'گاراژ و فروشگاه' }) => {
  const pct = Math.round(progressRatio * 100);
  return (
    <div className="overlay-backdrop crash-backdrop" role="dialog" aria-modal="true" aria-labelledby="crash-title">
      <span className="crash-impact-edge" aria-hidden="true" />
      <div className="overlay-card game-dialog-frame crash-card" dir="rtl">
        <div className="dialog-rivets" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="crash-emblem" aria-hidden="true">
          <OverlayBadgeArt kind="crash" />
        </div>
        <h2 id="crash-title" className="game-title">زمین خوردی!</h2>
        <p className="game-subtitle">{getCrashLabel(reason)}</p>

        <div className="stats-row">
          <div className="stat-pill">
            <div>
              <span className="stat-pill-label">پیشرفت مسیر</span>
              <span className="stat-pill-val">{pct}%</span>
            </div>
          </div>
        </div>

        {summary}
        <div className="btn-row">
          <SkinButton
            type="button"
            className="game-action-btn primary"
            onClick={onRetry}
          >
            <ActionBtnIconArt kind="replay" />
            <ControlCopy>تلاش دوباره</ControlCopy>
          </SkinButton>
          {onExitToMenu && (
            <SkinButton
              className="game-action-btn secondary"
              onClick={onExitToMenu}
            >
              <ControlCopy>{exitLabel}</ControlCopy>
            </SkinButton>
          )}
        </div>
      </div>
    </div>
  );
};

export const TutorialFailedOverlay: React.FC<{
  tutorialState: TutorialSnapshot;
  crashed?: boolean;
  onRetryStep: () => void;
  onSkip: () => void;
}> = ({ tutorialState, crashed, onRetryStep, onSkip }) => {
  return (
    <div
      className={`overlay-backdrop race-pause-overlay${crashed ? " crash-backdrop" : ""}`}
      role="dialog"
      aria-labelledby="tutorial-failed-title"
      aria-modal="true"
      dir="rtl"
    >
      {crashed && <span className="crash-impact-edge" aria-hidden="true" />}
      <div className={`race-pause-card${crashed ? " crash-card" : ""}`}>
        <span className="race-dialog-tag">بخش {menuNumber.format(tutorialState.stepIndex + 1)} از {menuNumber.format(tutorialState.totalSteps)}</span>
        <h2 id="tutorial-failed-title">{crashed ? "زمین خوردی!" : "دوباره امتحان کن"}</h2>
        <p className="race-dialog-copy">
          {tutorialState.failReasonFa ?? "همین بخش را یک بار دیگر انجام بده."}
        </p>

        <div className="race-pause-actions">
          <button type="button" className="race-button race-button-primary race-pause-wide" onClick={onRetryStep} autoFocus>
            <RaceActionIcon kind="restart" /> تلاش دوباره این بخش
          </button>
          <button type="button" className="race-button race-pause-wide" onClick={onSkip}>رد کردن آموزش</button>
        </div>
      </div>
    </div>
  );
};

export const TutorialCompletedOverlay: React.FC<{
  onStartRace: () => void;
  onReplayTutorial: () => void;
}> = ({ onStartRace, onReplayTutorial }) => {
  return (
    <div className="overlay-backdrop race-pause-overlay" role="dialog"
      aria-labelledby="tutorial-completed-title" aria-modal="true" dir="rtl">
      <div className="race-pause-card">
        <span className="race-dialog-tag"><MenuIcon name="check" /> آموزش کامل شد</span>
        <h2 id="tutorial-completed-title">آمادهٔ کویرسوار هستی</h2>
        <p className="race-dialog-copy">
          گاز، ترمز، تعادل و فرود را تمرین کردی. حالا نوبت مسیر اصلی است.
        </p>

        <div className="race-pause-actions">
          <button type="button" className="race-button race-button-primary race-pause-wide" onClick={onStartRace} autoFocus>
            <RaceActionIcon kind="play" /> شروع مسابقه
          </button>
          <button type="button" className="race-button race-pause-wide" onClick={onReplayTutorial}>
            <RaceActionIcon kind="restart" /> تکرار آموزش
          </button>
        </div>
      </div>
    </div>
  );
};

export const StoryReplayFinishOverlay: React.FC<{
  summary?: React.ReactNode;
  place: 1 | 2;
  elapsedMs: number;
  onReplay: () => void;
  onExitToStory: () => void;
}> = ({ summary, place, elapsedMs, onReplay, onExitToStory }) => (
  <div className="overlay-backdrop race-pause-overlay" role="dialog"
    aria-labelledby="story-replay-title" aria-modal="true" dir="rtl">
    <div className="race-pause-card">
      <span className="race-dialog-tag">رتبهٔ {menuNumber.format(place)} از ۲</span>
      <h2 id="story-replay-title">مسابقه تمام شد</h2>
      <div className="race-pause-time">
        <TimerStopwatchArt />
        <span>زمان این دور</span>
        <strong dir="ltr">{formatTimeEnglish(elapsedMs)}</strong>
      </div>
      {summary}
      <div className="race-pause-actions">
        <button type="button" className="race-button race-button-primary race-pause-wide" onClick={onReplay} autoFocus>
          <RaceActionIcon kind="restart" /> تکرار مسابقه
        </button>
        <button type="button" className="race-button race-pause-wide" onClick={onExitToStory}>بازگشت به داستان</button>
      </div>
    </div>
  </div>
);

export function TrialTimeout({ summary, trial, onRetry, onBack }: { summary?: React.ReactNode; trial: TrialState; onRetry: () => void; onBack: () => void }) {
  return <div className="overlay-backdrop race-pause-overlay" role="dialog" aria-modal="true" aria-label="پایان زمان" dir="rtl">
    <div className="race-pause-card">
      <h2>وقت تموم شد!</h2>
      <p className="race-dialog-copy">{trial.nextGateM === null ? 'تا خط پایان فاصلهٔ کمی مونده بود.'
        : menuNumber.format(trial.nextGateM) + ' متر تا ایستگاه بعدی مونده بود.'}</p>
      <span className="race-dialog-tag">ایستگاه‌ها • {menuNumber.format(trial.gates)} از ۳</span>
      {summary}
      <div className="race-pause-actions">
        <button className="race-button race-button-primary" onClick={onRetry} autoFocus><RaceActionIcon kind="restart" />تلاش دوباره</button>
        <button className="race-button" onClick={onBack}>انتخاب حالت</button>
      </div>
    </div>
  </div>;
}

export const FinishOverlay: React.FC<{
  summary?: React.ReactNode;
  elapsedMs: number;
  bestTimeMs: number | null;
  isNewRecord: boolean;
  trial?: TrialState;
  lastLapDeltaMs?: number;
  bridgePlace?: 1 | 2;
  bridgeGoals?: readonly BridgeGoalResult[];
  onNextStage?: () => void;
  onReplay: () => void;
  onExitToMenu?: () => void;
}> = ({ summary, elapsedMs, bestTimeMs, isNewRecord, trial, lastLapDeltaMs, bridgePlace, bridgeGoals, onNextStage, onReplay, onExitToMenu }) => {
  const stars = trial ? (trial.remainingMs >= 3000 ? 3 : trial.remainingMs >= 1000 ? 2 : 1)
    : bridgeGoals ? bridgeGoals.filter(goal => goal.achieved).length
    : elapsedMs <= 24000 ? 3 : elapsedMs <= 32000 ? 2 : 1;
  return (
    <div className="overlay-backdrop race-pause-overlay" role="dialog" aria-label="پایان مسیر" aria-modal="true" dir="rtl">
      <div className="race-pause-card race-finish-card">
        <div className="finish-results">
          <div className="race-finish-heading">
            <BitmapIcon kind="flag" />
            <h2>{trial ? 'به‌موقع رسیدی!' : bridgePlace ? 'پایان مسیر پل چوبی' : 'مسیر تمام شد!'}</h2>
          </div>
          <div className="race-finish-achievements">
            {trial && <span className="race-dialog-tag">زمان اضافه <bdi dir="ltr">{formatTimeEnglish(trial.remainingMs)}</bdi>
              {trial.cleanJumps > 0 && ' • ' + menuNumber.format(trial.cleanJumps) + ' فرود تمیز'}</span>}
            {bridgePlace && <span className="race-dialog-tag">رتبهٔ {menuNumber.format(bridgePlace)} از ۲</span>}
            <div className="race-finish-stars" role="img" aria-label={`${menuNumber.format(stars)} از ۳ ستاره`}>
              {[1, 2, 3].map(index => <BitmapIcon key={index} kind={index <= stars ? "star" : "star-empty"} />)}
            </div>
            {isNewRecord && (
              <span className="race-dialog-tag race-finish-record">
                <MenuIcon name="check" /> رکورد جدید
              </span>
            )}
          </div>
          <dl className="race-finish-stats">
            <div className="race-pause-time">
              <dt>زمان این دور</dt>
              <dd dir="ltr">{formatTimeEnglish(elapsedMs)}</dd>
            </div>
            <div className="race-pause-time">
              <dt>بهترین زمان</dt>
              <dd dir="ltr">{formatTimeEnglish(bestTimeMs ?? elapsedMs)}</dd>
            </div>
          </dl>
          {lastLapDeltaMs !== undefined && <span className="race-dialog-tag">{lapDifference(lastLapDeltaMs)}</span>}
          {bridgeGoals && (
            <ul className="race-bridge-goals" aria-label="نتیجهٔ هدف‌های مرحله">
              {BRIDGE_GOALS.map(goal => {
                const result = bridgeGoals.find(entry => entry.id === goal.id);
                const status = result?.earned ? `+${menuNumber.format(result.earned)} سکه`
                  : result?.achieved ? 'انجام شد' : 'انجام نشد';
                return <li key={goal.id} className={result?.earned ? 'is-earned' : undefined}>
                  <span>{goal.label}</span><strong>{status}</strong>
                </li>;
              })}
            </ul>
          )}
        </div>
        <div className="finish-options">
          {summary}
          <div className="race-pause-actions race-finish-actions">
            <button type="button" className="race-button race-button-primary" onClick={onReplay} autoFocus>
              <RaceActionIcon kind="restart" /> دوباره بازی کن
            </button>
            {onNextStage && <button type="button" className="race-button" onClick={onNextStage}>
              <MenuIcon name="play" /> پیچ بادگیرها
            </button>}
            {onExitToMenu && (
              <button type="button" className="race-button" onClick={onExitToMenu}>
                <MenuIcon name={trial ? 'clock' : bridgePlace ? 'book' : 'garage'} /> {trial ? 'انتخاب حالت' : bridgePlace ? 'بازگشت به مرحله‌ها' : 'گاراژ و فروشگاه'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const RotatePromptOverlay: React.FC = () => {
  return (
    <div className="portrait-lock-overlay" role="alert" aria-live="assertive">
      <BitmapIcon kind="rotate" className="rotate-icon" />
      <h2 className="portrait-lock-title">برای بازی گوشی را افقی بگیر</h2>
      <p className="portrait-lock-desc">
        کویرسوار مخصوص نمایش افقی طراحی شده است. پس از چرخاندن گوشی، بازی آمادهٔ
        ادامه خواهد بود.
      </p>
    </div>
  );
};
