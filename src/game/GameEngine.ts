import { TrialRider } from '../bike/TrialRider';
import { GhostRecorder, loadTrace } from './TrialGhost';
import { JumpMemory, type JumpPractice, type PracticeHud } from './JumpPractice';
import { RidingSkills, type SkillAward, type SkillHud } from './RidingSkills';
import { loadBook, logActivity, toggleGhost } from './FridayChallenges';
import { cheerStrength, roadCue, type RoadCue } from './RoadChoice';
import { TIME_TRIAL_TRACK, TimeTrial, type TrialState } from './TimeTrial';
import { RaceSplits, airGuide, racePlace, type AirGuide, type RaceSplit } from './RaceTelemetry';
import { fuelCapacityMultiplier } from "../vehicles/vehicleUpgrades";
import { Application, Container, Text, Texture } from 'pixi.js';
import { loadGameArtwork, type GameArtwork } from '../artwork/GameArtwork';
import { BikeRig } from '../bike/BikeRig';
import { FollowCamera } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { worldRenderResolution } from '../config/renderBudget';
import { createSoilTexture } from '../effects/TireWake';
import { createDustPuffTexture, DesertAudio, DustSystem } from '../effects/DustAndAudio';
import { isLooseSurface, landingFeedback, projectTirePatch, sampleRideWind, type RideWind, type TirePatch } from '../effects/RideFeedback';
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
import { ContactShadowSprite } from '../track/contactShadow';
import { DESERT_TRACK, roadSurfaceAt, sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { LOW_FUEL_THRESHOLD, RideCollectibles } from '../track/RideCollectibles';
import { campaignStageStatus, claimCaravanSun, creditRideCoins, finishBridgeRace, finishFirstFridayRace, finishWindcatcherRace, loadGarage, garageLevels, type GarageProgress } from '../storage/garageStorage';
import { vehiclePhysics, type VehicleId } from '../vehicles/vehicleCatalog';
import { TrackRenderer } from '../track/TrackBuilder';
import { TUTORIAL_TRACK } from '../track/tutorialTrackData';
import { TutorialController, type TutorialSnapshot } from '../tutorial/TutorialController';
import type { BridgeGoalResult } from '../story/bridgeGoals';
import { BRIDGE_JUMP, BRIDGE_TRACK, CARAVAN } from '../story/bridgeTrack';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { QANAT, WINDCATCHER_CUES, WINDCATCHER_TRACK, WINDCATCHER_VILLAGE_ENTRY, qualifiedForCityRace, windcatcherPrize } from '../story/windcatcherTrack';
import { WINDCATCHER_RIDE_LINES, type WindcatcherRideLine } from '../story/windcatcherDialogue';
import type { StoryboardCue } from '../story/storyboard';
import { FridayRival, fridayRunoffControls } from '../story/fridayRival';
import { FRIDAY_COMPLETE, FRIDAY_START_LINE } from '../story/dustyFridays';

export type GameMode = 'race' | 'timed' | 'tutorial' | 'story' | 'bridge' | 'windcatcher';
export type GamePhase =
  | 'start'
  | 'playing'
  | 'paused'
  | 'crashed'
  | 'timeout'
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
  previousBestTimeMs?: number | null;
  isNewRecord: boolean;
  progressRatio: number;
  crashReason: CrashReason | null;
  activeHint: string | null;
  roadCue?: RoadCue;
  skills?: SkillHud;
  canPractice?: boolean;
  practice?: PracticeHud;
  ghost?: { enabled: boolean; time?: number; gap?: number; saved: boolean };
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
  gapM?: number;
  split?: RaceSplit;
  trial?: TrialState;
  lastLapDeltaMs?: number;
  airGuide?: AirGuide;
  jumpView?: boolean;
  villageGate?: { distanceM: number; speedKmh: number; crossed: boolean };
  storyReplay?: boolean;
  bridgeGoals?: readonly BridgeGoalResult[];
  routeDialogue?: StoryboardCue;
  windcatcherResult?: { entryKmh: number | null; cleanJump: boolean; prize: number };
}

const RIVAL_WHEEL_RADIUS = vehiclePhysics('sport').wheels.radius;

export class GameEngine {
  private readonly input: InputManager;
  private activeTrack: TrackDefinition = DESERT_TRACK;
  private physics: PhysicsWorld;
  private readonly camera = new FollowCamera();
  private readonly audio = new DesertAudio();
  private readonly dust = new DustSystem(156);
  private readonly rivalDust = new DustSystem(48, false);
  private dustTexture: Texture | null = null;
  private soilTexture: Texture | null = null;
  private reducedMotion = false;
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
  private skills?: RidingSkills;
  private readonly skillAwards: SkillAward[] = [];
  private memory?: JumpMemory;
  private practice?: { session: JumpPractice; phase: GamePhase; clock: number; camera: FollowCamera };
  private shadowRider?: TrialRider;
  private recorder?: GhostRecorder;
  private ghostEnabled = true;
  private ghostSaved = false;
  private trial?: TimeTrial;
  private trialState?: TrialState;
  private splits?: RaceSplits;
  private lastLapDeltaMs?: number;
  private guide?: AirGuide;
  private gateSpeed = 0;
  private storyReplay = false;
  private storyFinishPlace?: 1 | 2;
  private bridgeGoals?: BridgeGoalResult[];
  private bridgeCleanLanding = false;
  private sunClaimed = false;
  private sunAward = 0;
  private sunNoticeUntil = 0;
  private crossedFloor = false;
  private cleanLandingX = -Infinity;
  private windcatcherCueIndex = 0;
  private windcatcherRouteSpoken = false;
  private windcatcherEntryKmh: number | null = null;
  private windcatcherCleanJump = false;
  private windcatcherPrize = 0;
  private windcatcherSpeech?: { cue: WindcatcherRideLine; start: number };
  private landingHint?: { text: string; until: number };
  private crashAftermath: { pose: PhysicsSnapshot; remaining: number } | null = null;
  private storyRunoff: { pose: PhysicsSnapshot; seconds: number } | null = null;
  private renderedVehicle: VehicleId = loadGarage().selected;
  private renderedConfig = vehiclePhysics(this.renderedVehicle,garageLevels(loadGarage(),this.renderedVehicle));
  private trackRenderer: TrackRenderer | null = null;
  private readonly contactShadow = new ContactShadowSprite();
  private readonly rivalShadow = new ContactShadowSprite();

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
  private previousBestTimeMs: number | null = null;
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
          this.phase === 'timeout' ||
          this.phase === 'finished'
        ) {
          this.restartRun();
        }
      },
      onFirstControl: () => {
        if (this.practice) { this.audio.unlock(); return; }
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
      resolution: worldRenderResolution(container.clientWidth, container.clientHeight, window.devicePixelRatio || 1, this.settings.graphicsQuality),
      backgroundColor: 0xbde0f5,
    });

    const [artwork] = await Promise.all([
      loadGameArtwork(onArtworkProgress),
      Promise.all([document.fonts.load('900 24px Ray', 'رها پایان'),
        document.fonts.load('800 16px Ray', 'رها پایان')]).catch(() => {}),
    ]);

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    this.artwork = artwork;
    this.contactShadow.setTexture(artwork.groundContact);
    this.rivalShadow.setTexture(artwork.groundContact);
    this.contactShadow.setRider(artwork, this.renderedVehicle);
    this.rivalShadow.setRider(artwork, 'raha');
    this.rivalShadow.graphic.visible = false;
    this.dustTexture = createDustPuffTexture();
    this.soilTexture = createSoilTexture(this.dustTexture);
    this.dust.setPuffTexture(this.dustTexture, this.soilTexture);
    this.rivalDust.setPuffTexture(this.dustTexture, this.soilTexture);
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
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
    this.trackRenderer?.rideEffectLayer.removeChildren();
    this.trackRenderer?.riderLayer.removeChildren();
    this.trackRenderer?.foregroundDustLayer.removeChildren();
    this.trackRenderer?.dispose();
    this.trackRenderer?.backgroundContainer.destroy({ children: true });
    this.trackRenderer?.worldContainer.destroy({ children: true });

    this.trackRenderer = new TrackRenderer(track, this.artwork);
    this.collectibles = new RideCollectibles(track);
    this.trackRenderer.setPickups(this.collectibles.pickups);
    this.trackRenderer.rideEffectLayer.addChild(this.rivalShadow.graphic, this.contactShadow.graphic,
      this.rivalDust.wake.container, this.dust.wake.container);
    this.trackRenderer.riderLayer.addChild(this.bikeRig.root);
    this.trackRenderer.foregroundDustLayer.addChild(this.rivalDust.container, this.dust.container);
    this.cameraWorldLayer.addChild(this.trackRenderer.worldContainer);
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
      this.app.renderer.resize(width, height, worldRenderResolution(width, height, window.devicePixelRatio || 1, this.settings.graphicsQuality));
      this.camera.setViewport(width, height);
      this.practice?.camera.setViewport(width, height);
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
    const id = this.mode === 'race' || this.mode === 'timed' ? loadGarage().selected : 'motorcycle';
    if (id !== this.renderedVehicle) {
      this.renderedVehicle = id;
      if (this.bikeRig && this.artwork) {
        this.bikeRig.setPaint(null);
        this.bikeRig.root.removeFromParent();
        this.bikeRig.root.destroy({ children: true });
        this.bikeRig = new BikeRig(this.artwork, id);
        this.contactShadow.setRider(this.artwork, id);
        this.trackRenderer?.riderLayer.addChild(this.bikeRig.root);
      }
    }
    const levels=this.mode === "tutorial" ? undefined : garageLevels(loadGarage(),id);
    this.renderedConfig = vehiclePhysics(id,levels);
    this.collectibles.setFuelCapacity(levels ? fuelCapacityMultiplier(levels) : 1);
    this.physics = new PhysicsWorld(this.activeTrack, this.renderedConfig);
    this.bestTimeMs = loadBestTimeMs(id, this.recordRoute());
  }

  private recordRoute() {
    if (this.mode === 'timed') return 'time-trial';
    if (this.mode === 'windcatcher') return 'windcatcher-bend';
    return this.mode === 'bridge' ? 'wooden-bridge' : 'desert';
  }

  public isWindcatcherFinished(): boolean {
    return this.mode === 'windcatcher' && this.phase === 'finished';
  }

  public startWindcatcherRace(): boolean {
    if (!this.app || this.phase !== 'start' || campaignStageStatus(loadGarage()).windcatcher === 'locked') return false;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'windcatcher';
    this.switchActiveTrack(WINDCATCHER_TRACK);
    this.resetInternal('playing');
    return true;
  }

  public startTimeTrial(): void {
    if (!this.app || this.phase !== 'start') return;
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.mode = 'timed';
    this.switchActiveTrack(TIME_TRIAL_TRACK);
    this.resetInternal('playing');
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
    if (!this.app || this.phase !== 'start' || campaignStageStatus(loadGarage()).bridge === 'locked') return false;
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
    if (this.practice) { this.practiceJump(); return; }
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

  public toggleRecordRider(): void {
    this.ghostEnabled = toggleGhost().ghost;
    if (this.shadowRider) this.shadowRider.root.visible = this.ghostEnabled;
    this.needsStaticRedraw = true;
    this.pushHud(true);
  }

  public practiceJump(): void {
    if (!this.practice && !['paused', 'crashed', 'finished', 'timeout'].includes(this.phase)) return;
    const session = this.memory?.start();
    if (!session) return;
    const phase = this.practice?.phase ?? this.phase;
    const clock = this.practice?.clock ?? this.animSec;
    const camera = new FollowCamera();
    if (this.app) camera.setViewport(this.app.screen.width, this.app.screen.height);
    this.practice = { session, phase, clock, camera };
    this.phase = 'playing';
    this.input.setLocked(true);
    this.haptics.stopAll();
    this.audio.pause();
    this.pickupEffects.setVisible(false);
    this.trackRenderer?.showPickups(false);
    this.rivalShadow.graphic.visible = false;
    if (this.storyRival) this.storyRival.rig.root.visible = false;
    if (this.shadowRider) this.shadowRider.root.visible = false;
    this.rivalDust.reset();
    this.dust.reset();
    this.contactShadow.reset();
    this.bikeRig?.reset();
    this.pushHud(true);
  }

  public leavePractice(): void {
    if (!this.practice) return;
    this.phase = this.practice.phase;
    this.animSec = this.practice.clock;
    this.practice = undefined;
    this.trackRenderer?.showPickups(true);
    this.input.setLocked(true);
    this.audio.pause();
    this.dust.reset();
    this.bikeRig?.reset();
    this.contactShadow.reset();
    const pose = this.physics.step(0, this.input.getState(), false);
    this.renderSnapshot(pose, this.input.getState(), 0);
    this.app?.renderer.render(this.app.stage);
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  private advancePractice(session: JumpPractice, dt: number, now: number): void {
    if (this.phase !== 'playing' || session.done) return;
    const controls = this.input.getState();
    if (session.loading) {
      session.reconstruct();
      if (session.loading) {
        if (now - this.lastHudPushTime > 80) { this.pushHud(true); this.lastHudPushTime = now; }
        return;
      }
      this.input.setLocked(false);
      this.practice?.camera.reset(session.pose.chassis.x, session.pose.chassis.y);
      this.audio.resetEngineState();
      this.lastTimestamp = performance.now();
    } else {
      // Freeze the staging frame until the player deliberately starts.
      if (session.ready && !controls.anyActive && !this.needsStaticRedraw) return;
      session.ride(dt, controls);
    }
    if (session.ready) {
      this.renderSnapshot(session.pose, controls, 0);
      this.app?.renderer.render(this.app.stage);
      this.needsStaticRedraw = false;
      this.pushHud(true);
      return;
    }
    const s = session.pose;
    const road = session.world.ridingTrack;
    const wind = this.windAt(s.chassis.x);
    const rear = projectTirePatch(road, s.rearWheel, this.renderedConfig.wheels.radius, s.rearGrounded);
    const front = projectTirePatch(road, s.frontWheel, this.renderedConfig.wheels.radius, s.frontGrounded);
    const { throttleActive: throttle, brakeActive: brake, leanDir } = resolveEffectiveControls(controls);
    this.animSec += dt;
    this.dust.maybeEmitRollingDust({ dt, rear, front, rearSlipMps: s.rearSlipMps, speedX: s.chassisVelX,
      throttle, brake, leanInput: leanDir, poweredMotorcycle: !!this.renderedConfig.motorcycle });
    if (s.justLandedStrength) {
      const feedback = landingFeedback(s.justLandedStrength, s.motorcycleLanding?.quality);
      this.audio.playLandingThud(feedback.strength, feedback.rough, rear.surface ?? front.surface);
      this.dust.emitLandingSplash(rear, front, s.chassisVelX, feedback.dust, feedback.rough);
    }
    this.dust.update(dt, wind, road);
    this.updateEngineSound(s, rear, front, throttle, brake, leanDir, dt, !session.done);
    this.renderSnapshot(s, controls, dt, wind, rear, front);
    this.app?.renderer.render(this.app.stage);
    if (session.done) {
      this.input.setLocked(true);
      this.audio.pause();
    }
    if (session.done || now - this.lastHudPushTime > 45) {
      this.pushHud(true);
      this.lastHudPushTime = now;
    }
  }

  public pause(): void {
    if (this.phase !== 'playing' || this.practice?.session.done) return;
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
    this.input.setLocked(!!this.practice?.session.loading);
    this.audio.unlock();
    this.haptics.tapButton('ui');
    this.lastTimestamp = performance.now();
    this.pushHud(true);
  }

  public applySettings(nextSettings: GameSettings, options?: { silent?: boolean }): void {
    const prevQuality = this.settings.graphicsQuality;
    this.settings = saveGameSettings(nextSettings);
    if (prevQuality !== this.settings.graphicsQuality) this.handleResize();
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

  private setupRiding(active: boolean) {
    this.practice = undefined;
    this.trackRenderer?.showPickups(true);
    this.shadowRider?.destroy();
    this.shadowRider = undefined;
    this.recorder = undefined;
    this.ghostSaved = false;
    this.memory = undefined;
    this.skills = undefined;
    this.skillAwards.length = 0;
    const book = loadBook();
    this.bikeRig?.setPaint(book.equipped);
    if (!active || this.mode === 'tutorial') return;
    this.memory = new JumpMemory(this.activeTrack, this.renderedConfig);
    this.skills = new RidingSkills(this.activeTrack, !!this.renderedConfig.motorcycle,
      award => this.skillAwards.push(award));
    if (this.mode === 'timed' && this.artwork && this.trackRenderer) {
      this.ghostEnabled = book.ghost;
      this.recorder = new GhostRecorder();
      const trace = loadTrace(this.renderedVehicle);
      if (trace) {
        this.shadowRider = new TrialRider(this.artwork, this.renderedVehicle, trace);
        this.trackRenderer.riderLayer.addChildAt(this.shadowRider.root, 0);
      }
    }
    this.physics.onRideStep = tick => {
      this.memory?.record(tick);
      this.recorder?.record(tick);
      this.skills?.step(tick);
    };
  }

  private awardSkills(): number {
    if (!this.skills || !this.skillAwards.length) return 0;
    const score = this.skills.snapshot().score;
    let coins = 0;
    for (const award of this.skillAwards) {
      coins += award.coins;
      const earned = logActivity({ award, score });
      if (earned !== undefined) this.skills.unlocked(earned);
    }
    this.skillAwards.length = 0;
    this.collectibles.coins += coins;
    this.coinPulse++;
    return coins;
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
    this.sunClaimed = !!loadGarage().caravanSun;
    this.sunAward = this.sunNoticeUntil = 0;
    this.crossedFloor = false;
    this.cleanLandingX = -Infinity;
    this.windcatcherCueIndex = 0;
    this.windcatcherRouteSpoken = false;
    this.windcatcherEntryKmh = null;
    this.windcatcherCleanJump = false;
    this.windcatcherPrize = 0;
    this.windcatcherSpeech = undefined;
    this.landingHint = undefined;
    this.storyRunoff = null;
    this.crashAftermath = null;
    this.configureRunVehicle();
    this.setupRiding(nextPhase === 'playing');
    this.trial = this.mode === 'timed' ? new TimeTrial() : undefined;
    this.trialState = this.trial?.update(0, this.activeTrack.startX, []);
    this.lastLapDeltaMs = undefined;
    this.guide = undefined;
    this.gateSpeed = 0;
    this.splits = nextPhase === 'playing' && this.mode !== 'tutorial'
      ? new RaceSplits(this.mode, this.renderedVehicle) : undefined;
    if ((this.mode === 'story' || this.mode === 'bridge' || this.mode === 'windcatcher') && this.artwork && this.bikeRig && this.trackRenderer) {
      const rig = new BikeRig(this.artwork, 'sport', 'raha');
      const name = new Text({
        text: 'رها', resolution: 3,
        style: { fontFamily: 'Ray, sans-serif', fontSize: 15, fontWeight: '800', fill: 0xfff4de,
          stroke: { color: 0x242239, width: 4, join: 'round' } },
      });
      name.anchor.set(.5, 1);
      rig.root.alpha = .88;
      rig.root.addChild(name);
      this.trackRenderer.riderLayer.addChildAt(rig.root, 0);
      this.storyRival = { rider: new FridayRival(this.activeTrack), rig, name };
      this.rivalShadow.graphic.visible = true;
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
    this.previousBestTimeMs = null;
    this.isNewRecord = false;
    this.crashReason = null;
    this.progressRatio = 0;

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
    if (this.practice) {
      this.advancePractice(this.practice.session, clampedDt, now);
      return;
    }
    if (this.phase === 'finishing' && this.storyRunoff) {
      this.advanceStoryRunoff(clampedDt, this.storyRunoff);
      return;
    }
    if (this.crashAftermath) {
      const { pose } = this.crashAftermath;
      this.animSec += clampedDt;
      this.dust.update(clampedDt, this.windAt(pose.chassis.x), this.physics.ridingTrack);
      this.renderSnapshot(pose, this.input.getState(), clampedDt);
      this.app?.renderer.render(this.app.stage);
      this.needsStaticRedraw = false;
      this.crashAftermath.remaining -= rawDt;
      if (this.crashAftermath.remaining <= 0) this.crashAftermath = null;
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

      // Both riders start on the same physics tick regardless of time in the starting grid.
      const snap = this.physics.step(isRace && !this.timerStarted ? 0 : clampedDt, controls, true);
      const timing = this.physics.timing;
      if (snap.finished && timing.finishMs !== undefined) this.elapsedMs = timing.finishMs;
      if (this.trial) {
        this.trialState = this.trial.update(timing.finishMs ?? timing.elapsedMs,
          snap.chassis.x, timing.splitsMs, snap.motorcycleLanding);
        if (this.trialState.expired && !snap.crashedReason) {
          this.phase = 'timeout';
          this.chassisX = snap.chassis.x;
          this.progressRatio = snap.progressRatio;
          this.input.setLocked(true);
          this.audio.pause();
          this.audio.stopRaceAmbience();
          this.haptics.stopAll();
          this.pickupEffects.setVisible(false);
          this.pushHud(true);
          return;
        }
      }
      const bike = this.renderedConfig.motorcycle;
      this.guide = isRace && bike && !this.reducedMotion ? airGuide(this.physics.ridingTrack, snap,
        this.renderedConfig.world.gravityY * (bike.airborneGravityScale ?? 1)) : undefined;
      const rival = this.storyRival?.rider;
      rival?.step(clampedDt, this.timerStarted);
      this.progressRatio = snap.progressRatio;
      this.speedKmh = Math.hypot(snap.chassisVelX, snap.chassisVelY) * 3.6;
      if (this.mode === 'windcatcher') {
        this.gateSpeed = Math.max(0, snap.chassisVelX) * 3.6;
        this.windcatcherEntryKmh = timing.gateKmh ?? null;
      }
      this.collectibles.setRoad(this.physics.ridingTrack);
      if (this.mode === 'bridge' && this.physics.onBypass && !this.sunClaimed &&
        this.chassisX < CARAVAN.sunX && snap.chassis.x >= CARAVAN.sunX && !snap.crashedReason) {
        const { progress, earned } = claimCaravanSun();
        this.sunClaimed = !!progress.caravanSun;
        if (earned) {
          this.sunAward = earned;
          this.sunNoticeUntil = this.animSec + 2.5;
          this.collectibles.coins += earned;
          this.coinPulse++;
          this.onGarageSync?.(progress);
          this.audio.playPickup('coin', 3, 0);
          this.audio.playPickup('coin', 5, .12);
        }
      }
      this.chassisX = snap.chassis.x;
      const wind = this.windAt(this.chassisX);
      const collected = this.collectibles.update(clampedDt, snap.chassis.x, snap.chassis.y, resolveEffectiveControls(controls).throttleActive, isRace && this.timerStarted);
      if (isRace) {
        this.updateRaceAmbience(snap, this.timerStarted && this.collectibles.fuel < LOW_FUEL_THRESHOLD, wind);
      }
      const earnedCoins = isRace ? this.awardSkills() + collected.reduce((sum, p) => p.kind === 'coin' ? sum + p.amount : sum, 0) : 0;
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

      const radius = this.renderedConfig.wheels.radius;
      const rear = projectTirePatch(this.physics.ridingTrack, snap.rearWheel, radius, snap.rearGrounded);
      const front = projectTirePatch(this.physics.ridingTrack, snap.frontWheel, radius, snap.frontGrounded);

      if (this.mode === 'windcatcher' && this.timerStarted) this.updateWindcatcherDialogue(snap);
      const landing = snap.motorcycleLanding;
      if (landing && this.mode !== 'tutorial') {
        const challenge = this.mode === 'bridge' &&
          landing.x >= BRIDGE_JUMP.landingStartX && landing.x <= BRIDGE_JUMP.landingEndX;
        if (challenge && landing.quality === 'clean') this.bridgeCleanLanding = true;
        if (landing.quality === 'clean') this.cleanLandingX = landing.x;
        if (this.mode === 'windcatcher' && !this.crossedFloor && landing.quality === 'clean' &&
          landing.x >= QANAT.landingStartX && landing.x <= QANAT.landingEndX) this.windcatcherCleanJump = true;
        if (challenge || landing.airSeconds >= .36 || snap.justLandedStrength >= 3.5) {
          this.landingHint = {
            text: landing.quality === 'clean' ? 'فرود تمیز!' : landing.pitchError > .28
              ? 'فرود سنگین • توی هوا کمی ترمز بگیر' : landing.pitchError < -.28
                ? 'فرود سنگین • توی هوا کمی گاز بده' : 'فرود سنگین • سرعت پرش رو کمتر کن',
            until: this.animSec + 1.85,
          };
        }
      }

      if (landing || snap.justLandedStrength > 0) {
        const response = landingFeedback(snap.justLandedStrength, landing?.quality);
        if (!this.reducedMotion && response.shake) this.camera.triggerLandingFeedback(response.shake);
        this.audio.playLandingThud(response.strength, response.rough, rear.surface ?? front.surface);
        this.haptics.onLanding(response.haptics);
        this.dust.emitLandingSplash(rear, front, snap.chassisVelX, response.dust, response.rough);
      }

      if (snap.justHitObstacleStrength > 0) {
        this.haptics.onObstacleHit(snap.justHitObstacleStrength);
        this.audio.playObstacleCollision(snap.justHitObstacleStrength, snap.justHitObstacleKind);
      }
      for (const hit of snap.brokenProps) this.dust.emitObstacleBreak(hit);

      const { throttleActive, brakeActive, leanDir } = resolveEffectiveControls(controls);
      this.dust.maybeEmitRollingDust({
        dt: clampedDt, rear, front, rearSlipMps: snap.rearSlipMps, speedX: snap.chassisVelX,
        throttle: throttleActive, brake: brakeActive, leanInput: leanDir,
        poweredMotorcycle: this.renderedConfig.motorcycle !== undefined,
      });
      if (!this.reducedMotion) this.dust.emitWindDrift(clampedDt, rear.surface ? rear : front, wind);
      const audioFeedback = this.updateEngineSound(snap, rear, front, throttleActive, brakeActive, leanDir, clampedDt, true);
      if (audioFeedback.justShiftedUp) this.haptics.onUpshift(audioFeedback.gear);
      this.updateRideExhaust(this.dust, clampedDt, snap, rear, throttleActive,
        audioFeedback.justShiftedUp, this.renderedConfig.vehicleShape === 'jeep');
      this.dust.update(clampedDt, wind, this.physics.ridingTrack);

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
          this.haptics.stopAll();
          if (snap.crashedReason) {
            this.crashReason = snap.crashedReason;
            this.playCrashFeedback(snap, rear, front);
          }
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
        this.haptics.stopAll();
        this.playCrashFeedback(snap, rear, front);
        this.pushHud(true);
      } else if (snap.finished) {
        this.progressRatio = 1;
        const unlock = logActivity({ finish: true, timed: this.mode === 'timed' });
        if (unlock !== undefined) this.skills?.unlocked(unlock);
        if (this.recorder) this.ghostSaved = this.recorder.save(this.renderedVehicle, this.elapsedMs);
        this.lastLapDeltaMs = this.splits?.complete(timing.splitsMs, this.elapsedMs);
        this.input.setLocked(true);
        this.input.clearAll();
        this.haptics.stopAll();
        this.haptics.onFinish();
        if (this.mode === 'story' || this.mode === 'bridge' || this.mode === 'windcatcher') {
          this.phase = 'finishing';
          this.storyRunoff = { pose: snap, seconds: 0 };
          this.camera.lockAtFinish(this.activeTrack.finishX);
          const place = racePlace(this.elapsedMs, rival?.finishMs);
          this.storyFinishPlace = place;
          if (this.mode === 'windcatcher') {
            const qualified = qualifiedForCityRace(this.elapsedMs, this.windcatcherEntryKmh);
            this.windcatcherPrize = windcatcherPrize(qualified, this.windcatcherCleanJump);
            const progress = finishWindcatcherRace(this.windcatcherPrize);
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
          this.previousBestTimeMs = result.previousBestTimeMs;
          this.bestTimeMs = result.bestTimeMs;
          this.isNewRecord = result.isNewRecord;
        }
        this.pushHud(true);
      } else if (now - this.lastHudPushTime > 50) {
        this.pushHud(false);
        this.lastHudPushTime = now;
      }

      this.renderSnapshot(snap, controls, clampedDt, wind, rear, front);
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
      this.crossedFloor = true;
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

  private playCrashFeedback(pose: PhysicsSnapshot, rear: TirePatch, front: TirePatch): void {
    this.audio.playCrashCollision(pose.crashedReason);
    this.haptics.onCrash();
    const contact = rear.surface ? rear : front;
    if (contact.surface) {
      this.dust.emitCrashDust(contact, pose.chassisVelX);
    } else if (pose.crashedReason !== 'out_of_bounds') {
      const { x, y } = pose.chassis;
      const ground = sampleTrackHeight(this.physics.ridingTrack, x);
      if (Math.abs(y - ground) < 1.1) {
        this.dust.emitCrashDust({ x, y: ground, clearance: y - ground, slope: contact.slope,
          surface: roadSurfaceAt(this.physics.ridingTrack, x) }, pose.chassisVelX);
      }
    }
    if (!this.reducedMotion) this.camera.triggerLandingFeedback(10);
    this.crashAftermath = { pose, remaining: .85 };
    this.pickupEffects.setVisible(false);
  }

  private windAt(x: number): RideWind {
    const exposure = this.trackRenderer?.windExposureAt(x) ?? 1;
    return this.mode === 'windcatcher'
      ? sampleRideWind(x, this.animSec, exposure, 192, 390)
      : sampleRideWind(x, this.animSec, exposure);
  }

  private updateEngineSound(s: PhysicsSnapshot, rear: TirePatch, front: TirePatch,
    throttle: boolean, brake: boolean, lean: number, dt: number, active: boolean) {
    const rearOnSand = isLooseSurface(rear.surface);
    const onSand = rearOnSand || isLooseSurface(front.surface);
    const carving = (onSand && lean !== 0) || (rearOnSand && throttle && s.rearSlipMps > .22);
    return this.audio.updateEngine(throttle, brake, s.chassisVelX, active, dt,
      s.rearGrounded, s.frontGrounded, s.chassisVelY, carving, {
        rearDriveRatio: s.rearDriveRatio, rearSlip: s.rearSlipMps, onSand,
        looseSand: rear.surface === 'sand' || front.surface === 'sand',
        onWood: rear.surface === 'wood' || front.surface === 'wood',
        onCobble: rear.surface === 'cobble' || front.surface === 'cobble',
      });
  }

  private updateRideExhaust(dust: DustSystem, dt: number, pose: PhysicsSnapshot, rear: TirePatch,
    throttle: boolean, shifted = false, jeep = false): void {
    const { x, y, angle } = pose.chassis;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const tailX = jeep ? -1.10 : -.65, tailY = jeep ? -.09 : -.32;
    const load = rear.surface ? Math.min(1, Math.max(0, rear.slope * 1.35)) : 0;
    dust.updateExhaust(dt, x + tailX * cos - tailY * sin, y + tailX * sin + tailY * cos,
      angle, pose.chassisVelX, throttle && !pose.crashedReason, load, shifted);
  }

  private cheering(x: number): number {
    const leading = !!this.storyRival && this.mode !== 'windcatcher' && x > this.storyRival.rider.pose.chassis.x;
    const controlled = this.windcatcherEntryKmh !== null && this.windcatcherEntryKmh <= WINDCATCHER_VILLAGE_ENTRY.limitKmh;
    return cheerStrength(x - this.cleanLandingX, leading, controlled);
  }

  private updateRaceAmbience(pose: PhysicsSnapshot, lowFuel: boolean, wind: RideWind): void {
    const x = pose.chassis.x;
    this.audio.updateRaceAmbience({
      lowFuel,
      crowdIntensity: (this.trackRenderer?.crowdIntensityAt(x) ?? 0) * this.cheering(x),
      windExposure: this.trackRenderer?.windExposureAt(x) ?? 1,
      gust: wind.gust,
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
    const wind = this.windAt(pose.chassis.x);
    this.updateRaceAmbience(pose, false, wind);
    this.dust.update(dt, wind, this.physics.ridingTrack);
    const camera = this.renderSnapshot(pose, fridayRunoffControls, dt, wind);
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
    // Skip the empty stretch when an upgraded bike leaves Raha far behind.
    const rivalInView = rival && rival.pose.chassis.x >= 2 * this.activeTrack.finishX - screenEdge - 1.5;
    const clearTrack = rivalLeft || (!rivalInView && runoff.seconds >= 2.5);
    if ((playerLeft && clearTrack && runoff.seconds >= .8) || runoff.seconds >= 12) {
      this.phase = 'finished';
      this.storyRunoff = null;
      this.audio.stopRaceAmbience();
      this.audio.updateEngine(false, false, 0, false, dt);
      this.pushHud(true);
    }
  }

  private renderSnapshot(snap: PhysicsSnapshot, controls: ControlState, dt: number,
    wind = this.windAt(snap.chassis.x), rear?: TirePatch, front?: TirePatch) {
    if (!this.bikeRig || !this.trackRenderer) return;
    const { throttleActive, brakeActive, leanDir } = resolveEffectiveControls(controls);

    const world = this.practice?.session.world ?? this.physics;
    if (this.shadowRider && !this.practice) {
      this.shadowRider.sync(world.timing.elapsedMs, snap.chassis.x, dt, this.ghostEnabled);
    }
    this.bikeRig.sync(snap, leanDir, dt, {
      throttle: throttleActive,
      brake: brakeActive,
      windX: wind.x, gust: wind.gust,
    });
    this.contactShadow.update(world.ridingTrack, snap, this.renderedConfig.wheels.radius, dt, rear, front);

    const cam = (this.practice?.camera ?? this.camera).update(
      snap.chassis.x,
      snap.chassis.y,
      snap.chassisVelX,
      dt,
      snap.chassisVelY,
      snap.rearGrounded || snap.frontGrounded,
      this.mode === 'story' || this.mode === 'bridge' || this.mode === 'windcatcher' ? this.activeTrack.finishX : Infinity,
      world.ridingTrack
    );
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const rival = this.practice ? null : this.storyRival;
    if (rival) {
      // Keep Raha's simulation active but avoid skinning, shadows and particle emission out of view.
      const visible = Math.abs(rival.rider.pose.chassis.x - cam.worldX) < cam.viewportWidth / (2 * ppm * cam.scale) + 3;
      if (!visible && rival.rig.root.visible) {
        this.rivalDust.reset();
        this.rivalShadow.reset();
        rival.rig.reset();
      }
      rival.rig.root.visible = this.rivalShadow.graphic.visible = visible;
    }
    if (rival?.rig.root.visible) {
      const { rider, rig, name } = rival;
      const { throttle, brake } = rider.controls;
      const pose = rider.pose;
      const rivalWind = this.windAt(pose.chassis.x);
      rig.sync(pose, 0, dt, { throttle, brake, windX: rivalWind.x, gust: rivalWind.gust });
      name.position.set(pose.chassis.x * ppm, -pose.chassis.y * ppm - 57);

      const rivalRear = projectTirePatch(this.activeTrack, pose.rearWheel, RIVAL_WHEEL_RADIUS, pose.rearGrounded);
      const rivalFront = projectTirePatch(this.activeTrack, pose.frontWheel, RIVAL_WHEEL_RADIUS, pose.frontGrounded);
      this.rivalShadow.update(this.activeTrack, pose, RIVAL_WHEEL_RADIUS, dt, rivalRear, rivalFront);
      if (dt > 0 && this.timerStarted && !pose.crashedReason && Math.abs(pose.chassis.x - snap.chassis.x) < 14) {
        const speed = pose.chassisVelX;
        const landing = pose.motorcycleLanding;
        if (landing || pose.justLandedStrength > 0) {
          const response = landingFeedback(pose.justLandedStrength, landing?.quality);
          this.rivalDust.emitLandingSplash(rivalRear, rivalFront, speed, response.dust * .75, response.rough);
        }
        this.rivalDust.maybeEmitRollingDust({
          dt, rear: rivalRear, front: rivalFront, rearSlipMps: pose.rearSlipMps, speedX: speed, throttle, brake, leanInput: 0,
          poweredMotorcycle: true,
        });
        this.updateRideExhaust(this.rivalDust, dt, pose, rivalRear, throttle);
      }
      this.rivalDust.update(dt, rivalWind, this.activeTrack);
    }

    this.cameraWorldLayer.scale.set(cam.scale);
    this.cameraWorldLayer.position.set(
      cam.viewportWidth * 0.5 - cam.worldX * ppm * cam.scale,
      cam.viewportHeight * 0.50 + cam.worldY * ppm * cam.scale
    );

    this.trackRenderer.syncObstacles(snap.dynamicProps, this.animSec);
    const deckRider = world.onBypass ? rival?.rider.pose : snap;
    this.trackRenderer.updateParallax(cam, this.animSec, this.settings.graphicsQuality, this.reducedMotion, {
      x: snap.chassis.x, onBypass: world.onBypass, sunClaimed: this.sunClaimed,
      cheers: this.cheering(snap.chassis.x),
      deckContact: deckRider?.rearGrounded ? deckRider.rearWheel.x : undefined,
    });
    return cam;
  }

  private resolveHint(chassisX: number): string | null {
    if (this.collectibles.fuel <= 0) return 'بنزین تمام شد؛ به قوطی بعدی برس یا دوباره شروع کن';
    if (this.trialState?.bonusMs) return this.trialState.bonusMs === 1000
      ? 'فرود تمیز • ۱ ثانیه جایزه' : 'عبور از ایستگاه • ۷ ثانیه جایزه';
    if (this.landingHint && this.animSec < this.landingHint.until) return this.landingHint.text;
    for (const hint of this.physics.ridingTrack.hints) {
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

    const practice = this.practice?.session;
    const pose = practice?.pose;
    this.onHudChange({
      skills: this.skills?.snapshot(),
      canPractice: !!this.memory?.launch && !practice,
      ghost: this.mode === 'timed' && !practice ? {
        enabled: this.ghostEnabled, time: this.shadowRider?.trace.time, saved: this.ghostSaved,
        gap: this.ghostEnabled && this.shadowRider && this.timerStarted ? this.chassisX - this.shadowRider.x : undefined,
      } : undefined,
      mode: this.mode,
      vehicleId: this.renderedVehicle,
      phase: this.phase,
      elapsedMs: this.elapsedMs,
      previousBestTimeMs: this.previousBestTimeMs,
      bestTimeMs: this.bestTimeMs,
      isNewRecord: this.isNewRecord,
      progressRatio: this.progressRatio,
      crashReason: this.crashReason,
      activeHint: hint,
      roadCue: this.phase === 'playing' && this.collectibles.fuel > 0 ? roadCue(
        this.activeTrack, this.chassisX, this.speedKmh, this.physics.atFork,
        this.physics.onBypass, this.sunClaimed, this.animSec < this.sunNoticeUntil ? this.sunAward : 0,
      ) : undefined,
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
      gapM: this.storyRival && this.mode !== 'windcatcher'
        ? this.chassisX - this.storyRival.rider.pose.chassis.x : undefined,
      trial: this.trialState,
      split: this.splits?.current(this.physics.timing.splitsMs, this.elapsedMs),
      lastLapDeltaMs: this.lastLapDeltaMs,
      airGuide: this.guide,
      jumpView: this.camera.inJumpView,
      villageGate: this.mode === 'windcatcher' && this.chassisX >= WINDCATCHER_VILLAGE_ENTRY.x - 40 &&
        this.chassisX <= WINDCATCHER_VILLAGE_ENTRY.x + 22 ? {
          speedKmh: this.windcatcherEntryKmh ?? this.gateSpeed,
          distanceM: Math.max(0, WINDCATCHER_VILLAGE_ENTRY.x - this.chassisX),
          crossed: this.windcatcherEntryKmh !== null,
        } : undefined,
      racePlace: this.mode === 'windcatcher' ? undefined : this.storyFinishPlace ?? (this.storyRival
        ? (this.storyRival.rider.pose.finished || this.storyRival.rider.pose.chassis.x > this.chassisX ? 2 : 1)
        : undefined),
      ...(practice && pose ? {
        practice: practice.snapshot(), speedKmh: Math.hypot(pose.chassisVelX, pose.chassisVelY) * 3.6,
        distanceToFinishM: Math.max(0, this.activeTrack.finishX - pose.chassis.x),
        fuelRatio: 1, racePlace: undefined, routeDialogue: undefined, roadCue: undefined,
        villageGate: undefined, skills: undefined, activeHint: null, trial: undefined,
        airGuide: this.renderedConfig.motorcycle && !this.reducedMotion ? airGuide(practice.world.ridingTrack,
          pose, this.renderedConfig.world.gravityY * (this.renderedConfig.motorcycle.airborneGravityScale ?? 1)) : undefined,
      } : {}),
    });
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.shadowRider?.destroy();
    this.bikeRig?.setPaint(null);
    this.audio.destroy();
    this.pickupEffects.destroy();
    this.haptics.stopAll();
    this.clearStoryRival();
    if (this.app) {
      this.trackRenderer?.dispose();
      this.app.destroy(true);
      this.app = null;
    }
    for (const effect of [this.contactShadow, this.rivalShadow]) effect.destroy();
    for (const particles of [this.dust, this.rivalDust]) {
      particles.wake.container.destroy({ children: true });
      particles.container.destroy({ children: true });
    }
    if (this.soilTexture && this.soilTexture !== this.dustTexture) this.soilTexture.destroy(true);
    this.soilTexture = null;
    if (this.dustTexture && this.dustTexture !== Texture.WHITE) this.dustTexture.destroy(true);
    this.dustTexture = null;
  }

  private clearStoryRival(): void {
    this.storyRival?.rig.root.destroy({ children: true });
    this.storyRival = null;
    this.rivalShadow.reset();
    this.rivalShadow.graphic.visible = false;
    this.rivalDust.reset();
  }
}
