import { DustWhirl } from './DustWhirl';
import { Container, Graphics, MeshPlane, Sprite, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { routeTexture } from '../artwork/routeArt';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { GraphicsQuality } from '../config/renderBudget';
import { FRIDAY_TRACK } from '../story/fridayTrack';
import { WINDCATCHER_TRACK } from '../story/windcatcherTrack';
import type { TrackDefinition } from './desertTrackData';
import { CanyonRailway } from './CanyonRailway';
import { bankHeight, fadeAtEdge, panoramaWidth, routePlan, valleyFrame, type Viewpoint } from './routePlan';

// Build once per painting. Lay the opaque strip of painted sand along the
// shore so neither the atlas seam nor a flat rectangle shows on descents.
function bank(art: GameArtwork, plan: Viewpoint, evening: boolean) {
  const { width } = plan;
  const base = new Container({ label: 'landscape:bank' });
  const span = width + 1024;
  const sand = new MeshPlane({ texture: art.dunes, verticesX: Math.ceil(span / 10) + 1, verticesY: 2 });
  const { positions, uvs } = sand.geometry;
  for (let i = 0; i < positions.length; i += 2) {
    const x = (uvs[i] - .5) * span;
    positions[i] = x;
    positions[i + 1] = uvs[i + 1] ? 218 : bankHeight(x, plan);
    uvs[i + 1] = uvs[i + 1] ? 1 : .73;
  }
  sand.geometry.getBuffer('aPosition').update();
  sand.geometry.getBuffer('aUV').update();
  sand.tint = plan.art === 'saltLake' ? 0xffe0fc : evening ? 0xd397ae : 0xf2ceb6;
  base.addChild(sand);

  if (plan.art === 'oasis') {
    const shore = new Graphics();
    base.addChild(shore);
    // Broken, shaded shoreline with reeds rooted in the same contour.
    const clusters = [
      [-556, 33], [-432, 28], [-292, 42], [-168, 35], [-105, 30], [-83, 21],
      [232, 24], [262, 41], [331, 22], [440, 37], [484, 21], [567, 33],
    ];
    for (let i = 0; i < clusters.length; i++) {
      const [x, width] = clusters[i];
      const y = bankHeight(x, plan) + 4 + i % 3;
      shore.ellipse(x - width * .25, y - 1, width * .75, width * .10).fill({ color: 0x663926, alpha: .46 });
      const tuft = new Sprite(i % 3 === 0 ? art.sageBush : i % 3 === 1 ? art.dryGrass : art.pebbles);
      tuft.anchor.set(.5, 1);
      tuft.position.set(x, y);
      tuft.scale.set(width / tuft.texture.width);
      tuft.tint = evening ? 0xd29989 : 0xe9bc83;
      base.addChild(tuft);
    }
    for (let x = -72; x <= 202; x += 3) {
      const y = bankHeight(x, plan);
      if (x === -72) shore.moveTo(x, y);
      else shore.lineTo(x, y);
    }
    shore.stroke({ color: 0xffebad, alpha: .87, width: 1.35 });
  }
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
  cord.moveTo(0, 0).quadraticCurveTo(44, -82, 145, -119).stroke({ color: 0x715142, width: .85, alpha: .76 });
  const sail = new Graphics();
  sail.position.set(145, -119);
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
    // Tie the string behind the palm on the left bank, clear of the water.
    toy.rig.position.set(-43, -16);
    group.addChild(toy.rig);
  }
  group.addChild(image, bank(art, view, evening));
  const ripples: Sprite[] = [];
  if (view.art === 'oasis' || view.art === 'saltLake') {
    const pool = view.art === 'oasis';
    for (let i = 0; i < (pool ? 10 : 18); i++) {
      const gleam = new Sprite({ texture: Texture.WHITE, tint: 0xfffcd2 });
      gleam.anchor.set(.5);
      gleam.position.set(pool ? -48 + i * 83 % 248 : -615 + i * 463 % 1230,
        pool ? -12 - i * 5 % 7 : -35 - i * 23 % 38);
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
  private readonly escarpment?: Sprite;
  private readonly whirl: DustWhirl;
  private readonly floor: Sprite;

  constructor(art: GameArtwork, private readonly track: TrackDefinition) {
    if (track.bridgeRavine) {
      const cliffs = this.escarpment = new Sprite({ texture: art.bridgeEscarpment,
        label: 'bridge-route:sandstone-escarpment' });
      cliffs.anchor.set(.5, 1);
      this.root.addChild(cliffs);
      this.railway = new CanyonRailway();
    }
    this.floor = new Sprite({ texture: art.dunes, label: 'valley:floor',
      tint: track === WINDCATCHER_TRACK ? 0xd095ac : 0xe7bcac });
    this.whirl = new DustWhirl(track.bridgeRavine ? [254, 430, 641] :
      track === WINDCATCHER_TRACK ? [192, 308, 796] : track === FRIDAY_TRACK ? [51] : [76, 172, 303]);
    this.root.addChild(this.floor, this.whirl.root);
    if (this.railway) this.root.addChild(this.railway.root);
    this.scenes = routePlan(track).map(view => landscape(art, view, track));
    for (const scene of this.scenes) this.root.addChild(scene.group);
  }

  update(cam: CameraTransform, time: number, quality: GraphicsQuality, reduced: boolean) {
    this.railway?.update(cam, time, quality, reduced);
    const { x, y, width, height, unit } = valleyFrame(cam, this.track);
    this.whirl.update(cam, time, unit, !reduced && quality !== 'low');
    this.floor.position.set(x, y);
    this.floor.setSize(width, height);
    if (this.escarpment) {
      const offset = 330 - cam.worldX;
      const cliffs = this.escarpment;
      cliffs.alpha = .81 * fadeAtEdge(offset, 79);
      cliffs.visible = cliffs.alpha > 0;
      cliffs.scale.set(1340 * unit / cliffs.texture.width);
      cliffs.position.set(cam.viewportWidth / 2 + offset * PHYSICS_CONFIG.world.pixelsPerMeter * .22 * unit,
        369 * unit);
    }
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
