import { CanvasSource, Sprite, Texture } from 'pixi.js';
import { numberPlate, tankDecal } from '../artwork/FridayPaint';

// A single small transparent overlay stays in chassis coordinates. No
// per-frame texture uploads or extra copies of the full rider atlas.
export function racePaint(id: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 537;
  canvas.height = 225;
  const g = canvas.getContext('2d')!;
  g.save(); g.translate(4, 111); numberPlate(g, id); g.restore();
  g.translate(308, 1); tankDecal(g, id);
  const view = new Sprite(new Texture({ source: new CanvasSource({
    resource: canvas, transparent: true, autoGenerateMipmaps: true, scaleMode: 'linear',
  }) }));
  view.label = 'arash:friday-paint';
  view.position.set(520, 542);
  return view;
}
