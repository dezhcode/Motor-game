import { sampleTrackHeight, type TrackDefinition } from '../track/desertTrackData';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { jumpView } from './jumpView';

const RIDING_ZOOM = 2.27;

export interface CameraTransform {
  worldX: number;
  worldY: number;
  scale: number;
  viewportWidth: number;
  viewportHeight: number;
}

export class FollowCamera {
  private jumpFocus = false;
  get inJumpView(): boolean { return this.jumpFocus; }
  private terrainLead = 0;
  private camX = 6;
  private camY = 2.5;
  private lookAheadX = 4.6;
  private smoothVx = 0;
  private smoothVy = 0;
  private dynamicZoom = 1;
  private viewportWidth = 1280;
  private viewportHeight = 720;
  private landingPulse = 0;
  private landingPulseX = 0;
  private finishX?: number;

  public setViewport(width: number, height: number): void {
    this.viewportWidth = Math.max(320, width);
    this.viewportHeight = Math.max(200, height);
  }

  public reset(targetX: number, targetY: number): void {
    this.finishX = undefined;
    this.jumpFocus = false;
    this.terrainLead = 0;
    this.dynamicZoom = 1;
    this.lookAheadX = Math.min(4.8, this.viewportWidth * .225 / (PHYSICS_CONFIG.world.pixelsPerMeter * this.scale()));
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.camX = targetX + this.lookAheadX;
    this.camY = targetY + .49;
    this.landingPulse = 0;
    this.landingPulseX = 0;
  }

  public lockAtFinish(x: number): void {
    this.finishX = x;
    this.camY -= this.landingPulse;
  }

  public triggerLandingFeedback(strength: number): void {
    const clamped = Math.min(10, Math.max(0, strength));
    this.landingPulse = Math.max(this.landingPulse, Math.min(0.17, clamped * 0.022));
    this.landingPulseX = Math.max(this.landingPulseX, Math.min(0.05, clamped * 0.006));
  }

  public update(
    targetX: number,
    targetY: number,
    vx: number,
    dt: number,
    vy = 0,
    grounded = true,
    maxCenterX = Infinity,
    track?: TrackDefinition
  ): CameraTransform {
    if (this.finishX !== undefined) {
      return {
        worldX: this.finishX, worldY: this.camY, scale: this.scale(),
        viewportWidth: this.viewportWidth, viewportHeight: this.viewportHeight,
      };
    }
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Filter tiny suspension/tire jitter at standstill so camera stays rock-steady when stopped
    const cleanVx = Math.abs(vx) < 0.18 ? 0 : vx;
    const cleanVy = Math.abs(vy) < 0.22 ? 0 : vy;
    this.smoothVx += (cleanVx - this.smoothVx) * (1 - Math.exp(-5.0 * safeDt));
    this.smoothVy += (cleanVy - this.smoothVy) * (1 - Math.exp(-4.5 * safeDt));

    // Gently widen FOV at high speed or when descending through air so upcoming landing zones remain visible
    const speedFactor = Math.min(1, Math.max(0, (Math.abs(this.smoothVx) - 5.0) / 11.5));
    const descentFactor = !grounded && this.smoothVy < -1.5 ? Math.min(1, (-this.smoothVy - 1.5) / 8.0) : 0;
    // Read the landing area ahead of the wheels. A small near/far blend
    // avoids a camera snap as the bike crosses a sharp crest.
    const forward = Math.max(0, Math.min(9, this.smoothVx * .68));
    let rise = 0;
    if (track && forward > 0) {
      const road = sampleTrackHeight(track, targetX);
      rise = .35 * sampleTrackHeight(track, targetX + forward * .45) +
        .65 * sampleTrackHeight(track, targetX + forward) - road;
    }
    this.terrainLead += (Math.max(-.72, Math.min(.53, rise * .26)) - this.terrainLead) *
      (1 - Math.exp(-5 * safeDt));
    const gradeZoom = Math.min(.068, Math.abs(this.terrainLead) * .105);
    const rideZoom = 1 - Math.min(.15, speedFactor * .078 + descentFactor * .04 + gradeZoom);
    const shot = track && jumpView(track, targetX);
    const focus = shot?.blend ?? 0;
    // Keep the short riding hints stable at the edge of a jump zone.
    this.jumpFocus = focus > (this.jumpFocus ? .11 : .26);
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    const wideZoom = shot ? Math.min(this.viewportWidth / shot.span, this.viewportHeight / shot.height)
      / (this.baseScale() * ppm) : rideZoom;
    const targetZoom = rideZoom + (Math.min(rideZoom, wideZoom) - rideZoom) * focus;
    this.dynamicZoom += (targetZoom - this.dynamicZoom) * (1 - Math.exp(-(2.6 + 3 * focus) * safeDt));

    const scale = this.scale();

    // Keep rider comfortably in the left-center of any landscape screen while maximizing forward sightline
    const maxLookAhead = (this.viewportWidth * 0.235) / (PHYSICS_CONFIG.world.pixelsPerMeter * scale);
    const rideLead = Math.min(
      maxLookAhead,
      4.5 + Math.max(0, Math.min(6.2, this.smoothVx * 0.44))
    );
    const desiredLookAhead = rideLead + (maxLookAhead * 1.06 - rideLead) * focus;
    const lookAlpha = 1 - Math.exp(-(2.8 + focus * 3) * safeDt);
    this.lookAheadX += (desiredLookAhead - this.lookAheadX) * lookAlpha;

    // Look down slightly on fast descents to frame landing ramps without dipping on flat rest
    const verticalLook = !grounded
      ? Math.max(-0.95, Math.min(0.35, this.smoothVy * 0.075))
      : Math.max(-0.35, Math.min(0.35, this.smoothVy * 0.04));

    // Compensate for smoothing lag so speed doesn't push the rider into the dials.
    const desiredX = Math.min(targetX + this.lookAheadX + Math.max(0, this.smoothVx) * .078, maxCenterX);
    const rideY = targetY + .49 + verticalLook + this.terrainLead;
    // A rider descending into the gully must remain clear of the bottom controls.
    const jumpY = shot ? Math.min(shot.centerY, targetY + .22 + Math.min(0, this.terrainLead) * .35) : rideY;
    const desiredY = rideY + (jumpY - rideY) * focus;

    const alphaX = 1 - Math.exp(-8.5 * safeDt);
    const alphaY = 1 - Math.exp(-3.6 * safeDt);

    this.camX += (desiredX - this.camX) * alphaX;
    this.camX = Math.min(this.camX, targetX + this.viewportWidth * .283 / (scale * PHYSICS_CONFIG.world.pixelsPerMeter));
    this.camY += (desiredY - this.camY) * alphaY;
    const visibleHeight = this.viewportHeight / (scale * PHYSICS_CONFIG.world.pixelsPerMeter);
    const headroom = .135 - .04 * focus + .09 * focus * (shot?.approach ?? 0);
    this.camY = Math.max(targetY - visibleHeight * headroom,
      Math.min(this.camY, targetY + visibleHeight * (.102 + .042 * focus)));

    if (this.landingPulse > 0.001 || this.landingPulseX > 0.001) {
      const decay = Math.exp(-16 * safeDt);
      this.landingPulse *= decay;
      this.landingPulseX *= decay;
    } else {
      this.landingPulse = 0;
      this.landingPulseX = 0;
    }

    return {
      worldX: this.camX - this.landingPulseX,
      worldY: this.camY - this.landingPulse,
      scale,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    };
  }

  private scale(): number {
    return this.baseScale() * this.dynamicZoom;
  }

  private baseScale(): number {
    const refScale = Math.min(this.viewportHeight / 720, this.viewportWidth / 1120);
    return Math.max(.45, refScale) * RIDING_ZOOM * (PHYSICS_CONFIG.world.pixelsPerMeter / 44);
  }
}
