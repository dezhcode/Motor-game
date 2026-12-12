import type { GhostPose } from '../game/TrialGhost';
import { racePaint } from './RacePaint';
import { Container, Sprite } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { PhysicsSnapshot } from '../physics/PhysicsWorld';
import { HeadDynamics } from './HeadDynamics';
import { MotorcycleFork } from './MotorcycleFork';
import { MotorcyclePoseMesh } from './MotorcyclePoseMesh';
import { ARASH_HEAD, RAHA_HEAD, RACE_WHEEL, RIDER_SPRITE as R } from './riderSpriteGeometry';
import { ScarfRig } from './ScarfRig';
import { carSprite, isCar, vehiclePhysics, type VehicleId } from '../vehicles/vehicleCatalog';
import { MOTO_POINTS as M, type RigPoint } from '../physics/motorcycleGeometry';

export interface BikeSyncControls {
  throttle: boolean;
  brake: boolean;
  windX?: number;
  gust?: number;
}

/** Sprite rig shared by the motorcycle and jeep; road wheels rotate independently. */
export class BikeRig {
  readonly root = new Container();
  readonly rearWheelLayer = new Container();
  private rearWheelImage?: Sprite;
  private rearWheelBlur?: Sprite;
  private rearSpinOffset = 0;
  private lastRearAngle?: number;
  readonly frontWheelLayer = new Container();
  readonly chassisLayer = new Container();
  private paint?: Sprite;
  private paintId: number | null = null;
  private readonly headPivot = new Container();
  private readonly headMotion = new HeadDynamics();
  private readonly wheels: ReturnType<typeof vehiclePhysics>['wheels'];
  private readonly rearArtOffsetY: number;
  private readonly axleAngleOffset: number;
  private readonly nominalAxleAngle: number;
  private readonly fork?: MotorcycleFork;
  private readonly scarf?: ScarfRig;
  private readonly poseMesh?: MotorcyclePoseMesh;

  constructor(art: GameArtwork, vehicleId: VehicleId = 'motorcycle', rider?: 'raha') {
    const jeep = isCar(vehicleId), J = carSprite(vehicleId);
    const isRaha = !jeep && rider === 'raha';
    const cfg = vehiclePhysics(vehicleId);
    this.wheels = cfg.wheels;
    this.rearArtOffsetY = this.wheels.rearOffsetY + (cfg.suspension.rideHeightExtension ?? 0);
    const geometry = jeep ? J : R;
    const nativeDx = geometry.frontAxle.x - geometry.rearAxle.x;
    const nativeDy = geometry.frontAxle.y - geometry.rearAxle.y;
    const axleDx = this.wheels.frontOffsetX - this.wheels.rearOffsetX;
    const axleDy = this.wheels.rearOffsetY - this.wheels.frontOffsetY;
    this.nominalAxleAngle = Math.atan2(axleDy, axleDx);
    this.axleAngleOffset = this.nominalAxleAngle - Math.atan2(nativeDy, nativeDx);
    this.chassisLayer.scale.set(Math.hypot(axleDx, axleDy) * PHYSICS_CONFIG.world.pixelsPerMeter / Math.hypot(nativeDx, nativeDy));
    this.root.label = isRaha ? 'raha' : vehicleId;
    this.chassisLayer.label = 'motorcycle:fixed-body-and-suspension';
    this.root.addChild(this.rearWheelLayer, this.frontWheelLayer, this.chassisLayer);
    for (const [index, layer] of [this.rearWheelLayer, this.frontWheelLayer].entries()) {
      const wheel = new Sprite(art[jeep ? 'jeep-wheel' : 'race-wheel']);
      wheel.label = `motorcycle:${index === 0 ? 'rear' : 'front'}-wheel`;
      const center = jeep ? J.wheelCenter : RACE_WHEEL;
      wheel.pivot.set(center.x, center.y);
      const radius = jeep ? J.wheelRadius : RACE_WHEEL.radius;
      wheel.scale.set(cfg.wheels.radius * PHYSICS_CONFIG.world.pixelsPerMeter / radius);
      layer.addChild(wheel);
      if (!jeep && index === 0) {
        this.rearWheelImage = wheel;
        const blur = this.rearWheelBlur = new Sprite({ texture: art['race-wheel-spin'], label: 'motorcycle:rear-wheel-motion' });
        blur.pivot.copyFrom(wheel.pivot);
        blur.scale.copyFrom(wheel.scale);
        blur.visible = false;
        layer.addChild(blur);
      }
    }
    if (jeep) {
      this.chassisLayer.addChild(new Sprite(art[vehicleId === 'buggy' ? 'buggy-body' : 'jeep-body']));
      this.chassisLayer.pivot.set(J.rearAxle.x, J.rearAxle.y);
      return;
    }
    const isArash = !isRaha && vehicleId === 'motorcycle';
    this.fork = new MotorcycleFork(art[isRaha ? 'raha-body' : isArash ? 'rider-body' : 'sport-body']);
    this.poseMesh = new MotorcyclePoseMesh(this.fork.bodyTexture);
    const head = new Sprite(art[isRaha ? 'raha-head' : isArash ? 'arash-head' : 'rider-head']);
    const headScale = isRaha ? RAHA_HEAD.scale : isArash ? ARASH_HEAD.scale : R.headScale;
    const headOffset = isRaha ? RAHA_HEAD.offset : isArash ? ARASH_HEAD.offset : R.headOffset;
    head.label = 'rider:head';
    head.scale.set(headScale.x, headScale.y);
    head.position.set(headOffset.x - R.neckPivot.x, headOffset.y - R.neckPivot.y);
    this.headPivot.position.set(R.neckPivot.x, R.neckPivot.y);
    this.headPivot.addChild(head);
    if (isRaha) {
      this.scarf = new ScarfRig(art['raha-scarf']);
      this.chassisLayer.addChild(this.scarf.view);
    }
    this.chassisLayer.addChild(this.fork.shaft, this.fork.slider, this.poseMesh.view, this.headPivot, this.fork.wheelWell);
    this.frontWheelLayer.mask = this.fork.wheelWell;
    this.chassisLayer.pivot.set(R.rearAxle.x, R.rearAxle.y);
  }

  setPaint(id: number | null) {
    if (this.root.label !== 'motorcycle' || this.paintId === id) return;
    this.paint?.destroy({ texture: true, textureSource: true });
    this.paintId = id;
    this.paint = id === null ? undefined : racePaint(id);
    if (this.paint) this.chassisLayer.addChild(this.paint);
  }

  reset(): void {
    this.headMotion.reset();
    this.headPivot.rotation = 0;
    this.lastRearAngle = undefined;
    this.rearSpinOffset = 0;
    if (this.rearWheelBlur) this.rearWheelBlur.visible = false;
    if (this.rearWheelImage) this.rearWheelImage.alpha = 1;
    this.scarf?.reset();
  }

  sync(snapshot: GhostPose, _leanInput: -1 | 0 | 1, dt: number, controls?: BikeSyncControls): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const rx = snapshot.rearWheel.x * ppm, ry = -snapshot.rearWheel.y * ppm;
    const fx = snapshot.frontWheel.x * ppm, fy = -snapshot.frontWheel.y * ppm;
    this.rearWheelLayer.position.set(rx, ry);
    this.frontWheelLayer.position.set(fx, fy);
    const powered = Boolean(controls?.throttle && !controls.brake && !snapshot.crashedReason);
    this.updateRearWheelMotion(snapshot.rearWheel.angle, dt, powered);
    this.frontWheelLayer.rotation = -snapshot.frontWheel.angle;
    const chassis = snapshot.chassis;
    const sprungAngle = -chassis.angle + this.axleAngleOffset;
    if (!this.fork) {
      this.syncCarChassis(chassis, rx, ry, fx, fy, ppm, sprungAngle);
      return;
    }
    let originX = rx, originY = ry;
    if (snapshot.riderPose) {
      const x = this.wheels.rearOffsetX, y = this.rearArtOffsetY;
      const cos = Math.cos(chassis.angle), sin = Math.sin(chassis.angle);
      originX = (chassis.x + x * cos - y * sin) * ppm;
      originY = -(chassis.y + x * sin + y * cos) * ppm;
    }
    this.chassisLayer.position.set(originX, originY);
    this.chassisLayer.rotation = sprungAngle;
    const cos = Math.cos(sprungAngle), sin = Math.sin(sprungAngle);
    const scale = this.chassisLayer.scale.x;
    this.fork.sync(
      R.rearAxle.x + ((fx - originX) * cos + (fy - originY) * sin) / scale,
      R.rearAxle.y + ((fy - originY) * cos - (fx - originX) * sin) / scale,
    );
    if (snapshot.riderPose) {
      const angle = this.axleAngleOffset;
      const c = Math.cos(angle), s = Math.sin(angle);
      const toArt = ({ x, y }: RigPoint): RigPoint => {
        const px = (x - this.wheels.rearOffsetX) * ppm, py = -(y - this.rearArtOffsetY) * ppm;
        return { x: R.rearAxle.x + (px * c + py * s) / scale, y: R.rearAxle.y + (py * c - px * s) / scale };
      };
      const pose = snapshot.riderPose;
      const delta = (key: 'hip' | 'shoulder' | 'elbow' | 'knee' | 'neck') => {
        const p = toArt(pose[key]);
        return { x: p.x - M[key].x, y: p.y - M[key].y };
      };
      const neck = toArt(pose.neck);
      this.headPivot.position.set(neck.x, neck.y);
      this.headPivot.rotation = -pose.helmetAngle;
      this.poseMesh?.sync({
        hip: delta('hip'), shoulder: delta('shoulder'), elbow: delta('elbow'), knee: delta('knee'), neck: delta('neck'),
        rear: {
          x: ((rx - originX) * cos + (ry - originY) * sin) / scale,
          y: ((ry - originY) * cos - (rx - originX) * sin) / scale,
        },
      });
      this.scarf?.update(snapshot.chassisVelX, dt, neck, controls?.windX, controls?.gust);
      return;
    }
    this.headPivot.rotation = this.headMotion.update({
      velocityX: snapshot.chassisVelX,
      velocityY: snapshot.chassisVelY,
      pitch: snapshot.chassis.angle,
      angularVelocity: snapshot.chassisAngularVelocity,
      grounded: snapshot.rearGrounded || snapshot.frontGrounded || snapshot.chassisGrounded,
      landing: snapshot.justLandedStrength,
      obstacleHit: snapshot.justHitObstacleStrength,
      throttle: controls?.throttle ?? false,
      brake: controls?.brake ?? false,
    }, dt);
    this.scarf?.update(snapshot.chassisVelX, dt, undefined, controls?.windX, controls?.gust);
  }

  private updateRearWheelMotion(angle: number, dt: number, powered: boolean): void {
    const delta = angle - (this.lastRearAngle ?? angle);
    this.lastRearAngle = angle;
    const blur = this.rearWheelBlur, wheel = this.rearWheelImage;
    if (!blur || !wheel) {
      this.rearWheelLayer.rotation = -angle;
      return;
    }
    const spinMultiplier = powered ? 10 : 1;
    // The extra turns only affect the sprite. Never change wheel torque,
    // ground speed, chassis position or the speedometer to create this effect.
    this.rearSpinOffset = (this.rearSpinOffset + delta * (spinMultiplier - 1)) % (2 * Math.PI);
    this.rearWheelLayer.rotation = -angle - this.rearSpinOffset;
    if (dt <= 0) return;
    const angularSpeed = Math.abs(delta) / dt * spinMultiplier;
    const strength = Math.min(1, Math.max(0, (angularSpeed - 20) / 85));
    blur.visible = strength > .02;
    blur.alpha = strength * .95;
    wheel.alpha = 1 - strength * .86;
  }

  private syncCarChassis(
    chassis: PhysicsSnapshot['chassis'], rx: number, ry: number, fx: number, fy: number,
    ppm: number, sprungAngle: number,
  ): void {
    const cos = Math.cos(chassis.angle), sin = Math.sin(chassis.angle);
    const sprungX = (chassis.x + this.wheels.rearOffsetX * cos - this.wheels.rearOffsetY * sin) * ppm;
    const sprungY = -(chassis.y + this.wheels.rearOffsetX * sin + this.wheels.rearOffsetY * cos) * ppm;
    // The car body follows the sprung chassis with a small contribution from both axles.
    this.chassisLayer.position.set(sprungX + (rx - sprungX) * .22, sprungY + (ry - sprungY) * .22);
    const wheelLine = Math.atan2(fy - ry, fx - rx);
    const nominalLine = -chassis.angle + this.nominalAxleAngle;
    const delta = wheelLine - nominalLine;
    this.chassisLayer.rotation = sprungAngle + Math.atan2(Math.sin(delta), Math.cos(delta)) * .22;
  }
}
