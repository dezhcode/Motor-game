import { PrismaticJoint, RevoluteJoint, Vec2, type Body, type World } from 'planck';
import type { PhysicsConfig } from '../config/physicsConfig';
import { motorcycleGeometry } from './motorcycleGeometry';

export function springRates(mass: number, hz: number, ratio: number) {
  const omega = 2 * Math.PI * hz;
  return { stiffness: mass * omega * omega, damping: 2 * ratio * mass * omega };
}

export class MotorcycleSuspension {
  readonly frontMotor: RevoluteJoint;
  readonly rearMotor: RevoluteJoint;
  readonly fork: Body;
  readonly arm: Body;

  private readonly frontSlide: PrismaticJoint;
  private readonly armPivot: RevoluteJoint;
  private readonly shockChassis: Vec2;
  private readonly shockArm: Vec2;
  private readonly shockLength: number;
  private readonly rearRate: ReturnType<typeof springRates>;
  private readonly frontRate: ReturnType<typeof springRates>;

  constructor(world: World, private readonly frame: Body, rear: Body, front: Body, private readonly cfg: PhysicsConfig) {
    const { suspension: s, wheels: w } = cfg;
    const anchors = motorcycleGeometry(w, s.rideHeightExtension);
    const pivot = frame.getWorldPoint(anchors.swingarm);
    const rearAxle = rear.getPosition(), frontAxle = front.getPosition();
    const relativeRear = Vec2.sub(rearAxle, pivot);
    const frontAxis = Vec2(s.frontAxis ?? { x: 0, y: 1 });
    this.fork = world.createDynamicBody({ position: frontAxle, allowSleep: false });
    this.fork.setMassData({ mass: 3.5, center: Vec2.zero(), I: .12 });
    this.arm = world.createDynamicBody({ position: pivot, allowSleep: false });
    this.arm.setMassData({ mass: 5.5, center: Vec2.mul(.53, relativeRear), I: .42 });
    this.fork.setLinearVelocity(front.getLinearVelocity());
    this.arm.setLinearVelocity(rear.getLinearVelocity());

    this.frontSlide = new PrismaticJoint({
      enableLimit: true,
      lowerTranslation: -s.maxExtension,
      upperTranslation: s.maxCompression,
    }, frame, this.fork, frontAxle, frontAxis);
    this.frontMotor = new RevoluteJoint({}, this.fork, front, frontAxle);

    // In Planck positive rotation is CCW. A rear wheel behind the pivot rises
    // when the arm angle decreases. Derive angle stops from vertical axle travel.
    const rest = Math.atan2(relativeRear.y, -relativeRear.x);
    const length = relativeRear.length();
    const stop = (travel: number) => rest - Math.asin(Math.max(-.99, Math.min(.99, (relativeRear.y + travel) / length)));
    this.armPivot = new RevoluteJoint({
      enableLimit: true,
      // The progressivity comes from the bump stop; reserve a little travel
      // for solver compliance while the grounded tire takes a hard impact.
      lowerAngle: stop(s.maxCompression - .025),
      upperAngle: stop(-s.maxExtension),
    }, frame, this.arm, pivot);
    this.rearMotor = new RevoluteJoint({}, this.arm, rear, rearAxle);
    for (const joint of [this.frontSlide, this.frontMotor, this.armPivot, this.rearMotor]) world.createJoint(joint);

    this.shockChassis = Vec2(anchors.shockTop);
    this.shockArm = this.arm.getLocalPoint(frame.getWorldPoint(anchors.shockBottom));
    this.shockLength = Vec2.distance(this.shockChassis, Vec2(anchors.shockBottom));

    const supportedMass = cfg.chassis.massKg + cfg.motorcycle!.riderMassKg;
    const shockAxis = Vec2.sub(this.shockChassis, Vec2(anchors.shockBottom));
    shockAxis.normalize();
    const shockLever = Vec2.cross(this.shockArm, shockAxis);
    const motionRatio = Math.abs(shockLever / relativeRear.x);
    // Translate a wheel-rate target into the axial rate of the angled rear shock.
    this.rearRate = springRates(supportedMass * .57 / (motionRatio * motionRatio), s.rearFrequencyHz, s.rearDampingRatio);
    this.frontRate = springRates(supportedMass * .43, s.frontFrequencyHz, s.frontDampingRatio);
  }

  get frontTravel(): number {
    return this.frontSlide.getJointTranslation();
  }

  get rearTravel(): number {
    return this.frame.getLocalPoint(this.rearMotor.getAnchorB()).y - this.cfg.wheels.rearOffsetY;
  }

  step(): void {
    const s = this.cfg.suspension;
    const axis = this.frame.getWorldVector(this.frontSlide.getLocalAxisA());
    const frontA = this.frontSlide.getAnchorA(), frontB = this.frontSlide.getAnchorB();
    const frontCompression = this.frontTravel;
    const frontSpeed = Vec2.dot(Vec2.sub(this.fork.getLinearVelocityFromWorldPoint(frontB),
      this.frame.getLinearVelocityFromWorldPoint(frontA)), axis);
    const frontBump = Math.max(0, frontCompression - s.maxCompression * .68);
    const frontForce = -this.frontRate.stiffness * frontCompression -
      this.frontRate.damping * (frontSpeed > 0 ? .79 : 1.12) * frontSpeed -
      s.bumpStopStiffness * frontBump * frontBump / s.maxCompression;
    this.applyPair(this.fork, frontA, frontB, axis, frontForce);

    const rearA = this.frame.getWorldPoint(this.shockChassis), rearB = this.arm.getWorldPoint(this.shockArm);
    const shock = Vec2.sub(rearB, rearA);
    const length = shock.normalize();
    const rearSpeed = Vec2.dot(Vec2.sub(this.arm.getLinearVelocityFromWorldPoint(rearB),
      this.frame.getLinearVelocityFromWorldPoint(rearA)), shock);
    const shockCompression = this.shockLength - length;
    const rearBump = Math.max(0, this.rearTravel - s.maxCompression * .54);
    const rearBumpRatio = rearBump / s.maxCompression;
    const rearForce = this.rearRate.stiffness * shockCompression -
      this.rearRate.damping * (rearSpeed < 0 ? .69 : 1) * rearSpeed +
      s.bumpStopStiffness * rearBump * rearBumpRatio +
      Math.max(0, -rearSpeed) * s.bumpStopDamping * rearBumpRatio * 6;
    this.applyPair(this.arm, rearA, rearB, shock, rearForce);
  }

  private applyPair(part: Body, frameAnchor: Vec2, partAnchor: Vec2, axis: Vec2, amount: number): void {
    const force = Vec2.mul(Math.max(-14000, Math.min(14000, amount)), axis);
    part.applyForce(force, partAnchor, true);
    this.frame.applyForce(Vec2.neg(force), frameAnchor, true);
  }
}
