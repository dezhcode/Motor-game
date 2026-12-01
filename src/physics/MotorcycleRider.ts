import { BoxShape, CircleShape, PrismaticJoint, RevoluteJoint, Vec2, type Body, type World } from 'planck';
import { solveTwoBone } from '../artwork/rigGeometry';
import type { PhysicsConfig } from '../config/physicsConfig';
import { motorcycleGeometry, type RigPoint } from './motorcycleGeometry';
import { springRates } from './MotorcycleSuspension';

export type RidingPose = Record<'hip' | 'shoulder' | 'elbow' | 'knee' | 'neck', RigPoint> & { helmetAngle: number };

const angleTo = (start: RigPoint, end: RigPoint) => Math.atan2(end.y - start.y, end.x - start.x);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const limit = (value: number, lower: number, upper: number) => Math.max(lower, Math.min(upper, value));

interface Limb {
  lower: Body;
  root: RevoluteJoint;
  hinge: RevoluteJoint;
  rootRest: number;
  hingeRest: number;
  upperLength: number;
  lowerLength: number;
  bend: 1 | -1;
  socket: Vec2;
  target: Vec2;
  tip: Vec2;
  attachment: ReturnType<typeof springRates>;
}

/** One side-view skeleton. Left and right limb masses are combined per rigid link. */
export class MotorcycleRider {
  readonly bodies: Body[] = [];
  private readonly rest: ReturnType<typeof motorcycleGeometry>;
  private readonly pelvis: Body;
  private readonly torso: Body;
  private readonly head: Body;
  private readonly seat: PrismaticJoint;
  private readonly spine: RevoluteJoint;
  private readonly neck: RevoluteJoint;
  private readonly arm: Limb;
  private readonly leg: Limb;
  private readonly seatRate: ReturnType<typeof springRates>;
  private weightShift = 0;

  constructor(
    private readonly world: World, private readonly frame: Body, cfg: PhysicsConfig,
    collision: { ground: number; chassis: number; head: number; sensor: number },
  ) {
    const { riderMassKg } = cfg.motorcycle!;
    this.rest = motorcycleGeometry(cfg.wheels, cfg.suspension.rideHeightExtension);
    const p = this.rest;
    this.pelvis = this.link(p.hip, 0, riderMassKg * .14, .025);
    this.torso = this.link(p.hip, 0, riderMassKg * .37, .16, Vec2.mul(.43, Vec2.sub(Vec2(p.neck), Vec2(p.hip))));
    this.head = this.link(p.neck, 0, riderMassKg * .075, .032, Vec2.sub(Vec2(p.helmet), Vec2(p.neck)));
    this.torso.createFixture({
      shape: new BoxShape(.155, .188, Vec2.sub(Vec2(p.shoulder), Vec2(p.hip)).mul(.53), -.43),
      friction: .4, filterCategoryBits: collision.chassis, filterMaskBits: collision.ground, userData: 'rider-torso',
    });
    this.head.createFixture({
      shape: new CircleShape(Vec2.sub(Vec2(p.helmet), Vec2(p.neck)), .17),
      friction: .4, filterCategoryBits: collision.head,
      filterMaskBits: collision.ground | collision.sensor, userData: 'rider-head',
    });

    this.seat = new PrismaticJoint({ enableLimit: true, lowerTranslation: -.075, upperTranslation: .045 },
      frame, this.pelvis, frame.getWorldPoint(p.hip), Vec2(0, 1));
    this.spine = this.hinge(this.pelvis, this.torso, p.hip, -.37, .29, riderMassKg * 2.4);
    this.neck = this.hinge(this.torso, this.head, p.neck, -.24, .24, riderMassKg * .38);
    for (const joint of [this.seat, this.spine, this.neck]) world.createJoint(joint);

    this.arm = this.makeLimb(this.torso, p.hip, p.shoulder, p.elbow, p.grip, riderMassKg * .115, -.32, 1.12, 8);
    this.leg = this.makeLimb(this.pelvis, p.hip, p.hip, p.knee, p.peg, riderMassKg * .30, -.92, .48, 6);
    this.seatRate = springRates(riderMassKg * .70, 3.4, .82);
  }

  private link(point: RigPoint, angle: number, mass: number, inertiaPerKg: number, center = Vec2.zero()): Body {
    const body = this.world.createDynamicBody({
      position: this.frame.getWorldPoint(point),
      angle: this.frame.getAngle() + angle,
      angularDamping: .35,
      allowSleep: false,
    });
    body.setMassData({ mass, center, I: mass * (inertiaPerKg + center.lengthSquared()) });
    body.setLinearVelocity(this.frame.getLinearVelocityFromWorldPoint(body.getWorldCenter()));
    this.bodies.push(body);
    return body;
  }

  private hinge(a: Body, b: Body, point: RigPoint, lower: number, upper: number, torque: number) {
    return new RevoluteJoint({
      enableLimit: true, lowerAngle: lower, upperAngle: upper, enableMotor: true, maxMotorTorque: torque,
    }, a, b, this.frame.getWorldPoint(point));
  }

  private makeLimb(
    parent: Body, parentOrigin: RigPoint, start: RigPoint, middle: RigPoint, end: RigPoint,
    mass: number, lower: number, upper: number, frequency: number,
  ): Limb {
    const upperLength = Math.hypot(middle.x - start.x, middle.y - start.y);
    const lowerLength = Math.hypot(end.x - middle.x, end.y - middle.y);
    const rootRest = angleTo(start, middle);
    const lowerAngle = angleTo(middle, end);
    const upperBody = this.link(start, rootRest, mass * .56, upperLength ** 2 / 12, Vec2(upperLength / 2, 0));
    const lowerBody = this.link(middle, lowerAngle, mass * .44, lowerLength ** 2 / 12, Vec2(lowerLength / 2, 0));
    const root = this.hinge(parent, upperBody, start, -.85, .85, mass * 1.15);
    const hinge = this.hinge(upperBody, lowerBody, middle, lower, upper, mass * 1.65);
    this.world.createJoint(root);
    this.world.createJoint(hinge);
    const cross = (end.x - start.x) * (middle.y - start.y) - (end.y - start.y) * (middle.x - start.x);
    return {
      lower: lowerBody, root, hinge, rootRest, hingeRest: wrap(lowerAngle - rootRest),
      upperLength, lowerLength, bend: cross >= 0 ? 1 : -1,
      socket: Vec2.sub(Vec2(start), Vec2(parentOrigin)), target: Vec2(end), tip: Vec2(lowerLength, 0),
      attachment: springRates(lowerBody.getMass(), frequency, .79),
    };
  }

  step(dt: number, shift: number, acceleration: number, roadPitch: number): void {
    this.weightShift += (shift - this.weightShift) * (1 - Math.exp(-10 * dt));
    const chassisAngle = this.frame.getAngle();
    const relativePitch = wrap(chassisAngle - roadPitch);
    const spineTarget = -.27 * this.weightShift + limit(-acceleration * .011, -.08, .08);
    this.servo(this.spine, spineTarget, 12, 3.6);
    this.servo(this.neck, limit(-this.spine.getJointAngle() * .57 - relativePitch * .20, -.18, .18), 13, 3.6);

    const seatA = this.seat.getAnchorA(), seatB = this.seat.getAnchorB();
    const up = this.frame.getWorldVector(Vec2(0, 1));
    const speed = Vec2.dot(Vec2.sub(this.pelvis.getLinearVelocityFromWorldPoint(seatB),
      this.frame.getLinearVelocityFromWorldPoint(seatA)), up);
    const force = -this.seatRate.stiffness * (this.seat.getJointTranslation() + .018) - this.seatRate.damping * speed;
    this.applyPair(this.pelvis, seatB, seatA, Vec2.mul(limit(force, -4200, 4200), up));
    this.updateLimb(this.arm, this.torso);
    this.updateLimb(this.leg, this.pelvis);
  }

  private servo(hinge: RevoluteJoint, target: number, rate: number, maxSpeed: number): void {
    const error = target - hinge.getJointAngle();
    hinge.setMotorSpeed(limit(error * rate, -maxSpeed, maxSpeed));
  }

  private updateLimb(limb: Limb, parent: Body): void {
    const root = parent.getWorldPoint(limb.socket);
    const target = this.frame.getWorldPoint(limb.target);
    const { joint, end } = solveTwoBone(root, target, limb.upperLength, limb.lowerLength, limb.bend);
    const upperAngle = angleTo(root, joint), lowerAngle = angleTo(joint, end);
    this.servo(limb.root, wrap(upperAngle - parent.getAngle() - limb.rootRest), 15, 5);
    this.servo(limb.hinge, wrap(lowerAngle - upperAngle - limb.hingeRest), 16, 5);

    // Hands/feet are force-coupled to the moving frame anchors, with some
    // compliance for impacts. Reactions also load the bars and pegs.
    const tip = limb.lower.getWorldPoint(limb.tip);
    const speed = Vec2.sub(this.frame.getLinearVelocityFromWorldPoint(target),
      limb.lower.getLinearVelocityFromWorldPoint(tip));
    const delta = Vec2.sub(target, tip);
    const force = Vec2.mul(limb.attachment.stiffness, delta).add(Vec2.mul(limb.attachment.damping, speed));
    const magnitude = force.length();
    if (magnitude > 1500) force.mul(1500 / magnitude);
    this.applyPair(limb.lower, tip, target, force);
  }

  private applyPair(part: Body, a: Vec2, b: Vec2, force: Vec2): void {
    part.applyForce(force, a, true);
    this.frame.applyForce(Vec2.neg(force), b, true);
  }

  capturePose(): RidingPose {
    const hip = this.frame.getLocalPoint(this.pelvis.getPosition());
    const shoulder = this.frame.getLocalPoint(this.torso.getWorldPoint(this.arm.socket));
    // Keep rendered hands and boots exactly registered even while the force
    // attachments flex. Use the same bend branch as the physical links.
    const elbow = solveTwoBone(shoulder, this.rest.grip, this.arm.upperLength, this.arm.lowerLength, this.arm.bend).joint;
    const knee = solveTwoBone(hip, this.rest.peg, this.leg.upperLength, this.leg.lowerLength, this.leg.bend).joint;
    const neck = this.frame.getLocalPoint(this.head.getPosition());
    return { hip, shoulder, elbow, knee, neck, helmetAngle: wrap(this.head.getAngle() - this.frame.getAngle()) };
  }
}
