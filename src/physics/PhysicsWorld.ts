import { RaceTiming } from './RaceTiming';
import {
  World,
  ChainShape,
  CircleShape,
  PolygonShape,
  BoxShape,
  RevoluteJoint,
  WheelJoint,
  Vec2,
  type Body,
  type Fixture,
  type Contact,
} from 'planck';
import { motorcycleAirPitch, motorcycleLaunchLift, pedalPitchTorque } from './pedalPitch';
import { PHYSICS_CONFIG, type PhysicsConfig } from '../config/physicsConfig';
import type { ControlState } from '../input/InputManager';
import { roadSurfaceAt, sampleTrackHeight, type DynamicObstacleDef, type TrackDefinition } from '../track/desertTrackData';
import { lowerBoundX, terrainProfile } from '../track/trackProfile';
import { MotorcycleRider, type RidingPose } from './MotorcycleRider';
import { MotorcycleSuspension } from './MotorcycleSuspension';

const CAT_GROUND = 0x0001;
const CAT_CHASSIS = 0x0002;
const CAT_WHEEL = 0x0004;
const CAT_HEAD = 0x0008;
const CAT_SENSOR = 0x0010;
const CAT_PROP = 0x0020;
const RECOVERY_SECONDS = .19;
const ROAD_FRICTION = 0.95;
const MOTORCYCLE_TERRAIN_DRIVE = {
  launchSeconds: .84,
  launchFadeSpeed: 6.5,
  launchGripLoss: .77,
  launchSlipMps: 2.15,
  extraGradeGravity: .28,
  maxDescentBoostMps: 2.5,
};

export type CrashReason = 'head_impact' | 'sustained_flip' | 'out_of_bounds' | 'hazard_impact';

export interface BodyPose {
  x: number;
  y: number;
  angle: number;
}

export interface DynamicPropSnapshot {
  id: string;
  kind: DynamicObstacleDef['kind'];
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
}

export interface ObstacleBreak extends DynamicPropSnapshot {
  strength: number;
  direction: -1 | 1;
}

export interface MotorcycleLanding {
  x: number;
  quality: 'clean' | 'rough';
  pitchError: number;
  airSeconds: number;
  timeMs: number;
}

export type DriverState = Pick<PhysicsSnapshot, 'chassis' | 'chassisVelX' | 'rearGrounded' | 'frontGrounded'>;
export type Driver = (state: DriverState, dt: number) => ControlState;

export interface PhysicsSnapshot {
  chassis: BodyPose;
  rearWheel: BodyPose;
  frontWheel: BodyPose;
  dynamicProps: DynamicPropSnapshot[];
  brokenProps: ObstacleBreak[];
  chassisVelX: number;
  chassisVelY: number;
  chassisAngularVelocity: number;
  rearGrounded: boolean;
  frontGrounded: boolean;
  rearSlipMps: number;
  /** Driven wheel speed relative to the frame, normalized by the loaded drive speed. */
  rearDriveRatio?: number;
  chassisGrounded: boolean;
  justLandedStrength: number;
  motorcycleLanding?: MotorcycleLanding;
  justHitObstacleStrength: number;
  justHitObstacleKind?: DynamicObstacleDef['kind'];
  crashedReason: CrashReason | null;
  finished: boolean;
  progressRatio: number;
  suspensionCompressionRear: number;
  suspensionCompressionFront: number;
  riderPose?: RidingPose;
}

// Observers read the solver poses once per tick, before render interpolation.
// The pose objects are replaced, never mutated on the next tick.
export type RideTick = Pick<PhysicsSnapshot, 'chassis' | 'rearWheel' | 'frontWheel' | 'riderPose'
  | 'rearGrounded' | 'frontGrounded' | 'chassisVelX' | 'rearSlipMps' | 'motorcycleLanding'> & {
    timeMs: number;
    controls: ControlState;
    road: TrackDefinition;
  };

function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + normalizeAngle(b - a) * t;
}

function lerpPose(prev: BodyPose, curr: BodyPose, t: number): BodyPose {
  return {
    x: prev.x + (curr.x - prev.x) * t,
    y: prev.y + (curr.y - prev.y) * t,
    angle: lerpAngle(prev.angle, curr.angle, t),
  };
}

function interpolateRider(previous: RidingPose, current: RidingPose, alpha: number): RidingPose {
  const point = (key: 'hip' | 'shoulder' | 'elbow' | 'knee' | 'neck') => ({
    x: previous[key].x + (current[key].x - previous[key].x) * alpha,
    y: previous[key].y + (current[key].y - previous[key].y) * alpha,
  });
  return {
    hip: point('hip'), shoulder: point('shoulder'), elbow: point('elbow'),
    knee: point('knee'), neck: point('neck'),
    helmetAngle: lerpAngle(previous.helmetAngle, current.helmetAngle, alpha),
  };
}

export class PhysicsWorld {
  readonly timing: RaceTiming;
  private readonly cfg: PhysicsConfig;
  onRideStep?: (tick: RideTick) => void;
  private track: TrackDefinition;
  private fork?: { upper: Body; lower: Body };
  get ridingTrack(): TrackDefinition { return this.track; }
  get onBypass(): boolean { return this.track !== this.course; }
  get atFork(): boolean { return this.fork !== undefined; }

  private world!: World;
  private chassis!: Body;
  private rearWheel!: Body;
  private frontWheel!: Body;
  private rearJoint!: RevoluteJoint | WheelJoint;
  private frontJoint!: RevoluteJoint | WheelJoint;
  private suspension?: MotorcycleSuspension;
  private rider?: MotorcycleRider;
  private articulatedBodies: Body[] = [];
  private previousRider?: RidingPose;
  private currentRider?: RidingPose;
  private rearRoadTangent?: { x: number; y: number };
  private lastForwardSpeed = 0;
  private forwardAcceleration = 0;

  private accumulator = 0;
  private rearGroundContacts = 0;
  private frontGroundContacts = 0;
  private chassisGroundContacts = 0;
  private headGroundContacts = 0;

  private wasAirborne = false;
  private approachVx = 0;
  private approachVy = 0;
  private landingDrag = 0;
  private landingCooldown = 0;
  private brakeToStop = false;
  private reverseHold = 0;
  private airTime = 0;
  private airClearance = 0;
  private landingRecovery = 0;
  private landingEvent?: MotorcycleLanding;
  private throttlePressure = 0;
  private brakePressure = 0;
  private pendingLandingStrength = 0;
  private throttleSeconds = 0;
  private sandBreakaway = 0;

  private readonly propBodies = new Map<Body, {
    def: DynamicObstacleDef;
    prevPose: BodyPose;
    currPose: BodyPose;
  }>();
  private readonly propBreaks = new Map<Body, ObstacleBreak>();

  private upsideDownTimer = 0;
  private crashedReason: CrashReason | null = null;
  private finished = false;

  private prevChassis: BodyPose = { x: 0, y: 0, angle: 0 };
  private currChassis: BodyPose = { x: 0, y: 0, angle: 0 };
  private prevRear: BodyPose = { x: 0, y: 0, angle: 0 };
  private currRear: BodyPose = { x: 0, y: 0, angle: 0 };
  private prevFront: BodyPose = { x: 0, y: 0, angle: 0 };
  private currFront: BodyPose = { x: 0, y: 0, angle: 0 };

  constructor(private readonly course: TrackDefinition, config: PhysicsConfig = PHYSICS_CONFIG) {
    this.track = course;
    this.timing = new RaceTiming(course);
    this.cfg = config;
    this.reset();
  }

  public reset(override?: { startX?: number; startVx?: number }): void {
    this.track = this.course;
    this.fork = undefined;
    this.accumulator = 0;
    this.timing.reset();
    this.rearGroundContacts = 0;
    this.frontGroundContacts = 0;
    this.chassisGroundContacts = 0;
    this.headGroundContacts = 0;
    this.wasAirborne = false;
    this.approachVx = this.approachVy = 0;
    this.landingDrag = this.landingCooldown = 0;
    this.reverseHold = 0;
    this.brakeToStop = false;
    this.airTime = 0;
    this.airClearance = 0;
    this.landingRecovery = 0;
    this.landingEvent = undefined;
    this.throttlePressure = this.brakePressure = 0;
    this.pendingLandingStrength = 0;
    this.throttleSeconds = 0;
    this.sandBreakaway = 0;
    this.articulatedBodies = [];
    this.rearRoadTangent = undefined;
    this.lastForwardSpeed = override?.startVx ?? 0;
    this.forwardAcceleration = 0;
    this.propBodies.clear();
    this.propBreaks.clear();
    this.upsideDownTimer = 0;
    this.crashedReason = null;
    this.finished = false;

    this.world = new World({
      gravity: Vec2(0, this.cfg.world.gravityY),
    });

    this.buildTerrain();
    this.buildObstacles();
    this.buildBike(override);
    this.attachContactListeners();
    this.capturePoses(true);
  }

  private buildTerrain(): void {
    const fork = this.course.bypass;
    if (!fork) {
      this.addGround(this.course);
      return;
    }
    // Shared approaches retain all contacts. Only swap the two short chains
    // ahead of the rider, outside the solver and before either wheel arrives.
    this.addGround(this.course, -Infinity, fork.splitX);
    this.addGround(this.course, fork.joinX);
    this.fork = {
      upper: this.addGround(this.course, fork.splitX, fork.joinX),
      lower: this.addGround(fork.track, fork.splitX, fork.joinX, false),
    };
  }

  private addGround(road: TrackDefinition, from = -Infinity, to = Infinity, active = true): Body {
    const profile = terrainProfile(road);
    const first = lowerBoundX(profile, from);
    const last = Math.min(profile.length - 1, lowerBoundX(profile, to));
    const vertices = profile.slice(first, last + 1).map(p => Vec2(p.x, p.y));
    const chain = new ChainShape(vertices, false);
    if (first > 0) chain.setPrevVertex(Vec2(profile[first - 1]));
    if (last < profile.length - 1) chain.setNextVertex(Vec2(profile[last + 1]));
    const terrainBody = this.world.createBody({ type: 'static', active });
    terrainBody.setUserData('ground');
    terrainBody.createFixture({
      shape: chain,
      friction: ROAD_FRICTION,
      restitution: 0.02,
      filterCategoryBits: CAT_GROUND,
      filterMaskBits: CAT_CHASSIS | CAT_WHEEL | CAT_HEAD | CAT_PROP,
      userData: 'ground',
    });
    return terrainBody;
  }

  private chooseLane(x: number, vx: number): void {
    const fork = this.course.bypass;
    if (!this.fork || !fork || x < fork.gateX) return;
    // Lock once, including if the player stops or reverses in the passage.
    if (x < fork.splitX && Math.round(Math.hypot(vx, this.chassis.getLinearVelocity().y) * 3.6) <= fork.limitKmh) {
      this.fork.upper.setActive(false);
      this.fork.lower.setActive(true);
      this.track = fork.track;
    }
    this.fork = undefined;
  }

  private buildObstacles(): void {
    for (const prop of this.track.dynamicObstacles ?? []) {
      const groundY = sampleTrackHeight(this.track, prop.x);
      const body = this.world.createBody({
        type: 'dynamic',
        position: Vec2(prop.x, groundY + prop.yOffset),
        linearDamping: 0.15,
        angularDamping: 0.25,
        userData: prop.kind,
      });
      body.createFixture({
        shape: new BoxShape(prop.width * 0.5, prop.height * 0.5),
        density: prop.density,
        friction: 0.22,
        restitution: 0.28,
        filterCategoryBits: CAT_PROP,
        filterMaskBits: CAT_GROUND | CAT_CHASSIS | CAT_WHEEL | CAT_PROP,
        userData: 'dynamic-prop',
      });
      const pose = { x: body.getPosition().x, y: body.getPosition().y, angle: body.getAngle() };
      this.propBodies.set(body, {
        def: prop,
        prevPose: { ...pose },
        currPose: { ...pose },
      });
    }

    for (const saw of this.track.hazardSaws ?? []) {
      const sawBody = this.world.createBody({
        type: 'static',
        position: Vec2(saw.x, saw.y),
      });
      sawBody.createFixture({
        shape: new CircleShape(saw.dangerRadius),
        isSensor: true,
        filterCategoryBits: CAT_SENSOR,
        filterMaskBits: CAT_CHASSIS | CAT_WHEEL | CAT_HEAD,
        userData: 'hazard-saw',
      });
    }
  }

  private buildBike(override?: { startX?: number; startVx?: number }): void {
    const startX = override?.startX ?? this.track.startX;
    const startY = (override?.startX !== undefined
      ? sampleTrackHeight(this.track, startX) + 0.72
      : this.track.startY) + (this.cfg.suspension.rideHeightExtension ?? 0);
    const startVx = override?.startVx ?? 0;
    const cCfg = this.cfg.chassis;
    const wCfg = this.cfg.wheels;
    const sCfg = this.cfg.suspension;

    this.chassis = this.world.createBody({
      type: 'dynamic',
      position: Vec2(startX, startY),
      linearDamping: cCfg.linearDamping,
      angularDamping: cCfg.angularDamping,
      allowSleep: false,
    });
    if (startVx !== 0) {
      this.chassis.setLinearVelocity(Vec2(startVx, 0));
    }
    this.chassis.setUserData('chassis');

    // Main chassis hull aligned with visual bash plate & frame
    this.chassis.createFixture({
      shape: this.cfg.vehicleShape === 'jeep' ? new BoxShape(1.38, 0.27, Vec2(0, 0.12)) : new PolygonShape([
        Vec2(-0.62, -0.05),
        Vec2(0.62, -0.03),
        Vec2(0.56, 0.36),
        Vec2(-0.14, 0.42),
        Vec2(-0.72, 0.24),
      ]),
      density: 1.0,
      friction: cCfg.friction,
      restitution: cCfg.restitution,
      filterCategoryBits: CAT_CHASSIS,
      filterMaskBits: CAT_GROUND | CAT_SENSOR | CAT_PROP,
      userData: 'chassis-body',
    });

    if (this.cfg.vehicleShape === 'jeep') {
      this.chassis.createFixture({
        shape: new BoxShape(0.72, 0.53, Vec2(-0.18, 0.8)),
        density: 0.35, friction: 0.4, restitution: 0.03,
        filterCategoryBits: CAT_CHASSIS, filterMaskBits: CAT_GROUND | CAT_PROP,
        userData: 'jeep-cabin',
      });
    } else if (!this.cfg.motorcycle) {
    // Rider torso proxy (allows forgiving short scrapes without instant fail)
    this.chassis.createFixture({
      shape: new PolygonShape([
        Vec2(-0.34, 0.38),
        Vec2(0.18, 0.40),
        Vec2(0.10, 0.86),
        Vec2(-0.28, 0.82),
      ]),
      density: 0.35,
      friction: 0.4,
      restitution: 0.03,
      filterCategoryBits: CAT_CHASSIS,
      filterMaskBits: CAT_GROUND,
      userData: 'rider-torso',
    });

    // Rider helmet collider for valid head-ground impact detection
    this.chassis.createFixture({
      shape: new CircleShape(Vec2(-0.08, 1.04), 0.2),
      density: 0.15,
      friction: 0.45,
      restitution: 0.05,
      filterCategoryBits: CAT_HEAD,
      filterMaskBits: CAT_GROUND,
      userData: 'rider-head',
    });

    }
    this.chassis.setMassData({
      mass: cCfg.massKg,
      center: Vec2(cCfg.centerOfMassX, cCfg.centerOfMassY),
      I: cCfg.inertia,
    });

    const wheelDef = {
      density: wCfg.density,
      friction: wCfg.friction,
      restitution: wCfg.restitution,
      filterCategoryBits: CAT_WHEEL,
      filterMaskBits: CAT_GROUND | CAT_SENSOR | CAT_PROP,
    };

    this.rearWheel = this.world.createBody({
      type: 'dynamic',
      position: Vec2(startX + wCfg.rearOffsetX, startY + wCfg.rearOffsetY),
      angularDamping: wCfg.angularDamping,
      allowSleep: false,
    });
    if (startVx !== 0) {
      this.rearWheel.setLinearVelocity(Vec2(startVx, 0));
      this.rearWheel.setAngularVelocity(-startVx / wCfg.radius);
    }
    this.rearWheel.createFixture({
      shape: new CircleShape(wCfg.radius),
      ...wheelDef,
      userData: 'rear-wheel',
    });

    this.frontWheel = this.world.createBody({
      type: 'dynamic',
      position: Vec2(startX + wCfg.frontOffsetX, startY + wCfg.frontOffsetY),
      angularDamping: wCfg.angularDamping,
      allowSleep: false,
    });
    if (startVx !== 0) {
      this.frontWheel.setLinearVelocity(Vec2(startVx, 0));
      this.frontWheel.setAngularVelocity(-startVx / wCfg.radius);
    }
    this.frontWheel.createFixture({
      shape: new CircleShape(wCfg.radius),
      ...wheelDef,
      userData: 'front-wheel',
    });

    if (this.cfg.motorcycle) {
      this.suspension = new MotorcycleSuspension(this.world, this.chassis, this.rearWheel, this.frontWheel, this.cfg);
      this.rider = new MotorcycleRider(this.world, this.chassis, this.cfg, {
        ground: CAT_GROUND, chassis: CAT_CHASSIS, head: CAT_HEAD, sensor: CAT_SENSOR,
      });
      this.rearJoint = this.suspension.rearMotor;
      this.frontJoint = this.suspension.frontMotor;
      this.articulatedBodies = [this.chassis, this.rearWheel, this.frontWheel,
        this.suspension.arm, this.suspension.fork, ...this.rider.bodies];
      return;
    }

    const rearAnchor = this.rearWheel.getPosition();
    const rearAxis = Vec2(sCfg.axisX, sCfg.axisY);
    this.rearJoint = sCfg.rigidRearAxle
      ? new RevoluteJoint({ collideConnected: false }, this.chassis, this.rearWheel, rearAnchor)
      : new WheelJoint({
        frequencyHz: sCfg.rearFrequencyHz,
        dampingRatio: sCfg.rearDampingRatio,
        collideConnected: false,
      }, this.chassis, this.rearWheel, rearAnchor, rearAxis);
    this.world.createJoint(this.rearJoint);

    this.frontJoint = new WheelJoint(
      {
        motorSpeed: 0,
        maxMotorTorque: 0,
        enableMotor: false,
        frequencyHz: sCfg.frontFrequencyHz,
        dampingRatio: sCfg.frontDampingRatio,
        collideConnected: false,
      },
      this.chassis,
      this.frontWheel,
      this.frontWheel.getPosition(),
      sCfg.frontAxis ? Vec2(sCfg.frontAxis.x, sCfg.frontAxis.y) : rearAxis
    );
    this.world.createJoint(this.frontJoint);
  }

  private attachContactListeners(): void {
    const tagOf = (f: Fixture): unknown => f.getUserData();

    const classifyPair = (contact: Contact) => {
      const a = contact.getFixtureA();
      const b = contact.getFixtureB();
      const ta = tagOf(a);
      const tb = tagOf(b);
      return { ta, tb };
    };

    // Firm wood retains full grip. Sand gives briefly under the powered rear tire.
    const launchGripLoss = this.cfg.vehicleShape === 'jeep' ? .66
      : this.cfg.drive.progressivePedals ? MOTORCYCLE_TERRAIN_DRIVE.launchGripLoss : .74;
    const roadGrip = Math.sqrt(ROAD_FRICTION * this.cfg.wheels.friction);
    this.world.on('pre-solve', (contact) => {
      const { ta, tb } = classifyPair(contact);
      if (ta === 'dynamic-prop' || tb === 'dynamic-prop') {
        const a = contact.getFixtureA().getBody();
        const b = contact.getFixtureB().getBody();
        const prop = ta === 'dynamic-prop' ? a : b;
        const vehicle = ta === 'dynamic-prop' ? b : a;
        if (vehicle === this.chassis || vehicle === this.rearWheel || vehicle === this.frontWheel) {
          // Suppress the impulse before the solver can wedge the prop against the tire.
          contact.setEnabled(false);
          if (!this.propBreaks.has(prop)) {
            const def = this.propBodies.get(prop)!.def;
            const position = prop.getPosition();
            const propVelocity = prop.getLinearVelocity();
            const vehicleVelocity = vehicle.getLinearVelocity();
            const dx = vehicleVelocity.x - propVelocity.x;
            const dy = vehicleVelocity.y - propVelocity.y;
            const direction = (dx || position.x - this.chassis.getPosition().x) < 0 ? -1 : 1;
            this.propBreaks.set(prop, {
              id: def.id, kind: def.kind, width: def.width, height: def.height,
              x: position.x, y: position.y, angle: prop.getAngle(),
              direction, strength: Math.max(.25, Math.min(1, Math.hypot(dx, dy) / 12)),
            });
          }
        }
        return;
      }
      const other = ta === 'ground' ? tb : tb === 'ground' ? ta : null;
      if (other !== 'rear-wheel' && other !== 'front-wheel') return;
      const rear = other === 'rear-wheel';
      const wheel = rear ? this.rearWheel : this.frontWheel;
      const surface = roadSurfaceAt(this.track, wheel.getPosition().x);
      if (this.rider) {
        const normal = contact.getWorldManifold(null)?.normal;
        if (normal && rear) {
          const sign = normal.y < 0 ? -1 : 1;
          this.rearRoadTangent = { x: normal.y * sign, y: -normal.x * sign };
        }
        const loose = surface === 'sand' ? 1 : surface === 'dirt' ? .34 : 0;
        const base = surface === 'wood' ? .99 : surface === 'cobble' ? 1.08 : .93 - .19 * loose;
        const tireGrip = this.cfg.motorcycle?.looseGrip ?? 1;
        const breakawayLoss = surface === 'dirt' ? .99 : .82 * loose;
        const gain = base * (1 + (tireGrip - 1) * loose) -
          (rear ? breakawayLoss * this.sandBreakaway / tireGrip : 0);
        contact.setFriction(roadGrip * Math.max(.075, gain));
        return;
      }
      const gain = surface === 'wood' ? 1.04 : surface === 'sand' ? .88 : .97;
      const grip = gain - (rear ? launchGripLoss * this.sandBreakaway *
        (surface === 'sand' ? 1 : surface === 'dirt' ? .42 : 0) : 0);
      contact.setFriction(roadGrip * grip);
    });

    this.world.on('begin-contact', (contact) => {
      const { ta, tb } = classifyPair(contact);
      if ((ta === 'hazard-saw' && (tb === 'chassis-body' || tb === 'rear-wheel' || tb === 'front-wheel' || tb === 'rider-head')) ||
          (tb === 'hazard-saw' && (ta === 'chassis-body' || ta === 'rear-wheel' || ta === 'front-wheel' || ta === 'rider-head'))) {
        if (!this.crashedReason && !this.finished) {
          this.crashedReason = 'hazard_impact';
        }
        return;
      }

      if (ta === 'ground' || tb === 'ground') {
        const other = ta === 'ground' ? tb : ta;
        if (other === 'rear-wheel') this.rearGroundContacts++;
        else if (other === 'front-wheel') this.frontGroundContacts++;
        else if (other === 'chassis-body' || other === 'rider-torso') this.chassisGroundContacts++;
        else if (other === 'rider-head') this.headGroundContacts++;
      }
    });

    this.world.on('end-contact', (contact) => {
      const { ta, tb } = classifyPair(contact);
      if (ta === 'ground' || tb === 'ground') {
        const other = ta === 'ground' ? tb : ta;
        if (other === 'rear-wheel') this.rearGroundContacts = Math.max(0, this.rearGroundContacts - 1);
        else if (other === 'front-wheel') this.frontGroundContacts = Math.max(0, this.frontGroundContacts - 1);
        else if (other === 'chassis-body' || other === 'rider-torso') {
          this.chassisGroundContacts = Math.max(0, this.chassisGroundContacts - 1);
        } else if (other === 'rider-head') {
          this.headGroundContacts = Math.max(0, this.headGroundContacts - 1);
        }
      }
    });

    this.world.on('post-solve', (contact, impulse) => {
      if (this.crashedReason || this.finished) return;
      const { ta, tb } = classifyPair(contact);
      const isHeadGround =
        (ta === 'rider-head' && tb === 'ground') || (tb === 'rider-head' && ta === 'ground');
      if (!isHeadGround) return;

      const normalImpulses = impulse.normalImpulses;
      let maxNormal = 0;
      for (let i = 0; i < normalImpulses.length; i++) {
        if (normalImpulses[i] > maxNormal) maxNormal = normalImpulses[i];
      }
      if (maxNormal >= this.cfg.crash.headCrashMinImpact) {
        this.crashedReason = 'head_impact';
      }
    });
  }

  private capturePoses(syncPrev: boolean): void {
    const cPos = this.chassis.getPosition();
    const rPos = this.rearWheel.getPosition();
    const fPos = this.frontWheel.getPosition();

    this.currChassis = { x: cPos.x, y: cPos.y, angle: this.chassis.getAngle() };
    this.currRear = { x: rPos.x, y: rPos.y, angle: this.rearWheel.getAngle() };
    this.currFront = { x: fPos.x, y: fPos.y, angle: this.frontWheel.getAngle() };
    this.currentRider = this.rider?.capturePose();
    for (const [body, p] of this.propBodies) {
      const bp = body.getPosition();
      p.currPose = { x: bp.x, y: bp.y, angle: body.getAngle() };
      if (syncPrev) {
        p.prevPose = p.currPose;
      }
    }

    if (syncPrev) {
      this.prevChassis = this.currChassis;
      this.prevRear = this.currRear;
      this.prevFront = this.currFront;
      this.previousRider = this.currentRider;
    }
  }

  private rearSlip(): number {
    return this.rearGroundContacts > 0
      ? -this.rearWheel.getAngularVelocity() * this.cfg.wheels.radius - this.rearRollingSpeed() : 0;
  }

  public step(frameDt: number, controls: ControlState, allowControl: boolean, allowRunoff = false, driver?: Driver): PhysicsSnapshot {
    const clampedDt = Math.min(Math.max(0, frameDt), this.cfg.world.maxFrameDt);
    this.accumulator += clampedDt;
    const fixedDt = this.cfg.world.fixedDt;
    const brokenProps: ObstacleBreak[] = [];
    let strongestBreak: ObstacleBreak | undefined;

    while (this.accumulator + 1e-10 >= fixedDt) {
      this.prevChassis = this.currChassis;
      this.prevRear = this.currRear;
      this.prevFront = this.currFront;
      this.previousRider = this.currentRider;
      for (const p of this.propBodies.values()) {
        p.prevPose = p.currPose;
      }

      // capturePoses replaces each pose, so previous samples can share the old objects.
      const vxBefore = this.chassis.getLinearVelocity().x;
      if (this.fork) this.chooseLane(this.currChassis.x, vxBefore);
      if (driver && !this.finished && !this.crashedReason) {
        controls = driver({ chassis: this.currChassis, chassisVelX: vxBefore,
          rearGrounded: this.rearGroundContacts > 0, frontGrounded: this.frontGroundContacts > 0 }, fixedDt);
      }
      this.applyControls(controls, allowControl, fixedDt, allowRunoff);
      this.applyTerrainFollow();
      this.applySuspensionBumpStops();
      this.world.step(fixedDt, this.cfg.world.velocityIterations, this.cfg.world.positionIterations);
      for (const [body, hit] of this.propBreaks) {
        this.world.destroyBody(body);
        this.propBodies.delete(body);
        brokenProps.push(hit);
        if (!strongestBreak || hit.strength > strongestBreak.strength) strongestBreak = hit;
      }
      this.propBreaks.clear();
      if (!this.crashedReason && !this.finished) {
        const radius = this.cfg.wheels.radius;
        this.timing.advance(fixedDt, this.prevChassis.x, this.chassis.getPosition().x,
          vxBefore, this.chassis.getLinearVelocity().x, this.prevFront.x + radius,
          this.frontWheel.getPosition().x + radius);
        this.finished = this.timing.finishMs !== undefined;
      }
      const racing = this.onRideStep && !this.finished && !this.crashedReason;
      this.evaluateState(fixedDt);
      this.capturePoses(false);
      if (racing && !this.crashedReason) {
        const timeMs = this.timing.elapsedMs;
        this.onRideStep?.({
          timeMs, controls, road: this.track, chassis: this.currChassis,
          rearWheel: this.currRear, frontWheel: this.currFront, riderPose: this.currentRider,
          chassisVelX: this.chassis.getLinearVelocity().x,
          rearGrounded: this.rearGroundContacts > 0, frontGrounded: this.frontGroundContacts > 0,
          rearSlipMps: this.rearSlip(),
          motorcycleLanding: this.landingEvent?.timeMs === timeMs ? this.landingEvent : undefined,
        });
      }
      this.accumulator = Math.max(0, this.accumulator - fixedDt);
    }

    const alpha = Math.max(0, Math.min(1, this.accumulator / fixedDt));
    const chassisPose = lerpPose(this.prevChassis, this.currChassis, alpha);
    const rearPose = lerpPose(this.prevRear, this.currRear, alpha);
    const frontPose = lerpPose(this.prevFront, this.currFront, alpha);

    const dynamicProps = Array.from(this.propBodies.values(), p => {
      const pose = lerpPose(p.prevPose, p.currPose, alpha);
      return {
        id: p.def.id,
        kind: p.def.kind,
        x: pose.x,
        y: pose.y,
        angle: pose.angle,
        width: p.def.width,
        height: p.def.height,
      };
    });

    const vel = this.chassis.getLinearVelocity();
    const landing = this.pendingLandingStrength;
    this.pendingLandingStrength = 0;
    const motorcycleLanding = this.landingEvent;
    this.landingEvent = undefined;

    const rearCompression = this.suspension?.rearTravel ??
      (this.rearJoint instanceof WheelJoint ? this.rearJoint.getJointTranslation() : 0);
    const frontCompression = this.suspension?.frontTravel ??
      (this.frontJoint instanceof WheelJoint ? this.frontJoint.getJointTranslation() : 0);
    const longitudinalSlip = this.rearSlip();
    // Positive slip is a spinning tire. While braking, retain negative slip
    // so the existing sand skid sound can react to an actual loss of grip.
    const rearSlipMps = controls.brake && allowControl && this.rider ? longitudinalSlip : Math.max(0, longitudinalSlip);

    const progressSpan = Math.max(1, this.track.finishX - this.track.startX);
    const progressRatio = Math.max(
      0,
      Math.min(1, (chassisPose.x - this.track.startX) / progressSpan)
    );

    return {
      chassis: chassisPose,
      rearWheel: rearPose,
      frontWheel: frontPose,
      dynamicProps,
      brokenProps,
      chassisVelX: vel.x,
      chassisVelY: vel.y,
      chassisAngularVelocity: this.chassis.getAngularVelocity(),
      rearGrounded: this.rearGroundContacts > 0,
      frontGrounded: this.frontGroundContacts > 0,
      rearSlipMps,
      rearDriveRatio: this.cfg.motorcycle ? Math.max(0,
        (this.chassis.getAngularVelocity() - this.rearWheel.getAngularVelocity()) /
          this.cfg.drive.targetWheelOmega) : undefined,
      chassisGrounded: this.chassisGroundContacts > 0,
      justLandedStrength: landing,
      motorcycleLanding,
      justHitObstacleStrength: strongestBreak?.strength ?? 0,
      justHitObstacleKind: strongestBreak?.kind,
      crashedReason: this.crashedReason,
      finished: this.finished,
      progressRatio,
      suspensionCompressionRear: rearCompression,
      suspensionCompressionFront: frontCompression,
      riderPose: this.previousRider && this.currentRider
        ? interpolateRider(this.previousRider, this.currentRider, alpha) : undefined,
    };
  }

  /**
   * Planck's WheelJoint does not expose built-in prismatic translation limits.
   * Apply equal-and-opposite physical bump-stop & rebound-stop spring-damper forces
   * along the joint axis whenever travel exceeds [ -maxExtension, +maxCompression ].
   */
  private applySuspensionBumpStops(): void {
    if (this.suspension) {
      this.suspension.step();
      return;
    }
    if (this.rearJoint instanceof WheelJoint) {
      this.enforceSingleSuspensionStop(this.rearJoint, this.rearWheel);
    }
    if (this.frontJoint instanceof WheelJoint) this.enforceSingleSuspensionStop(this.frontJoint, this.frontWheel);
  }

  private enforceSingleSuspensionStop(joint: WheelJoint, wheel: Body): void {
    const sCfg = this.cfg.suspension;
    const translation = joint.getJointTranslation();

    const worldAxis = this.chassis.getWorldVector(joint.getLocalAxisA());
    const anchorA = joint.getAnchorA();
    const wheelCenter = wheel.getWorldCenter();

    const vChassisAtAnchor = this.chassis.getLinearVelocityFromWorldPoint(anchorA);
    const vWheel = wheel.getLinearVelocity();
    const relVAlongAxis =
      (vWheel.x - vChassisAtAnchor.x) * worldAxis.x +
      (vWheel.y - vChassisAtAnchor.y) * worldAxis.y;

    const invMassA = this.chassis.getMass() > 0 ? 1 / this.chassis.getMass() : 0;
    const invMassB = wheel.getMass() > 0 ? 1 / wheel.getMass() : 0;
    const invIA = this.chassis.getInertia() > 0 ? 1 / this.chassis.getInertia() : 0;
    const invIB = wheel.getInertia() > 0 ? 1 / wheel.getInertia() : 0;
    const rA = Vec2.sub(anchorA, this.chassis.getWorldCenter());
    const rAxAxis = rA.x * worldAxis.y - rA.y * worldAxis.x;
    const invEff = invMassA + invMassB + invIA * rAxAxis * rAxAxis;
    const effMass = invEff > 0 ? 1 / invEff : 0;

    const bottomConeStart = sCfg.maxCompression * 0.65;
    if (translation > bottomConeStart) {
      const coneRatio = Math.min(1.6, (translation - bottomConeStart) / (sCfg.maxCompression - bottomConeStart));
      const coneForce = -(sCfg.bumpStopStiffness * 0.85 * coneRatio * (translation - bottomConeStart) + Math.max(0, relVAlongAxis) * sCfg.bumpStopDamping * coneRatio);
      const fx = worldAxis.x * coneForce;
      const fy = worldAxis.y * coneForce;
      wheel.applyForce(Vec2(fx, fy), wheelCenter, true);
      this.chassis.applyForce(Vec2(-fx, -fy), anchorA, true);
    }

    if (translation > sCfg.maxCompression) {
      const excess = translation - sCfg.maxCompression;
      if (relVAlongAxis > 0 || excess > 0.002) {
        const targetVel = Math.max(0, relVAlongAxis) + Math.min(3.0, excess * 30);
        const jMag = -effMass * targetVel;
        const jx = worldAxis.x * jMag;
        const jy = worldAxis.y * jMag;
        wheel.applyLinearImpulse(Vec2(jx, jy), wheelCenter, true);
        this.chassis.applyLinearImpulse(Vec2(-jx, -jy), anchorA, true);
      }
    } else if (translation < -sCfg.maxExtension) {
      const droop = -sCfg.maxExtension - translation;
      const damp = Math.max(0, -relVAlongAxis) * sCfg.reboundStopDamping;
      const forceMag = sCfg.reboundStopStiffness * droop + damp;
      const fx = worldAxis.x * forceMag;
      const fy = worldAxis.y * forceMag;
      wheel.applyForce(Vec2(fx, fy), wheelCenter, true);
      this.chassis.applyForce(Vec2(-fx, -fy), anchorA, true);
    }
    void invIB;
  }

  private rearRollingSpeed(): number {
    const velocity = this.rearWheel.getLinearVelocity();
    if (this.rearRoadTangent && this.rearGroundContacts > 0) {
      return Vec2.dot(this.rearRoadTangent, velocity);
    }
    const x = this.rearWheel.getPosition().x;
    const rise = sampleTrackHeight(this.track, x + .3) - sampleTrackHeight(this.track, x - .3);
    return (.6 * velocity.x + rise * velocity.y) / Math.hypot(.6, rise);
  }

  private applyTerrainFollow(): void {
    const strength = this.cfg.motorcycle?.terrainFollow ?? 0;
    const airborneScale = this.cfg.motorcycle?.airborneGravityScale ?? 1;
    if (!this.cfg.motorcycle) return;
    const gap = (wheel: Body) => {
      const { x, y } = wheel.getPosition();
      return y - this.cfg.wheels.radius - sampleTrackHeight(this.track, x);
    };
    const gapAboveRoad = Math.min(gap(this.frontWheel), gap(this.rearWheel));
    const gapBlend = Math.max(0, Math.min(1, (gapAboveRoad - .065) / .42));
    const airborne = !this.rearGroundContacts && !this.frontGroundContacts;
    // Remember the free space achieved by both tires. A brief hop over a
    // ripple has less leverage, but descending never steals a correction.
    this.airClearance = airborne ? Math.max(this.airClearance, gapAboveRoad) : 0;
    const jumpBlend = airborne ? gapBlend * gapBlend * (3 - 2 * gapBlend) : 0;
    const nearRoad = 1 - Math.max(0, Math.min(1, (gapAboveRoad - .09) / .56));

    // The full bike and rider share the same vertical acceleration. Blend back
    // into the normal contact load near the ground to preserve tire traction.
    const gravityScale = 1 + (airborneScale - 1) * jumpBlend + strength * nearRoad ** 2 * (3 - 2 * nearRoad);
    for (const body of this.articulatedBodies) body.setGravityScale(gravityScale);
  }

  private applyControls(controls: ControlState, allowControl: boolean, dt: number, allowRunoff: boolean): void {
    const drive = this.cfg.drive;
    const balance = this.cfg.balance;
    const vel = this.chassis.getLinearVelocity();
    const grounded = this.rearGroundContacts > 0 || this.frontGroundContacts > 0;
    const canDrive = allowControl && !this.crashedReason && (!this.finished || allowRunoff);
    const driving = canDrive && controls.throttle && !controls.brake;
    const motorcycle = this.cfg.vehicleShape !== 'jeep';
    const tuneBike = this.cfg.motorcycle;
    const engineResponse = tuneBike?.engineResponse ?? 1;
    const tune = MOTORCYCLE_TERRAIN_DRIVE;
    const launchSeconds = motorcycle ? tune.launchSeconds : .58;
    const launchSpeed = motorcycle ? tune.launchFadeSpeed : 5;
    const x = this.chassis.getPosition().x;
    const slope = this.roadAngleAt(x);
    const grade = grounded && motorcycle ? Math.sin(slope) : 0;
    const progressive = motorcycle && drive.progressivePedals;
    const launchDelay = progressive ? .12 : 0;
    this.sandBreakaway = driving
      ? Math.max(0, 1 - Math.max(0, this.throttleSeconds - launchDelay) / (launchSeconds - launchDelay))
        * Math.max(0, 1 - Math.abs(vel.x) / launchSpeed)
      : 0;
    // Feathering the throttle shouldn't restart a full standing burnout.
    this.throttleSeconds = driving ? Math.min(launchSeconds, this.throttleSeconds + dt)
      : tuneBike ? Math.max(0, this.throttleSeconds - dt * 2.5) : 0;

    const braking = canDrive && controls.brake;
    const precision = tuneBike?.pitchControl ?? 0;
    this.throttlePressure += (Number(driving) - this.throttlePressure) *
      (1 - Math.exp(-dt / (driving ? (grounded && tuneBike ? .087 : .108) : .039)));
    this.brakePressure += (Number(braking) - this.brakePressure) *
      (1 - Math.exp(-dt / (braking ? .115 - precision * .065 : .055)));
    const throttlePower = progressive ? .25 + .75 * this.throttlePressure : 1;
    const brakePower = progressive ? .23 + .77 * this.brakePressure : 1;
    const manualShift = Number(controls.leanRight) - Number(controls.leanLeft);
    if (this.rider) {
      const acceleration = (vel.x - this.lastForwardSpeed) / dt;
      this.lastForwardSpeed = vel.x;
      this.forwardAcceleration += (Math.max(-18, Math.min(18, acceleration)) - this.forwardAcceleration) *
        (1 - Math.exp(-13 * dt));
      const pedalShift = braking ? -.50 : driving ? .54 : 0;
      const shift = canDrive ? manualShift || pedalShift * (grounded ? .88 : 1) : 0;
      this.rider.step(dt, shift, this.forwardAcceleration, grounded ? slope : 0);
    }
    // A stop and a reverse command must be separate presses. Holding a brake
    // through zero speed keeps both tires braked instead of surging backwards.
    if (!braking) {
      this.brakeToStop = false;
      this.reverseHold = 0;
    } else if (vel.x > .35 || !grounded || controls.throttle) {
      this.brakeToStop = true;
    } else if (!this.brakeToStop) {
      this.reverseHold += dt;
    }

    if (!canDrive) {
      this.rearJoint.enableMotor(true);
      this.rearJoint.setMotorSpeed(0);
      this.rearJoint.setMaxMotorTorque(drive.brakeTorque * 0.4);
      this.frontJoint.enableMotor(true);
      this.frontJoint.setMotorSpeed(0);
      this.frontJoint.setMaxMotorTorque(drive.brakeTorque * 0.4);
      return;
    }

    if (grade !== 0 && !this.rider) {
      // Enhance gravity along the contact tangent, independently of jumping and landing.
      const mass = this.chassis.getMass() + this.rearWheel.getMass() + this.frontWheel.getMass();
      const force = mass * this.cfg.world.gravityY * tune.extraGradeGravity * Math.max(-.6, Math.min(.6, grade));
      this.chassis.applyForceToCenter(Vec2(Math.cos(slope) * force, grade * force), true);
    }
    const descent = Math.max(0, -grade);
    const governor = drive.speedGovernorMps === undefined ? undefined
      : drive.speedGovernorMps + Math.min(tune.maxDescentBoostMps, descent * 8);
    if (governor !== undefined && vel.x > governor && (!motorcycle || grounded)) {
      this.chassis.applyForceToCenter(Vec2(-(vel.x - governor) * this.chassis.getMass() * 8, 0), true);
    }

    if (controls.brake) {
      if (tuneBike && !grounded) {
        this.rearJoint.enableMotor(true);
        this.rearJoint.setMotorSpeed(0);
        this.rearJoint.setMaxMotorTorque(drive.brakeTorque * .30 * brakePower);
        this.frontJoint.enableMotor(false);
      } else if (vel.x > .35 || (tuneBike && (this.brakeToStop || this.reverseHold < .23))) {
        // Active braking while moving forward
        this.rearJoint.enableMotor(true);
        this.rearJoint.setMotorSpeed(0);
        this.rearJoint.setMaxMotorTorque(drive.brakeTorque * brakePower * (this.rider ? .64 : 1));
        this.frontJoint.enableMotor(true);
        this.frontJoint.setMotorSpeed(0);
        this.frontJoint.setMaxMotorTorque(drive.brakeTorque * brakePower * (this.rider ? 1.03 : .72));
      } else {
        // Gentle low-speed reverse to recover if needed
        this.rearJoint.enableMotor(true);
        this.rearJoint.setMotorSpeed(drive.targetWheelOmega * 0.25);
        this.rearJoint.setMaxMotorTorque(drive.maxMotorTorque * 0.55 * brakePower);
        this.frontJoint.enableMotor(false);
      }
    } else if (controls.throttle) {
      const rearGrounded = this.rearGroundContacts > 0;
      const surface = roadSurfaceAt(this.track, this.rearWheel.getPosition().x);
      const looseGround = rearGrounded && surface !== 'wood';
      const rollingSpeed = rearGrounded ? this.rearRollingSpeed() : 0;
      // The rear wheel can overrun the engine on a descent without the motor braking it.
      const overrunning = rearGrounded && descent > .035 &&
        rollingSpeed > drive.targetWheelOmega * this.cfg.wheels.radius + .08;
      this.rearJoint.enableMotor(!overrunning);
      // Give the driven tire noticeable overspeed while the soil is breaking away.
      // Its target converges back to rolling speed as grip returns.
      const launchSlip = tuneBike
        ? (4.15 + .32 * (engineResponse - 1)) * (surface === 'sand' ? 1 : surface === 'dirt' ? .56 : .075) /
          (tuneBike.looseGrip ?? 1)
        : (motorcycle ? tune.launchSlipMps : 1.05) * (surface === 'dirt' ? .48 : 1);
      const looseTarget = looseGround
        ? (Math.max(0, rollingSpeed) + .65 + launchSlip * this.sandBreakaway) / this.cfg.wheels.radius
          + this.chassis.getAngularVelocity()
        : drive.targetWheelOmega;
      // In the sheltered wash the rear tire sinks into a deeper band of
      // loose sand. Ease into the shorter effective gearing at both edges.
      const drift = this.track.deepSand;
      const depth = drift && rearGrounded ? Math.max(0, Math.min(1, (x - drift[0]) / 5, (drift[1] - x) / 5)) : 0;
      const targetOmega = tuneBike && !rearGrounded
        ? drive.targetWheelOmega * (1.24 + .105 * (engineResponse - 1))
        : Math.max(0, Math.min(drive.targetWheelOmega * (1 - .21 * depth), looseTarget));
      this.rearJoint.setMotorSpeed(-targetOmega);
      if (tuneBike && !rearGrounded && this.rearJoint instanceof RevoluteJoint) {
        // Opening the throttle must never slow an already faster wheel at takeoff.
        this.rearJoint.enableMotor(this.rearJoint.getJointSpeed() > -targetOmega);
      }
      // Wide pull at low RPM, then a soft rolloff before the speed limiter.
      const speedFraction = Math.max(0, rollingSpeed) / (this.cfg.wheels.radius * drive.targetWheelOmega);
      const powerBand = this.rider && rearGrounded ? 1 - .18 * Math.max(0, Math.min(1, (speedFraction - .63) / .37)) : 1;
      const pitchToRoad = normalizeAngle(this.chassis.getAngle() - slope);
      const wheelieLoad = tuneBike && rearGrounded && !this.frontGroundContacts
        ? Math.max(0, Math.min(1, (pitchToRoad - .16) / .20)) : 0;
      this.rearJoint.setMaxMotorTorque(drive.maxMotorTorque * throttlePower * powerBand * (1 - .62 * wheelieLoad) *
        (tuneBike && !rearGrounded ? .44 : 1));
      this.frontJoint.enableMotor(false);
    } else {
      this.rearJoint.enableMotor(true);
      this.rearJoint.setMotorSpeed(0);
      this.rearJoint.setMaxMotorTorque(drive.coastDragTorque * (1 - Math.min(.58, descent * 2.5)));
      this.frontJoint.enableMotor(false);
    }

    // Limited helper torque for balance (CCW = + lean back, CW = - lean forward)
    const leanStrength = grounded ? balance.groundLeanTorque : balance.airLeanTorque;
    const omega = this.chassis.getAngularVelocity();

    if (controls.leanLeft && !controls.leanRight) {
      if (omega < balance.maxAngularSpeed) {
        this.chassis.applyTorque(leanStrength, true);
      }
    } else if (controls.leanRight && !controls.leanLeft) {
      if (omega > -balance.maxAngularSpeed) {
        this.chassis.applyTorque(-leanStrength, true);
      }
    } else if (tuneBike && !grounded) {
      this.chassis.applyTorque(motorcycleAirPitch(driving, braking, omega,
        braking ? brakePower : throttlePower, this.chassis.getInertia(), engineResponse, this.airTime, this.airClearance,
        tuneBike.pitchControl), true);
    } else {
      // The game keeps limited pitch help for two-pedal play. Landings and
      // contacts still resolve in Planck, and the rider reacts through joints.
      const torqueScale = tuneBike ? 4.7 : 1;
      const effectiveInertia = this.chassis.getInertia() * (this.rider ? torqueScale / 5 : 1);
      const torque = pedalPitchTorque(controls.throttle, controls.brake, grounded, this.chassis.getAngle(),
        slope, omega, effectiveInertia, controls.brake ? brakePower : throttlePower, torqueScale);
      const lift = tuneBike && driving && this.rearGroundContacts > 0
        ? motorcycleLaunchLift(vel.x, this.chassis.getAngle(), slope, omega, throttlePower,
          engineResponse, tuneBike.looseGrip ?? 1, tuneBike.terrainFollow ?? 0) : 0;
      this.chassis.applyTorque(torque + lift, true);
    }
  }

  private roadAngleAt(x: number): number {
    return Math.atan2(sampleTrackHeight(this.track, x + .6) - sampleTrackHeight(this.track, x - .6), 1.2);
  }

  private evaluateState(dt: number): void {
    const pos = this.chassis.getPosition();
    const vel = this.chassis.getLinearVelocity();

    this.landingCooldown = Math.max(0, this.landingCooldown - dt);
    const anyWheelGrounded = this.rearGroundContacts > 0 || this.frontGroundContacts > 0;
    if (!anyWheelGrounded) {
      this.wasAirborne = true;
      this.airTime += dt;
      // Capture velocity before the contact solver slows the bike.
      this.approachVx = vel.x;
      this.approachVy = vel.y;
    } else if (this.wasAirborne) {
      const roadAngle = this.roadAngleAt(pos.x);
      const impact = Math.max(0, this.approachVx * Math.sin(roadAngle) - this.approachVy * Math.cos(roadAngle));
      if (impact > 2.4 && this.landingCooldown === 0) {
        this.pendingLandingStrength = Math.max(this.pendingLandingStrength, impact);
      }
      if (this.cfg.vehicleShape !== 'jeep' && !this.crashedReason && !this.finished &&
        this.airTime >= .12 && this.landingCooldown === 0 && impact >= .8 && vel.x > 2.5) {
        const pitchError = normalizeAngle(this.chassis.getAngle() - roadAngle);
        const error = Math.abs(pitchError);
        const suspension = this.cfg.motorcycle?.landingControl ?? 0;
        const clean = error <= .28 + suspension * .11 && impact < (this.track.cleanLandingImpactLimit ?? 8) * (1 + suspension);
        this.landingEvent = { x: pos.x, quality: clean ? 'clean' : 'rough', pitchError, airSeconds: this.airTime, timeMs: this.timing.elapsedMs };
        // A short bounce on the same landing cannot erase a rough result.
        this.landingCooldown = .58;
        if (!clean && error < (this.rider ? 1.10 : .86) && this.headGroundContacts === 0) {
          const retained = (this.rider ? .88 + .07 * suspension : .92) -
            Math.min(.12, Math.max(0, error - .28) * .22) * (1 - suspension);
          this.landingRecovery = RECOVERY_SECONDS;
          this.landingDrag = -Math.log(retained) / this.landingRecovery;
        }
      }
      this.wasAirborne = false;
      this.airTime = 0;
      this.airClearance = 0;
    }
    if (this.landingRecovery > 0) {
      const firstContact = this.landingRecovery === RECOVERY_SECONDS;
      const duration = Math.min(this.landingRecovery, dt);
      this.landingRecovery -= duration;
      if (anyWheelGrounded) {
        // Dissipate forward speed over the suspension stroke. The tire solver
        // owns the normal component, even on a steep downhill landing.
        const slope = this.roadAngleAt(pos.x);
        const tx = Math.cos(slope), ty = Math.sin(slope);
        // Part of the energy is lost at contact, the rest as the suspension settles.
        const impulse = firstContact ? .38 * RECOVERY_SECONDS : 0;
        const loss = Math.max(0, tx * vel.x + ty * vel.y) *
          (1 - Math.exp(-this.landingDrag * (impulse + .62 * duration)));
        const bodies = this.articulatedBodies.length ? this.articulatedBodies : [this.chassis, this.rearWheel, this.frontWheel];
        for (const body of bodies) {
          const speed = body.getLinearVelocity();
          body.setLinearVelocity(Vec2(speed.x - tx * loss, speed.y - ty * loss));
        }
        this.chassis.setAngularVelocity(this.chassis.getAngularVelocity() * Math.exp(-4 * duration));
      }
    }

    if (this.crashedReason || this.finished) return;

    if (pos.y < this.cfg.crash.outOfBoundsY) {
      this.crashedReason = 'out_of_bounds';
      return;
    }

    // Sustained upside-down flip detection
    const tilt = Math.abs(normalizeAngle(this.chassis.getAngle()));
    const touchingGround = this.chassisGroundContacts > 0 || this.headGroundContacts > 0 || anyWheelGrounded;
    if (tilt > this.cfg.crash.upsideDownAngleRad && touchingGround) {
      this.upsideDownTimer += dt;
      if (this.upsideDownTimer >= this.cfg.crash.upsideDownGraceSeconds) {
        this.crashedReason = 'sustained_flip';
      }
    } else {
      this.upsideDownTimer = Math.max(0, this.upsideDownTimer - dt * 2.5);
    }
  }
}
