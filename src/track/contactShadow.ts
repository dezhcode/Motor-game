import { Container, Sprite, type Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import type { VehicleId } from '../vehicles/vehicleCatalog';
import { RiderShadow } from './RiderShadow';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { projectTirePatch, sampleTrackSlopeRad, type TirePatch } from '../effects/RideFeedback';
import type { PhysicsSnapshot } from '../physics/PhysicsWorld';
import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';

export interface ContactShadowState {
  visible: boolean;
  worldX: number;
  worldY: number;
  slopeRad: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
}

/**
 * Pure contact-shadow solver: projects a soft elliptical contact shadow onto valid track surfaces,
 * attenuates smoothly with perpendicular ground clearance, and suppresses over gap pits & sheer drops.
 */
export function computeContactShadow(
  track: TrackDefinition,
  bikeX: number,
  bikeY: number,
  chassisAngle: number
): ContactShadowState {
  const hidden: ContactShadowState = {
    visible: false,
    worldX: bikeX,
    worldY: bikeY,
    slopeRad: 0,
    alpha: 0,
    scaleX: 1,
    scaleY: 1,
  };

  if (bikeX < track.minX + 0.6 || bikeX > track.maxX - 0.6) {
    return hidden;
  }

  const spanHalf = 0.55;
  const yLeft = sampleTrackHeight(track, bikeX - spanHalf);
  const yCenter = sampleTrackHeight(track, bikeX);
  const yRight = sampleTrackHeight(track, bikeX + spanHalf);

  // Suppress shadow when riding over gap pits containing hazard saws
  for (const saw of track.hazardSaws ?? []) {
    if (Math.abs(bikeX - saw.x) < saw.radius * 1.25) {
      return hidden;
    }
  }

  const slopeRad = Math.atan2(yRight - yLeft, spanHalf * 2);
  // Suppress shadow on sheer vertical gap drops or sharp V-crevices
  if (Math.abs(slopeRad) > 0.68) {
    return hidden;
  }
  const curvatureDev = Math.abs(yCenter - 0.5 * (yLeft + yRight));
  if (curvatureDev > 0.48) {
    return hidden;
  }

  // If chassis is somehow below terrain surface, hide shadow
  if (bikeY < yCenter - 0.1) {
    return hidden;
  }

  // Perpendicular tire-to-ground clearance (at rest chassis center is ~0.71m above track along normal)
  const verticalDelta = bikeY - yCenter;
  const perpClearance = Math.max(0, verticalDelta * Math.cos(slopeRad) - 0.70);
  const maxFadeHeight = 4.2;
  if (perpClearance >= maxFadeHeight) {
    return hidden;
  }

  const fade = 1 - perpClearance / maxFadeHeight;
  const tiltFactor = Math.max(0.72, Math.cos(Math.min(1.1, Math.abs(chassisAngle - slopeRad))));
  const alpha = 0.44 * fade * fade * tiltFactor;
  if (alpha <= 0.015) {
    return hidden;
  }

  return {
    visible: true,
    worldX: bikeX,
    worldY: yCenter + 0.015,
    slopeRad,
    alpha,
    scaleX: (1.0 + Math.min(0.24, perpClearance * 0.05)) * (0.94 + 0.06 * tiltFactor),
    scaleY: 1 + Math.min(.60, perpClearance * .17),
  };
}

/** One soft painted body shadow and two smaller patches for the tire contact points. */
export class ContactShadowSprite {
  public readonly graphic = new Container({ label: 'motorcycle:contact-shadow' });
  private cast?: RiderShadow;
  private readonly body = [-1, 0, 1].map(() => new Sprite({ label: 'shadow:body' }));
  private readonly rear = new Sprite({ label: 'shadow:rear-tire' });
  private readonly front = new Sprite({ label: 'shadow:front-tire' });

  constructor() {
    for (const sprite of [...this.body, this.rear, this.front]) {
      sprite.anchor.set(.5);
      sprite.alpha = 0;
      this.graphic.addChild(sprite);
    }
  }

  public setRider(art: GameArtwork, id: VehicleId | 'raha') {
    this.cast?.destroy();
    this.cast = undefined;
    if (id === 'motorcycle' || id === 'sport' || id === 'raha') {
      this.cast = new RiderShadow(art, id);
      this.graphic.addChildAt(this.cast.mesh, 0);
    }
  }

  public destroy() {
    this.cast?.destroy();
    this.graphic.destroy({ children: true });
  }

  public setTexture(texture: Texture): void {
    for (const sprite of this.body) sprite.texture = texture;
    this.rear.texture = texture;
    this.front.texture = texture;
  }

  public update(track: TrackDefinition, snap: PhysicsSnapshot, wheelRadius: number, dt: number,
    rearPatch?: TirePatch, frontPatch?: TirePatch): void {
    const { chassis, rearWheel, frontWheel, rearGrounded, frontGrounded } = snap;
    const rear = rearPatch ?? projectTirePatch(track, rearWheel, wheelRadius, rearGrounded);
    const front = frontPatch ?? projectTirePatch(track, frontWheel, wheelRadius, frontGrounded);
    const clearance = (Math.max(0, rear.clearance) + Math.max(0, front.clearance)) * .5;
    const projected = computeContactShadow(track, chassis.x, chassis.y, chassis.angle);
    this.cast?.update(track, snap, projected.slopeRad, projected.alpha);
    const span = Math.abs(frontWheel.x - rearWheel.x) + 2 * wheelRadius;
    for (let i = 0; i < this.body.length; i++) {
      const sprite = this.body[i];
      const x = chassis.x + (i - 1) * span * .26;
      const slope = sampleTrackSlopeRad(track, x);
      const projectedY = sampleTrackHeight(track, x) + (.70 + clearance) / Math.max(.60, Math.cos(slope));
      const patch = computeContactShadow(track, x, projectedY, chassis.angle);
      sprite.visible = patch.visible;
      if (patch.visible) {
        this.place(sprite, patch.worldX, patch.worldY, patch.slopeRad,
          span * .57 * patch.scaleX, .30 * patch.scaleY);
        sprite.alpha = patch.alpha * (i === 1 ? .87 : .55);
      }
    }
    this.updateTire(this.rear, rear, wheelRadius, dt);
    this.updateTire(this.front, front, wheelRadius, dt);
  }

  public reset(): void {
    if (this.cast) this.cast.mesh.visible = false;
    for (const sprite of this.body) sprite.alpha = 0;
    this.rear.alpha = this.front.alpha = 0;
  }

  private place(sprite: Sprite, x: number, y: number, slope: number, width: number, height: number): void {
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    sprite.position.set(x * ppm, -y * ppm);
    sprite.rotation = -slope;
    sprite.width = width * ppm;
    sprite.height = height * ppm;
  }

  private updateTire(sprite: Sprite, patch: TirePatch, radius: number, dt: number): void {
    const target = patch.surface ? Math.max(.34, .96 - Math.max(0, patch.clearance) * 3) : 0;
    const decay = target ? 65 : 38;
    sprite.alpha = dt === 0 || patch.clearance > .14 ? target :
      sprite.alpha + (target - sprite.alpha) * (1 - Math.exp(-dt * decay));
    sprite.visible = sprite.alpha > .01;
    if (sprite.visible) this.place(sprite, patch.x, patch.y - .012, patch.slope, radius * 1.77, radius * .41);
  }
}
