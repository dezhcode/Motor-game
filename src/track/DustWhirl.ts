import { Container, Graphics } from 'pixi.js';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { fadeAtEdge } from './routePlan';

/** One reusable whirl on the distant dune plane. The curves are built just
 * once. Each tier moves at a different phase as sand spirals upward. */
export class DustWhirl {
  readonly root = new Container({ label: 'valley:whirl' });
  private readonly turns: Graphics[] = [];

  constructor(private readonly sites: readonly number[]) {
    const foot = new Graphics();
    for (let i = 0; i < 6; i++) {
      foot.ellipse(2 * i, 0, 9 + 6 * i, 1.2 + .49 * i).fill({ color: 0x97502f, alpha: .08 });
    }
    this.root.addChild(foot);
    for (let i = 0; i < 17; i++) {
      const g = new Graphics();
      const t = i / 16;
      const r = 6 + 30 * t ** 2;
      g.ellipse(0, 0, r, 6 + t * 3).fill({ color: 0xc77644, alpha: .18 });
      g.moveTo(-r, -3).bezierCurveTo(-r, 5, r * .82, 3, r, -6)
        .bezierCurveTo(r * .58, 1, -r * .89, 0, -r, -3).fill({ color: 0xffdfa3, alpha: .68 });
      g.moveTo(-r, 1).quadraticCurveTo(-r * .21, 6, r * .88, -1)
        .stroke({ color: 0xbc633b, width: 1, alpha: .48 });
      g.circle((i % 2 ? 1 : -1) * (r + i % 5 + 1), -3, 1.4).fill(0xffedbd);
      g.alpha = .81 * (1 - t ** 3);
      this.turns.push(g);
      this.root.addChild(g);
    }
  }

  update(cam: CameraTransform, time: number, unit: number, active: boolean) {
    this.root.visible = false;
    if (!active) return;
    const site = this.sites.find(x => Math.abs(x - cam.worldX) < 42);
    if (site === undefined) return;
    const dx = site - cam.worldX;
    this.root.visible = true;
    this.root.alpha = fadeAtEdge(dx, 42, 18);
    this.root.position.set(cam.viewportWidth / 2 + unit * (dx * PHYSICS_CONFIG.world.pixelsPerMeter * .19 +
      14 * Math.sin(.68 * time)), 232 * unit);
    this.root.scale.set(unit * (.94 + .07 * Math.sin(time * .93)));
    for (let i = 0; i < this.turns.length; i++) {
      const tier = this.turns[i];
      const phase = 4.6 * time - i * .73;
      tier.position.set(i * (.8 + .6 * Math.sin(time * 1.76 - i * .32)), -i * 5.3 + Math.sin(phase));
      tier.scale.x = 1 + .2 * Math.sin(phase + i);
      tier.rotation = .096 * Math.sin(phase);
    }
  }
}
