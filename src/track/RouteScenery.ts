import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { routeTexture } from '../artwork/routeArt';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { GraphicsQuality } from '../config/renderBudget';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import type { TrackDefinition } from './desertTrackData';
import { CanyonRailway } from './CanyonRailway';
import { fadeAtEdge, panoramaWidth, routePlan, type Viewpoint } from './routePlan';

// A second, low bank of sand grounds the paintings even when the road drops
// below the horizon. Its contour hides the straight bottom of the atlas frame.
function bank(art: GameArtwork, plan: Viewpoint, evening: boolean) {
  const { width } = plan;
  const salt = plan.art === 'saltLake';
  const base = new Container();
  const view = new Graphics();
  const half = width / 2;
  const ridge = (x: number) => -3 + Math.sin(x / 76) * 2.5 + Math.sin(x / 23) * 1.7;
  const points: number[] = [];
  for (let x = -half - 420; x < half + 420; x += 13) {
    const edge = Math.max(0, Math.abs(x) - half);
    points.push(x, ridge(x) + edge * .31 + Math.sin(x * .064) * Math.min(7, edge * .09));
  }
  points.push(half + 540, 210, -half - 540, 210);
  view.poly(points).fill(salt ? 0xe5ae96 : evening ? 0xbc7164 : 0xd49361);
  for (let i = 0; i < 26; i++) {
    const x = -half + 30 + i * 397 % (width - 142);
    const y = 2 + (i * 17 % 40);
    const n = 11 + i * 31 % 75;
    view.poly([x, y, x + n, y - 2, x + n * .68, y + 2])
      .fill({ color: i % 3 ? 0xffdb94 : 0x934f4a, alpha: .33 });
  }
  base.addChild(view);
  if (plan.art === 'citadel') {
    // This terrace is exposed on the steep descent after the ridge.
    const outcrop = new Sprite(art.windcatcherRocks);
    outcrop.anchor.set(.5, 0);
    outcrop.width = width * 1.39;
    outcrop.height = 160;
    outcrop.y = -24;
    outcrop.tint = evening ? 0xd29393 : 0xeab196;
    outcrop.alpha = .76;
    base.addChild(outcrop);
  }
  return base;
}

function kite() {
  const rig = new Container({ label: 'friday:kite' });
  const cord = new Graphics();
  cord.moveTo(0, 0).quadraticCurveTo(17, -79, 68, -130).stroke({ color: 0x715142, width: .85, alpha: .76 });
  const sail = new Graphics();
  sail.position.set(68, -130);
  sail.moveTo(0, 20).bezierCurveTo(-4, 36, -25, 24, -36, 47)
    .stroke({ color: 0x923932, width: 1.5 });
  for (const [x, y] of [[-5, 28], [-20, 33], [-32, 41]]) {
    sail.poly([x - 4, y - 4, x + 4, y + 4, x + 5, y - 2, x - 5, y + 2]).fill(0xa53e36);
  }
  sail.poly([0, -16, 14, -3, 0, 20, -14, -3]).fill(0xcf3824).stroke({ color: 0x8e4936, width: 1 });
  sail.poly([0, -16, 0, -3, -14, -3]).fill(0xffdc74);
  sail.poly([14, -3, 0, -3, 0, 20]).fill(0x167b7b);
  sail.moveTo(0, -16).lineTo(0, 20).moveTo(-14, -3).lineTo(14, -3).stroke({ color: 0xffecc2, width: 1 });
  rig.addChild(cord, sail);
  return { rig, sail };
}

function landscape(art: GameArtwork, view: Viewpoint, track: TrackDefinition) {
  const group = new Container({ label: 'landscape:' + view.art });
  const image = new Sprite(routeTexture(art, view.art));
  image.anchor.set(.5, 1);
  const evening = track === WINDCATCHER_TRACK;
  image.tint = evening ? 0xfac1c9 : 0xfff2da;
  image.width = view.width;
  image.height = view.width * image.texture.height / image.texture.width;
  const toy = track === FRIDAY_TRACK ? kite() : undefined;
  if (toy) {
    toy.rig.position.set(49, -4);
    group.addChild(toy.rig);
  }
  group.addChild(image, bank(art, view, evening));
  const ripples: Sprite[] = [];
  if (view.art === 'oasis' || view.art === 'saltLake') {
    const pool = view.art === 'oasis';
    for (let i = 0; i < (pool ? 10 : 18); i++) {
      const gleam = new Sprite({ texture: Texture.WHITE, tint: 0xfffcd2 });
      gleam.anchor.set(.5);
      gleam.position.set(pool ? -35 + i * 83 % 272 : -615 + i * 463 % 1230,
        pool ? -7 - i * 5 % 12 : -35 - i * 23 % 38);
      gleam.height = 1.3;
      group.addChild(gleam);
      ripples.push(gleam);
    }
  }
  return { view, group, toy, ripples };
}

export class RouteScenery {
  readonly root = new Container({ label: 'valley:landmarks' });
  private readonly scenes: ReturnType<typeof landscape>[];
  private readonly railway?: CanyonRailway;

  constructor(art: GameArtwork, track: TrackDefinition) {
    if (track.bridgeRavine) {
      this.railway = new CanyonRailway();
      this.root.addChild(this.railway.root);
    }
    this.scenes = routePlan(track).map(view => landscape(art, view, track));
    for (const scene of this.scenes) this.root.addChild(scene.group);
  }

  update(cam: CameraTransform, time: number, quality: GraphicsQuality, reduced: boolean) {
    this.railway?.update(cam, time, quality, reduced);
    const unit = cam.viewportHeight / 390;
    const animate = !reduced && quality !== 'low';
    for (const { view, group, toy, ripples } of this.scenes) {
      const offset = view.x - cam.worldX;
      const fade = fadeAtEdge(offset, view.radius);
      group.visible = fade > 0;
      if (!group.visible) continue;
      group.position.set(cam.viewportWidth / 2 + offset * PHYSICS_CONFIG.world.pixelsPerMeter * view.depth * unit,
        view.base * unit);
      group.scale.set(unit * panoramaWidth(view, cam) / view.width, unit);
      group.alpha = fade;
      if (toy) {
        toy.rig.rotation = animate ? .09 * Math.sin(1.7 * time) : 0;
        toy.sail.rotation = -.32 + (animate ? .24 * Math.sin(2.8 * time) : 0);
      }
      for (let i = 0; i < ripples.length; i++) {
        const gleam = ripples[i];
        gleam.visible = animate && (quality === 'high' || i % 2 === 0);
        if (!gleam.visible) continue;
        const light = .5 + .5 * Math.sin(time * (2.5 + i % 4 * .33) + i * 2.6);
        gleam.alpha = light * light * .82;
        gleam.width = 3 + (7 + i % 5 * 4) * light;
      }
    }
  }
}
