import { Container, Graphics, Text } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { ghostPose, type Trace } from '../game/TrialGhost';
import type { VehicleId } from '../vehicles/vehicleCatalog';
import { BikeRig } from './BikeRig';

export class TrialRider {
  readonly root = new Container({ label: 'time-trial:personal-best' });
  private readonly rig: BikeRig;
  private readonly flag = new Container();
  x = 0;

  constructor(art: GameArtwork, vehicle: VehicleId, readonly trace: Trace) {
    this.rig = new BikeRig(art, vehicle);
    this.rig.root.tint = 0x68f9f1;
    this.rig.root.alpha = .45;
    const backing = new Graphics().roundRect(-27,-11,54,22,9).fill({ color: 0x103d46, alpha: .86 })
      .stroke({ width: 1.4, color: 0x93fbe6 })
      .poly([-4, 11, 0, 16, 4, 11]).fill(0x93fbe6);
    const name = new Text({ text: 'رکورد', resolution: 2,
      style: { fontFamily: 'Ray, sans-serif', fontWeight: '900', fontSize: 14, fill: 0xd2fff8 } });
    name.anchor.set(.5);
    this.flag.addChild(backing, name);
    this.root.addChild(this.rig.root, this.flag);
  }

  sync(elapsedMs: number, playerX: number, dt: number, enabled: boolean) {
    const pose = ghostPose(this.trace, elapsedMs);
    this.x = pose.chassis.x;
    const gap = Math.abs(this.x - playerX);
    this.root.visible = enabled && elapsedMs > 0 && elapsedMs <= this.trace.time && gap < 29;
    if (!this.root.visible) return;
    this.rig.sync(pose, 0, dt);
    const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
    this.flag.position.set(this.x * ppm, -pose.chassis.y * ppm - 78);
    // The solid rider always wins when the two trajectories coincide.
    this.rig.root.alpha = .22 + .27 * Math.min(1, gap);
    this.flag.alpha = .65 + .35 * Math.min(1, gap);
  }

  destroy() { this.root.destroy({ children: true }); }
}
