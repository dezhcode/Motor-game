import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { CARAVAN } from '../story/bridgeTrack';
import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';

const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
export interface RideView {
  x: number;
  onBypass: boolean;
  sunClaimed: boolean;
  cheers: number;
  deckContact?: number;
}

/** Painted direction boards sit on the far shoulder at the decision line. */
export function createForkSign(art: GameArtwork, limit: number, secret: boolean) {
  const sign = new Container({ label: 'road:fork' });
  const post = new Graphics();
  post.roundRect(-5, -108, 10, 118, 2).fill(0x452923)
    .rect(-3, -105, 4, 110).fill(0xac633c)
    .rect(1, -104, 1.6, 106).fill(0xe8a768);
  for (const dy of [-34, -28, -22]) post.rect(-5, dy, 10, 3).fill(0xedca81);
  sign.addChild(post);
  const board = (y: number, up: boolean) => {
    const panel = new Graphics();
    panel.poly([-36, -13, 25, -13, 39, 0, 25, 13, -36, 13], true)
      .fill(up ? 0x185256 : 0x793523).stroke({ width: 4, color: 0x46271d })
      .stroke({ width: 1.7, color: up ? 0xa8e3c8 : 0xffcf79 });
    for (const x of [-31, 23]) panel.circle(x, 0, 1.7).fill(0xffde9d);
    panel.y = y;
    panel.rotation = up ? -.09 : .09;
    sign.addChild(panel);
    return panel;
  };
  if (secret) {
    post.circle(0, -91, 27).fill(0x193c42).stroke({ width: 3, color: 0xffd16e });
    const icon = new Sprite(art.caravanSun);
    icon.anchor.set(.5); icon.setSize(55, 55); icon.y = -91;
    sign.addChild(icon);
  } else {
    const panel = board(-91, true);
    for (const x of [-15, -3, 9]) {
      panel.moveTo(x - 5, -7).lineTo(x + 2, 0).lineTo(x - 5, 7)
        .stroke({ width: 4, join: 'round', color: 0xe4ffef });
    }
  }
  const lower = board(-50, false);
  const badge = new Sprite(secret ? art.caravanSun : art.coin);
  badge.anchor.set(.5); badge.setSize(22, 22); badge.x = -16;
  const speed = new Text({ text: String(limit), resolution: 3,
    style: { fontFamily: 'Ray, sans-serif', fontWeight: '900', fontSize: 17, fill: 0xffde9e } });
  speed.anchor.set(.5); speed.position.set(8, -1);
  lower.addChild(badge, speed);
  return sign;
}

/** The sun hangs in a brass cradle, accessible only from the dry riverbed. */
function pendant(art: GameArtwork, drop: number) {
  const root = new Container({ label: 'caravan:sun' });
  const frame = new Graphics();
  for (const side of [-1, 1]) {
    frame.moveTo(side * 28, 0).lineTo(side * 17, drop - 21)
      .stroke({ color: 0x452923, width: 3 })
      .stroke({ color: 0xebaa60, width: 1 });
  }
  frame.circle(0, drop, 31).fill(0x4d3025).stroke({ width: 2, color: 0xd79444 })
    .circle(0, drop, 27).fill(0x124346).stroke({ width: 1.5, color: 0xffce71 });
  const aura = new Graphics();
  aura.y = drop;
  for (let i = 0; i < 10; i++) aura.circle(0, 0, 36 + i * 3).fill({ color: 0xffc955, alpha: .055 });
  const sun = new Sprite(art.caravanSun);
  sun.anchor.set(.5);
  sun.y = drop;
  root.addChild(frame, aura, sun);
  return { root, aura, sun };
}

export class BridgeEvents {
  readonly root = new Container({ label: 'caravan:crossing' });
  private readonly medal: ReturnType<typeof pendant>;
  private readonly deckY: number;
  // Nothing is allocated during a crossing. Sand falls out of the seams
  // behind the wheel and fades before it can hit the lower road.
  private readonly grains = Array.from({ length: 36 }, () => {
    const sprite = new Sprite(Texture.WHITE);
    sprite.anchor.set(.5);
    sprite.visible = false;
    this.root.addChild(sprite);
    return { sprite, t: -Infinity, x: 0, vx: 0, speed: 0 };
  });
  private next = 0;
  private lastSeam = -1;
  private start: number;
  private end: number;

  constructor(track: TrackDefinition, art: GameArtwork) {
    const ravine = track.bridgeRavine!;
    this.start = ravine.startX;
    this.end = ravine.endX;
    this.deckY = -sampleTrackHeight(track, this.start) * ppm + 19;
    const floor = -sampleTrackHeight(track.bypass!.track, CARAVAN.sunX) * ppm;
    this.medal = pendant(art, floor - this.deckY - 43);
    this.medal.root.position.set(CARAVAN.sunX * ppm, this.deckY);
    this.root.addChild(this.medal.root);
  }

  update(ride: RideView, time: number, animate: boolean, left: number, right: number) {
    this.root.visible = this.end * ppm > left && this.start * ppm < right;
    if (!this.root.visible) { this.lastSeam = -1; return; }
    const { root, sun, aura } = this.medal;
    root.visible = ride.onBypass;
    if (root.visible) {
      const pulse = animate && !ride.sunClaimed ? Math.sin(time * 5) : 0;
      sun.setSize(ride.sunClaimed ? 39 : 65 + pulse * 3);
      sun.alpha = ride.sunClaimed ? .45 : 1;
      aura.alpha = ride.sunClaimed ? 0 : .9 + pulse * .1;
    }
    const wheel = ride.deckContact;
    if (animate && wheel !== undefined && wheel > this.start + 1 && wheel < this.end - 1) {
      const seam = Math.floor(wheel - this.start);
      if (seam !== this.lastSeam) {
        this.lastSeam = seam;
        for (let n = 0; n < 5; n++) {
          const idx = this.next++ % this.grains.length;
          const g = this.grains[idx];
          g.t = time + n * .011;
          g.x = (this.start + seam) * ppm + (n - 2) * 2.7;
          g.vx = (idx * 19 % 37) - 21;
          g.speed = 19 + idx * 23 % 61;
          g.sprite.tint = [0xffcb84, 0x87452c, 0xe29850, 0xffecb4][idx % 4];
          g.sprite.setSize(1.8 + idx % 3, 1.5 + idx % 4);
        }
      }
    }
    for (const grain of this.grains) {
      const t = time - grain.t;
      const s = grain.sprite;
      s.visible = animate && t >= 0 && t < .52;
      if (!s.visible) continue;
      s.position.set(grain.x + grain.vx * t, this.deckY + t * (grain.speed + 315 * t));
      s.rotation = grain.vx * t;
      s.alpha = .97 * (1 - (t / .52) ** 2);
    }
  }
}
