import type { TrialState } from '../game/TimeTrial';
import { Icon, RallyButton, Round, Wing } from './rally/Controls';
import { fa, Notice, RouteMeter, Steps, tutorialStepTitles } from './rally/Panels';
import type React from 'react';
import type { GameMode } from '../game/GameEngine';
import type { CrashReason } from '../physics/PhysicsWorld';
import { formatTimeEnglish } from '../storage/bestTimeStorage';
import { TUTORIAL_STEP_ORDER, type TutorialSnapshot } from '../tutorial/TutorialController';
import { menuArt, menuNumber } from './MenuControls';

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

interface FailedRun {
  progressRatio: number;
  summary?: React.ReactNode;
  onRetry: () => void;
}

function Milestone({ label, value, ratio }: { label: string; value: string; ratio: number }) {
  return <>
    <div className="milestone"><span>{label}</span><strong>{value}</strong></div>
    <RouteMeter ratio={ratio}/>
  </>;
}

export function CrashOverlay({ summary, reason, progressRatio, onRetry, onExitToMenu, mode }: FailedRun & {
  reason: CrashReason | null;
  onExitToMenu: () => void;
  mode: GameMode;
}) {
  const [icon, exitLabel] = mode === 'timed' ? ['grid', 'انتخاب حالت'] as const
    : mode === 'story' ? ['book', 'داستان'] as const
    : mode === 'bridge' || mode === 'windcatcher' ? ['map', 'نقشه'] as const : ['tools', 'گاراژ'] as const;
  return <Notice title="زمین خوردی!" caption={getCrashLabel(reason)} badge="crash" foot={summary}
    details={<Milestone label="پیشرفت مسیر" value={fa(Math.round(progressRatio * 100)) + '٪'} ratio={progressRatio}/>}>
    <RallyButton tone="sunny" className="wide" w={412} h={108} icon="retry" onClick={onRetry} autoFocus>تلاش دوباره</RallyButton>
    <RallyButton icon={icon} onClick={onExitToMenu}>{exitLabel}</RallyButton>
  </Notice>;
}

export function TrialTimeout({ summary, trial, progressRatio, onRetry, onBack }: FailedRun & { trial: TrialState; onBack: () => void }) {
  const caption = trial.nextGateM === null ? 'تا خط پایان فاصلهٔ کمی مونده بود.'
    : fa(trial.nextGateM) + ' متر تا ایستگاه بعدی مونده بود.';
  return <Notice title="وقت تموم شد!" caption={caption} badge="time" foot={summary}
    details={<Milestone label="ایستگاه‌ها" value={fa(trial.gates)+' از ۳'} ratio={progressRatio}/>}>
    <RallyButton tone="sunny" className="wide" w={412} h={108} icon="retry" onClick={onRetry} autoFocus>تلاش دوباره</RallyButton>
    <RallyButton icon="grid" onClick={onBack}>انتخاب حالت</RallyButton>
  </Notice>;
}

export function TutorialFailedOverlay({ tutorialState, crashed, onRetryStep, onSkip }: {
  tutorialState: TutorialSnapshot;
  crashed?: boolean;
  onRetryStep: () => void;
  onSkip: () => void;
}) {
  const { stepId, stepIndex, totalSteps, failReasonFa } = tutorialState;
  return <Notice title={crashed ? 'زمین خوردی!' : 'دوباره امتحان کن'} caption={failReasonFa ?? 'همین بخش رو یه بار دیگه انجام بده.'}
    badge="crash" foot={`بخش ${fa(stepIndex + 1)} از ${fa(totalSteps)}`}
    details={<><h3>{tutorialStepTitles[stepId]}</h3><Steps index={stepIndex} total={totalSteps}/></>}>
    <RallyButton tone="sunny" className="wide" w={412} h={108} icon="retry" autoFocus onClick={onRetryStep}>تکرار این بخش</RallyButton>
    <RallyButton tone="ink" icon="skip" onClick={onSkip}>رد کردن آموزش</RallyButton>
  </Notice>;
}

export function TutorialCompletedOverlay({ onStartRace, onReplayTutorial }: { onStartRace: () => void; onReplayTutorial: () => void }) {
  const total = TUTORIAL_STEP_ORDER.length;
  return <Notice title="آماده‌ای!" caption="گاز، ترمز، تعادل و فرود رو تمرین کردی." success badge="trophy"
    foot="حالا نوبت اولین مسابقه‌ست." details={<><h3>آموزش کامل شد</h3><Steps index={total} total={total}/></>}>
    <RallyButton tone="sunny" className="wide" w={412} h={108} icon="play" autoFocus onClick={onStartRace}>شروع مسابقه</RallyButton>
    <RallyButton icon="retry" onClick={onReplayTutorial}>تکرار آموزش</RallyButton>
  </Notice>;
}

export function StoryReplayFinishOverlay({ summary, place, elapsedMs, onReplay, onExitToStory }: {
  summary?: React.ReactNode;
  place: 1 | 2;
  elapsedMs: number;
  onReplay: () => void;
  onExitToStory: () => void;
}) {
  return <Notice title={place === 1 ? 'اول شدی!' : 'دوم شدی!'} caption={'جمعه‌های خاکی • رتبهٔ '+fa(place)+' از ۲'} success
    badge={place === 1 ? 'trophy' : 'flag'} foot={summary}
    details={<><h3>زمان این دور</h3><div className="distance" dir="ltr">{formatTimeEnglish(elapsedMs)}</div></>}>
    <RallyButton tone="sunny" className="wide" w={412} h={108} icon="retry" autoFocus onClick={onReplay}>تکرار مسابقه</RallyButton>
    <RallyButton icon="book" onClick={onExitToStory}>داستان</RallyButton>
  </Notice>;
}

export function RotatePromptOverlay() {
  return <div className="portrait-lock-overlay turn-screen" role="alert" dir="rtl">
    <img className="turn-scene" src={menuArt('loading/desert-splash')} alt=""/>
    <img className="turn-logo" src={menuArt('loading/kavirsavar-wordmark')} alt="کویرسوار"/>
    <img className="turn-icon" src={menuArt('ui-bitmaps/icon-rotate')} alt=""/>
    <h2>گوشی رو افقی بگیر</h2>
    <p>با چرخوندن گوشی، بازی ادامه پیدا می‌کنه.</p>
  </div>;
}
