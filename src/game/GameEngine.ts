import { fuelCapacityMultiplier } from "../vehicles/vehicleUpgrades";
import { Application, Container, Text } from 'pixi.js';
import { loadGameArtwork, type GameArtwork } from '../artwork/GameArtwork';
import { BikeRig } from '../bike/BikeRig';
import { FollowCamera } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { worldRenderResolution } from '../config/renderBudget';
import { DesertAudio, DustSystem } from '../effects/DustAndAudio';
import { HapticController, type HapticButtonKind } from '../effects/Haptics';
import { PickupFlightSystem } from '../effects/PickupFlightSystem';
import type { PickupTargets } from '../effects/PickupFlightModel';
import { InputManager, resolveEffectiveControls, type ControlState } from '../input/InputManager';
import { PhysicsWorld, type CrashReason, type PhysicsSnapshot } from '../physics/PhysicsWorld';
import { loadBestTimeMs, saveBestTimeIfFaster } from '../storage/bestTimeStorage';
import {
  isTutorialFinishedOrSkipped,
  loadGameSettings,
  loadTutorialProgress,
  saveGameSettings,
  saveTutorialProgress,
  type GameSettings,
  type TutorialProgress,
} from '../storage/settingsStorage';
import { ContactShadowSprite, sampleTrackSlopeRad } from '../track/contactShadow';
import { DESERT_TRACK, roadSurfaceAt, type TrackDefinition } from '../track/desertTrackData';
import { LOW_FUEL_THRESHOLD, RideCollectibles } from '../track/RideCollectibles';
import { canEnterWindcatcher, creditRideCoins, finishBridgeRace, finishFirstFridayRace, loadGarage, garageLevels, type GarageProgress } from '../storage/garageStorage';
import { vehiclePhysics, type VehicleId } from '../vehicles/vehicleCatalog';
import { TrackRenderer } from '../track/TrackBuilder';
import { TUTORIAL_TRACK } from '../track/tutorialTrackData';
import { TutorialController, type TutorialSnapshot } from '../tutorial/TutorialController';
import type { BridgeGoalResult } from '../story/bridgeGoals';
import { BRIDGE_JUMP, BRIDGE_TRACK } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { QANAT, WINDCATCHER_CUES, WINDCATCHER_TRACK, WINDCATCHER_VILLAGE_ENTRY, qualifiedForCityRace, windcatcherPrize } from '../story/windcatcherTrack';
import { WINDCATCHER_RIDE_LINES, type WindcatcherRideLine } from '../story/windcatcherDialogue';
import type { StoryboardCue } from '../story/storyboard';
import { FridayRival, fridayRunoffControls } from '../story/fridayRival';
import { FRIDAY_COMPLETE, FRIDAY_START_LINE } from '../story/dustyFridays';

export type GameMode = 'race' | 'tutorial' | 'story' | 'bridge' | 'windcatcher';
export type GamePhase =
  | 'start'
  | 'playing'
  | 'paused'
  | 'crashed'
  | 'finishing'
  | 'finished'
  | 'tutorial_failed'
  | 'tutorial_completed';

export interface HudSnapshot {
  mode: GameMode;
  vehicleId: VehicleId;
  phase: GamePhase;
  elapsedMs: number;
  bestTimeMs: number | null;
  isNewRecord: boolean;
  progressRatio: number;
  crashReason: CrashReason | null;
  activeHint: string | null;
  tutorialVisible: boolean;
  tutorialDone: boolean;
  tutorialState: TutorialSnapshot | null;
  hasPausedRaceProgress: boolean;
  muted: boolean;
  hapticsEnabled: boolean;
  speedKmh: number;
  distanceM: number;
  distanceToFinishM: number;
  coins: number;
  fuelRatio: number;
  coinPulse: number;
  fuelPulse: number;
  racePlace?: 1 | 2;
  storyReplay?: boolean;
  bridgeGoals?: readonly BridgeGoalResult[];
  routeDialogue?: StoryboardCue;
  windcatcherResult?: { entryKmh: number | null; cleanJump: boolean; prize: number };
}

export class GameEngine {
  private readonly input: InputManager;
  private activeTrack: TrackDefinition = DESERT_TRACK;
  private physics: PhysicsWorld;
  private readonly camera = new FollowCamera();
  private readonly audio = new DesertAudio();
  private readonly dust = new DustSystem(64);
  private readonly haptics: HapticController;
  private readonly tutorial = new TutorialController();

  private collectibles = new RideCollectibles(DESERT_TRACK);
  private readonly pickupEffects = new PickupFlightSystem();
  private pickupTargets: PickupTargets = {coin:{x:43,y:29},fuel:{x:43,y:72}};
  private coinPulse = 0;
  private fuelPulse = 0;
  private lastCoinAt = -10;
  private coinStreak = 0;
  private speedKmh = 0;
  private chassisX = this.activeTrack.startX;
  private artwork: GameArtwork | null = null;
  private bikeRig: BikeRig | null = null;
  private storyRival: { rider: FridayRival; rig: BikeRig; name: Text } | null = null;
  private storyReplay = false;
  private storyFinishPlace?: 1 | 2;
  private bridgeGoals?: BridgeGoalResult[];
  private bridgeCleanLanding = false;
  private windcatcherCueIndex = 0;
  private windcatcherRouteSpoken = false;
  private windcatcherEntryKmh: number | null = null;
  private windcatcherCleanJump = false;
  private windcatcherPrize = 0;
  private windcatcherSpeech?: { cue: WindcatcherRideLine; start: number };
  private landingHint?: { text: string; until: number };
  private storyRunoff: { pose: PhysicsSnapshot; seconds: number } | null = null;
  private renderedVehicle: VehicleId = loadGarage().selected;
  private renderedConfig = vehiclePhysics(this.renderedVehicle,garageLevels(loadGarage(),this.renderedVehicle));
  private trackRenderer: TrackRenderer | null = null;
  private readonly contactShadow = new ContactShadowSprite();

  private app: Application | null = null;
  private readonly cameraWorldLayer = new Container();

  private settings: GameSettings;
  private tutorialProgress: TutorialProgress;
  private mode: GameMode = 'race';
  private phase: GamePhase = 'start';
  private elapsedMs = 0;
  private animSec = 0;
  private timerStarted = false;
  private bestTimeMs: number | null = loadBestTimeMs();
  private isNewRecord = false;
  private crashReason: CrashReason | null = null;
  private progressRatio = 0;
  private muted: boolean;

  private lastTimestamp = 0;
  private rafId: number | null = null;
  private lastHudPushTime = 0;
  private destroyed = false;
  private needsStaticRedraw = false;

  private readonly onHudChange: (snapshot: HudSnapshot) => void;
  private readonly onSettingsSync?: (settings: GameSettings) => void;
  private readonly resizeObserver: ResizeObserver | null = null;
  private hostElement: HTMLElement | null = null;

  constructor(
    input: InputManager,
    onHudChange: (snapshot: HudSnapshot) => void,
    onSettingsSync?: (settings: GameSettings) => void,
    private readonly onGarageSync?: (progress: GarageProgress) => void
  ) {
    this.input = input;
    this.onHudChange = onHudChange;
    this.onSettingsSync = onSettingsSync;

    // Apply persisted audio/haptic settings immediately from frame 0
    this.settings = loadGameSettings();
    this.tutorialProgress = loadTutorialProgress();
    this.muted = !this.settings.soundEnabled;
    this.audio.setMuted(this.muted);
    this.haptics = new HapticController(this.settings.hapticsEnabled);

    this.physics = new PhysicsWorld(this.activeTrack, vehiclePhysics(this.renderedVehicle,garageLevels(loadGarage(),this.renderedVehicle)));
    this.bestTimeMs = loadBestTimeMs(this.renderedVehicle);

    this.input.setCallbacks({
      onPauseToggleRequested: () => {
        if (this.phase === 'playing') {
          this.pause();
        } else if (this.phase === 'paused') {
          this.resume();
        }
      },
      onRestartRequested: () => {
        if (this.mode === 'tutorial') {
          if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'tutorial_failed') {
            this.retryTutorialStep();
          }
          return;
        }
        if (
          this.phase === 'playing' ||
          this.phase === 'paused' ||
          this.phase === 'crashed' ||
          this.phase === 'finished'
        ) {
          this.restartRun();
        }
      },
      onFirstControl: () => {
        if (this.phase === 'playing' && !this.timerStarted) {
          this.timerStarted = true;
          this.audio.unlock();
        }
      },
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
    }
  }

  public async mount(container: HTMLElement, onArtworkProgress?: (ratio: number) => void, pickupHost?: HTMLElement | null): Promise<void> {
    this.hostElement = container;
    const app = new Application();
    await app.init({
      width: container.clientWidth || window.innerWidth,
      height: container.clientHeight || window.innerHeight,
      antialias: true,
      autoDensity: true,
      autoStart: false,
      resolution: worldRenderResolution(container.clientWidth, container.clientHeight, window.devicePixelRatio || 1),
      backgroundColor: 0xbde0f5,
    });

    const artwork = await loadGameArtwork(onArtworkProgress);

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    this.artwork = artwork;
    this.contactShadow.setTexture(artwork.groundContact);
    this.bikeRig = new BikeRig(artwork, this.renderedVehicle);
    this.mountTrackRenderer(this.activeTrack);

    container.innerHTML = '';
    container.appendChild(app.canvas);
    if (pickupHost) this.pickupEffects.mount(pickupHost);
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';

    this.resizeObserver?.observe(container);
    this.handleResize();

    this.camera.reset(this.activeTrack.startX, this.activeTrack.startY);
    const snap = this.physics.step(0, this.input.getState(), false);
    this.chassisX = snap.chassis.x;
    this.renderSnapshot(snap, this.input.getState(), 1 / 60);
    app.renderer.render(app.stage);
    this.pushHud(true);

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private mountTrackRenderer(track: TrackDefinition): void {
    if (!this.app || !this.artwork || !this.bikeRig) return;

    this.cameraWorldLayer.removeChildren();
    this.app.stage.removeChildren();
    this.trackRenderer?.dispose();
    this.trackRenderer?.backgroundContainer.destroy({ children: true });
    this.trackRenderer?.worldContainer.destroy({ children: true });

    this.trackRenderer = new TrackRenderer(track, this.artwork);
    this.collectibles = new RideCollectibles(track);
    this.trackRenderer.setPickups(this.collectibles.pickups);
    this.cameraWorldLayer.addChild(
      this.trackRenderer.worldContainer,
      this.contactShadow.graphic,
      this.dust.container,
      this.bikeRig.root
    );
    this.pickupEffects.clear();
    this.app.stage.addChild(this.trackRenderer.backgroundContainer, this.cameraWorldLayer);
  }

  public setPickupTargets(targets: PickupTargets): void { this.pickupTargets = targets; }

  private pickupArrived(kind: 'coin' | 'fuel'): void {
    if (kind === 'coin') this.coinPulse++; else this.fuelPulse++;
  }

  private switchActiveTrack(track: TrackDefinition): void {
    if (this.activeTrack === track) return;
    this.activeTrack = track;
    this.mountTrackRenderer(track);
    this.handleResize();
  }

  public handleResize(): void {
    if (!this.app || !this.hostElement) return;
    const width = this.hostElement.clientWidth || window.innerWidth;
    const height = this.hostElement.clientHeight || window.innerHeight;
    if (width > 0 && height > 0) {
      this.app.renderer.resize(width, height, worldRenderResolution(width, height, window.devicePixelRatio || 1));
      this.camera.setViewport(width, height);
      this.pickupEffects.resize(width, height);
      // ResizeObserver may fire during initial scene setup. Render on the owned
      // frame loop after the camera and full scene are ready, rather than here.
      this.needsStaticRedraw = true;
    }
  }

  public startGame(): void {
    if (!this.app) return;
    if (!isTutorialFinishedOrSkipped(this.tutorialProgress)) {
      this.startTutorial();
      return;
    }
    this.startMainRace();
  }

  public isAtStartMenu(): boolean { return this.phase === 'start'; }

  public selectMenuVehicle(id: VehicleId): void {
    if (this.phase !== 'start' || !loadGarage().owned.includes(id)) return;
    this.resetInternal('start');
  }

  private configureRunVehicle(): void {
    const id = this.mode === 'race' ? loadGarage().selected : 'motorcycle';
    if (id !== this.renderedVehicle) {
      this.renderedVehicle = id;
      if (this.bikeRig && this.artwork) {
        this.bikeRig.root.removeFromParent();
        this.bikeRig.root.destroy({ children: true });
        this.bikeRig = new BikeRig(this.artwork, id);
        this.cameraWorldLayer.addChild(this.bikeRig.root);
      }
    }
    const levels=this.mode === "tutorial" ? undefined : garageLevels(loadGarage(),id);
    this.renderedConfig = vehiclePhysics(id,levels);
    this.collectibles.setFuelCapacity(levels ? fuelCapacityMultiplier(levels) : 1);
    this.physics = new PhysicsWorld(this.activeTrack, this.renderedConfig);
    this.bestTimeMs = loadBestTimeMs(id, this.recordRoute());
  }

  private recordRoute() {
    if (this.mode === 'windcatcher') return 'windcatcher-bend';
    return this.mode === 'bridge' ? 'wooden-bridge' : 'desert';
  }

  public isWindcatcherFinished(): boolean {
    return this.mode === 'windcatcher' && this.phase === 'finished';
  }

  public startWindcatcherRace(): boolean {
    if (!this.app || this.phase !== 'start' || !canEnterWindcatcher(loadGarage())) return false;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'windcatcher';
    this.switchActiveTrack(WINDCATCHER_TRACK);
    this.resetInternal('playing');
    return true;
  }

  public startMainRace(): void {
    if (!this.app) return;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'race';
    this.switchActiveTrack(DESERT_TRACK);
    this.resetInternal('playing');
  }

  public startFridayRace(replay = false): boolean {
    const requiredScene = replay ? FRIDAY_COMPLETE : FRIDAY_START_LINE;
    if (!this.app || loadGarage().friday?.scene !== requiredScene) return false;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'story';
    this.storyReplay = replay;
    this.switchActiveTrack(FRIDAY_TRACK);
    this.resetInternal('playing');
    return true;
  }

  public startBridgeRace(): boolean {
    if (!this.app || this.phase !== 'start' || loadGarage().friday?.scene !== FRIDAY_COMPLETE) return false;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'bridge';
    this.switchActiveTrack(BRIDGE_TRACK);
    this.resetInternal('playing');
    return true;
  }

  public startTutorial(): void {
    if (!this.app) return;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'tutorial';
    this.switchActiveTrack(TUTORIAL_TRACK);
    this.tutorial.resetAll(0);
    this.resetInternal('playing');
  }

  public retryTutorialStep(): void {
    if (!this.app || this.mode !== 'tutorial') return;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    const spawn = this.tutorial.retryCurrentStep();
    this.resetInternal('playing', spawn, true);
  }

  public skipTutorial(startRaceImmediately = true): void {
    this.haptics.tapButton('ui');
    this.tutorialProgress = saveTutorialProgress({ skipped: true });
    if (startRaceImmediately) {
      this.startMainRace();
    } else {
      this.mode = 'race';
      this.switchActiveTrack(DESERT_TRACK);
      this.resetInternal('start');
    }
  }

  public exitToStartMenu(): void {
    this.haptics.tapButton('ui');
    this.mode = 'race';
    this.switchActiveTrack(DESERT_TRACK);
    this.resetInternal('start');
  }

  public restartRun(): void {
    if (this.phase === 'finishing') return;
    if (this.mode === 'story' && this.phase === 'finished' && !this.storyReplay) return;
    if (this.mode === 'tutorial') {
      this.retryTutorialStep();
      return;
    }
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.resetInternal('playing', undefined, true);
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.input.setLocked(true);
    this.input.clearAll();
    this.audio.pause();
    this.haptics.stopAll();
    this.pushHud(true);
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.input.setLocked(false);
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  public applySettings(nextSettings: GameSettings, options?: { silent?: boolean }): void {
    this.settings = saveGameSettings(nextSettings);
    const nextMuted = !this.settings.soundEnabled;
    if (nextMuted !== this.muted) {
      this.muted = nextMuted;
      this.audio.setMuted(this.muted);
      if (!this.muted && this.phase === 'playing') {
        this.audio.unlock();
      }
    }
    if (this.haptics.isEnabled() !== this.settings.hapticsEnabled) {
      if (options?.silent) {
        this.haptics.setEnabledSilent(this.settings.hapticsEnabled);
      } else {
        this.haptics.setEnabled(this.settings.hapticsEnabled);
      }
    }
    this.onSettingsSync?.(this.settings);
    this.pushHud(true);
  }

  public toggleMute(): void {
    const nextSound = this.muted;
    this.haptics.tapButton('ui');
    this.applySettings(
      {
        ...this.settings,
        soundEnabled: nextSound,
      },
      { silent: true }
    );
    if (nextSound) this.playMenuClick();
  }

  public toggleHaptics(): void {
    const nextHaptics = !this.haptics.isEnabled();
    this.applySettings({
      ...this.settings,
      hapticsEnabled: nextHaptics,
    });
  }

  public tapControlHaptic(kind: HapticButtonKind): void {
    this.haptics.tapButton(kind);
  }

  public playMenuClick(): void {
    if (this.phase === 'finished' || this.phase === 'crashed') this.audio.pause();
    this.audio.playMenuClick();
  }

  public playGarageUpgrade(): void {
    this.audio.playGarageUpgrade();
  }

  public pauseForPortraitOrBackground(): void {
    this.haptics.stopAll();
    if (this.phase === 'playing') {
      this.pause();
    } else {
      this.input.clearAll();
    }
    this.audio.pause(true);
  }

  private resetInternal(
    nextPhase: GamePhase,
    spawnOverride?: { startX?: number; startVx?: number },
    retry = false
  ): void {
    this.clearStoryRival();
    this.storyFinishPlace = undefined;
    this.bridgeGoals = undefined;
    this.bridgeCleanLanding = false;
    this.windcatcherCueIndex = 0;
    this.windcatcherRouteSpoken = false;
    this.windcatcherEntryKmh = null;
    this.windcatcherCleanJump = false;
    this.windcatcherPrize = 0;
    this.windcatcherSpeech = undefined;
    this.landingHint = undefined;
    this.storyRunoff = null;
    this.configureRunVehicle();
    if ((this.mode === 'story' || this.mode === 'bridge' || this.mode === 'windcatcher') && this.artwork && this.bikeRig) {
      const rig = new BikeRig(this.artwork, 'sport', 'raha');
      const name = new Text({
        text: 'رها',
        style: { fontFamily: 'Ray, sans-serif', fontSize: 10, fontWeight: '700', fill: 0xffffff,
          stroke: { color: 0x20233a, width: 3, join: 'round' } },
      });
      name.anchor.set(.5, 1);
      rig.root.alpha = .88;
      rig.root.addChild(name);
      this.cameraWorldLayer.addChildAt(rig.root, this.cameraWorldLayer.getChildIndex(this.bikeRig.root));
      this.storyRival = { rider: new FridayRival(this.activeTrack), rig, name };
    }
    if (spawnOverride) this.physics.reset(spawnOverride);
    this.collectibles.reset();
    this.pickupEffects.clear();
    this.coinPulse = this.fuelPulse = this.coinStreak = 0;
    this.lastCoinAt = -10;
    this.speedKmh = 0;
    this.trackRenderer?.syncPickups(this.collectibles.pickups);
    this.bikeRig?.reset();
    this.contactShadow.reset();
    this.dust.reset();
    this.audio.resetEngineState();
    if (nextPhase === 'playing') {
      this.audio.startRide(this.renderedVehicle === 'motorcycle' || this.renderedVehicle === 'sport', retry, this.mode === 'windcatcher');
    } else {
      this.audio.pause();
    }
    this.haptics.resetRunState();
    this.input.clearAll();
    this.input.setLocked(nextPhase !== 'playing');

    this.phase = nextPhase;
    this.elapsedMs = 0;
    this.timerStarted = false;
    this.isNewRecord = false;
    this.crashReason = null;
    this.progressRatio = 0;

    const camStartX = spawnOverride?.startX ?? this.activeTrack.startX;
    const camStartY =
      spawnOverride?.startX !== undefined
        ? sampleTrackSlopeRad(this.activeTrack, camStartX) * 0 + this.activeTrack.startY
        : this.activeTrack.startY;
    this.camera.reset(camStartX, camStartY);

    const snap = this.physics.step(0, this.input.getState(), false);
    this.chassisX = snap.chassis.x;
    this.camera.reset(snap.chassis.x, snap.chassis.y);
    this.renderSnapshot(snap, this.input.getState(), 1 / 60);
    this.app?.renderer.render(this.app.stage);
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  private readonly loop = (now: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.max(0, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const clampedDt = Math.min(rawDt, PHYSICS_CONFIG.world.maxFrameDt);
    if (this.phase === 'finishing' && this.storyRunoff) {
      this.advanceStoryRunoff(clampedDt, this.storyRunoff);
      return;
    }
    // One owned render loop. Menus/paused runs need no physics, audio automation or GPU redraw.
    if(this.phase!=='playing') {
      this.pickupEffects.setVisible(false);
      if(this.needsStaticRedraw && this.app) {
        this.renderSnapshot(this.physics.step(0,this.input.getState(),false),this.input.getState(),0);
        this.app.renderer.render(this.app.stage);
        this.needsStaticRedraw=false;
      }
      return;
    }

    const isRace = this.mode !== 'tutorial';
    const rawControls = this.input.getState();
    const controls = isRace && this.collectibles.fuel <= 0 ? { ...rawControls, throttle: false } : rawControls;

    if (this.phase === 'playing') {
      this.animSec += clampedDt;
      if (isRace && this.timerStarted) {
        this.elapsedMs += clampedDt * 1000;
      }

      const snap = this.physics.step(clampedDt, controls, true);
      const rival = this.storyRival?.rider;
      const rivalAlreadyFinished = rival?.pose.finished;
      rival?.step(clampedDt, this.timerStarted);
      this.progressRatio = snap.progressRatio;
      this.speedKmh = Math.hypot(snap.chassisVelX, snap.chassisVelY) * 3.6;
      if (this.mode === 'windcatcher' && this.windcatcherEntryKmh === null &&
        this.chassisX < WINDCATCHER_VILLAGE_ENTRY.x && snap.chassis.x >= WINDCATCHER_VILLAGE_ENTRY.x) {
        this.windcatcherEntryKmh = Math.max(0, snap.chassisVelX) * 3.6;
        this.landingHint = {
          text: this.windcatcherEntryKmh <= WINDCATCHER_VILLAGE_ENTRY.limitKmh ? 'ورود کنترل‌شده به آبادی' : 'ورود به آبادی با سرعت بالا',
          until: this.animSec + 2.2,
        };
      }
      this.chassisX = snap.chassis.x;
      const collected = this.collectibles.update(clampedDt, snap.chassis.x, snap.chassis.y, resolveEffectiveControls(controls).throttleActive, isRace && this.timerStarted);
      if (isRace) {
        this.updateRaceAmbience(snap, this.timerStarted && this.collectibles.fuel < LOW_FUEL_THRESHOLD);
      }
      const earnedCoins = isRace ? collected.filter(pickup => pickup.kind === 'coin').length : 0;
      if (earnedCoins) {
        const progress = creditRideCoins(earnedCoins);
        this.onGarageSync?.(progress);
      }
      collected.forEach((pickup, index) => {
        const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
        const start = this.cameraWorldLayer.toGlobal({x:pickup.x*ppm,y:-pickup.y*ppm});
        const size = (pickup.kind === 'coin' ? 28 : 38) * this.cameraWorldLayer.scale.x;
        if (!this.artwork || !this.pickupEffects.add(pickup, start, size, this.artwork)) this.pickupArrived(pickup.kind);
        if (pickup.kind === 'coin') {
          this.coinStreak = this.animSec - this.lastCoinAt < .8 ? (this.coinStreak + 1) % 6 : 0;
          this.lastCoinAt = this.animSec;
        }
        this.audio.playPickup(pickup.kind, this.coinStreak, index * .025);
      });
      const arrived = this.pickupEffects.update(clampedDt, this.pickupTargets);
      if (arrived.length) {
        arrived.forEach(pickup => this.pickupArrived(pickup.kind));
        this.pushHud(true);
        this.lastHudPushTime = now;
      }

      const rWheel = this.renderedConfig.wheels.radius;
      const rearSlope = snap.rearGrounded ? sampleTrackSlopeRad(this.activeTrack, snap.rearWheel.x) : 0;
      const frontSlope = snap.frontGrounded ? sampleTrackSlopeRad(this.activeTrack, snap.frontWheel.x) : 0;
      const rearContactX = snap.rearWheel.x + Math.sin(rearSlope) * rWheel;
      const rearContactY = snap.rearWheel.y - Math.cos(rearSlope) * rWheel;
      const frontContactX = snap.frontWheel.x + Math.sin(frontSlope) * rWheel;
      const frontContactY = snap.frontWheel.y - Math.cos(frontSlope) * rWheel;
      const rearSurface = snap.rearGrounded ? roadSurfaceAt(this.activeTrack, rearContactX) : undefined;
      const frontSurface = snap.frontGrounded ? roadSurfaceAt(this.activeTrack, frontContactX) : undefined;
      const rearOnSand = rearSurface === 'sand' || rearSurface === 'dirt';
      const frontOnSand = frontSurface === 'sand' || frontSurface === 'dirt';
      const looseSand = rearSurface === 'sand' || frontSurface === 'sand';

      if (this.mode === 'windcatcher' && this.timerStarted) this.updateWindcatcherDialogue(snap);
      const landing = snap.motorcycleLanding;
      if (landing && this.mode !== 'tutorial') {
        const challenge = this.mode === 'bridge' &&
          landing.x >= BRIDGE_JUMP.landingStartX && landing.x <= BRIDGE_JUMP.landingEndX;
        if (challenge && landing.quality === 'clean') this.bridgeCleanLanding = true;
        if (this.mode === 'windcatcher' && landing.quality === 'clean' &&
          landing.x >= QANAT.landingStartX && landing.x <= QANAT.landingEndX) this.windcatcherCleanJump = true;
        if (challenge || snap.justLandedStrength >= 3.5) {
          this.landingHint = {
            text: landing.quality === 'clean' ? 'فرود تمیز!' : 'فرود سنگین',
            until: this.animSec + 1.3,
          };
        }
      }

      if (snap.justLandedStrength > 0) {
        this.camera.triggerLandingFeedback(snap.justLandedStrength);
        this.audio.playLandingThud(snap.justLandedStrength);
        this.haptics.onLanding(snap.justLandedStrength);
        this.dust.emitLandingSplash(
          rearContactX,
          rearContactY,
          frontContactX,
          frontContactY,
          snap.chassisVelX,
          snap.justLandedStrength,
          rearOnSand,
          frontOnSand
        );
      }

      if (snap.justHitObstacleStrength > 0) {
        this.haptics.onObstacleHit(snap.justHitObstacleStrength);
        this.audio.playObstacleCollision(snap.justHitObstacleStrength, snap.justHitObstacleKind);
      }
      for (const hit of snap.brokenProps) this.dust.emitObstacleBreak(hit);

      const { throttleActive, brakeActive, leanDir } = resolveEffectiveControls(controls);
      const carvingOnSand = ((rearOnSand || frontOnSand) && leanDir !== 0)
        || (rearOnSand && throttleActive && snap.rearSlipMps > .22);

      this.dust.maybeEmitRollingDust({
        dt: clampedDt,
        rearOnSand,
        frontOnSand,
        rearSlipMps: snap.rearSlipMps,
        looseSand,
        rearX: rearContactX,
        rearY: rearContactY,
        frontX: frontContactX,
        frontY: frontContactY,
        speedX: snap.chassisVelX,
        throttle: throttleActive,
        brake: brakeActive,
        leanInput: leanDir,
      });
      this.dust.update(clampedDt);
      const audioFeedback = this.audio.updateEngine(
        throttleActive,
        brakeActive,
        snap.chassisVelX,
        true,
        clampedDt,
        snap.rearGrounded,
        snap.frontGrounded,
        snap.chassisVelY,
        carvingOnSand,
        {
          onSand: rearOnSand || frontOnSand,
          looseSand,
          onWood: rearSurface === 'wood' || frontSurface === 'wood',
          rearSlip: snap.rearSlipMps,
          tilted: this.speedKmh > 8 && !snap.crashedReason && Math.cos(snap.chassis.angle) < .5,
        }
      );
      if (audioFeedback.justShiftedUp) {
        this.haptics.onUpshift(audioFeedback.gear);
        const tailX = snap.chassis.x - Math.cos(snap.chassis.angle) * 0.68;
        const tailY = snap.chassis.y - Math.sin(snap.chassis.angle) * 0.68 + 0.25;
        this.dust.emitExhaustPuff(tailX, tailY, snap.chassisVelX);
      }

      this.haptics.updateRideFeedback({
        nowMs: now,
        throttle: throttleActive,
        brake: brakeActive,
        speedX: snap.chassisVelX,
        rpm: audioFeedback.rpm,
        grounded: snap.rearGrounded || snap.frontGrounded,
        compressionMax: Math.max(snap.suspensionCompressionRear, snap.suspensionCompressionFront),
      });

      if (this.mode === 'tutorial') {
        const tutState = this.tutorial.update(clampedDt, controls, snap);
        if (tutState.status === 'step_failed') {
          this.phase = 'tutorial_failed';
          this.input.setLocked(true);
          this.input.clearAll();
          this.audio.updateEngine(false, false, 0, false, clampedDt);
          if (snap.crashedReason) {
            this.audio.playCrashCollision(snap.crashedReason);
            this.haptics.onCrash();
          }
          this.haptics.stopAll();
          this.pushHud(true);
        } else if (tutState.status === 'completed') {
          this.phase = 'tutorial_completed';
          this.tutorialProgress = saveTutorialProgress({ completed: true });
          this.input.setLocked(true);
          this.input.clearAll();
          this.audio.updateEngine(false, false, 0, false, clampedDt);
          this.audio.playFinishChime();
          this.haptics.stopAll();
          this.haptics.onFinish();
          this.pushHud(true);
        } else if (now - this.lastHudPushTime > 50) {
          this.pushHud(false);
          this.lastHudPushTime = now;
        }
      } else if (snap.crashedReason) {
        this.phase = 'crashed';
        this.crashReason = snap.crashedReason;
        this.input.setLocked(true);
        this.input.clearAll();
        this.audio.updateEngine(false, false, 0, false, clampedDt);
        this.audio.stopRaceAmbience();
        this.audio.playCrashCollision(snap.crashedReason);
        this.haptics.stopAll();
        this.haptics.onCrash();
        this.pushHud(true);
      } else if (snap.finished) {
        this.progressRatio = 1;
        this.input.setLocked(true);
        this.input.clearAll();
        this.haptics.stopAll();
        this.haptics.onFinish();
        if (this.mode === 'story' || this.mode === 'bridge' || this.mode === 'windcatcher') {
          this.phase = 'finishing';
          this.storyRunoff = { pose: snap, seconds: 0 };
          this.camera.lockAtFinish(this.activeTrack.finishX);
          const aheadAtFinish = rival?.pose.finished && rival.pose.chassis.x > snap.chassis.x;
          const place = rivalAlreadyFinished || aheadAtFinish ? 2 : 1;
          this.storyFinishPlace = place;
          if (this.mode === 'windcatcher') {
            const qualified = qualifiedForCityRace(this.elapsedMs, this.windcatcherEntryKmh);
            this.windcatcherPrize = windcatcherPrize(qualified, this.windcatcherCleanJump);
            const progress = creditRideCoins(this.windcatcherPrize);
            this.onGarageSync?.(progress);
            this.audio.playFinishChime(qualified, false);
          } else {
            this.audio.playFinishChime(place === 1);
          }
          if (this.mode === 'bridge') {
            const result = finishBridgeRace(place, this.elapsedMs, this.bridgeCleanLanding);
            this.bridgeGoals = result.goals;
            this.onGarageSync?.(result.progress);
          } else if (this.mode === 'story' && !this.storyReplay) {
            this.onGarageSync?.(finishFirstFridayRace(place));
          }
        } else {
          this.phase = 'finished';
          this.audio.updateEngine(false, false, 0, false, clampedDt);
          this.audio.stopRaceAmbience();
          this.audio.playFinishChime();
        }
        if (this.mode !== 'story') {
          const result = saveBestTimeIfFaster(this.elapsedMs, this.renderedVehicle,
            this.recordRoute());
          this.bestTimeMs = result.bestTimeMs;
          this.isNewRecord = result.isNewRecord;
        }
        this.pushHud(true);
      } else if (now - this.lastHudPushTime > 50) {
        this.pushHud(false);
        this.lastHudPushTime = now;
      }

      this.renderSnapshot(snap, controls, clampedDt);
    }
    this.app?.renderer.render(this.app.stage);
    this.needsStaticRedraw=false;
    this.pickupEffects.setVisible(this.phase === 'playing');
  };

  private updateWindcatcherDialogue(snap: PhysicsSnapshot): void {
    const play = (cue: WindcatcherRideLine) => {
      this.windcatcherSpeech = { cue, start: this.animSec };
      this.audio.playWindcatcherLine(cue);
    };
    const x = snap.chassis.x;
    const next = WINDCATCHER_CUES[this.windcatcherCueIndex];
    if (next && x >= next[0]) {
      this.windcatcherCueIndex++;
      play(next[1]);
    }
    if (this.windcatcherRouteSpoken) return;
    if (x >= QANAT.floorStartX && x <= QANAT.floorEndX && (snap.rearGrounded || snap.frontGrounded)) {
      this.windcatcherRouteSpoken = true;
      play('windLow');
    } else if (snap.motorcycleLanding?.quality === 'clean' &&
      x >= QANAT.landingStartX && x <= QANAT.landingEndX) {
      this.windcatcherRouteSpoken = true;
      play('windClean');
    }
  }

  private currentWindcatcherDialogue(): StoryboardCue | undefined {
    if (!this.windcatcherSpeech || this.phase !== 'playing') return;
    const { cue, start } = this.windcatcherSpeech;
    const time = this.animSec - start;
    return WINDCATCHER_RIDE_LINES[cue].dialogue.find(line => time >= line.start && time <= line.end);
  }

  private updateRaceAmbience(pose: PhysicsSnapshot, lowFuel: boolean): void {
    const x = pose.chassis.x;
    this.audio.updateRaceAmbience({
      lowFuel,
      crowdIntensity: this.trackRenderer?.crowdIntensityAt(x) ?? 0,
      windExposure: this.trackRenderer?.windExposureAt(x) ?? 1,
      speedMps: pose.chassisVelX,
      elevation: pose.chassis.y,
    });
  }

  private advanceStoryRunoff(dt: number, runoff: NonNullable<GameEngine['storyRunoff']>): void {
    const rival = this.storyRival?.rider;
    runoff.seconds += dt;
    this.animSec += dt;
    if (runoff.pose.chassis.x < this.activeTrack.maxX - 2) {
      runoff.pose = this.physics.step(dt, fridayRunoffControls, true, true);
    }
    rival?.step(dt, true);
    const pose = runoff.pose;
    this.updateRaceAmbience(pose, false);
    this.dust.update(dt);
    const camera = this.renderSnapshot(pose, fridayRunoffControls, dt);
    this.app?.renderer.render(this.app.stage);
    this.needsStaticRedraw = false;

    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const screenEdge = camera
      ? camera.worldX + camera.viewportWidth / (2 * camera.scale * ppm)
      : this.activeTrack.finishX;
    // The rear wheel and rear mudguard both clear the frame before the recap.
    const offscreen = (rider: PhysicsSnapshot) => Math.min(rider.rearWheel.x, rider.chassis.x) > screenEdge + 1.1;
    const playerLeft = offscreen(pose);
    this.audio.updateEngine(true, false, pose.chassisVelX, !playerLeft, dt, pose.rearGrounded, pose.frontGrounded, pose.chassisVelY);
    const rivalLeft = !rival || rival.pose.crashedReason !== null || offscreen(rival.pose);
    if ((playerLeft && rivalLeft && runoff.seconds >= .8) || runoff.seconds >= 12) {
      this.phase = 'finished';
      this.storyRunoff = null;
      this.audio.stopRaceAmbience();
      this.audio.updateEngine(false, false, 0, false, dt);
      this.pushHud(true);
    }
  }

  private renderSnapshot(snap: PhysicsSnapshot, controls: ControlState, dt: number) {
    if (!this.bikeRig || !this.trackRenderer) return;
    const { throttleActive, brakeActive, leanDir } = resolveEffectiveControls(controls);

    this.bikeRig.sync(snap, leanDir, dt, {
      throttle: throttleActive,
      brake: brakeActive,
    });
    this.contactShadow.update(this.activeTrack, snap, this.renderedConfig.wheels.radius, dt);

    const cam = this.camera.update(
      snap.chassis.x,
      snap.chassis.y,
      snap.chassisVelX,
      dt,
      snap.chassisVelY,
      snap.rearGrounded || snap.frontGrounded,
      this.mode === 'story' || this.mode === 'bridge' || this.mode === 'windcatcher' ? this.activeTrack.finishX : Infinity
    );
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const rival = this.storyRival;
    if (rival) {
      const { rider, rig, name } = rival;
      const { throttle, brake } = rider.controls;
      rig.sync(rider.pose, 0, dt, { throttle, brake });
      name.position.set(rider.pose.chassis.x * ppm, -rider.pose.chassis.y * ppm - 57);
    }

    this.cameraWorldLayer.scale.set(cam.scale);
    this.cameraWorldLayer.position.set(
      cam.viewportWidth * 0.5 - cam.worldX * ppm * cam.scale,
      cam.viewportHeight * 0.50 + cam.worldY * ppm * cam.scale
    );

    this.trackRenderer.syncObstacles(snap.dynamicProps, this.animSec);
    this.trackRenderer.updateParallax(cam, this.animSec);
    return cam;
  }

  private resolveHint(chassisX: number): string | null {
    if (this.collectibles.fuel <= 0) return 'بنزین تمام شد؛ به قوطی بعدی برس یا دوباره شروع کن';
    if (this.landingHint && this.animSec < this.landingHint.until) return this.landingHint.text;
    for (const hint of this.activeTrack.hints) {
      if (chassisX >= hint.startX && chassisX <= hint.endX) {
        return hint.labelFa;
      }
    }
    return null;
  }

  private pushHud(force: boolean): void {
    if (!force && this.phase !== 'playing') return;
    // Finish/crash transitions settle pending display credits instead of losing them.
    if (this.phase !== 'playing' && this.phase !== 'paused') {
      this.pickupEffects.queue.flights.forEach(flight => this.pickupArrived(flight.pickup.kind));
      this.pickupEffects.clear();
    }
    const tutorialState = this.mode === 'tutorial' ? this.tutorial.getSnapshot() : null;
    const hint =
      this.phase === 'playing'
        ? this.mode === 'tutorial'
          ? tutorialState?.instructionFa ?? null
          : this.resolveHint(this.chassisX)
        : null;

    this.onHudChange({
      mode: this.mode,
      vehicleId: this.renderedVehicle,
      phase: this.phase,
      elapsedMs: this.elapsedMs,
      bestTimeMs: this.bestTimeMs,
      isNewRecord: this.isNewRecord,
      progressRatio: this.progressRatio,
      crashReason: this.crashReason,
      activeHint: hint,
      tutorialVisible: this.mode !== 'tutorial' && this.phase === 'playing' && !this.timerStarted,
      tutorialDone: isTutorialFinishedOrSkipped(this.tutorialProgress),
      tutorialState,
      hasPausedRaceProgress:
        this.mode !== 'tutorial' &&
        this.phase === 'paused' &&
        (this.elapsedMs > 0 || this.progressRatio > 0.01),
      muted: this.muted,
      hapticsEnabled: this.haptics.isEnabled(),
      speedKmh: this.speedKmh,
      distanceM: Math.max(0, this.chassisX - this.activeTrack.startX),
      distanceToFinishM: this.phase === 'finished' || this.phase === 'finishing'
        ? 0 : Math.max(0, this.activeTrack.finishX - this.chassisX),
      coins: this.collectibles.coins - this.pickupEffects.queue.pending('coin'),
      fuelRatio: this.activeTrack.fuelRangeM
        ? this.collectibles.fuel
        : Math.max(0, this.collectibles.fuel - this.pickupEffects.queue.pending('fuel')),
      coinPulse: this.coinPulse, fuelPulse: this.fuelPulse,
      storyReplay: this.mode === 'story' && this.storyReplay,
      bridgeGoals: this.bridgeGoals,
      routeDialogue: this.currentWindcatcherDialogue(),
      windcatcherResult: this.mode === 'windcatcher' && this.phase === 'finished' ? {
        entryKmh: this.windcatcherEntryKmh, cleanJump: this.windcatcherCleanJump, prize: this.windcatcherPrize,
      } : undefined,
      racePlace: this.mode === 'windcatcher' ? undefined : this.storyFinishPlace ?? (this.storyRival
        ? (this.storyRival.rider.pose.finished || this.storyRival.rider.pose.chassis.x > this.chassisX ? 2 : 1)
        : undefined),
    });
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.audio.destroy();
    this.pickupEffects.destroy();
    this.haptics.stopAll();
    this.clearStoryRival();
    if (this.app) {
      this.trackRenderer?.dispose();
      this.app.destroy(true);
      this.app = null;
    }
  }

  private clearStoryRival(): void {
    this.storyRival?.rig.root.destroy({ children: true });
    this.storyRival = null;
  }
}
