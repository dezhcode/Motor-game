import { brakeFreeZone } from '../game/RidingSkills';
import { TUTORIAL_TRACK } from './tutorialTrackData';
import { BridgeEvents, createForkSign, type RideView } from './RoadEvents';
import { TIME_TRIAL_TRACK, GATE_BONUS_MS } from '../game/TimeTrial';
import { Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { finitePanoramaX, passingVillageX } from '../artwork/SceneryPlan';
import type { GameArtwork } from '../artwork/GameArtwork';
import { DESERT_PALETTE } from '../config/palette';
import type { GraphicsQuality } from '../config/renderBudget';
import { RoadsideMotion } from './RoadsideMotion';
import { RouteScenery } from './RouteScenery';
import { JumpMarkers } from './JumpMarkers';
import { DesertLight } from './desertLight';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { DynamicPropSnapshot } from '../physics/PhysicsWorld';
import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';
import type { CameraTransform } from '../camera/FollowCamera';
import { createDynamicPropGraphic, createSawWheelGraphic, drawRoadSign } from './ObstacleGraphics';
import { lowerBoundX } from './trackProfile';
import { createPaintedTerrain } from './PaintedTerrain';
import { createWoodenBridge } from './WoodenBridge';
import { farShoulderOffset, groundedRockPlacement, ROAD_FAR_EDGE, uprightBaseY } from './roadDepth';
import type { Pickup } from './RideCollectibles';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { FridayVillage } from '../story/FridayVillage';
import { WINDCATCHER_VILLAGES, WindcatcherScenery } from '../story/WindcatcherScenery';
import { WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import { VillageLights } from '../story/VillageLights';

const INK = 0x141e26;

export class TrackRenderer {
  readonly backgroundContainer = new Container();
  readonly worldContainer = new Container();
  readonly rideEffectLayer = new Container({ label: 'road:ride-shadows' });
  readonly riderLayer = new Container({ label: 'road:riders' });
  readonly foregroundDustLayer = new Container({ label: 'road:foreground-dust' });
  private readonly light: DesertLight;
  private readonly jumps: JumpMarkers;
  private readonly motion: RoadsideMotion;
  private readonly landmarks: RouteScenery;
  private readonly screenLayers: readonly Container[];
  private firstPickup = 0;
  private lastPickup = 0;
  private readonly villageHillside?: { village: Sprite; sand: Sprite };
  private readonly distantVillage?: Sprite;
  private readonly scenery = new Container();
  private readonly markers = new Graphics();
  private readonly obstacleLayer = new Container();
  private readonly pickupLayer = new Container();
  private readonly decorations: Container[] = [];
  private readonly sawSprites: Array<{ graphic: Graphics; spinSpeed: number }> = [];
  private readonly propSprites = new Map<string, Sprite | Graphics>();
  private readonly pickupSprites = new Map<string, Sprite>();
  private pickupStates:readonly Pickup[]=[];
  private readonly terrain: ReturnType<typeof createPaintedTerrain>;
  private readonly fridayVillage?: FridayVillage;
  private readonly windcatcherScenery?: WindcatcherScenery;
  private readonly lanterns?: VillageLights;
  private readonly crossing?: BridgeEvents;
  private readonly woodenBridge?: Container;

  constructor(private readonly track: TrackDefinition, private readonly art: GameArtwork) {
    const windcatcher = track === WINDCATCHER_TRACK;
    const storyVillage = track === FRIDAY_TRACK || Boolean(track.bridgeRavine);
    const daylight = windcatcher ? 'sunset' : track.bridgeRavine ? 'canyon' :
      track === TIME_TRIAL_TRACK ? 'trial' : track === FRIDAY_TRACK ? 'dawn' : 'desert';
    this.light = new DesertLight(track, art, daylight);
    this.screenLayers = [this.light.veil, this.light.grade, this.light.foreground];
    this.backgroundContainer.addChild(this.light.sky);
    if (!storyVillage && !windcatcher) {
      this.distantVillage = new Sprite(art.village);
      this.distantVillage.tint = this.light.palette.village;
      this.distantVillage.alpha = .79;
      this.distantVillage.anchor.set(.5, 1);
      this.backgroundContainer.addChild(this.distantVillage);
    }
    if (storyVillage) {
      const texture = art.fridayGroundedVillage;
      const village = new Sprite({ texture, label: 'friday:grounded-village' });
      village.anchor.y = 1;
      const sand = new Sprite(new Texture({
        source: texture.source, frame: new Rectangle(0, texture.height - 2, texture.width, 2),
      }));
      village.tint = sand.tint = this.light.palette.village;
      this.villageHillside = { village, sand };
      this.backgroundContainer.addChild(sand, village);
    }
    this.terrain = createPaintedTerrain(track, art);
    this.terrain.root.tint = this.light.palette.ground;
    if (windcatcher) {
      this.windcatcherScenery = new WindcatcherScenery(art);
      this.windcatcherScenery.background.tint = 0xc0909f;
      this.windcatcherScenery.background.alpha = .84;
      this.backgroundContainer.addChild(this.windcatcherScenery.background);
    }
    if (storyVillage || windcatcher) {
      this.fridayVillage = new FridayVillage(art, track, x => this.roadsideBaseY(x),
        windcatcher ? WINDCATCHER_VILLAGES : undefined);
      this.fridayVillage.root.tint = this.light.palette.village;
      this.worldContainer.addChild(this.fridayVillage.root);
    }
    if (track.bridgeRavine) {
      if (track.bypass) this.crossing = new BridgeEvents(track, art);
      this.woodenBridge = createWoodenBridge(track, track.bridgeRavine, art);
    }
    this.landmarks = new RouteScenery(art, track);
    this.backgroundContainer.addChild(this.landmarks.root);
    this.motion = new RoadsideMotion(track, art);
    this.backgroundContainer.addChild(this.motion.birds);
    this.light.foreground.addChild(this.motion.near);
    this.worldContainer.addChild(this.light.veil);
    if (windcatcher) {
      this.lanterns = new VillageLights(art.windcatcherGate);
      this.worldContainer.addChild(this.lanterns.root);
    }
    if (this.woodenBridge) this.worldContainer.addChild(this.woodenBridge);
    this.jumps = new JumpMarkers(track, x => this.roadsideBaseY(x));
    this.worldContainer.addChild(this.scenery, this.markers, this.jumps.root, this.terrain.root);
    if (this.fridayVillage) this.worldContainer.addChild(this.fridayVillage.roadsideForeground);
    if (this.windcatcherScenery) this.worldContainer.addChild(this.windcatcherScenery.foreground);
    if (this.crossing) this.worldContainer.addChild(this.crossing.root);
    this.worldContainer.addChild(this.light.grade, this.obstacleLayer, this.rideEffectLayer,
      this.riderLayer, this.foregroundDustLayer, this.light.foreground, this.pickupLayer);
    this.buildScenery(); this.buildMarkers(); this.buildInteractiveObstacles(); this.buildRoadFeatures();
  }

  private buildScenery(): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const rocks = ['granite', 'sandstone', 'layeredRock', 'pebbles'] as const;
    const bushes = ['leafBush', 'dryGrass', 'sageBush'] as const;
    const shoulder = (px: number) => this.roadsideBaseY(px / ppm);
    const put = (key: typeof rocks[number] | typeof bushes[number] | 'warningSign', x: number, width: number) => {
      const ravine = this.track.bridgeRavine;
      if (this.lookupY(x) < -2 || (ravine && x >= ravine.startX - .7 && x <= ravine.endX + .7)) return;
      const sprite = new Sprite({ texture: this.art[key], label: `roadside:${key}` });
      const isRock = key === 'granite' || key === 'sandstone' || key === 'layeredRock' || key === 'pebbles';
      sprite.anchor.set(.5, isRock ? .98 : 1);
      sprite.width = width;
      sprite.height = width * sprite.texture.height / sprite.texture.width;
      const worldX = x * ppm;
      if (isRock) {
        const placement = groundedRockPlacement(worldX, width, px => -this.lookupY(px / ppm) * ppm, shoulder);
        sprite.rotation = placement.rotation;
        sprite.position.set(worldX, placement.y);
      } else {
        const rootWidth = key === 'warningSign' ? 6 : width * .48;
        sprite.position.set(worldX, uprightBaseY(worldX, rootWidth, shoulder));
      }
      this.scenery.addChild(sprite);
      this.decorations.push(sprite);
    };
    const step = this.track.bridgeRavine || this.windcatcherScenery ? 8.8 : 5.3;
    for (let x = this.track.startX + 5, i = 0; x < this.track.finishX - 2; x += step, i++) {
      // Leave a clean silhouette against the sky at each takeoff.
      if (this.track.jumpZones?.some(zone => Math.abs(x - zone.takeoffX) < 3.7)) continue;
      put(bushes[i%3], x, 23+(i*13%24));
      put(rocks[i%4], x+1.6, 22+(i*17%32));
      if (!this.fridayVillage && !this.windcatcherScenery && i % 5 === 2 &&
        !this.track.jumpZones?.some(zone => x + 3.5 > zone.takeoffX - 6 && x + 3.5 < zone.landingEndX)) {
        put('warningSign', x + 3.5, 42);
      }
    }
    if (this.windcatcherScenery) {
      for (const [x, width] of [[170, 97], [194, 91], [214, 69], [233, 88], [261, 117], [279, 104], [295, 76], [330, 112], [405, 91], [450, 53], [472, 67], [498, 86], [680, 101], [754, 121], [811, 93]] as const) {
        put('layeredRock', x, width);
        put('dryGrass', x + 1.4, 30);
      }
    }
    if (this.track.bridgeRavine) {
      for (const [x, width] of [[271, 88], [281, 62], [309, 109], [326, 87], [350, 100], [371, 74],
        [403, 85], [432, 106], [455, 89], [509, 76], [539, 90], [563, 65]] as const) {
        put(x > 480 ? 'sandstone' : 'layeredRock', x, width);
        put('dryGrass', x + 1.45, 33);
      }
    }
  }

  private buildRoadFeatures(): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    if (this.track !== TUTORIAL_TRACK) {
      brakeFreeZone(this.track).forEach((x, index) => {
        const marker = new Graphics({ label: 'road:brake-free' });
        marker.roundRect(-3, -62, 6, 69, 2).fill(0x482a21)
          .rect(0, -59, 2, 62).fill(0xeab471)
          .poly([0, -81, 19, -62, 0, -43, -19, -62]).fill(0x086761)
          .stroke({ color: 0xffdda0, width: 2 });
        if (index) marker.moveTo(-9, -62).lineTo(-3,-56).lineTo(9,-68).stroke({ color: 0xfff2cf, width: 4 });
        else for (const xx of [-5, 2]) marker.moveTo(xx - 2, -68).lineTo(xx + 3, -62)
          .lineTo(xx - 2, -56).stroke({ color: 0xffefba, width: 3 });
        marker.position.set(x * ppm, this.roadsideBaseY(x));
        this.scenery.addChild(marker);
        this.decorations.push(marker);
      });
    }
    const fork = this.track.bypass;
    if (fork) {
      const sign = createForkSign(this.art, fork.limitKmh, !!this.track.bridgeRavine);
      sign.position.set(fork.gateX * ppm, this.roadsideBaseY(fork.gateX));
      this.scenery.addChild(sign);
      this.decorations.push(sign);
    }
    for (const f of this.track.roadFeatures ?? []) {
      if (f.kind === 'sign') {
        if ((this.fridayVillage || this.track.bridgeRavine || this.windcatcherScenery) && f.signKind) {
          const sign = new Graphics();
          drawRoadSign(sign, 0, 0, f.signKind);
          const marker = new Container({ label: `road:sign-${f.signKind}` });
          marker.position.set(f.startX * ppm, this.roadsideBaseY(f.startX));
          marker.addChild(sign);
          if (f.signKind === 'speed' && f.speedLimitKmh !== undefined) {
            const number = new Text({ text: String(f.speedLimitKmh), resolution: 3,
              style: { fontFamily: 'Ray, sans-serif', fontWeight: '900', fontSize: 23, fill: INK } });
            number.anchor.set(.5);
            number.position.set(0, -71);
            marker.addChild(number);
          }
          this.scenery.addChild(marker);
          this.decorations.push(marker);
          continue;
        }
        const s = new Sprite(this.art.sign);s.anchor.set(.5, 1);s.height = 70;s.width = 70 * this.art.sign.width / this.art.sign.height;
        const worldX = f.startX * ppm;
        s.position.set(worldX, this.roadsideBaseY(f.startX));
        this.scenery.addChild(s);
      }
    }
    for (const [a, b] of this.track.rampVisualRanges ?? []) {
      const s = new Sprite(this.art.ramp);s.anchor.set(1, 0);s.width = (b-a)*ppm;s.height = s.width * this.art.ramp.height / this.art.ramp.width;
      s.position.set(b*ppm, -this.lookupY(b)*ppm+5);this.obstacleLayer.addChild(s);
    }
  }

  showPickups(visible: boolean) { this.pickupLayer.visible = visible; }

  setPickups(pickups: readonly Pickup[]): void {
    this.firstPickup = this.lastPickup = 0;
    this.pickupStates=pickups;
    this.pickupLayer.removeChildren().forEach(s => s.destroy());this.pickupSprites.clear();
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    for (const p of pickups) {
      const s = new Sprite(this.art[p.kind]);s.anchor.set(.5);s.height = p.kind === 'coin' ? 28 : 38;s.width = s.height * s.texture.width/s.texture.height;
      s.visible = false;
      s.position.set(p.x*ppm, -p.y*ppm);this.pickupSprites.set(p.id,s);this.pickupLayer.addChild(s);
    }
  }

  syncPickups(pickups: readonly Pickup[]): void {
    for (let i = this.firstPickup; i < this.lastPickup; i++) {
      const p = pickups[i];
      const sprite = this.pickupSprites.get(p.id)!;
      sprite.visible = !p.collected && p.available !== false;
      if (sprite.visible) sprite.y = -p.y * PHYSICS_CONFIG.world.pixelsPerMeter;
    }
  }

  private buildMarkers(): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;

    if (this.track === TIME_TRIAL_TRACK) {
      for (let i = 1; i <= 3; i++) {
        const x = this.track.startX + (this.track.finishX - this.track.startX) * i / 4;
        const post = new Container({ label: 'trial:gate-' + i });
        const flag = new Graphics()
          .rect(-2.5, -115, 5, 119).fill(0x623d28)
          .rect(-1.5, -115, 1.8, 116).fill(0xd49c5e)
          .circle(0, -116, 4).fill(0xffcf67).stroke({ color: INK, width: 1.5 })
          .poly([1,-110, 59,-110, 50,-94, 59,-78, 1,-78]).fill(0x164349)
          .stroke({ color: INK, width: 2 })
          .poly([2,-109, 57,-109, 55,-105, 2,-105]).fill(0xfac365)
          .poly([2,-82, 55,-82, 57,-79, 2,-79]).fill(0xfac365);
        for (let j = 0; j < 6; j++) {
          flag.rect(-3, -66 + j * 10, 6, 9).fill(j % 2 ? 0x21474b : 0xffca68);
        }
        const label = new Text({ text: '+' + GATE_BONUS_MS / 1000 + 's', resolution: 3,
          style: { fontFamily: 'Ray, sans-serif', fontSize: 19, fontWeight: '900', fill: 0xffffde } });
        label.anchor.set(.5);
        label.position.set(26, -94);
        post.addChild(flag, label);
        post.position.set(x * ppm, this.roadsideBaseY(x));
        this.scenery.addChild(post);
        this.decorations.push(post);
      }
    }

    // Checkpoint loudspeaker poles
    const poleXs = this.track.checkpointPoleXs ?? [0.6, 158.5, 246.5];
    for (const poleX of poleXs) {
      const px = poleX * ppm;
      const py = this.roadsideBaseY(poleX);
      this.markers.rect(px - 3.5, py - 108, 7, 108).fill(0x52616a).stroke({ width: 1.4, color: INK });
      this.markers.rect(px - 1.5, py - 106, 2.2, 104).fill(0x8899a2);
      this.markers.roundRect(px - 6, py - 12, 12, 12, 2).fill(0x3a4750).stroke({ width: 1.4, color: INK });
      this.markers.roundRect(px - 14, py - 134, 28, 28, 5).fill(0x4c5a63).stroke({ width: 1.8, color: INK });
      this.markers.circle(px, py - 120, 9.5).fill(0x1b232a).stroke({ width: 1.2, color: 0x8ea0aa });
      this.markers.circle(px, py - 120, 4.2).fill(0x32404a).stroke({ width: 0.9, color: INK });
    }

    if (this.fridayVillage) return;

    // Finish line checkered arch for the standard tracks.
    const fx = this.track.finishX * ppm;
    const fy = this.roadsideBaseY(this.track.finishX);
    this.markers.rect(fx - 5, fy - 148, 9, 148).fill(DESERT_PALETTE.finishPole).stroke({ width: 1.5, color: INK });
    this.markers.rect(fx + 52, fy - 148, 9, 148).fill(DESERT_PALETTE.finishPole).stroke({ width: 1.5, color: INK });
    this.markers.roundRect(fx - 12, fy - 154, 78, 36, 7).fill(DESERT_PALETTE.finishBannerPrimary).stroke({ width: 1.8, color: INK });
    for (let col = 0; col < 5; col++) {
      for (let row = 0; row < 2; row++) {
        if ((col + row) % 2 === 0) {
          this.markers.rect(fx - 5 + col * 12.8, fy - 147 + row * 11.5, 11.2, 10).fill(DESERT_PALETTE.finishBannerAccent);
        }
      }
    }
  }

  private buildInteractiveObstacles(): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    for (const saw of this.track.hazardSaws ?? []) {
      const mount = new Graphics();
      const sx = saw.x * ppm;
      const sy = -saw.y * ppm;
      const floorY = -this.lookupY(saw.x) * ppm + 18;
      mount
        .rect(sx - 6, sy, 12, Math.max(24, floorY - sy))
        .fill(0x3e4b54)
        .stroke({ width: 1.8, color: INK });
      mount.rect(sx - 2.5, sy + 2, 3, Math.max(20, floorY - sy - 4)).fill(0x6f818b);
      this.obstacleLayer.addChild(mount);

      const sawG = createSawWheelGraphic(saw, ppm);
      this.obstacleLayer.addChild(sawG);
      this.sawSprites.push({ graphic: sawG, spinSpeed: saw.spinSpeed });
    }

    for (const prop of this.track.dynamicObstacles ?? []) {
      const g = prop.kind === 'crate' ? new Sprite(this.art.crate) : createDynamicPropGraphic(prop.kind, prop.width, prop.height, ppm);
      if (g instanceof Sprite) { g.anchor.set(0.5); g.width = prop.width * ppm; g.height = prop.height * ppm; }
      g.label = `obstacle:${prop.id}`;
      this.obstacleLayer.addChild(g);
      this.propSprites.set(prop.id, g);
    }
  }

  syncObstacles(dynamicProps: DynamicPropSnapshot[], elapsedSec: number): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    for (const saw of this.sawSprites) {
      saw.graphic.rotation = elapsedSec * saw.spinSpeed;
    }
    for (const graphic of this.propSprites.values()) graphic.renderable = false;
    for (const prop of dynamicProps) {
      const g = this.propSprites.get(prop.id);
      if (g) {
        g.renderable = true;
        g.position.set(prop.x * ppm, -prop.y * ppm);
        g.rotation = -prop.angle;
      }
    }
  }

  windExposureAt(x: number): number {
    return this.windcatcherScenery?.windExposureAt(x) ?? this.fridayVillage?.windExposureAt(x) ?? 1;
  }

  crowdIntensityAt(x: number): number {
    return this.fridayVillage?.crowdIntensityAt(x) ?? 0;
  }

  private readonly lookupY = (x: number) => sampleTrackHeight(this.track, x);

  private roadsideBaseY(x: number): number {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const onDeck = this.track.roadFeatures?.some(feature =>
      feature.kind === 'bridge' && x >= feature.startX && x < feature.endX);
    const edge = onDeck ? -ROAD_FAR_EDGE : farShoulderOffset(x * ppm);
    return -this.lookupY(x) * ppm + edge + 5;
  }

  updateParallax(cam: CameraTransform, time = 0, quality: GraphicsQuality = 'balanced', reducedMotion = false, ride?: RideView): void {
    const onBypass = !!ride?.onBypass;
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const halfView = cam.viewportWidth / (2 * cam.scale);
    const halfHeight = cam.viewportHeight / (2 * cam.scale);
    this.light.update(cam, time, quality, reducedMotion);
    this.landmarks.update(cam, time, quality, reducedMotion);
    this.motion.update(cam, time, quality, reducedMotion, ride?.x, onBypass);
    // Cancel the camera transform only for screen-space light, between world layers.
    for (const layer of this.screenLayers) {
      layer.position.set(cam.worldX * ppm - halfView, -cam.worldY * ppm - halfHeight);
      layer.scale.set(1 / cam.scale);
    }
    const left = cam.worldX * ppm - halfView - 160, right = cam.worldX * ppm + halfView + 160;
    if (ride) this.crossing?.update(ride, time, !reducedMotion && quality !== 'low', left, right);
    this.fridayVillage?.update(left, right, reducedMotion ? 0 : time, ride?.x ?? cam.worldX, reducedMotion ? 0 : ride?.cheers ?? 1);
    this.windcatcherScenery?.update(cam, left, right);
    this.lanterns?.update(cam, left, right, time, quality, reducedMotion);
    this.terrain.updateView(left, right, onBypass);
    this.jumps.root.visible = !onBypass || !!this.track.bridgeRavine;
    this.jumps.update(left, right, reducedMotion || quality === 'low' ? 0 : time);
    const ravine = this.track.bridgeRavine;
    if (ravine && this.woodenBridge) {
      const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
      this.woodenBridge.visible = ravine.endX * ppm + 100 >= left && ravine.startX * ppm - 100 <= right;
    }
    // Pickup arrays are ordered by x. Only touch sprites entering or leaving
    // the view and the handful currently close enough to collect.
    const first = lowerBoundX(this.pickupStates, left / PHYSICS_CONFIG.world.pixelsPerMeter);
    const last = lowerBoundX(this.pickupStates, right / PHYSICS_CONFIG.world.pixelsPerMeter);
    for (let i = this.firstPickup; i < this.lastPickup; i++) {
      if (i < first || i >= last) this.pickupSprites.get(this.pickupStates[i].id)!.visible = false;
    }
    this.firstPickup = first;
    this.lastPickup = last;
    this.syncPickups(this.pickupStates);
    for(const sprite of this.propSprites.values())sprite.visible=sprite.x>=left && sprite.x<=right;
    for(const saw of this.sawSprites)saw.graphic.visible=saw.graphic.x+100>=left && saw.graphic.x-100<=right;
    for (const sprite of this.decorations) sprite.visible = sprite.x >= left && sprite.x <= right;
    if (this.distantVillage) {
      const village = this.distantVillage;
      village.height = cam.viewportHeight * .43;
      village.width = village.height * village.texture.width / village.texture.height;
      village.x = passingVillageX(cam.worldX, this.track.startX, this.track.finishX, cam.viewportWidth, village.width);
      village.y = cam.viewportHeight * .80;
    }
    if (this.villageHillside) {
      const { village, sand } = this.villageHillside;
      if (this.track.bridgeRavine) {
        const departure = Math.max(0, Math.min(1, (89 - cam.worldX) / 26));
        const arrival = Math.max(0, Math.min(1, (cam.worldX - (this.track.finishX - 75)) / 42));
        sand.alpha = village.alpha = Math.max(departure, arrival);
        sand.visible = village.visible = village.alpha > 0;
      }
      village.height = .66 * cam.viewportHeight;
      village.width = Math.max(cam.viewportWidth * 1.28, village.height * village.texture.width / village.texture.height);
      village.x = finitePanoramaX(cam.worldX, this.track.startX, this.track.finishX, cam.viewportWidth, village.width);
      village.y = cam.viewportHeight * .88;
      // Continue the painted foreground sand outside the slice when the camera
      // rises above the road during a jump.
      sand.position.set(village.x, village.y - .75);
      sand.width = village.width;
      sand.height = Math.max(1, cam.viewportHeight - sand.y + 1);
    }
  }

  dispose(): void {
    this.lanterns?.dispose();
    this.motion.dispose();
    this.jumps.dispose();
    this.light.dispose();
    this.terrain.dispose();
  }
}
