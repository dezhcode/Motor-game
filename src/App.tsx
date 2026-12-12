import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameEngine, type HudSnapshot } from './game/GameEngine';
import { readViewportMetrics, resolveControlLayout, type ViewportMetrics } from './input/controlLayout';
import { InputManager } from './input/InputManager';
import {
  isNativeAndroid,
  isPortraitViewport,
  registerMobileLifecycleBridge,
  requestLandscapeAndFullscreenIfSupported,
} from './platform/mobileBridge';
import { loadBestTimeMs } from './storage/bestTimeStorage';
import {
  isTutorialFinishedOrSkipped,
  loadGameSettings,
  loadTutorialProgress,
  resetControlLayoutOnly,
  type GameSettings,
} from './storage/settingsStorage';
import { PracticeOverlay, RideSummary } from './ui/RideProgress';
import { HudOverlay } from './ui/HudOverlay';
import {
  CrashOverlay,
  FinishOverlay,
  PauseOverlay,
  RotatePromptOverlay,
  StoryReplayFinishOverlay,
  TrialTimeout,
  TutorialCompletedOverlay,
  TutorialFailedOverlay,
} from './ui/Overlays';
import { SettingsModal } from './ui/SettingsModal';
import { StartOverlay, type MenuScreen } from './ui/StartOverlay';
import { advanceFridayScene, buyFridaySuspension, campaignStageStatus, loadGarage, type GarageProgress } from './storage/garageStorage';
import { LoadingScreen } from './ui/LoadingScreen';
import { useBitmapGeometry } from './ui/useBitmapGeometry';
import { BackgroundMusic } from './effects/BackgroundMusic';
import { FridayChapter } from './ui/FridayChapter';
import { BridgeChapter } from './ui/BridgeChapter';
import { WindcatcherChapter } from './ui/WindcatcherChapter';

export const App: React.FC = () => {
  const shellRef = useRef<HTMLElement | null>(null);
  useBitmapGeometry(shellRef);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const pickupHostRef = useRef<HTMLDivElement | null>(null);
  const inputManager = useMemo(() => new InputManager(false), []);
  const engineRef = useRef<GameEngine | null>(null);
  const [artworkState, setArtworkState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [artworkProgress, setArtworkProgress] = useState(0);
  const [showLoading, setShowLoading] = useState(true);
  const [loadingPreview] = useState(() => new URLSearchParams(window.location.search).get('loading') === 'preview');
  const dismissLoading = useCallback(() => setShowLoading(false), []);
  const [garage, setGarage] = useState<GarageProgress>(() => loadGarage());
  const [menuScreen, setMenuScreen] = useState<MenuScreen>('home');
  const menuScreenRef = useRef(menuScreen);
  menuScreenRef.current = menuScreen;
  const garageReturn = useRef<MenuScreen>('home');
  const stagesReturn = useRef<MenuScreen>('home');
  const navigateMenu = useCallback((screen: MenuScreen) => {
    const current = menuScreenRef.current;
    if (screen === 'garage' && current !== 'garage') garageReturn.current = current;
    if (screen === 'stages' && (current === 'home' || current === 'modes')) {
      stagesReturn.current = current;
    }
    setMenuScreen(screen);
  }, []);
  const goBackFromMenu = useCallback(() => {
    const current = menuScreenRef.current;
    setMenuScreen(current === 'garage' ? garageReturn.current :
      current === 'stages' ? stagesReturn.current : current === 'chapters' ? 'stages' : 'home');
  }, []);

  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [appActive, setAppActive] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsOpenRef = useRef(false);
  settingsOpenRef.current = settingsOpen;

  const [viewport, setViewport] = useState<ViewportMetrics>(() => readViewportMetrics());
  const resolvedLayout = useMemo(
    () => resolveControlLayout(settings.controls, viewport),
    [settings.controls, viewport]
  );

  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    isNativeAndroid() ? false : isPortraitViewport()
  );

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initialSettings = loadGameSettings();
    const initialTutorial = loadTutorialProgress();
    return {
      mode: 'race',
      vehicleId: loadGarage().selected,
      phase: 'start',
      elapsedMs: 0,
      bestTimeMs: loadBestTimeMs(),
      isNewRecord: false,
      progressRatio: 0,
      crashReason: null,
      activeHint: null,
      tutorialVisible: false,
      tutorialDone: isTutorialFinishedOrSkipped(initialTutorial),
      tutorialState: null,
      hasPausedRaceProgress: false,
      muted: !initialSettings.soundEnabled,
      hapticsEnabled: initialSettings.hapticsEnabled,
      speedKmh: 0, distanceM: 0, distanceToFinishM: 0, coins: 0, fuelRatio: 1,
      coinPulse: 0, fuelPulse: 0,
    };
  });
  const storyVisible = menuScreen === 'story' &&
    (hud.phase === 'start' || (hud.mode === 'story' && hud.phase === 'finished' && !hud.storyReplay));
  const storyVisibleRef = useRef(storyVisible);
  storyVisibleRef.current = storyVisible;

  const chapterVisible = menuScreen === 'bridge-story' || menuScreen === 'windcatcher-story';
  const windcatcherFinished = hud.mode === 'windcatcher' && hud.phase === 'finished';
  const handleExitBridgeStory = useCallback(() => setMenuScreen('stages'), []);
  const handleExitWindcatcherResult = useCallback(() => {
    setMenuScreen('stages');
    engineRef.current?.exitToStartMenu();
  }, []);

  const handleOpenBridgeStory = () => {
    if (campaignStageStatus(loadGarage()).bridge === 'locked') return;
    const engine = engineRef.current;
    if (engine && !engine.isAtStartMenu()) engine.exitToStartMenu();
    setMenuScreen('bridge-story');
  };

  const handleBridgeRace = () => {
    if (!engineRef.current?.startBridgeRace()) return;
    setMenuScreen('stages');
    void requestLandscapeAndFullscreenIfSupported();
  };

  const handleOpenWindcatcherStory = () => {
    if (campaignStageStatus(loadGarage()).windcatcher === 'locked') return;
    const engine = engineRef.current;
    if (engine && !engine.isAtStartMenu()) engine.exitToStartMenu();
    setMenuScreen('windcatcher-story');
  };

  const handleWindcatcherRace = () => {
    if (!engineRef.current?.startWindcatcherRace()) return;
    setMenuScreen('stages');
    void requestLandscapeAndFullscreenIfSupported();
  };

  const handleExitStory = useCallback(() => {
    setMenuScreen('home');
    const engine = engineRef.current;
    if (engine && !engine.isAtStartMenu()) engine.exitToStartMenu();
  }, []);

  useEffect(() => {
    if ((!storyVisible && !chapterVisible && !windcatcherFinished) || settingsOpen || showLoading) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (windcatcherFinished) handleExitWindcatcherResult();
        else if (chapterVisible) handleExitBridgeStory();
        else handleExitStory();
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [storyVisible, chapterVisible, windcatcherFinished, settingsOpen, showLoading, handleExitStory, handleExitBridgeStory, handleExitWindcatcherResult]);

  useEffect(() => {
    let active = true;
    const startedAt = performance.now();
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    inputManager.attach();
    const engine = new GameEngine(inputManager, setHud, (synced) => {
      if (active) setSettings(synced);
    }, setGarage);
    engineRef.current = engine;

    if (canvasHostRef.current) {
      void engine
        .mount(canvasHostRef.current, ratio => { if (active) setArtworkProgress(ratio * 0.95); }, pickupHostRef.current)
        .then(() => {
          if (active) {
            setArtworkProgress(1);
            readyTimer = setTimeout(() => { if (active) setArtworkState('ready'); }, Math.max(0, 2000 - (performance.now() - startedAt)));
            setViewport(readViewportMetrics());
          }
        })
        .catch((error: unknown) => {
          console.error('Unable to load game artwork', error);
          if (active) setArtworkState('failed');
        });
    }

    const handleOrientationCheck = () => {
      setViewport(readViewportMetrics());
      if (isNativeAndroid()) {
        setIsPortrait(false);
        engine.handleResize();
        return;
      }
      const portrait = isPortraitViewport();
      setIsPortrait(portrait);
      if (portrait) {
        engine.pauseForPortraitOrBackground();
      } else {
        engine.handleResize();
      }
    };

    window.addEventListener('resize', handleOrientationCheck);
    window.addEventListener('orientationchange', handleOrientationCheck);

    const unregisterBridge = registerMobileLifecycleBridge({
      onBackPressed: () => {
        const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
        if (dialog) {
          dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
          return;
        }
        if (settingsOpenRef.current) {
          setSettingsOpen(false);
          return;
        }
        if (menuScreenRef.current === 'bridge-story' || menuScreenRef.current === 'windcatcher-story') {
          handleExitBridgeStory();
          return;
        }
        if (engine.isWindcatcherFinished()) {
          handleExitWindcatcherResult();
          return;
        }
        if (storyVisibleRef.current) {
          handleExitStory();
          return;
        }
        if (menuScreenRef.current !== 'home' && engine.isAtStartMenu()) {
          goBackFromMenu();
          return;
        }
        engine.pause();
      },
      onBackgroundPause: () => {
        engine.pauseForPortraitOrBackground();
      },
      onAppActiveChange: setAppActive,
    });

    return () => {
      active = false;
      clearTimeout(readyTimer);
      window.removeEventListener('resize', handleOrientationCheck);
      window.removeEventListener('orientationchange', handleOrientationCheck);
      unregisterBridge();
      engine.destroy();
      inputManager.destroy();
      engineRef.current = null;
    };
  }, [inputManager, handleExitStory, handleExitBridgeStory, handleExitWindcatcherResult, goBackFromMenu]);

  const handleStart = () => {
    void requestLandscapeAndFullscreenIfSupported();
    engineRef.current?.startGame();
  };

  const handleFridayRace = (replay = false) => {
    if (!engineRef.current?.startFridayRace(replay)) return;
    setMenuScreen('story');
    void requestLandscapeAndFullscreenIfSupported();
  };

  const leaveRace = () => {
    const fallback = hud.phase === 'paused' ? 'home' : 'garage';
    const target = hud.mode === 'timed' ? 'modes' : hud.mode === 'story' ? 'story'
      : hud.mode === 'bridge' || hud.mode === 'windcatcher' ? 'stages' : fallback;
    setMenuScreen(target);
    engineRef.current?.exitToStartMenu();
  };

  const rideSummary = <RideSummary hud={hud} engine={engineRef.current} />;

  const handleRestart = () => {
    engineRef.current?.restartRun();
  };

  const handlePause = () => {
    engineRef.current?.pause();
  };

  const handleResume = () => {
    void requestLandscapeAndFullscreenIfSupported();
    engineRef.current?.resume();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handleToggleHaptics = () => {
    engineRef.current?.toggleHaptics();
  };

  const handleOpenSettings = () => {
    if (hud.phase === 'playing') {
      engineRef.current?.pause();
    }
    setViewport(readViewportMetrics());
    setSettingsOpen(true);
  };

  const handleCloseSettings = () => {
    setSettingsOpen(false);
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    const engine = engineRef.current;
    engine?.applySettings(next);
    if (!settings.soundEnabled && next.soundEnabled) engine?.playMenuClick();
  };

  const handleResetLayout = () => {
    const reset = resetControlLayoutOnly(settings);
    setSettings(reset);
    engineRef.current?.applySettings(reset, { silent: true });
  };

  const handleReplayTutorial = () => {
    setSettingsOpen(false);
    if (menuScreen === 'story' || chapterVisible) setMenuScreen('home');
    void requestLandscapeAndFullscreenIfSupported();
    engineRef.current?.startTutorial();
  };

  const handleSkipTutorial = () => {
    void requestLandscapeAndFullscreenIfSupported();
    engineRef.current?.skipTutorial(true);
  };

  const handleMenuClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!appActive || !settings.soundEnabled || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button');
    if (!button || button.disabled || button.hasAttribute('data-upgrade-purchase') || button.closest('.drive-controls')) return;
    engineRef.current?.playMenuClick();
  };

  const playUpgradeSuccess = () => {
    if (appActive && settings.soundEnabled) engineRef.current?.playGarageUpgrade();
  };

  return (
    <main className="game-shell" ref={shellRef} onClickCapture={handleMenuClick}>
      {import.meta.env.MODE === 'android' && isNativeAndroid() && (
        <BackgroundMusic
          enabled={appActive && !showLoading && !isPortrait && !storyVisible && !chapterVisible && hud.phase === 'start' && settings.soundEnabled}
        />
      )}
      <div className="game-stage" inert={showLoading} aria-hidden={showLoading}>
      <div ref={canvasHostRef} className="canvas-host" />

      {(hud.phase === 'playing' || hud.phase === 'paused') && !settingsOpen && (
        <HudOverlay
          hud={hud}
          inputManager={inputManager}
          engine={engineRef.current}
          resolvedLayout={resolvedLayout}
          onPause={handlePause}
          onRestart={handleRestart}
          onToggleMute={handleToggleMute}
          onToggleHaptics={handleToggleHaptics}
          onSkipTutorial={handleSkipTutorial}
        />
      )}

      {storyVisible && !settingsOpen && (
        <FridayChapter
          garage={garage}
          voiceEnabled={appActive && !showLoading && !isPortrait && settings.soundEnabled}
          resultSoundPlaying={hud.phase === 'finished'}
          onExit={handleExitStory}
          onAdvance={scene => setGarage(advanceFridayScene(scene))}
          onUpgrade={level => {
            const result = buyFridaySuspension(level);
            setGarage(result.progress);
            if (result.purchased) playUpgradeSuccess();
          }}
          onRace={() => handleFridayRace()}
          onReplay={() => handleFridayRace(true)}
          onNextStage={handleOpenBridgeStory}
        />
      )}

      {hud.phase === 'start' && menuScreen === 'bridge-story' && !settingsOpen && (
        <BridgeChapter
          active={appActive && !showLoading && !isPortrait}
          muted={hud.muted}
          onToggleMute={handleToggleMute}
          onExit={handleExitBridgeStory}
          onRace={handleBridgeRace}
        />
      )}

      {hud.phase === 'start' && menuScreen === 'windcatcher-story' && !settingsOpen && (
        <WindcatcherChapter active={appActive && !showLoading && !isPortrait} muted={hud.muted}
          onToggleMute={handleToggleMute} onExit={handleExitBridgeStory} onRace={handleWindcatcherRace} />
      )}

      {hud.phase === 'start' && menuScreen !== 'story' && !chapterVisible && !settingsOpen && (
        <StartOverlay
          muted={hud.muted} onToggleMute={handleToggleMute}
          tutorialDone={hud.tutorialDone}
          onStart={handleStart}
          onReplayStory={() => handleFridayRace(true)}
          onBridgeStory={handleOpenBridgeStory}
          onWindcatcherStory={handleOpenWindcatcherStory}
          onTimeTrial={() => { void requestLandscapeAndFullscreenIfSupported(); engineRef.current?.startTimeTrial(); }}
          onTestVehicle={() => { void requestLandscapeAndFullscreenIfSupported(); engineRef.current?.startMainRace(); }}
          onOpenSettings={handleOpenSettings}
          onTutorial={handleReplayTutorial}
          progress={garage}
          screen={menuScreen}
          onNavigate={navigateMenu}
          onBack={goBackFromMenu}
          onProgress={next => { setGarage(next); engineRef.current?.selectMenuVehicle(next.selected); }}
          onUpgradeSuccess={playUpgradeSuccess}
        />
      )}

      {hud.practice && !settingsOpen && <PracticeOverlay hud={hud} engine={engineRef.current} resume={handleResume} />}
      {hud.phase === 'paused' && !hud.practice && !settingsOpen && (
        <PauseOverlay summary={rideSummary}
          hapticsEnabled={hud.hapticsEnabled} onToggleHaptics={handleToggleHaptics}
          mode={hud.mode}
          clockMs={hud.trial?.remainingMs ?? hud.elapsedMs}
          tutorialState={hud.tutorialState}
          onResume={handleResume}
          onRestart={handleRestart}
          onOpenSettings={handleOpenSettings}
          onSkipTutorial={handleSkipTutorial}
          onExitToMenu={leaveRace}
        />
      )}

      {hud.phase === 'timeout' && hud.trial && <TrialTimeout summary={rideSummary} trial={hud.trial} onRetry={handleRestart}
        onBack={leaveRace} />}

      {hud.phase === 'crashed' && !settingsOpen && (
        <CrashOverlay summary={rideSummary}
          reason={hud.crashReason}
          progressRatio={hud.progressRatio}
          exitLabel={hud.mode === 'timed' ? 'انتخاب حالت' : hud.mode === 'story' ? 'بازگشت به داستان' : (hud.mode === 'bridge' || hud.mode === 'windcatcher') ? 'بازگشت به مرحله‌ها' : undefined}
          onRetry={handleRestart}
          onExitToMenu={leaveRace}
        />
      )}

      {hud.phase === 'tutorial_failed' && hud.tutorialState && !settingsOpen && (
        <TutorialFailedOverlay
          tutorialState={hud.tutorialState}
          crashed={Boolean(hud.crashReason)}
          onRetryStep={() => engineRef.current?.retryTutorialStep()}
          onSkip={handleSkipTutorial}
        />
      )}

      {hud.phase === 'tutorial_completed' && !settingsOpen && (
        <TutorialCompletedOverlay
          onStartRace={() => {
            void requestLandscapeAndFullscreenIfSupported();
            engineRef.current?.startMainRace();
          }}
          onReplayTutorial={() => engineRef.current?.startTutorial()}
        />
      )}

      {hud.phase === 'finished' && hud.storyReplay && hud.racePlace && !settingsOpen && (
        <StoryReplayFinishOverlay summary={rideSummary}
          elapsedMs={hud.elapsedMs}
          place={hud.racePlace}
          onReplay={handleRestart}
          onExitToStory={() => engineRef.current?.exitToStartMenu()}
        />
      )}

      {windcatcherFinished && !settingsOpen && (
        <WindcatcherChapter active={appActive && !showLoading && !isPortrait} muted={hud.muted}
          onToggleMute={handleToggleMute} onExit={handleExitWindcatcherResult} onRace={handleRestart}
          onPractice={hud.canPractice ? () => engineRef.current?.practiceJump() : undefined}
          result={{ skillScore: hud.skills?.score, elapsedMs: hud.elapsedMs, lastLapDeltaMs: hud.lastLapDeltaMs, bestTimeMs: hud.bestTimeMs, isNewRecord: hud.isNewRecord,
            entryKmh: hud.windcatcherResult?.entryKmh ?? null, cleanJump: hud.windcatcherResult?.cleanJump ?? false,
            prize: hud.windcatcherResult?.prize ?? 0 }} />
      )}

      {hud.phase === 'finished' && hud.mode !== 'story' && !windcatcherFinished && !settingsOpen && (
        <FinishOverlay summary={rideSummary}
          elapsedMs={hud.elapsedMs}
          bestTimeMs={hud.bestTimeMs}
          isNewRecord={hud.isNewRecord}
          trial={hud.trial}
          lastLapDeltaMs={hud.lastLapDeltaMs}
          bridgePlace={hud.mode === 'bridge' ? hud.racePlace : undefined}
          bridgeGoals={hud.mode === 'bridge' ? hud.bridgeGoals : undefined}
          onNextStage={hud.mode === 'bridge' ? handleOpenWindcatcherStory : undefined}
          onReplay={handleRestart}
          onExitToMenu={leaveRace}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          vehicleId={hud.vehicleId}
          resolvedLayout={resolvedLayout}
          viewport={viewport}
          hasPausedRaceProgress={hud.hasPausedRaceProgress}
          onUpdateSettings={handleUpdateSettings}
          onResetLayout={handleResetLayout}
          onReplayTutorial={handleReplayTutorial}
          onClose={handleCloseSettings}
        />
      )}

      {isPortrait && !showLoading && <RotatePromptOverlay />}
      <div ref={pickupHostRef} className="pickup-effects-host" aria-hidden="true" />
      </div>
      {showLoading && <LoadingScreen progress={artworkProgress} state={artworkState} preview={loadingPreview} onContinue={dismissLoading} />}
    </main>
  );
};

export default App;
