import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { Container, Graphics, type Sprite } from 'pixi.js';
import { lanternLight } from '../track/routePlan';

// Center, sill, width and height, measured in the two source paintings.
// Keep every pane in the same local space as the wall and its footing.
const openings = {
  villageWindcatchers: [
    [119,610,22,34], [169,610,22,34], [218,610,22,34], [164,812,89,135],
    [337,562,51,99], [556,562,51,99], [997,740,47,98], [1070,740,47,98],
    [1143,740,47,98], [1305,624,49,69], [1411,624,49,69],
  ],
  villageCaravanserai: [
    [54,210,14,28], [87,210,14,28], [119,210,14,28],
    [225,364,56,39], [377,364,56,39], [521,364,56,39],
    [703,144,14,37], [768,154,13,32], [833,144,14,37],
    [1014,364,56,39], [1159,364,56,39], [1308,364,56,39],
    [1417,210,14,28], [1449,210,14,28], [1482,210,14,28],
  ],
};

export function litWindows(key: keyof typeof openings, wall: Sprite, x: number) {
  const root = new Container({ label: 'village:windows' });
  const scale = wall.width / wall.texture.width;
  root.position.set(-wall.width / 2, -wall.height * wall.anchor.y);
  root.scale.set(scale);
  const panes = openings[key].map(([cx, y, w, h], i) => {
    const g = new Graphics();
    for (let k = 1; k <= 4; k++) {
      g.ellipse(0, -h * .44, w * .49 + 10 * k, h * .49 + 9 * k).fill({ color: 0xffb742, alpha: .093 });
    }
    g.moveTo(-w / 2, 0).lineTo(-w / 2, -h * .7).quadraticCurveTo(-w / 2, -h * .88, 0, -h)
      .quadraticCurveTo(w / 2, -h * .88, w / 2, -h * .7).lineTo(w / 2, 0).closePath()
      .fill({ color: i % 3 ? 0xffd24b : 0xffeb91, alpha: w < 30 ? .98 : .76 });
    if (w > 35) {
      for (const dx of [-.28, 0, .28]) {
        g.rect(w * dx - 2, -h * .77, 4, h * .77).fill({ color: 0x763623, alpha: .67 });
      }
      g.rect(-w / 2, -h * .45, w, 3).fill(0xb25e25);
    }
    g.position.set(cx, y);
    root.addChild(g);
    return { g, trigger: x + (cx - wall.texture.width * .5) * scale / PHYSICS_CONFIG.world.pixelsPerMeter + (i % 4) * .22 };
  });
  return { root, update(riderX: number) {
    for (const { g, trigger } of panes) g.alpha = lanternLight(trigger - riderX);
  } };
}
