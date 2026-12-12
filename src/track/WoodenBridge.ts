import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';

export function createWoodenBridge(
  track: TrackDefinition,
  ravine: NonNullable<TrackDefinition['bridgeRavine']>,
  art: GameArtwork,
): Container {
  const root = new Container({ label: 'wooden-bridge' });
  const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
  const x = ravine.startX * ppm;
  const width = (ravine.endX - ravine.startX) * ppm;
  const y = -sampleTrackHeight(track, ravine.startX) * ppm;
  const depth = -ravine.bedY * ppm - y;
  root.position.set(x, y);

  const riverbed = new Graphics({ label: 'wooden-bridge:dry-riverbed' });
  const backBank = [-2, 28, 98, 57, 212, 59, 332, 78, 452, 71, 580, 87,
    696, 79, 800, 92, 927, 70, 1000, 75, width - 92, 51, width + 2, 30];
  riverbed.poly([...backBank, width + 2, depth + 570, -2, depth + 570], true).fill(0xb4795b);
  riverbed.poly([-2, 54, 129, 77, 272, 90, 449, 92, 546, 109, 716, 101,
    836, 111, 1010, 94, width + 2, 61, width + 2, depth + 570, -2, depth + 570], true)
    .fill(0xc78b62);
  riverbed.moveTo(142, 69).lineTo(229, 73).lineTo(334, 89)
    .moveTo(473, 84).lineTo(576, 99).lineTo(668, 92)
    .moveTo(858, 98).lineTo(960, 84).lineTo(1044, 80)
    .stroke({ width: 2, color: 0xe3a879, cap: 'round', join: 'round' });
  riverbed.poly([
    -2, 4, 45, 32, 72, depth - 82, 124, depth - 27, 200, depth,
    width - 175, depth - 5, width - 111, depth - 29, width - 61, depth - 104,
    width - 29, 29, width + 2, 4, width + 2, depth + 570, -2, depth + 570,
  ]).fill(0x9b654e);
  riverbed.poly([
    -2, depth - 21, 140, depth - 9, 250, depth + 4, 410, depth - 1,
    610, depth + 7, 760, depth - 3, width - 85, depth - 16,
    width + 2, depth - 31, width + 2, depth + 570, -2, depth + 570,
  ]).fill(0xb88158);
  riverbed.poly([
    -2, depth + 28, 275, depth + 42, 465, depth + 29, 620, depth + 36,
    880, depth + 20, width + 2, depth + 26, width + 2, depth + 570, -2, depth + 570,
  ]).fill(0x8d543d);
  for (let i = 0; i < 18; i++) {
    const px = 125 + i * (width - 250) / 17;
    const py = depth + 5 + i * 97 % 21;
    const size = 3 + i * 37 % 9;
    riverbed.poly([px - size, py, px - size / 2, py - size * .52,
      px + size * .37, py - size * .69, px + size, py], true)
      .fill(i % 3 ? 0xcf9a66 : 0x805244);
  }
  root.addChild(riverbed);

  function piece(label: string, texture: Texture, left: number, top: number, w: number, h: number) {
    const sprite = new Sprite({ texture, label: `wooden-bridge:${label}` });
    sprite.position.set(left, top);
    sprite.width = w;
    sprite.height = h;
    root.addChild(sprite);
    return sprite;
  }

  const firstAbutment = piece('abutment', art.bridgeAbutment, 91, 10, 94, depth - 36);
  firstAbutment.scale.x *= -1;
  piece('abutment', art.bridgeAbutment, width - 91, 10, 94, depth - 36);

  for (let i = 1; i <= 3; i++) {
    const center = i * width / 4;
    piece('pier', art.bridgePier, center - 55, 16, 110, depth - 31);
    piece('footing', art.bridgeAbutment, center - 63, depth - 22, 126, 35);
  }

  const bays = 7;
  for (let i = 0; i < bays; i++) {
    const w = width / bays;
    piece('railing', art.bridgeRailing, i * w, -52, w + .5, 40);
  }

  // The low center of the painted top face sits on the physics chain.
  root.addChild(new Graphics({ label: 'wooden-bridge:continuous-beam' })
    .rect(0, -9, width, 28).fill(0x644028)
    .rect(0, 12, width, 3).fill(0x443020));
  const planks = 14;
  for (let i = 0; i < planks; i++) {
    const w = width / planks;
    const plank = piece('planks', art.bridgePlanks, i * w, -12, w + .45, 26);
    if (i % 3 === 1) plank.tint = 0xf4e2cc;
  }
  // Sunlight through the railing, clipped to the top of the deck.
  const shade = new Graphics({ label: 'wooden-bridge:railing-shadow' });
  for (let i = 1; i < bays; i++) {
    const x = width * i / bays;
    shade.poly([x - 7,-11, x + 8,-11, x - 11,10, x - 29,10]).fill({ color: 0x552434, alpha: .29 });
  }
  shade.rect(0, 1, width, 3).fill({ color: 0x552434, alpha: .17 });
  shade.rect(0, 11, width, 1.4).fill({ color: 0xffde8d, alpha: .88 });
  root.addChild(shade);
  return root;
}
