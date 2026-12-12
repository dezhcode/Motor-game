import { Container, Graphics } from 'pixi.js';
import type { CameraTransform } from '../camera/FollowCamera';
import type { GraphicsQuality } from '../config/renderBudget';
import { inFrame, sceneX, TrainCrossing } from './routePlan';

const SPAN = 132;
const ARCHES_PER_SIDE = 5;
const EDGE = SPAN * ARCHES_PER_SIDE;
const WIDTH = 2 * (EDGE + 152);

// The far railway is a silhouette on the opposite wall of the ravine. Its
// archways are open all the way to the valley floor, behind the wooden road.
function viaduct() {
  const masonry = new Graphics({ label: 'canyon:viaduct' });
  for (let i = -ARCHES_PER_SIDE; i < ARCHES_PER_SIDE; i++) {
    const x = SPAN * i;
    masonry.moveTo(x - 10, 265).lineTo(x - 10, 5).lineTo(x + SPAN + 10, 5)
      .lineTo(x + SPAN + 10, 265).lineTo(x + SPAN - 13, 265).lineTo(x + SPAN - 11, 76)
      .bezierCurveTo(x + 119, 12, x + 16, 12, x + 15, 76)
      .lineTo(x + 16, 265).closePath().fill(0x885251);
    masonry.moveTo(x - 11, 262).lineTo(x - 11, 4).lineTo(x + SPAN, 4)
      .lineTo(x + SPAN, 25).lineTo(x + SPAN - 10, 73)
      .bezierCurveTo(x + 118, 0, x + 10, 0, x + 9, 73)
      .lineTo(x + 11, 262).closePath().fill(0xc8805d);
    masonry.moveTo(x + 6, 73).bezierCurveTo(x + 7, -5, x + 121, -5, x + 125, 73)
      .stroke({ color: 0xe7a46b, width: 4 });
    // Wedge joints follow the same cubic arch as the highlighted voussoirs.
    for (let j = 1; j < 16; j++) {
      const t = j / 16, u = 1 - t;
      const dx = 6 * u ** 3 + 21 * u * u * t + 363 * u * t * t + 125 * t ** 3;
      const y = 73 - 234 * u * t;
      masonry.moveTo(x + dx, y).lineTo(x + dx + (dx - 65) * .085, y + (y - 73) * .085)
        .stroke({ color: 0x994f3b, width: 1, alpha: .7 });
    }
    masonry.rect(x - 11, 13, 5, 220).fill(0xe49c6e);
    masonry.rect(x - 14, 70, 24, 4).fill(0xf4b878).rect(x - 14, 74, 25, 4).fill(0x9c5d4e);
    masonry.rect(x - 7, 20, 12, 15).roundRect(x - 7, 14, 12, 13, 6).fill(0x98554b);
    masonry.rect(x + 61, 10, 8, 13).fill(0xf0ac70);
    for (let j = 0; j < 8; j++) {
      masonry.rect(x + j * SPAN / 8, -4, 1.7, 8).fill(0x7c5150);
      masonry.rect(x - 9 + j * 11 % 17, 44 + j * 7, j % 3 + 4, 2).fill(0xab6758);
    }
  }
  const edge = EDGE;
  masonry.rect(-edge, -5, 2 * edge, 1.3).rect(-edge, 0, 2 * edge, 4).fill(0x613c46)
    .rect(-edge, 3, 2 * edge, 3).fill(0xf8bf77).rect(-edge, 6, 2 * edge, 4).fill(0x9a5346);
  return masonry;
}

// Rock faces frame the track ends. When the player stops, the train
// can finish its crossing and disappear behind the left abutment.
function abutments() {
  const rocks = new Graphics();
  for (const side of [-1, 1]) {
    const x = (offset: number) => side * (EDGE + offset);
    rocks.poly([x(-24), 263, x(-19), 84, x(-8), 49, x(-12), 3, x(-8), -42,
      x(12), -54, x(36), -46, x(53), 8, x(67), 23, x(74), 84, x(118), 117,
      x(151), 185, x(151), 263]).fill(0xab604c);
    rocks.poly([x(-8), -42, x(12), -54, x(36), -46, x(16), -36, x(6), 49,
      x(-13), 91, x(0), 40]).fill(0xe6965f);
    rocks.poly([x(25), -31, x(53), 8, x(67), 23, x(74), 84, x(40), 128,
      x(49), 25]).fill(0xcc7852);
    rocks.poly([x(-19), 84, x(5), 47, x(20), 44, x(9), 115, x(-24), 178]).fill(0x894945);
  }
  return rocks;
}

function train() {
  const engine = new Graphics({ label: 'canyon:express' });
  const ink = 0x373545, steel = 0x2f5c60, roof = 0x5e5552, trim = 0xffc362;
  engine.poly([0, -2, 12, -14, 93, -14, 93, -7, 9, -7, 7, -2]).fill(ink);
  engine.roundRect(10, -26, 70, 14, 4).fill(steel);
  engine.rect(14, -23, 54, 2).fill(0x67918a);
  engine.rect(12, -26, 4, 15).rect(48, -26, 4, 14).fill(ink);
  engine.poly([22, -26, 21, -33, 17, -39, 34, -39, 30, -33, 29, -26]).fill(ink);
  engine.rect(17, -39, 17, 2).fill(0xbe4c33);
  engine.roundRect(38, -31, 7, 7, 3).fill(roof);
  engine.roundRect(60, -33, 28, 22, 2).fill(0xa94132);
  engine.roundRect(57, -36, 35, 4, 2).fill(ink);
  engine.rect(64, -30, 8, 9).rect(75, -30, 8, 9).fill(0xffd989);
  engine.rect(9, -14, 82, 1.6).circle(9, -21, 3).fill(trim);
  for (const x of [12, 21, 33, 48, 63, 78, 86]) {
    const r = x > 30 && x < 70 ? 7 : 4;
    engine.circle(x, -r, r).fill(ink).circle(x, -r, r * .65).fill(0x9e4c3c);
  }
  for (let i = 0; i < 3; i++) {
    const x = 95 + i * 99;
    engine.rect(x - 7, -10, 102, 3).fill(ink);
    engine.roundRect(x, -29, 94, 21, 2).fill(i === 1 ? 0xb04433 : steel);
    engine.roundRect(x - 1, -31, 96, 4, 2).fill(roof);
    engine.rect(x, -15, 94, 2).fill(trim);
    engine.rect(x, -11, 94, 2).fill(ink);
    engine.rect(x + 2, -31, 89, 1).fill(0xdfa272);
    for (let j = 0; j < 9; j++) {
      engine.roundRect(x + 4 + j * 10, -25, 7, 8, 1).fill((i + j) % 4 ? 0xffdb96 : 0xd79156);
    }
    for (const wheel of [8, 17, 77, 86]) {
      engine.circle(x + wheel, -4.2, 4.2).fill(ink).circle(x + wheel, -4.2, 1.7).fill(roof);
    }
  }
  engine.roundRect(67, -19, 13, 3, 1).fill(trim);
  for (let n = 0; n < 5; n++) engine.rect(18 + n * 6, -20, 2, 5).fill(ink);
  return engine;
}

export class CanyonRailway {
  readonly root = new Container({ label: 'canyon:railway' });
  private readonly clock = new TrainCrossing();
  private readonly engine = train();
  private readonly rod = new Graphics().roundRect(0, 0, 33, 2, 1).fill(0xf0b675);
  private readonly steam = Array.from({ length: 8 }, () => new Graphics()
    .circle(-4, 0, 6).circle(2, -3, 8).circle(8, 0, 5).fill(0xfff2d9));

  constructor() {
    this.engine.addChild(this.rod, ...this.steam);
    const opening = new Graphics().rect(-EDGE, -128, EDGE * 2, 140).fill(0xffffff);
    this.root.addChild(viaduct(), this.engine, opening, abutments());
    this.engine.mask = opening;
    this.root.alpha = .86;
  }

  update(cam: CameraTransform, time: number, quality: GraphicsQuality, reduced: boolean) {
    const x = cam.worldX;
    const trainX = this.clock.position(x, time, reduced);
    const unit = cam.viewportHeight / 390;
    const centre = sceneX(cam, 106, 48, WIDTH);
    this.root.visible = inFrame(centre, WIDTH * unit / 2, cam.viewportWidth);
    if (!this.root.visible) return;
    this.root.position.set(centre, unit * 151);
    this.root.scale.set(unit);
    this.engine.visible = trainX + 392 > -EDGE;
    if (!this.engine.visible) return;
    this.engine.x = trainX;
    // Crank angle follows distance, so the linkage stops with the wheels.
    this.rod.position.set(32 + 3 * Math.cos(trainX / 7), -8 + 3 * Math.sin(trainX / 7));
    for (let i = 0; i < this.steam.length; i++) {
      const puff = this.steam[i];
      puff.visible = !reduced && quality !== 'low';
      if (!puff.visible) continue;
      const age = (time * 1.34 + i / this.steam.length) % 1;
      puff.position.set(25 + 138 * age, -40 - 34 * Math.sqrt(age) + 3 * Math.sin(age * 11 + i));
      puff.scale.set(.42 + age * 1.44);
      puff.alpha = .91 * (1 - age) * (1 - age);
    }
  }
}
